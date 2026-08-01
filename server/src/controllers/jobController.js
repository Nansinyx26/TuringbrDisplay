import mongoose from 'mongoose';

import { Theme } from '../models/Theme.js';
import { Comment } from '../models/Comment.js';
import { Reaction } from '../models/Reaction.js';
import { logger } from '../config/logger.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder } from '../utils/resposta.js';
import { flushVisualizacoes } from '../services/themeService.js';
import { calcularHotScore } from '../utils/hotScore.js';

// Trabalho periódico é ROTA + cron externo, nunca setInterval: no serverless
// não existe processo vivo entre requisições, e no Render um timer morre em
// todo deploy. As mesmas rotas servem o cron do Vercel e um cron externo.

// POST /jobs/flush — grava o que sobrou no buffer de visualizações.
export const flush = asyncHandler(async (_req, res) => {
  const temas = await flushVisualizacoes();
  return responder(res, { temasAtualizados: temas });
});

// POST /jobs/recalc-hot — o hotScore envelhece sozinho (o termo de tempo é
// fixo), mas o ranking relativo muda conforme novos temas entram.
export const recalcularHot = asyncHandler(async (_req, res) => {
  const inicio = Date.now();
  let processados = 0;
  let operacoes = [];

  const cursor = Theme.find({ status: 'publicado', deletedAt: null })
    .select('metrics publicadoEm hotScore')
    .cursor();

  const gravar = async () => {
    if (operacoes.length === 0) return;
    await Theme.bulkWrite(operacoes, { ordered: false });
    operacoes = [];
  };

  for await (const tema of cursor) {
    const novo = calcularHotScore({
      downloads: tema.metrics?.downloads ?? 0,
      reacoes: tema.metrics?.reacoes ?? 0,
      comentarios: tema.metrics?.comentarios ?? 0,
      publicadoEm: tema.publicadoEm
    });

    if (novo !== tema.hotScore) {
      operacoes.push({
        updateOne: { filter: { _id: tema._id }, update: { $set: { hotScore: novo } } }
      });
      processados += 1;
    }

    // Lotes de 200: escrita em bloco respeita o teto de operações do M0.
    if (operacoes.length >= 200) await gravar();
  }

  await gravar();

  return responder(res, { atualizados: processados, duracaoMs: Date.now() - inicio });
});

// POST /jobs/reconcile — os contadores sobem por $inc, que pode divergir se uma
// escrita falhar no meio. Aqui a verdade é recontada e a divergência vai para
// o log.
//
// DUAS agregações agrupadas, não dois countDocuments por tema: a versão ingênua
// era N+1 (1000 queries para 500 temas, 10s de execução) e estouraria tanto o
// teto de ops/s do M0 quanto o limite de tempo da função no Vercel.
async function contagensReais() {
  const [comentarios, reacoes] = await Promise.all([
    Comment.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$themeId', total: { $sum: 1 } } }
    ]),
    Reaction.aggregate([{ $group: { _id: '$themeId', total: { $sum: 1 } } }])
  ]);

  return {
    comentarios: new Map(comentarios.map((c) => [String(c._id), c.total])),
    reacoes: new Map(reacoes.map((r) => [String(r._id), r.total]))
  };
}

export const reconciliar = asyncHandler(async (_req, res) => {
  const inicio = Date.now();
  const divergencias = [];
  let operacoes = [];

  const reais = await contagensReais();
  const cursor = Theme.find({ deletedAt: null }).select('metrics').cursor();

  const gravar = async () => {
    if (operacoes.length === 0) return;
    await Theme.bulkWrite(operacoes, { ordered: false });
    operacoes = [];
  };

  for await (const tema of cursor) {
    const chave = String(tema._id);
    const comentarios = reais.comentarios.get(chave) ?? 0;
    const reacoes = reais.reacoes.get(chave) ?? 0;

    const patch = {};
    if ((tema.metrics?.comentarios ?? 0) !== comentarios) patch['metrics.comentarios'] = comentarios;
    if ((tema.metrics?.reacoes ?? 0) !== reacoes) patch['metrics.reacoes'] = reacoes;

    if (Object.keys(patch).length > 0) {
      divergencias.push({
        temaId: String(tema._id),
        de: { comentarios: tema.metrics?.comentarios, reacoes: tema.metrics?.reacoes },
        para: { comentarios, reacoes }
      });
      operacoes.push({ updateOne: { filter: { _id: tema._id }, update: { $set: patch } } });
    }

    if (operacoes.length >= 200) await gravar();
  }

  await gravar();

  if (divergencias.length) {
    logger.warn({ divergencias: divergencias.slice(0, 20), total: divergencias.length },
      'Contadores divergentes corrigidos');
  }

  return responder(res, {
    temasCorrigidos: divergencias.length,
    duracaoMs: Date.now() - inicio
  });
});

export const ehObjectId = (v) => mongoose.Types.ObjectId.isValid(v);
