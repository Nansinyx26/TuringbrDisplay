import { Router } from 'express';
import { estadoDoBanco } from '../config/db.js';
import { env } from '../config/env.js';
import { responder } from '../utils/resposta.js';

export const healthRouter = Router();

const VERSAO = process.env.npm_package_version ?? '0.1.0';

healthRouter.get('/health', (_req, res) => {
  const db = estadoDoBanco();
  return responder(res, {
    status: 'ok',
    uptime: Math.round(process.uptime()),
    db,
    versao: VERSAO,
    ambiente: env.NODE_ENV
  });
});

// Alvo do cron anti-cold-start (Render) e anti-pausa do cluster (Atlas M0).
// Precisa ser barato: nada de tocar no banco aqui.
healthRouter.get('/ping', (_req, res) => res.status(200).type('text/plain').send('pong'));
