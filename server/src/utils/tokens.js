import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Token cru só existe em memória e no e-mail/cookie do usuário. O banco guarda
// apenas o sha256 — vazamento da base não entrega sessão nem reset a ninguém.
export function gerarTokenCru(bytes = 64) {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

// Comparação em tempo constante: `===` em hash vaza informação por timing.
export function comparaSegura(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

const UNIDADES = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

// Converte '15m' / '30d' em milissegundos. O jsonwebtoken entende a string,
// mas o refresh token precisa de uma Date de expiração no banco.
export function duracaoParaMs(texto) {
  const m = /^(\d+)\s*([smhd])$/.exec(String(texto).trim());
  if (!m) throw new Error(`Duração inválida: ${texto}. Use algo como 15m, 24h, 30d.`);
  return Number(m[1]) * UNIDADES[m[2]];
}

export function daquiA(texto) {
  return new Date(Date.now() + duracaoParaMs(texto));
}
