import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { configRouter } from './config.routes.js';
import { authRouter } from './auth.routes.js';
import { usersRouter } from './users.routes.js';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(configRouter);
apiRouter.use(authRouter);
apiRouter.use(usersRouter);

// Os demais recursos entram aqui nas próximas fases:
//   /themes e /uploads (Fase 3) · /feed (Fase 4)
//   social (Fase 5) · /admin e /jobs (Fase 6)
