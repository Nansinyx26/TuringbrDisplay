import { z } from 'zod';
import {
  CATEGORIAS_TEMA,
  ESTILOS_HUD,
  LICENCAS,
  VISIBILIDADES,
  ORIGENS_FUNDO,
  AJUSTES_FUNDO,
  IDS_CENAS_NATIVAS,
  IDS_WIDGETS,
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  HEX
} from '../constants/dominio.js';

const hex = z.string().regex(HEX, 'Use uma cor no formato #rrggbb.');
const idWidget = z.enum(IDS_WIDGETS);

export const coresSchema = z.object({
  primary: hex,
  secondary: hex,
  background: hex,
  surface: hex,
  card: hex,
  text: hex,
  border: hex,
  radius: z.string().max(12).default('18px')
});

export const manifestSchema = z.object({
  schemaVersion: z.number().int().min(1).default(1),
  theme: z.string().max(40).default('custom'),
  customColors: coresSchema,
  hud: z.object({
    style: z.enum(ESTILOS_HUD, { errorMap: () => ({ message: 'Estilo de HUD desconhecido.' }) }),
    // Mapa de todos os 50 widgets da biblioteca, não os 9 do rascunho da spec.
    // O default é o layout do painel, não {}: manifest sem `layout` significa
    // "não mandei", e cair em objeto vazio geraria um tema sem HUD nenhum.
    layout: z.record(idWidget, z.boolean()).default(() => ({ ...LAYOUT_PADRAO })),
    posicoes: z
      .record(idWidget, z.object({ x: z.number().min(0).max(480), y: z.number().min(0).max(320) }))
      .default(() => ({ ...POSICOES_PADRAO })),
    art: z
      .object({
        id: z.string().max(60),
        name: z.string().max(80).optional(),
        style: z.enum(ESTILOS_HUD),
        primary: hex.nullable().optional(),
        secondary: hex.nullable().optional()
      })
      .nullable()
      .default(null),
    autoSync: z.boolean().default(true)
  }),
  video: z
    .object({
      opacity: z.number().min(0).max(1).default(0.85),
      blur: z.number().min(0).max(40).default(0),
      brightness: z.number().min(0).max(3).default(1),
      saturation: z.number().min(0).max(3).default(1),
      speed: z.number().min(0.1).max(4).default(1),
      paused: z.boolean().default(false),
      loop: z.boolean().default(true),
      muted: z.boolean().default(true),
      fit: z.enum(AJUSTES_FUNDO).default('cover')
    })
    .default({})
});

export const fundoSchema = z
  .object({
    origem: z.enum(ORIGENS_FUNDO),
    sceneId: z.enum(IDS_CENAS_NATIVAS).nullable().optional(),
    formato: z.enum(['gif', 'mp4', 'jpg', 'webm']).default('gif'),
    // Chave devolvida pelo storage no upload direto (nunca o arquivo em si).
    assetRef: z.string().max(300).nullable().optional()
  })
  .refine((v) => v.origem !== 'nativo' || Boolean(v.sceneId), {
    message: 'Escolha uma cena nativa ou envie um fundo próprio.',
    path: ['sceneId']
  })
  .refine((v) => v.origem !== 'upload' || Boolean(v.assetRef), {
    message: 'Envie o arquivo do fundo antes de publicar.',
    path: ['assetRef']
  });

const metadados = {
  titulo: z
    .string({ required_error: 'Dê um título ao tema.' })
    .trim()
    .min(3, 'O título precisa de pelo menos 3 caracteres.')
    .max(60, 'O título pode ter no máximo 60 caracteres.'),
  descricao: z.string().trim().max(800, 'A descrição pode ter no máximo 800 caracteres.').default(''),
  categoria: z.enum(CATEGORIAS_TEMA, {
    errorMap: () => ({ message: 'Escolha uma das categorias disponíveis.' })
  }),
  tags: z.array(z.string().max(30)).max(8, 'Use no máximo 8 tags.').default([]),
  licenca: z.enum(LICENCAS).default('CC-BY'),
  visibilidade: z.enum(VISIBILIDADES).default('publico')
};

export const criarTemaSchema = z.object({
  ...metadados,
  manifest: manifestSchema,
  fundo: fundoSchema,
  capaRef: z.string().max(300).nullable().optional(),
  // false cria como rascunho.
  publicar: z.boolean().default(true)
});

// Import do JSON que o próprio painel exporta (ThemeStorage.downloadJSON).
export const importarTemaSchema = z.object({
  titulo: metadados.titulo,
  descricao: metadados.descricao,
  categoria: z.enum(CATEGORIAS_TEMA).optional(),
  tags: metadados.tags,
  licenca: metadados.licenca,
  visibilidade: metadados.visibilidade,
  publicar: z.boolean().default(true),
  // A config inteira do painel, sem exigir que a pessoa remonte nada.
  config: z.object({}).passthrough()
});

export const atualizarTemaSchema = z
  .object({
    titulo: metadados.titulo.optional(),
    descricao: metadados.descricao.optional(),
    categoria: z.enum(CATEGORIAS_TEMA).optional(),
    tags: metadados.tags.optional(),
    licenca: z.enum(LICENCAS).optional(),
    visibilidade: z.enum(VISIBILIDADES).optional(),
    manifest: manifestSchema.optional()
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Envie pelo menos um campo para alterar.' });

export const assinarUploadSchema = z.object({
  tipo: z.enum(['gif', 'mp4', 'webm', 'imagem'], {
    errorMap: () => ({ message: 'Formato não suportado. Use GIF, MP4 ou WebM.' })
  }),
  papel: z.enum(['midia', 'capa']).default('midia')
});

export const idOuSlugSchema = z.object({
  idOuSlug: z.string().trim().min(1).max(120)
});

export const idSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Identificador inválido.')
});

export const downloadQuerySchema = z.object({
  formato: z.enum(['avtheme', 'json']).default('avtheme')
});
