import { createHash } from 'node:crypto';
import { env } from '../config/env.js';

// IP nunca em claro no banco. O sal fixo mantém o hash comparável entre
// requisições (necessário para rate limit e dedupe de download).
export function ipHash(ip) {
  return createHash('sha256').update(`${ip ?? 'desconhecido'}${env.IP_SALT}`).digest('hex');
}

export function hashUserAgent(userAgent) {
  return createHash('sha256').update(`${userAgent ?? ''}${env.IP_SALT}`).digest('hex').slice(0, 32);
}

// Atrás de proxy (Render/Vercel) o IP real vem do X-Forwarded-For, que o
// Express só respeita com `trust proxy` ligado — feito no app.js.
export function ipDaRequisicao(req) {
  return req.ip || req.socket?.remoteAddress || 'desconhecido';
}
