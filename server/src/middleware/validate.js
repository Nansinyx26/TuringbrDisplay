import { ZodError } from 'zod';
import { ApiError } from '../utils/apiError.js';

// Valida body/query/params com zod e SUBSTITUI o valor pelo objeto tipado —
// o controller nunca lê entrada crua.
export const validate = (schemas) => (req, _res, next) => {
  try {
    for (const parte of ['body', 'query', 'params']) {
      const schema = schemas[parte];
      if (!schema) continue;
      const resultado = schema.parse(req[parte]);
      // req.query/params são getters em algumas versões: reatribuir com defineProperty.
      Object.defineProperty(req, parte, { value: resultado, writable: true, configurable: true });
    }
    return next();
  } catch (erro) {
    if (erro instanceof ZodError) {
      return next(
        ApiError.invalido(
          'DADOS_INVALIDOS',
          'Alguns campos estão inválidos. Confira e tente de novo.',
          erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message }))
        )
      );
    }
    return next(erro);
  }
};
