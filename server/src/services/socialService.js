import mongoose from 'mongoose';
import { Theme } from '../models/Theme.js';
import { Comment } from '../models/Comment.js';
import { Download } from '../models/Download.js';
import { ApiError } from '../utils/apiError.js';
import { hotScoreDoTema } from '../utils/hotScore.js';
import { JANELA_DOWNLOAD_UNICO_MS } from '../constants/dominio.js';
import { logger } from '../config/logger.js';

// ---------------------------------------------------------------------------
// anti-spam
// ---------------------------------------------------------------------------
// Conta recém-criada ou sem e-mail confirmado é o vetor óbvio de flood. Quem
// já verificou e tem mais de 24h não bate nesses tetos.
const IDADE_DE_CONFIANCA_MS = 24 * 60 * 60 * 1000;
const LIMITE_COMENTARIOS_NOVATO = 10;
export const LIMITE_TEMAS_NOVATO = 3;

export function contaEhNovata(usuario) {
  const idade = Date.now() - new Date(usuario.createdAt).getTime();
  return idade < IDADE_DE_CONFIANCA_MS || !usuario.emailVerificado;
}

export async function exigirCotaDeComentario(usuario) {
  if (!contaEhNovata(usuario)) return;

  const desde = new Date(Date.now() - IDADE_DE_CONFIANCA_MS);
  const hoje = await Comment.countDocuments({
    autorId: usuario._id,
    createdAt: mongoose.trusted({ $gte: desde })
  });

  if (hoje >= LIMITE_COMENTARIOS_NOVATO) {
    throw new ApiError(
      429,
      'LIMITE_DIARIO_DE_COMENTARIOS',
      `Contas novas podem comentar ${LIMITE_COMENTARIOS_NOVATO} vezes por dia. Confirme seu e-mail para liberar o limite.`
    );
  }
}

// ---------------------------------------------------------------------------
// contadores
// ---------------------------------------------------------------------------
// Sempre $inc atômico, nunca ler-somar-gravar: duas reações simultâneas na
// versão ingênua perderiam uma contagem.
export async function ajustarMetrica(themeId, campo, delta, extras = {}) {
  const incrementos = { [`metrics.${campo}`]: delta, ...extras };

  // `min: 0` do schema NÃO vale para $inc — ele é validador de documento, e o
  // $inc vai direto ao banco. Sem esta guarda, um decremento sem incremento
  // correspondente deixa o contador negativo e o feed ordena errado para sempre.
  const filtro =
    delta < 0
      ? { _id: themeId, [`metrics.${campo}`]: mongoose.trusted({ $gte: Math.abs(delta) }) }
      : { _id: themeId };

  const tema = await Theme.findOneAndUpdate(
    filtro,
    { $inc: incrementos },
    { new: true, select: 'metrics publicadoEm hotScore' }
  );

  if (!tema) return null;

  // hotScore acompanha a interação; o job diário só reconcilia.
  const novo = hotScoreDoTema(tema);
  if (novo !== tema.hotScore) {
    await Theme.updateOne({ _id: themeId }, { $set: { hotScore: novo } });
  }

  return tema;
}

// ---------------------------------------------------------------------------
// download com dedupe
// ---------------------------------------------------------------------------
// Um download por (tema, usuário) ou (tema, ip) a cada 24h. Sem isso, F5 na
// página de download infla o contador que ordena o feed.
export async function registrarDownload({ themeId, userId, ipHash, userAgentHash }) {
  const desde = new Date(Date.now() - JANELA_DOWNLOAD_UNICO_MS);

  const identidade = userId
    ? { themeId, userId, createdAt: mongoose.trusted({ $gte: desde }) }
    : { themeId, ipHash, createdAt: mongoose.trusted({ $gte: desde }) };

  const jaContou = await Download.exists(identidade);
  if (jaContou) return { contou: false };

  // Criar o registro e incrementar o contador não podem divergir: ou os dois
  // acontecem, ou nenhum. O Atlas é réplica de 3 nós, então a transação existe.
  const sessao = await mongoose.startSession();
  try {
    await sessao.withTransaction(async () => {
      await Download.create([{ themeId, userId: userId ?? null, ipHash, userAgentHash }], { session: sessao });
      await Theme.updateOne({ _id: themeId }, { $inc: { 'metrics.downloads': 1 } }, { session: sessao });
    });
  } catch (erro) {
    // Topologia sem transação (Mongo avulso em dev) não pode impedir o
    // download: cai para escrita sequencial e registra o motivo.
    if (erro?.code === 20 || /Transaction numbers|replica set|not supported/i.test(erro?.message ?? '')) {
      logger.warn('Transação indisponível nesta topologia — gravando download em sequência');
      await Download.create({ themeId, userId: userId ?? null, ipHash, userAgentHash });
      await Theme.updateOne({ _id: themeId }, { $inc: { 'metrics.downloads': 1 } });
    } else {
      throw erro;
    }
  } finally {
    await sessao.endSession();
  }

  await atualizarHotScore(themeId);
  return { contou: true };
}

async function atualizarHotScore(themeId) {
  const tema = await Theme.findById(themeId).select('metrics publicadoEm hotScore');
  if (!tema) return;
  const novo = hotScoreDoTema(tema);
  if (novo !== tema.hotScore) await Theme.updateOne({ _id: themeId }, { $set: { hotScore: novo } });
}

// ---------------------------------------------------------------------------
// leitura de tema para ações sociais
// ---------------------------------------------------------------------------
export async function temaVisivel(id) {
  const tema = await Theme.findOne({ _id: id, deletedAt: null }).select(
    'autorId status visibilidade metrics publicadoEm hotScore titulo slug'
  );

  if (!tema || tema.status !== 'publicado') {
    throw ApiError.naoEncontrado('TEMA_NAO_ENCONTRADO', 'Tema não encontrado.');
  }
  return tema;
}
