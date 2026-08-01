import mongoose from 'mongoose';

import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { Theme } from '../models/Theme.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder, responderLista } from '../utils/resposta.js';
import { codificarCursor, decodificarCursor } from '../utils/cursor.js';

// Texto pronto para exibir: o front não deve montar frase a partir de enum.
function mensagemDe(notificacao, ator, tema) {
  const nome = ator?.nome ?? notificacao.payload?.nomeDoAtor ?? 'Alguém';
  const titulo = tema?.titulo ?? 'seu tema';
  const outros = notificacao.payload?.outros ?? 0;

  switch (notificacao.tipo) {
    case 'comentario':
      return `${nome} comentou em "${titulo}".`;
    case 'resposta':
      return `${nome} respondeu seu comentário em "${titulo}".`;
    case 'reacao':
      return outros > 0
        ? `${nome} e mais ${outros} reagiram a "${titulo}".`
        : `${nome} reagiu a "${titulo}".`;
    case 'mencao':
      return `${nome} mencionou você em "${titulo}".`;
    case 'tema_aprovado':
      return `Seu tema "${titulo}" foi aprovado e já está no feed.`;
    case 'tema_rejeitado':
      return notificacao.payload?.motivo
        ? `Seu tema "${titulo}" não foi aprovado: ${notificacao.payload.motivo}`
        : `Seu tema "${titulo}" não foi aprovado.`;
    default:
      return 'Você tem uma novidade.';
  }
}

// GET /notificacoes
export const listar = asyncHandler(async (req, res) => {
  const { limite, naoLidas } = req.query;
  const posicao = decodificarCursor(req.query.cursor);

  const filtro = { userId: req.usuario._id };
  if (naoLidas) filtro.lida = false;
  if (posicao) {
    Object.assign(filtro, {
      $or: [
        { createdAt: mongoose.trusted({ $lt: new Date(posicao.valor) }) },
        { createdAt: new Date(posicao.valor), _id: mongoose.trusted({ $lt: posicao.id }) }
      ]
    });
  }

  const notificacoes = await Notification.find(filtro)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limite + 1)
    .lean();

  const temMais = notificacoes.length > limite;
  const pagina = temMais ? notificacoes.slice(0, limite) : notificacoes;

  // Duas queries fixas para hidratar autor e tema de toda a página.
  const [atores, temas] = await Promise.all([
    User.find({ _id: mongoose.trusted({ $in: pagina.map((n) => n.atorId).filter(Boolean) }) })
      .select('nome handle avatarUrl')
      .lean(),
    Theme.find({ _id: mongoose.trusted({ $in: pagina.map((n) => n.themeId).filter(Boolean) }) })
      .select('titulo slug')
      .lean()
  ]);

  const porAtor = new Map(atores.map((a) => [String(a._id), a]));
  const porTema = new Map(temas.map((t) => [String(t._id), t]));

  const dados = pagina.map((n) => {
    const ator = porAtor.get(String(n.atorId));
    const tema = porTema.get(String(n.themeId));

    return {
      id: String(n._id),
      tipo: n.tipo,
      lida: n.lida,
      mensagem: mensagemDe(n, ator, tema),
      ator: ator ? { nome: ator.nome, handle: ator.handle, avatarUrl: ator.avatarUrl ?? null } : null,
      tema: tema ? { id: String(tema._id), titulo: tema.titulo, slug: tema.slug } : null,
      comentarioId: n.commentId ? String(n.commentId) : null,
      criadoEm: n.createdAt
    };
  });

  const ultimo = pagina.at(-1);
  const naoLidasTotal = await Notification.countDocuments({ userId: req.usuario._id, lida: false });

  return responderLista(res, dados, {
    proximoCursor: temMais && ultimo ? codificarCursor({ valor: ultimo.createdAt, id: ultimo._id }) : null,
    total: naoLidasTotal
  });
});

// PATCH /notificacoes/:id/lida
export const marcarLida = asyncHandler(async (req, res) => {
  const notificacao = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.usuario._id },
    { $set: { lida: true } },
    { new: true }
  );

  if (!notificacao) {
    throw ApiError.naoEncontrado('NOTIFICACAO_NAO_ENCONTRADA', 'Notificação não encontrada.');
  }

  return responder(res, { id: String(notificacao._id), lida: true });
});

// PATCH /notificacoes/lidas
export const marcarTodasLidas = asyncHandler(async (req, res) => {
  const r = await Notification.updateMany(
    { userId: req.usuario._id, lida: false },
    { $set: { lida: true } }
  );

  return responder(res, { marcadas: r.modifiedCount });
});
