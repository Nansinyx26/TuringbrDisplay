import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, bloquearSeSomenteGoogle } from '../middleware/auth.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import * as s from '../schemas/auth.schema.js';

export const authRouter = Router();

const MINUTO = 60 * 1000;

// Limites da seção 9. Chave = userId quando logado, hash do IP quando não.
const limiteCredenciais = criarRateLimit({
  janelaMs: 15 * MINUTO,
  maximo: 10,
  codigo: 'MUITAS_TENTATIVAS',
  mensagem: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.'
});

const limiteGoogle = criarRateLimit({
  janelaMs: 15 * MINUTO,
  maximo: 20,
  codigo: 'MUITAS_TENTATIVAS',
  mensagem: 'Muitas tentativas de login com Google. Aguarde alguns minutos.'
});

const limiteReenvio = criarRateLimit({
  janelaMs: MINUTO,
  maximo: 1,
  codigo: 'AGUARDE_PARA_REENVIAR',
  mensagem: 'Aguarde 1 minuto antes de pedir outro e-mail.'
});

// --- entrada ----------------------------------------------------------------
// bloquearSeSomenteGoogle tira do ar tudo o que depende de conta local quando
// AUTH_SOMENTE_GOOGLE=true — o que elimina a necessidade de SMTP por completo.
authRouter.post('/auth/register', bloquearSeSomenteGoogle, limiteCredenciais, validate({ body: s.registerSchema }), auth.register);
authRouter.post('/auth/login', bloquearSeSomenteGoogle, limiteCredenciais, validate({ body: s.loginSchema }), auth.login);
authRouter.post('/auth/google', limiteGoogle, validate({ body: s.googleSchema }), auth.loginComGoogle);

// --- vínculo de provedores --------------------------------------------------
authRouter.post('/auth/google/link', requireAuth, validate({ body: s.googleSchema }), auth.vincularGoogle);
authRouter.delete('/auth/google/unlink', requireAuth, auth.desvincularGoogle);
authRouter.post('/auth/set-password', bloquearSeSomenteGoogle, requireAuth, validate({ body: s.setPasswordSchema }), auth.definirSenha);

// --- sessão -----------------------------------------------------------------
authRouter.post('/auth/refresh', validate({ body: s.refreshSchema }), auth.refresh);
authRouter.post('/auth/logout', auth.logout);
authRouter.post('/auth/logout-all', requireAuth, auth.logoutAll);
authRouter.get('/auth/me', requireAuth, auth.me);

// --- e-mail e senha ---------------------------------------------------------
authRouter.post('/auth/verify-email', bloquearSeSomenteGoogle, validate({ body: s.verifyEmailSchema }), auth.verificarEmail);
authRouter.post(
  '/auth/resend-verification',
  bloquearSeSomenteGoogle,
  limiteReenvio,
  validate({ body: s.resendVerificationSchema }),
  auth.reenviarVerificacao
);
authRouter.post(
  '/auth/forgot-password',
  bloquearSeSomenteGoogle,
  limiteCredenciais,
  validate({ body: s.forgotPasswordSchema }),
  auth.esqueciSenha
);
authRouter.post(
  '/auth/reset-password',
  bloquearSeSomenteGoogle,
  limiteCredenciais,
  validate({ body: s.resetPasswordSchema }),
  auth.redefinirSenha
);
