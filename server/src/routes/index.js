import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { configRouter } from './config.routes.js';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(configRouter);

// Os demais recursos entram aqui nas próximas fases:
//   /auth (Fase 2) · /themes e /uploads (Fase 3) · /feed (Fase 4)
//   social (Fase 5) · /admin e /jobs (Fase 6)
