import { z } from 'zod';
import { TIPOS_REACAO } from '../constants/dominio.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Identificador inválido.');

export const criarComentarioSchema = z.object({
  corpo: z
    .string({ required_error: 'Escreva alguma coisa.' })
    .trim()
    .min(1, 'Escreva alguma coisa.')
    .max(1000, 'O comentário pode ter no máximo 1000 caracteres.'),
  // null/ausente = comentário raiz. Só 1 nível de resposta é aceito.
  parentId: objectId.nullable().optional()
});

export const editarComentarioSchema = z.object({
  corpo: z.string().trim().min(1, 'Escreva alguma coisa.').max(1000, 'O comentário pode ter no máximo 1000 caracteres.')
});

export const reagirSchema = z.object({
  tipo: z.enum(TIPOS_REACAO, {
    errorMap: () => ({ message: 'Essa reação não existe.' })
  })
});

export const tipoReacaoParamSchema = z.object({
  id: objectId,
  tipo: z.enum(TIPOS_REACAO)
});

export const idParamSchema = z.object({ id: objectId });

export const cursorQuerySchema = z.object({
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});

export const notificacoesQuerySchema = z.object({
  naoLidas: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});
