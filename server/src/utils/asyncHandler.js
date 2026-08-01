// Express 4 não captura rejeição de promise em handler async: sem este wrapper,
// um await que falha vira requisição pendurada até o timeout.
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
