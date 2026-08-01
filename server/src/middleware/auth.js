import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { verificarAccessToken } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function lerBearer(req) {
  const cabecalho = req.headers.authorization ?? '';
  if (!cabecalho.startsWith('Bearer ')) return null;
  return cabecalho.slice(7).trim() || null;
}

// Carrega o usuário do banco em vez de confiar só no JWT: conta banida ou
// apagada precisa perder acesso antes do token de 15 min expirar.
async function carregarUsuario(token) {
  const payload = verificarAccessToken(token);
  const usuario = await User.findById(payload.sub);

  if (!usuario || usuario.deletedAt) {
    throw new ApiError(401, 'CONTA_INDISPONIVEL', 'Esta conta não está mais disponível.');
  }
  if (usuario.status === 'banido') {
    throw ApiError.semPermissao('Esta conta foi banida.');
  }
  if (usuario.status === 'suspenso') {
    throw ApiError.semPermissao('Esta conta está suspensa no momento.');
  }
  return usuario;
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = lerBearer(req);
  if (!token) throw ApiError.naoAutenticado();

  req.usuario = await carregarUsuario(token);
  return next();
});

// Rota pública que muda de resposta para quem está logado (feed com
// `minhaReacao`, por exemplo). Token inválido não derruba a requisição.
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = lerBearer(req);
  if (!token) return next();

  try {
    req.usuario = await carregarUsuario(token);
  } catch {
    req.usuario = null;
  }
  return next();
});

export const requireRole = (...papeis) =>
  asyncHandler(async (req, _res, next) => {
    if (!req.usuario) throw ApiError.naoAutenticado();
    if (!papeis.includes(req.usuario.papel)) {
      throw ApiError.semPermissao('Esta área é restrita à moderação.');
    }
    return next();
  });

// Com AUTH_SOMENTE_GOOGLE, as rotas de conta local somem do ar. A mensagem
// aponta o caminho que funciona em vez de só recusar.
export function bloquearSeSomenteGoogle(req, _res, next) {
  if (!env.AUTH_SOMENTE_GOOGLE) return next();

  return next(
    new ApiError(
      403,
      'SOMENTE_GOOGLE',
      'Esta comunidade entra só com a conta Google. Use o botão "Continuar com o Google".'
    )
  );
}

// Publicar exige e-mail verificado (seção 5.2): navegar e comentar, não.
export const requireEmailVerificado = asyncHandler(async (req, _res, next) => {
  if (!req.usuario) throw ApiError.naoAutenticado();
  if (!req.usuario.emailVerificado) {
    throw new ApiError(
      403,
      'EMAIL_NAO_VERIFICADO',
      'Confirme seu e-mail para publicar temas. Reenviamos o link se precisar.'
    );
  }
  return next();
});
