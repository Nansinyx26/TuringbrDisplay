import { ApiError } from '../utils/apiError.js';

export function notFound(req, _res, next) {
  next(
    new ApiError(404, 'ROTA_NAO_ENCONTRADA', `A rota ${req.method} ${req.originalUrl} não existe.`)
  );
}
