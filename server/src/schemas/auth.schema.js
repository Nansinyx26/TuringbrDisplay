import { z } from 'zod';
import { HANDLE } from '../constants/dominio.js';

// Mensagens em pt-BR prontas para exibir: o front mostra o que vier em
// `erro.detalhes[].mensagem` sem traduzir nada.

export const email = z
  .string({ required_error: 'Informe seu e-mail.' })
  .trim()
  .toLowerCase()
  .email('E-mail inválido.')
  .max(160, 'E-mail longo demais.');

export const senha = z
  .string({ required_error: 'Informe uma senha.' })
  .min(8, 'A senha precisa de pelo menos 8 caracteres.')
  .max(128, 'A senha é longa demais.')
  .regex(/[a-zA-Z]/, 'A senha precisa de pelo menos uma letra.')
  .regex(/\d/, 'A senha precisa de pelo menos um número.');

export const nome = z
  .string({ required_error: 'Informe seu nome.' })
  .trim()
  .min(2, 'O nome precisa de pelo menos 2 caracteres.')
  .max(60, 'O nome pode ter no máximo 60 caracteres.');

const token = z.string({ required_error: 'Token ausente.' }).min(10, 'Token inválido.').max(512);

export const registerSchema = z.object({
  nome,
  email,
  senha,
  aceiteTermos: z.literal(true, {
    errorMap: () => ({ message: 'É preciso aceitar os termos de uso para criar a conta.' })
  })
});

export const loginSchema = z.object({
  email,
  senha: z.string({ required_error: 'Informe sua senha.' }).min(1, 'Informe sua senha.')
});

export const googleSchema = z.object({
  credential: z.string({ required_error: 'Credencial do Google ausente.' }).min(20).max(4096)
});

export const refreshSchema = z.object({
  // Só usado no transporte 'body'; no modo cookie vem vazio.
  refreshToken: z.string().min(10).max(512).optional()
});

export const verifyEmailSchema = z.object({ token });
export const resendVerificationSchema = z.object({ email });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token, senha });

export const setPasswordSchema = z.object({
  senha,
  // Quem já tem senha precisa provar que sabe a atual.
  senhaAtual: z.string().min(1).max(128).optional()
});

export const atualizarPerfilSchema = z
  .object({
    nome: nome.optional(),
    handle: z
      .string()
      .trim()
      .toLowerCase()
      .regex(HANDLE, 'O @ deve ter de 3 a 20 caracteres: letras minúsculas, números e _.')
      .optional(),
    bio: z.string().trim().max(200, 'A bio pode ter no máximo 200 caracteres.').optional(),
    avatarUrl: z.string().url('URL de avatar inválida.').max(500).nullable().optional()
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Envie pelo menos um campo para alterar.' });

export const preferenciasSchema = z.object({
  // O formato do painel evolui; quem reconcilia é o front
  // (ThemeStorage.mergeWithDefaults). Schema rígido aqui só geraria 422 em
  // cima de dado que o cliente sabe tratar.
  preferencias: z
    .object({})
    .passthrough()
    .refine((v) => JSON.stringify(v).length <= 200_000, {
      message: 'A configuração é grande demais (máximo ~200 KB).'
    })
});

export const excluirContaSchema = z.object({
  senha: z.string().max(128).optional(),
  credential: z.string().max(4096).optional(),
  // O que fazer com os temas publicados.
  temas: z.enum(['remover', 'manter_anonimo']).default('remover'),
  confirmacao: z.literal('EXCLUIR', {
    errorMap: () => ({ message: 'Digite EXCLUIR para confirmar a remoção da conta.' })
  })
});

export const handleParamSchema = z.object({
  handle: z.string().trim().toLowerCase().regex(HANDLE, 'Perfil inválido.')
});
