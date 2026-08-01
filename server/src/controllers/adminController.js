import mongoose from 'mongoose';

import { Theme } from '../models/Theme.js';
import { User } from '../models/User.js';
import { Comment } from '../models/Comment.js';
import { Report } from '../models/Report.js';
import { Asset } from '../models/Asset.js';
import { AuditLog } from '../models/AuditLog.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder, responderLista } from '../utils/resposta.js';
import { ipDaRequisicao, ipHash } from '../utils/ipHash.js';
import { codificarCursor, decodificarCursor } from '../utils/cursor.js';
import {
  moderarTema,
  moderarComentario,
  alterarStatusDeUsuario,
  encerrarDenunciasDoAlvo
} from '../services/moderationService.js';

const contexto = (req) => ({ moderador: req.usuario, ipHash: ipHash(ipDaRequisicao(req)) });

// Cursor por createdAt decrescente, o mesmo padrão do resto do projeto.
function filtroDeCursor(cursor) {
  const posicao = decodificarCursor(cursor);
  if (!posicao) return {};
  return {
    $or: [
      { createdAt: mongoose.trusted({ $lt: new Date(posicao.valor) }) },
      { createdAt: new Date(posicao.valor), _id: mongoose.trusted({ $lt: posicao.id }) }
    ]
  };
}

function paginar(itens, limite) {
  const temMais = itens.length > limite;
  const pagina = temMais ? itens.slice(0, limite) : itens;
  const ultimo = pagina.at(-1);
  return {
    pagina,
    proximoCursor:
      temMais && ultimo ? codificarCursor({ valor: ultimo.createdAt, id: ultimo._id }) : null
  };
}

// --- fila de temas ----------------------------------------------------------
export const filaDeTemas = asyncHandler(async (req, res) => {
  const { status, limite } = req.query;

  const itens = await Theme.find({ status, ...filtroDeCursor(req.query.cursor) })
    .select('titulo slug categoria status motivoRejeicao autorId createdAt publicadoEm fundo capaAssetId metrics')
    .sort({ createdAt: -1, _id: -1 })
    .limit(limite + 1)
    .lean();

  const { pagina, proximoCursor } = paginar(itens, limite);

  const autores = await User.find({
    _id: mongoose.trusted({ $in: pagina.map((t) => t.autorId) })
  })
    .select('nome handle status')
    .lean();
  const porAutor = new Map(autores.map((a) => [String(a._id), a]));

  const dados = pagina.map((t) => ({
    id: String(t._id),
    titulo: t.titulo,
    slug: t.slug,
    categoria: t.categoria,
    status: t.status,
    motivoRejeicao: t.motivoRejeicao ?? null,
    autor: porAutor.get(String(t.autorId)) ?? null,
    metrics: t.metrics,
    criadoEm: t.createdAt
  }));

  return responderLista(res, dados, { proximoCursor });
});

// PATCH /admin/temas/:id/moderar
export const moderar = asyncHandler(async (req, res) => {
  const tema = await Theme.findById(req.params.id);
  if (!tema) throw ApiError.naoEncontrado('TEMA_NAO_ENCONTRADO', 'Tema não encontrado.');

  const { acao, motivo } = req.body;
  await moderarTema({ tema, acao, motivo, ...contexto(req) });

  // Resolver o conteúdo resolve a fila que apontava para ele.
  const denunciasFechadas =
    acao === 'remover' || acao === 'rejeitar'
      ? await encerrarDenunciasDoAlvo({
          tipoAlvo: 'theme',
          alvoId: tema._id,
          moderador: req.usuario,
          resolucao: `Tema ${acao === 'remover' ? 'removido' : 'rejeitado'}: ${motivo}`
        })
      : 0;

  return responder(res, {
    id: String(tema._id),
    status: tema.status,
    motivoRejeicao: tema.motivoRejeicao ?? null,
    denunciasFechadas
  });
});

// --- fila de denúncias ------------------------------------------------------
export const filaDeDenuncias = asyncHandler(async (req, res) => {
  const { status, tipoAlvo, limite } = req.query;

  const filtro = { status, ...filtroDeCursor(req.query.cursor) };
  if (tipoAlvo) filtro.tipoAlvo = tipoAlvo;

  const itens = await Report.find(filtro).sort({ createdAt: -1, _id: -1 }).limit(limite + 1).lean();
  const { pagina, proximoCursor } = paginar(itens, limite);

  // Hidrata o alvo de cada denúncia em três queries fixas, uma por coleção.
  const porTipo = { theme: [], comment: [], user: [] };
  for (const d of pagina) porTipo[d.tipoAlvo]?.push(d.alvoId);

  const [temas, comentarios, usuarios, denunciantes] = await Promise.all([
    Theme.find({ _id: mongoose.trusted({ $in: porTipo.theme }) }).select('titulo slug status autorId').lean(),
    Comment.find({ _id: mongoose.trusted({ $in: porTipo.comment }) }).select('corpo themeId autorId deletedAt').lean(),
    User.find({ _id: mongoose.trusted({ $in: porTipo.user }) }).select('nome handle status').lean(),
    User.find({ _id: mongoose.trusted({ $in: pagina.map((d) => d.denuncianteId) }) }).select('nome handle').lean()
  ]);

  const mapa = {
    theme: new Map(temas.map((t) => [String(t._id), { titulo: t.titulo, slug: t.slug, status: t.status }])),
    comment: new Map(
      comentarios.map((c) => [
        String(c._id),
        { trecho: c.deletedAt ? '(removido)' : c.corpo.slice(0, 160), temaId: String(c.themeId) }
      ])
    ),
    user: new Map(usuarios.map((u) => [String(u._id), { nome: u.nome, handle: u.handle, status: u.status }]))
  };
  const porDenunciante = new Map(denunciantes.map((u) => [String(u._id), u]));

  const dados = pagina.map((d) => ({
    id: String(d._id),
    tipoAlvo: d.tipoAlvo,
    alvoId: String(d.alvoId),
    alvo: mapa[d.tipoAlvo].get(String(d.alvoId)) ?? null,
    motivo: d.motivo,
    detalhe: d.detalhe,
    status: d.status,
    resolucao: d.resolucao ?? null,
    denunciante: porDenunciante.get(String(d.denuncianteId)) ?? null,
    criadoEm: d.createdAt
  }));

  return responderLista(res, dados, { proximoCursor });
});

// PATCH /admin/reports/:id
export const resolverDenuncia = asyncHandler(async (req, res) => {
  const denuncia = await Report.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status: req.body.status,
        resolucao: req.body.resolucao ?? null,
        resolvidoPor: req.usuario._id
      }
    },
    { new: true }
  );

  if (!denuncia) throw ApiError.naoEncontrado('DENUNCIA_NAO_ENCONTRADA', 'Denúncia não encontrada.');

  return responder(res, { id: String(denuncia._id), status: denuncia.status });
});

// --- comentário denunciado --------------------------------------------------
export const removerComentario = asyncHandler(async (req, res) => {
  const comentario = await Comment.findOne({ _id: req.params.id, deletedAt: null });
  if (!comentario) {
    throw ApiError.naoEncontrado('COMENTARIO_NAO_ENCONTRADO', 'Comentário não encontrado.');
  }

  await moderarComentario({ comentario, motivo: req.body?.motivo, ...contexto(req) });
  const denunciasFechadas = await encerrarDenunciasDoAlvo({
    tipoAlvo: 'comment',
    alvoId: comentario._id,
    moderador: req.usuario,
    resolucao: 'Comentário removido pela moderação.'
  });

  return responder(res, { id: String(comentario._id), removido: true, denunciasFechadas });
});

// --- status de conta --------------------------------------------------------
export const mudarStatusDeUsuario = asyncHandler(async (req, res) => {
  const usuario = await User.findOne({ _id: req.params.id, deletedAt: null });
  if (!usuario) throw ApiError.naoEncontrado('USUARIO_NAO_ENCONTRADO', 'Conta não encontrada.');

  await alterarStatusDeUsuario({
    usuario,
    status: req.body.status,
    motivo: req.body.motivo,
    ...contexto(req)
  });

  return responder(res, { id: String(usuario._id), handle: usuario.handle, status: usuario.status });
});

// --- métricas ---------------------------------------------------------------
export const metricas = asyncHandler(async (_req, res) => {
  // Um $group por coleção em vez de um countDocuments por status: são 6
  // queries fixas, não uma por combinação.
  const [porStatusDeTema, porStatusDeUsuario, denuncias, totais, armazenamento, maisBaixados] =
    await Promise.all([
      Theme.aggregate([{ $group: { _id: '$status', total: { $sum: 1 } } }]),
      User.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$status', total: { $sum: 1 } } }]),
      Report.aggregate([{ $group: { _id: '$status', total: { $sum: 1 } } }]),
      Theme.aggregate([
        { $match: { status: 'publicado', deletedAt: null } },
        {
          $group: {
            _id: null,
            downloads: { $sum: '$metrics.downloads' },
            visualizacoes: { $sum: '$metrics.visualizacoes' },
            reacoes: { $sum: '$metrics.reacoes' },
            comentarios: { $sum: '$metrics.comentarios' }
          }
        }
      ]),
      Asset.aggregate([{ $group: { _id: null, arquivos: { $sum: 1 }, bytes: { $sum: '$bytes' } } }]),
      Theme.find({ status: 'publicado', deletedAt: null })
        .select('titulo slug metrics.downloads')
        .sort({ 'metrics.downloads': -1, _id: -1 })
        .limit(5)
        .lean()
    ]);

  const emMapa = (linhas) => Object.fromEntries(linhas.map((l) => [l._id, l.total]));
  const soma = totais[0] ?? {};

  return responder(res, {
    temas: emMapa(porStatusDeTema),
    usuarios: emMapa(porStatusDeUsuario),
    denuncias: emMapa(denuncias),
    engajamento: {
      downloads: soma.downloads ?? 0,
      visualizacoes: soma.visualizacoes ?? 0,
      reacoes: soma.reacoes ?? 0,
      comentarios: soma.comentarios ?? 0
    },
    armazenamento: {
      arquivos: armazenamento[0]?.arquivos ?? 0,
      megabytes: Number(((armazenamento[0]?.bytes ?? 0) / 1024 / 1024).toFixed(1))
    },
    maisBaixados: maisBaixados.map((t) => ({
      id: String(t._id),
      titulo: t.titulo,
      slug: t.slug,
      downloads: t.metrics?.downloads ?? 0
    }))
  });
});

// --- auditoria --------------------------------------------------------------
// O audit log grava desde a Fase 2, mas sem leitura ele é write-only e não
// serve para o moderador responder "por que meu tema sumiu?".
export const auditoria = asyncHandler(async (req, res) => {
  const { recurso, recursoId, atorId, limite } = req.query;

  const filtro = { ...filtroDeCursor(req.query.cursor) };
  if (recurso) filtro.recurso = recurso;
  if (recursoId) filtro.recursoId = new mongoose.Types.ObjectId(recursoId);
  if (atorId) filtro.atorId = new mongoose.Types.ObjectId(atorId);

  const itens = await AuditLog.find(filtro).sort({ createdAt: -1, _id: -1 }).limit(limite + 1).lean();
  const { pagina, proximoCursor } = paginar(itens, limite);

  const atores = await User.find({
    _id: mongoose.trusted({ $in: pagina.map((l) => l.atorId).filter(Boolean) })
  })
    .select('nome handle papel')
    .lean();
  const porAtor = new Map(atores.map((a) => [String(a._id), a]));

  const dados = pagina.map((l) => ({
    id: String(l._id),
    acao: l.acao,
    recurso: l.recurso,
    recursoId: l.recursoId ? String(l.recursoId) : null,
    ator: porAtor.get(String(l.atorId)) ?? null,
    antes: l.antes ?? null,
    depois: l.depois ?? null,
    criadoEm: l.createdAt
  }));

  return responderLista(res, dados, { proximoCursor });
});
