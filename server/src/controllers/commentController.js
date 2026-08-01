import mongoose from 'mongoose';

import { Comment } from '../models/Comment.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { responder, responderLista } from '../utils/resposta.js';
import { codificarCursor, decodificarCursor } from '../utils/cursor.js';
import { temaVisivel, ajustarMetrica, exigirCotaDeComentario } from '../services/socialService.js';
import {
  notificar,
  resolverMencoes,
  notificarMencoes
} from '../services/notificationService.js';
import { JANELA_EDICAO_COMENTARIO_MS } from '../constants/dominio.js';

const MENSAGEM_REMOVIDO = 'Comentário removido.';

function comentarioParaResposta(doc, autor) {
  const removido = Boolean(doc.deletedAt);

  return {
    id: String(doc._id),
    parentId: doc.parentId ? String(doc.parentId) : null,
    // Soft delete preserva o nó da conversa: a resposta de outra pessoa
    // continua fazendo sentido no lugar dela.
    corpo: removido ? MENSAGEM_REMOVIDO : doc.corpo,
    removido,
    editado: Boolean(doc.editadoEm),
    autor: removido || !autor
      ? null
      : {
          id: String(autor._id),
          nome: autor.nome,
          handle: autor.handle,
          avatarUrl: autor.avatarUrl ?? null
        },
    criadoEm: doc.createdAt,
    editadoEm: doc.editadoEm
  };
}

// GET /themes/:id/comentarios — raízes paginadas, com as respostas de cada uma.
export const listar = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);
  const { limite } = req.query;
  const posicao = decodificarCursor(req.query.cursor);

  const filtro = { themeId: tema._id, parentId: null };
  if (posicao) {
    Object.assign(filtro, {
      $or: [
        { createdAt: mongoose.trusted({ $lt: new Date(posicao.valor) }) },
        { createdAt: new Date(posicao.valor), _id: mongoose.trusted({ $lt: posicao.id }) }
      ]
    });
  }

  const raizes = await Comment.find(filtro)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limite + 1)
    .lean();

  const temMais = raizes.length > limite;
  const pagina = temMais ? raizes.slice(0, limite) : raizes;

  // Duas queries fixas: respostas de todas as raízes e autores de tudo.
  // Nada de uma query por comentário.
  const respostas = pagina.length
    ? await Comment.find({ parentId: mongoose.trusted({ $in: pagina.map((c) => c._id) }) })
        .sort({ createdAt: 1 })
        .lean()
    : [];

  const idsDeAutores = [...pagina, ...respostas].filter((c) => !c.deletedAt).map((c) => c.autorId);
  const autores = idsDeAutores.length
    ? await User.find({ _id: mongoose.trusted({ $in: idsDeAutores }) })
        .select('nome handle avatarUrl')
        .lean()
    : [];
  const porAutor = new Map(autores.map((a) => [String(a._id), a]));

  const respostasPorRaiz = new Map();
  for (const r of respostas) {
    const chave = String(r.parentId);
    if (!respostasPorRaiz.has(chave)) respostasPorRaiz.set(chave, []);
    respostasPorRaiz.get(chave).push(comentarioParaResposta(r, porAutor.get(String(r.autorId))));
  }

  const dados = pagina.map((c) => ({
    ...comentarioParaResposta(c, porAutor.get(String(c.autorId))),
    respostas: respostasPorRaiz.get(String(c._id)) ?? []
  }));

  const ultimo = pagina.at(-1);
  const proximoCursor =
    temMais && ultimo ? codificarCursor({ valor: ultimo.createdAt, id: ultimo._id }) : null;

  return responderLista(res, dados, { proximoCursor });
});

// POST /themes/:id/comentarios
export const criar = asyncHandler(async (req, res) => {
  const tema = await temaVisivel(req.params.id);
  await exigirCotaDeComentario(req.usuario);

  let parentId = null;
  let autorDaRaiz = null;

  if (req.body.parentId) {
    const pai = await Comment.findOne({ _id: req.body.parentId, themeId: tema._id, deletedAt: null });
    if (!pai) {
      throw ApiError.naoEncontrado('COMENTARIO_NAO_ENCONTRADO', 'O comentário que você respondeu não existe mais.');
    }
    // Máximo 2 níveis: responder a uma resposta ancora na raiz dela.
    parentId = pai.parentId ?? pai._id;
    autorDaRaiz = pai.autorId;
  }

  const mencionados = await resolverMencoes(req.body.corpo);

  const comentario = await Comment.create({
    themeId: tema._id,
    autorId: req.usuario._id,
    parentId,
    corpo: req.body.corpo,
    mencoes: mencionados.map((u) => u._id)
  });

  await ajustarMetrica(tema._id, 'comentarios', 1);

  // Autor do tema é avisado do comentário; autor do comentário respondido é
  // avisado da resposta. Quem já foi avisado não recebe menção duplicada.
  const notificados = [];

  if (parentId && autorDaRaiz) {
    await notificar({
      userId: autorDaRaiz,
      tipo: 'resposta',
      atorId: req.usuario._id,
      themeId: tema._id,
      commentId: comentario._id,
      payload: { nomeDoAtor: req.usuario.nome, trecho: req.body.corpo.slice(0, 120) }
    });
    notificados.push(autorDaRaiz);
  }

  if (!notificados.some((id) => String(id) === String(tema.autorId))) {
    await notificar({
      userId: tema.autorId,
      tipo: 'comentario',
      atorId: req.usuario._id,
      themeId: tema._id,
      commentId: comentario._id,
      payload: { nomeDoAtor: req.usuario.nome, trecho: req.body.corpo.slice(0, 120) }
    });
    notificados.push(tema.autorId);
  }

  await notificarMencoes({
    mencionados,
    atorId: req.usuario._id,
    themeId: tema._id,
    commentId: comentario._id,
    nomeDoAtor: req.usuario.nome,
    jaNotificados: notificados
  });

  return responder(
    res,
    { ...comentarioParaResposta(comentario, req.usuario), respostas: [] },
    { status: 201 }
  );
});

// PATCH /comentarios/:id
export const editar = asyncHandler(async (req, res) => {
  const comentario = await Comment.findOne({ _id: req.params.id, deletedAt: null });
  if (!comentario) {
    throw ApiError.naoEncontrado('COMENTARIO_NAO_ENCONTRADO', 'Comentário não encontrado.');
  }
  if (String(comentario.autorId) !== String(req.usuario._id)) {
    throw ApiError.semPermissao('Este comentário é de outra pessoa.');
  }

  const passouDaJanela = Date.now() - comentario.createdAt.getTime() > JANELA_EDICAO_COMENTARIO_MS;

  comentario.corpo = req.body.corpo;
  // Editar nos primeiros 15 min é correção de digitação e não marca nada;
  // depois disso, quem leu antes precisa saber que o texto mudou.
  if (passouDaJanela) comentario.editadoEm = new Date();
  comentario.mencoes = (await resolverMencoes(req.body.corpo)).map((u) => u._id);
  await comentario.save();

  return responder(res, comentarioParaResposta(comentario, req.usuario));
});

// DELETE /comentarios/:id
export const remover = asyncHandler(async (req, res) => {
  const comentario = await Comment.findOne({ _id: req.params.id, deletedAt: null });
  if (!comentario) {
    throw ApiError.naoEncontrado('COMENTARIO_NAO_ENCONTRADO', 'Comentário não encontrado.');
  }

  const ehAutor = String(comentario.autorId) === String(req.usuario._id);
  const ehModeracao = ['admin', 'moderator'].includes(req.usuario.papel);
  if (!ehAutor && !ehModeracao) {
    throw ApiError.semPermissao('Este comentário é de outra pessoa.');
  }

  comentario.deletedAt = new Date();
  await comentario.save();
  await ajustarMetrica(comentario.themeId, 'comentarios', -1);

  return responder(res, { removido: true, id: String(comentario._id) });
});
