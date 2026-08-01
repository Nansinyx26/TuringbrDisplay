import cors from 'cors';
import { env } from './env.js';
import { ApiError } from '../utils/apiError.js';

// Requisição sem cabeçalho Origin (curl, health check da plataforma, cron
// externo) não é uma requisição de navegador entre origens — liberar.
function origemPermitida(origem) {
  if (!origem) return true;
  return env.WEB_ORIGINS.includes(origem.replace(/\/+$/, ''));
}

export const corsMiddleware = cors({
  origin(origem, callback) {
    if (origemPermitida(origem)) return callback(null, true);
    // Vira 403 explícito no error handler, em vez de um CORS silencioso.
    return callback(
      new ApiError(403, 'ORIGEM_NAO_PERMITIDA', 'Esta origem não tem permissão para acessar a API.')
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'If-None-Match', 'X-Cron-Secret'],
  exposedHeaders: ['ETag'],
  maxAge: 86400
});
