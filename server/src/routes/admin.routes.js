import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import * as reports from '../controllers/reportController.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import * as s from '../schemas/admin.schema.js';

export const adminRouter = Router();

const HORA = 60 * 60 * 1000;

// Denunciar é de qualquer pessoa logada; o teto contém brigada automatizada.
const limiteDenuncia = criarRateLimit({
  janelaMs: HORA,
  maximo: 20,
  codigo: 'MUITAS_DENUNCIAS',
  mensagem: 'Você enviou muitas denúncias nesta hora. Aguarde um pouco.'
});

adminRouter.post(
  '/reports',
  requireAuth,
  limiteDenuncia,
  validate({ body: s.criarDenunciaSchema }),
  reports.denunciar
);

// Daqui para baixo, só moderação.
const soModeracao = [requireAuth, requireRole('moderator', 'admin')];

adminRouter.get(
  '/admin/temas',
  ...soModeracao,
  validate({ query: s.filaTemasQuerySchema }),
  admin.filaDeTemas
);

adminRouter.patch(
  '/admin/temas/:id/moderar',
  ...soModeracao,
  validate({ params: s.idParamSchema, body: s.moderarTemaSchema }),
  admin.moderar
);

adminRouter.get(
  '/admin/reports',
  ...soModeracao,
  validate({ query: s.filaDenunciasQuerySchema }),
  admin.filaDeDenuncias
);

adminRouter.patch(
  '/admin/reports/:id',
  ...soModeracao,
  validate({ params: s.idParamSchema, body: s.resolverDenunciaSchema }),
  admin.resolverDenuncia
);

adminRouter.delete(
  '/admin/comentarios/:id',
  ...soModeracao,
  validate({ params: s.idParamSchema }),
  admin.removerComentario
);

adminRouter.patch(
  '/admin/usuarios/:id/status',
  ...soModeracao,
  validate({ params: s.idParamSchema, body: s.statusUsuarioSchema }),
  admin.mudarStatusDeUsuario
);

adminRouter.get('/admin/metricas', ...soModeracao, admin.metricas);

adminRouter.get(
  '/admin/auditoria',
  ...soModeracao,
  validate({ query: s.auditoriaQuerySchema }),
  admin.auditoria
);
