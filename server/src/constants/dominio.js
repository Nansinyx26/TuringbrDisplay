// Vocabulário fechado do domínio. Models e schemas zod leem daqui — enum
// duplicado em dois lugares vira divergência silenciosa.

export { CENAS_NATIVAS, CENAS_NATIVAS_POR_ID, IDS_CENAS_NATIVAS, FORMATOS_NATIVOS } from './nativeScenes.js';
export {
  WIDGETS_HUD,
  IDS_WIDGETS,
  IDS_WIDGETS_SET,
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  ESTILOS_HUD,
  CATEGORIAS_TEMA
} from './hudWidgets.js';

export const RESOLUCAO_TURZX = '480×320';
export const LARGURA_TURZX = 480;
export const ALTURA_TURZX = 320;

export const SCHEMA_VERSION_MANIFEST = 1;

export const PAPEIS = ['user', 'moderator', 'admin'];
export const STATUS_USUARIO = ['ativo', 'suspenso', 'banido'];
export const PROVEDORES = ['local', 'google'];

export const STATUS_TEMA = ['rascunho', 'pendente', 'publicado', 'rejeitado', 'removido'];
export const VISIBILIDADES = ['publico', 'nao_listado'];
export const LICENCAS = ['CC0', 'CC-BY', 'pessoal'];
export const ORIGENS_FUNDO = ['nativo', 'upload'];
export const AJUSTES_FUNDO = ['cover', 'contain'];

export const TIPOS_REACAO = ['like', 'fire', 'mind', 'star', 'rocket'];

export const TIPOS_ASSET = ['gif', 'mp4', 'webm', 'imagem'];
export const PROVEDORES_STORAGE = ['cloudinary', 's3', 'local'];

export const TIPOS_ALVO_DENUNCIA = ['theme', 'comment', 'user'];
export const MOTIVOS_DENUNCIA = ['spam', 'conteudo_improprio', 'plagio', 'direitos_autorais', 'outro'];
export const STATUS_DENUNCIA = ['aberto', 'analisando', 'resolvido', 'descartado'];

export const TIPOS_NOTIFICACAO = [
  'comentario',
  'resposta',
  'reacao',
  'mencao',
  'tema_aprovado',
  'tema_rejeitado'
];

// TTLs exigidos pelos 512 MB do M0 (seção 11.1 da spec).
export const TTL_DOWNLOADS_DIAS = 90;
export const TTL_NOTIFICACOES_DIAS = 90;
export const TTL_AUDITORIA_DIAS = 180;
const DIA = 24 * 60 * 60;
export const TTL_DOWNLOADS_SEG = TTL_DOWNLOADS_DIAS * DIA;
export const TTL_NOTIFICACOES_SEG = TTL_NOTIFICACOES_DIAS * DIA;
export const TTL_AUDITORIA_SEG = TTL_AUDITORIA_DIAS * DIA;

// Um download por (tema, usuário|ip) a cada 24h conta no contador.
export const JANELA_DOWNLOAD_UNICO_MS = 24 * 60 * 60 * 1000;
// Comentário é livremente editável por 15 min; depois marca "editado".
export const JANELA_EDICAO_COMENTARIO_MS = 15 * 60 * 1000;

export const HEX = /^#[0-9a-fA-F]{6}$/;
export const HANDLE = /^[a-z0-9_]{3,20}$/;
