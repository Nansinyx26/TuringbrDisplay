import { z } from 'zod';
import {
  TIPOS_ALVO_DENUNCIA,
  MOTIVOS_DENUNCIA,
  STATUS_DENUNCIA,
  STATUS_TEMA,
  STATUS_USUARIO
} from '../constants/dominio.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Identificador inválido.');

export const criarDenunciaSchema = z.object({
  tipoAlvo: z.enum(TIPOS_ALVO_DENUNCIA, {
    errorMap: () => ({ message: 'Tipo de conteúdo inválido para denúncia.' })
  }),
  alvoId: objectId,
  motivo: z.enum(MOTIVOS_DENUNCIA, {
    errorMap: () => ({ message: 'Escolha um motivo da lista.' })
  }),
  detalhe: z.string().trim().max(500, 'O detalhe pode ter no máximo 500 caracteres.').default('')
});

export const moderarTemaSchema = z.object({
  acao: z.enum(['aprovar', 'rejeitar', 'remover', 'restaurar'], {
    errorMap: () => ({ message: 'Ação de moderação desconhecida.' })
  }),
  motivo: z.string().trim().max(300).optional()
}).refine((v) => v.acao === 'aprovar' || v.acao === 'restaurar' || Boolean(v.motivo), {
  message: 'Explique o motivo — ele vai para o autor do tema.',
  path: ['motivo']
});

export const resolverDenunciaSchema = z.object({
  status: z.enum(STATUS_DENUNCIA, {
    errorMap: () => ({ message: 'Status de denúncia inválido.' })
  }),
  resolucao: z.string().trim().max(500).optional()
});

export const statusUsuarioSchema = z.object({
  status: z.enum(STATUS_USUARIO, {
    errorMap: () => ({ message: 'Status de conta inválido.' })
  }),
  motivo: z.string().trim().max(300).optional()
}).refine((v) => v.status === 'ativo' || Boolean(v.motivo), {
  message: 'Explique o motivo da suspensão ou banimento.',
  path: ['motivo']
});

export const filaTemasQuerySchema = z.object({
  status: z.enum(STATUS_TEMA).default('pendente'),
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});

export const filaDenunciasQuerySchema = z.object({
  status: z.enum(STATUS_DENUNCIA).default('aberto'),
  tipoAlvo: z.enum(TIPOS_ALVO_DENUNCIA).optional(),
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(20)
});

export const auditoriaQuerySchema = z.object({
  recurso: z.string().max(40).optional(),
  recursoId: objectId.optional(),
  atorId: objectId.optional(),
  cursor: z.string().max(400).optional(),
  limite: z.coerce.number().int().min(1).max(50).default(30)
});

export const idParamSchema = z.object({ id: objectId });
