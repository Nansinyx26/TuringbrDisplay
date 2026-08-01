import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { configRouter } from './config.routes.js';
import { authRouter } from './auth.routes.js';
import { usersRouter } from './users.routes.js';
import { themesRouter } from './themes.routes.js';
import { feedRouter } from './feed.routes.js';
import { jobsRouter } from './jobs.routes.js';
import { socialRouter } from './social.routes.js';
import { adminRouter } from './admin.routes.js';

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(configRouter);
apiRouter.use(authRouter);
apiRouter.use(usersRouter);
apiRouter.use(themesRouter);
apiRouter.use(feedRouter);
apiRouter.use(jobsRouter);
apiRouter.use(socialRouter);
apiRouter.use(adminRouter);
