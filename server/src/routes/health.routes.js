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

// Configuração pública: o painel precisa saber se deve mostrar o formulário de
// e-mail/senha ou só o botão do Google. Vem da API para não duplicar a decisão
// em dois .env que podem divergir — e o client ID do Google é público por
// natureza, é ele que vai no HTML de qualquer jeito.
healthRouter.get('/publico', (_req, res) =>
  responder(res, {
    authSomenteGoogle: env.AUTH_SOMENTE_GOOGLE,
    exigirVerificacaoEmail: env.EXIGIR_VERIFICACAO_EMAIL,
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    moderacaoPrevia: env.MODERACAO_PREVIA,
    maxUploadMb: env.MAX_UPLOAD_MB
  })
);
