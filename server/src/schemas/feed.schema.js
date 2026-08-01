import { z } from 'zod';
import { CATEGORIAS_TEMA, ESTILOS_HUD, HANDLE } from '../constants/dominio.js';

export const ORDENACOES = ['recentes', 'populares', 'hot', 'downloads'];

export const feedQuerySchema = z.object({
  ordenar: z.enum(ORDENACOES).default('hot'),
  categoria: z.enum(CATEGORIAS_TEMA).optional(),
  // "a,b,c" → ['a','b','c']
  tags: z
    .string()
    .max(200)
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 5)
        : undefined
    ),
  hudStyle: z.enum(ESTILOS_HUD).optional(),
  autor: z.string().trim().toLowerCase().regex(HANDLE, 'Perfil inválido.').optional(),
  // O termo entra no $text já validado — nunca interpolado em regex.
  busca: z.string().trim().min(2, 'Busque por pelo menos 2 caracteres.').max(80).optional(),
  oficial: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});

export const tagsQuerySchema = z.object({
  busca: z.string().trim().max(30).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});
