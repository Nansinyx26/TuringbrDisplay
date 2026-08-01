import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AuditLog } from '../models/AuditLog.js';
import { ApiError } from '../utils/apiError.js';
import { gerarTokenCru, hashToken, daquiA, duracaoParaMs } from '../utils/tokens.js';
import { gerarHandle, sufixoAleatorio } from '../utils/slug.js';
import { mailService } from './mailService.js';

// ---------------------------------------------------------------------------
// senha
// ---------------------------------------------------------------------------
export function hashDeSenha(senha) {
  return argon2.hash(senha, { type: argon2.argon2id });
}

export async function senhaConfere(hash, senha) {
  if (!hash) return false;
  try {
    return await argon2.verify(hash, senha);
  } catch {
    // Hash corrompido ou de outro algoritmo: trata como senha errada.
    return false;
  }
}

// ---------------------------------------------------------------------------
// tokens
// ---------------------------------------------------------------------------
export function emitirAccessToken(usuario) {
  return jwt.sign(
    { sub: String(usuario._id), papel: usuario.papel, handle: usuario.handle },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL, algorithm: 'HS256' }
  );
}

export function verificarAccessToken(token) {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  } catch (erro) {
    if (erro.name === 'TokenExpiredError') {
      throw new ApiError(401, 'TOKEN_EXPIRADO', 'Sua sessão expirou. Entre de novo.');
    }
    throw new ApiError(401, 'TOKEN_INVALIDO', 'Sessão inválida. Entre de novo.');
  }
}

// Cada uso do refresh emite um novo e revoga o anterior (rotação). A `familia`
// liga toda a cadeia originada de um mesmo login.
export async function emitirRefreshToken(usuario, { familia, userAgent, ipHash } = {}) {
  const cru = gerarTokenCru(64);
  await RefreshToken.create({
    userId: usuario._id,
    tokenHash: hashToken(cru),
    familia: familia ?? gerarTokenCru(16),
    userAgent: userAgent?.slice(0, 300) ?? null,
    ipHash: ipHash ?? null,
    expiraEm: daquiA(env.JWT_REFRESH_TTL)
  });
  return cru;
}

// Reapresentar um refresh já revogado é sinal de roubo: derruba a família toda.
export async function rotacionarRefreshToken(cru, { userAgent, ipHash } = {}) {
  const registro = await RefreshToken.findOne({ tokenHash: hashToken(cru) });

  if (!registro) {
    throw new ApiError(401, 'REFRESH_INVALIDO', 'Sessão inválida. Entre de novo.');
  }

  if (registro.revogadoEm) {
    await RefreshToken.updateMany(
      { familia: registro.familia, revogadoEm: null },
      { $set: { revogadoEm: new Date() } }
    );
    logger.warn({ userId: String(registro.userId), familia: registro.familia },
      'Refresh token reutilizado — família revogada');
    throw new ApiError(
      401,
      'SESSAO_COMPROMETIDA',
      'Detectamos uso indevido desta sessão. Por segurança, entre de novo.'
    );
  }

  if (registro.expiraEm <= new Date()) {
    throw new ApiError(401, 'REFRESH_EXPIRADO', 'Sua sessão expirou. Entre de novo.');
  }

  const usuario = await User.findById(registro.userId);
  if (!usuario || usuario.deletedAt || usuario.status !== 'ativo') {
    throw new ApiError(401, 'CONTA_INDISPONIVEL', 'Esta conta não está disponível.');
  }

  const novo = await emitirRefreshToken(usuario, {
    familia: registro.familia,
    userAgent,
    ipHash
  });

  registro.revogadoEm = new Date();
  registro.substituidoPor = hashToken(novo);
  await registro.save();

  return { usuario, refresh: novo, access: emitirAccessToken(usuario) };
}

export async function revogarRefreshToken(cru) {
  if (!cru) return false;
  const r = await RefreshToken.updateOne(
    { tokenHash: hashToken(cru), revogadoEm: null },
    { $set: { revogadoEm: new Date() } }
  );
  return r.modifiedCount > 0;
}

export async function revogarTodasAsSessoes(userId) {
  const r = await RefreshToken.updateMany(
    { userId, revogadoEm: null },
    { $set: { revogadoEm: new Date() } }
  );
  return r.modifiedCount;
}

// ---------------------------------------------------------------------------
// bloqueio progressivo de login
// ---------------------------------------------------------------------------
const MAX_FALHAS = 5;
const JANELA_FALHAS_MS = 15 * 60 * 1000;
// 6ª falha → 1min, 7ª → 5min, 8ª em diante → 15min.
const ESCADA_MS = [60_000, 5 * 60_000, 15 * 60_000];

export function bloqueioRestanteMs(usuario) {
  const ate = usuario?.seguranca?.bloqueadoAte;
  if (!ate) return 0;
  return Math.max(0, new Date(ate).getTime() - Date.now());
}

export async function registrarFalhaDeLogin(usuario) {
  const agora = Date.now();
  const primeira = usuario.seguranca?.primeiraFalhaEm?.getTime() ?? 0;
  // Janela expirada: recomeça a contagem.
  const dentroDaJanela = agora - primeira <= JANELA_FALHAS_MS;

  const falhas = (dentroDaJanela ? usuario.seguranca?.falhasLogin ?? 0 : 0) + 1;
  const patch = {
    'seguranca.falhasLogin': falhas,
    'seguranca.primeiraFalhaEm': dentroDaJanela && primeira ? new Date(primeira) : new Date(agora)
  };

  if (falhas > MAX_FALHAS) {
    const degrau = Math.min(falhas - MAX_FALHAS - 1, ESCADA_MS.length - 1);
    patch['seguranca.bloqueadoAte'] = new Date(agora + ESCADA_MS[degrau]);
  }

  await User.updateOne({ _id: usuario._id }, { $set: patch });
  return falhas;
}

export async function limparFalhasDeLogin(userId) {
  await User.updateOne(
    { _id: userId },
    {
      $set: {
        'seguranca.falhasLogin': 0,
        'seguranca.primeiraFalhaEm': null,
        'seguranca.bloqueadoAte': null,
        ultimoLoginEm: new Date()
      }
    }
  );
}

// ---------------------------------------------------------------------------
// criação de conta
// ---------------------------------------------------------------------------
// Handle é único: tenta o derivado do nome e vai acrescentando sufixo.
export async function handleDisponivel(nome) {
  const base = gerarHandle(nome);
  for (let tentativa = 0; tentativa < 6; tentativa += 1) {
    const candidato = tentativa === 0 ? base : `${base.slice(0, 16)}_${sufixoAleatorio(3)}`;
    if (!(await User.exists({ handle: candidato }))) return candidato;
  }
  return `usuario_${sufixoAleatorio(8)}`;
}

export async function prepararVerificacaoDeEmail(usuario) {
  const cru = gerarTokenCru(32);
  await User.updateOne(
    { _id: usuario._id },
    {
      $set: {
        'verificacao.tokenHash': hashToken(cru),
        'verificacao.expiraEm': daquiA('24h'),
        'verificacao.enviadoEm': new Date()
      }
    }
  );
  await mailService.enviarVerificacao(usuario, cru);
  return cru;
}

export async function prepararResetDeSenha(usuario) {
  const cru = gerarTokenCru(32);
  await User.updateOne(
    { _id: usuario._id },
    { $set: { 'reset.tokenHash': hashToken(cru), 'reset.expiraEm': daquiA('1h') } }
  );
  await mailService.enviarResetDeSenha(usuario, cru);
  return cru;
}

// ---------------------------------------------------------------------------
// auditoria
// ---------------------------------------------------------------------------
export async function auditar({ atorId, acao, recurso, recursoId, antes, depois, ipHash }) {
  try {
    await AuditLog.create({ atorId, acao, recurso, recursoId, antes, depois, ipHash });
  } catch (erro) {
    // Auditoria nunca pode derrubar a operação principal.
    logger.error({ err: erro, acao }, 'Falha ao gravar audit log');
  }
}

// ---------------------------------------------------------------------------
// entrega do refresh token
// ---------------------------------------------------------------------------
export const CAMINHO_COOKIE_REFRESH = '/api/v1/auth';
const NOME_COOKIE = 'av_refresh';

// SameSite=None exige Secure, que exige HTTPS. Em desenvolvimento (http://
// localhost) o navegador descartaria o cookie — por isso o modo Lax local.
export function definirCookieRefresh(res, token) {
  res.cookie(NOME_COOKIE, token, {
    httpOnly: true,
    secure: env.ehProducao,
    sameSite: env.ehProducao ? 'none' : 'lax',
    path: CAMINHO_COOKIE_REFRESH,
    maxAge: duracaoParaMs(env.JWT_REFRESH_TTL)
  });
}

export function limparCookieRefresh(res) {
  res.clearCookie(NOME_COOKIE, {
    httpOnly: true,
    secure: env.ehProducao,
    sameSite: env.ehProducao ? 'none' : 'lax',
    path: CAMINHO_COOKIE_REFRESH
  });
}

export function lerRefreshDaRequisicao(req) {
  return req.cookies?.[NOME_COOKIE] ?? req.body?.refreshToken ?? null;
}

// Monta a resposta de sessão. No transporte 'body' o refresh volta no JSON
// (Safari/ITP bloqueia cookie de terceiro); no 'cookie' ele fica só no cookie.
export function respostaDeSessao(res, { usuario, access, refresh }) {
  definirCookieRefresh(res, refresh);

  const dados = {
    usuario: perfilCompleto(usuario),
    accessToken: access,
    expiraEmSegundos: Math.floor(duracaoParaMs(env.JWT_ACCESS_TTL) / 1000)
  };

  if (env.AUTH_REFRESH_TRANSPORT === 'body') dados.refreshToken = refresh;
  return dados;
}

export function perfilCompleto(usuario) {
  return {
    id: String(usuario._id),
    nome: usuario.nome,
    handle: usuario.handle,
    email: usuario.email,
    emailVerificado: usuario.emailVerificado,
    avatarUrl: usuario.avatarUrl,
    bio: usuario.bio,
    papel: usuario.papel,
    status: usuario.status,
    stats: usuario.stats,
    provedores: (usuario.provedores ?? []).map((p) => p.provider),
    temSenha: Boolean(usuario.senhaHash),
    permissoes: {
      podePublicar: usuario.status === 'ativo' && usuario.emailVerificado,
      podeModerar: ['moderator', 'admin'].includes(usuario.papel)
    },
    criadoEm: usuario.createdAt
  };
}

export function ehObjectIdValido(valor) {
  return mongoose.Types.ObjectId.isValid(valor);
}
