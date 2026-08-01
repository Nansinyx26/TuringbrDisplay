import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

// Comparação em tempo constante: `===` em segredo vaza informação por timing.
// timingSafeEqual exige buffers do mesmo tamanho, daí a checagem antes.
function segredoConfere(recebido) {
  if (!env.CRON_SECRET || !recebido) return false;

  const a = Buffer.from(recebido, 'utf8');
  const b = Buffer.from(env.CRON_SECRET, 'utf8');
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

// O cron do Vercel manda `Authorization: Bearer <CRON_SECRET>`; um cron externo
// (UptimeRobot, cron-job.org) costuma ser mais fácil com header próprio.
export function requireCronSecret(req, _res, next) {
  const doHeader = req.headers['x-cron-secret'];
  const doBearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;

  if (segredoConfere(doHeader) || segredoConfere(doBearer)) return next();

  return next(ApiError.semPermissao('Esta rota é exclusiva das tarefas agendadas.'));
}
