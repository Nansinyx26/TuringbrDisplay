import pino from 'pino';
import { env } from './env.js';

// pino-pretty só no desenvolvimento: em produção (Render/Vercel) o stdout em
// JSON é o que a plataforma indexa.
const transport = env.ehDesenvolvimento
  ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
  : undefined;

export const logger = pino({
  level: env.ehTeste ? 'silent' : env.LOG_LEVEL,
  transport,
  base: { servico: 'auravision-api' },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.senha',
      'req.body.senhaAtual',
      'req.body.novaSenha',
      'req.body.credential',
      'req.body.token',
      'res.headers["set-cookie"]'
    ],
    censor: '[oculto]'
  }
});

// O M0 não tem Performance Advisor: a instrumentação de query lenta é nossa.
export const LIMITE_QUERY_LENTA_MS = 200;
