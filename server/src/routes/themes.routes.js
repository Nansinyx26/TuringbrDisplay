import { Router } from 'express';
import * as temas from '../controllers/themeController.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import { receberMultipart, processarMultipart, traduzirErroDeUpload } from '../middleware/upload.js';
import { env } from '../config/env.js';
import * as s from '../schemas/theme.schema.js';

export const themesRouter = Router();

const HORA = 60 * 60 * 1000;

const limitePublicacao = criarRateLimit({
  janelaMs: HORA,
  maximo: 10,
  codigo: 'MUITAS_PUBLICACOES',
  mensagem: 'Você publicou muitos temas na última hora. Tente de novo mais tarde.'
});

const limiteAssinatura = criarRateLimit({
  janelaMs: HORA,
  maximo: 30,
  codigo: 'MUITOS_UPLOADS',
  mensagem: 'Muitos envios seguidos. Aguarde alguns minutos.'
});

// --- upload -----------------------------------------------------------------
themesRouter.post(
  '/uploads/assinar',
  requireAuth,
  limiteAssinatura,
  validate({ body: s.assinarUploadSchema }),
  temas.assinar
);

// --- criação ----------------------------------------------------------------
// Caminho principal: só JSON, com a chave que o storage devolveu.
// O multipart só entra atrás de UPLOAD_DIRECT=false (desenvolvimento).
const criacao = env.UPLOAD_DIRECT
  ? [validate({ body: s.criarTemaSchema })]
  : [receberMultipart, traduzirErroDeUpload, processarMultipart, validate({ body: s.criarTemaSchema })];

themesRouter.post('/themes', requireAuth, limitePublicacao, ...criacao, temas.criar);

themesRouter.post(
  '/themes/import',
  requireAuth,
  limitePublicacao,
  validate({ body: s.importarTemaSchema }),
  temas.importar
);

// --- leitura ----------------------------------------------------------------
// :id fixo antes de :idOuSlug para "import" não ser lido como slug.
themesRouter.get(
  '/themes/:id/relacionados',
  validate({ params: s.idSchema }),
  temas.relacionados
);

themesRouter.get(
  '/themes/:id/download',
  optionalAuth,
  validate({ params: s.idSchema, query: s.downloadQuerySchema }),
  temas.baixar
);

themesRouter.get(
  '/themes/:idOuSlug',
  optionalAuth,
  validate({ params: s.idOuSlugSchema }),
  temas.detalhe
);

// --- edição -----------------------------------------------------------------
themesRouter.patch(
  '/themes/:id/publish',
  requireAuth,
  validate({ params: s.idSchema }),
  temas.publicar
);

themesRouter.patch(
  '/themes/:id',
  requireAuth,
  validate({ params: s.idSchema, body: s.atualizarTemaSchema }),
  temas.atualizar
);

themesRouter.delete('/themes/:id', requireAuth, validate({ params: s.idSchema }), temas.remover);
