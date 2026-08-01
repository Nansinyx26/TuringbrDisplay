import { Router } from 'express';
import * as comentarios from '../controllers/commentController.js';
import * as reacoes from '../controllers/reactionController.js';
import * as notificacoes from '../controllers/notificationController.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import * as s from '../schemas/comment.schema.js';

export const socialRouter = Router();

const HORA = 60 * 60 * 1000;

const limiteComentario = criarRateLimit({
  janelaMs: HORA,
  maximo: 20,
  codigo: 'MUITOS_COMENTARIOS',
  mensagem: 'Você comentou muito nesta hora. Respire e volte daqui a pouco.'
});

// Reagir e favoritar são cliques: o teto é alto, mas existe para conter script.
const limiteInteracao = criarRateLimit({
  janelaMs: HORA,
  maximo: 120,
  codigo: 'MUITAS_INTERACOES',
  mensagem: 'Muitas interações seguidas. Aguarde alguns minutos.'
});

// --- comentários ------------------------------------------------------------
socialRouter.get(
  '/themes/:id/comentarios',
  optionalAuth,
  validate({ params: s.idParamSchema, query: s.cursorQuerySchema }),
  comentarios.listar
);

socialRouter.post(
  '/themes/:id/comentarios',
  requireAuth,
  limiteComentario,
  validate({ params: s.idParamSchema, body: s.criarComentarioSchema }),
  comentarios.criar
);

socialRouter.patch(
  '/comentarios/:id',
  requireAuth,
  validate({ params: s.idParamSchema, body: s.editarComentarioSchema }),
  comentarios.editar
);

socialRouter.delete(
  '/comentarios/:id',
  requireAuth,
  validate({ params: s.idParamSchema }),
  comentarios.remover
);

// --- reações e favoritos ----------------------------------------------------
socialRouter.post(
  '/themes/:id/reacoes',
  requireAuth,
  limiteInteracao,
  validate({ params: s.idParamSchema, body: s.reagirSchema }),
  reacoes.alternar
);

socialRouter.delete(
  '/themes/:id/reacoes/:tipo',
  requireAuth,
  limiteInteracao,
  validate({ params: s.tipoReacaoParamSchema }),
  reacoes.remover
);

socialRouter.post(
  '/themes/:id/favoritar',
  requireAuth,
  limiteInteracao,
  validate({ params: s.idParamSchema }),
  reacoes.favoritar
);

socialRouter.delete(
  '/themes/:id/favoritar',
  requireAuth,
  limiteInteracao,
  validate({ params: s.idParamSchema }),
  reacoes.desfavoritar
);

// --- notificações -----------------------------------------------------------
// A rota fixa vem antes da com parâmetro, senão "lidas" seria lido como id.
socialRouter.patch('/notificacoes/lidas', requireAuth, notificacoes.marcarTodasLidas);

socialRouter.get(
  '/notificacoes',
  requireAuth,
  validate({ query: s.notificacoesQuerySchema }),
  notificacoes.listar
);

socialRouter.patch(
  '/notificacoes/:id/lida',
  requireAuth,
  validate({ params: s.idParamSchema }),
  notificacoes.marcarLida
);
