import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { configRouter } from './config.routes.js';
import { authRouter } from './auth.routes.js';
import { usersRouter } from './users.routes.js';
import { themesRouter } from './themes.routes.js';
import { feedRouter } from './feed.routes.js';
import { jobsRouter } from './jobs.routes.js';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(configRouter);
apiRouter.use(authRouter);
apiRouter.use(usersRouter);
apiRouter.use(themesRouter);
apiRouter.use(feedRouter);
apiRouter.use(jobsRouter);

// Os demais recursos entram aqui nas próximas fases:
//   social (Fase 5) · /admin (Fase 6)
