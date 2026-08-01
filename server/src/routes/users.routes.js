import { Router } from 'express';
import { z } from 'zod';
import * as users from '../controllers/userController.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import * as s from '../schemas/auth.schema.js';
import { STATUS_TEMA } from '../constants/dominio.js';

export const usersRouter = Router();

const MINUTO = 60 * 1000;

// O painel grava a config a cada mudança de tema/HUD. O teto impede que um bug
// de re-render no front vire escrita infinita no M0.
const limiteEscrita = criarRateLimit({
  janelaMs: 15 * MINUTO,
  maximo: 120,
  codigo: 'MUITAS_ESCRITAS',
  mensagem: 'Muitas gravações seguidas. Aguarde alguns minutos e tente de novo.'
});

const filtroStatus = z.object({
  status: z.enum(STATUS_TEMA).optional()
});

// /users/me vem ANTES de /users/:handle, senão "me" seria lido como handle.
usersRouter.patch('/users/me', requireAuth, validate({ body: s.atualizarPerfilSchema }), users.atualizarMeuPerfil);

usersRouter.get('/users/me/preferencias', requireAuth, users.lerPreferencias);
usersRouter.put(
  '/users/me/preferencias',
  requireAuth,
  limiteEscrita,
  validate({ body: s.preferenciasSchema }),
  users.gravarPreferencias
);

usersRouter.get('/users/me/temas', requireAuth, validate({ query: filtroStatus }), users.meusTemas);
usersRouter.get('/users/me/favoritos', requireAuth, users.meusFavoritos);
usersRouter.get('/users/me/export', requireAuth, users.exportarMeusDados);
usersRouter.delete('/users/me', requireAuth, validate({ body: s.excluirContaSchema }), users.excluirMinhaConta);

usersRouter.get('/users/:handle', validate({ params: s.handleParamSchema }), users.perfilPorHandle);
