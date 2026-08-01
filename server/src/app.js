// Monta o Express e EXPORTA — sem listen. Quem escuta é o src/server.js
// (Render/local); no Vercel, o api/index.js só reexporta este app.

import express from 'express';
import helmet from 'helmet';
import hpp from 'hpp';
import mongoSanitize from 'express-mongo-sanitize';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';

import { logger } from './config/logger.js';
import { corsMiddleware } from './config/cors.js';
import { apiRouter } from './routes/index.js';
import { limiteLeitura } from './middleware/rateLimit.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/error.js';

export const PREFIXO_API = '/api/v1';

export function criarApp() {
  const app = express();

  // Render e Vercel ficam atrás de proxy: sem isto, req.ip devolve o IP do
  // proxy e o rate limit vira global.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // O ETag automático do Express marcaria até a resposta personalizada do feed
  // (com minhaReacao e favoritado), que não pode ir para cache compartilhado.
  // O feed anônimo calcula o próprio ETag no controller.
  app.set('etag', false);

  app.use(
    pinoHttp({
      logger,
      // Ruído zero para o cron de ping, que bate a cada 10 minutos.
      autoLogging: { ignore: (req) => req.url === `${PREFIXO_API}/ping` },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      }
    })
  );

  app.use(
    helmet({
      // A mídia e as respostas são consumidas de outra origem (GitHub Pages).
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // A API não serve HTML; CSP aqui só atrapalharia a página de erro.
      contentSecurityPolicy: false
    })
  );

  app.use(corsMiddleware);

  // Teto de 1 MB: nenhum payload legítimo desta API é maior, e o Vercel corta
  // em 4,5 MB de qualquer jeito (por isso o upload vai direto ao storage).
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  // O refresh token chega por cookie httpOnly (ou no body, conforme
  // AUTH_REFRESH_TRANSPORT).
  app.use(cookieParser());

  app.use(mongoSanitize({ replaceWith: '_' }));
  app.use(hpp());

  app.use(PREFIXO_API, limiteLeitura, apiRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export const app = criarApp();
export default app;
