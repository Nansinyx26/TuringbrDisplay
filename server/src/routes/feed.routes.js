import { Router } from 'express';
import * as feedCtrl from '../controllers/feedController.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth } from '../middleware/auth.js';
import { feedQuerySchema, tagsQuerySchema } from '../schemas/feed.schema.js';

export const feedRouter = Router();

// optionalAuth: a rota é pública, mas quem está logado recebe `minhaReacao` e
// `favoritado` em cada card.
feedRouter.get('/feed', optionalAuth, validate({ query: feedQuerySchema }), feedCtrl.feed);

feedRouter.get('/tags', validate({ query: tagsQuerySchema }), feedCtrl.listarTags);
