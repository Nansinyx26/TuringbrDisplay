import mongoose from 'mongoose';
import { opcoesPadrao } from './_base.js';
import {
  CATEGORIAS_TEMA,
  ESTILOS_HUD,
  IDS_WIDGETS_SET,
  IDS_CENAS_NATIVAS,
  FORMATOS_NATIVOS,
  ORIGENS_FUNDO,
  AJUSTES_FUNDO,
  LICENCAS,
  STATUS_TEMA,
  VISIBILIDADES,
  TIPOS_REACAO,
  RESOLUCAO_TURZX,
  SCHEMA_VERSION_MANIFEST,
  HEX,
  LARGURA_TURZX,
  ALTURA_TURZX
} from '../constants/dominio.js';

// ---------------------------------------------------------------------------
// manifest — o que reconstrói o visual do autor no painel de quem baixa
// ---------------------------------------------------------------------------
// Espelha o DEFAULT_PREFERENCES do front. Duas diferenças em relação ao rascunho
// da spec, ambas porque o painel evoluiu:
//   • `layout` é mapa de TODOS os 50 widgets da biblioteca, não 9 booleanos
//     fixos — o painel deixa ligar qualquer bloco;
//   • `posicoes` existe porque os widgets são arrastáveis em pixels reais da
//     tela 480×320. Sem isso o tema baixado não fica idêntico ao do autor.
// `favorites` e `history` do DEFAULT_PREFERENCES ficam de fora de propósito:
// são dado pessoal, vão em users.preferencias.

const coresSchema = new mongoose.Schema(
  {
    primary: { type: String, required: true, match: HEX },
    secondary: { type: String, required: true, match: HEX },
    background: { type: String, required: true, match: HEX },
    surface: { type: String, required: true, match: HEX },
    card: { type: String, required: true, match: HEX },
    text: { type: String, required: true, match: HEX },
    border: { type: String, required: true, match: HEX },
    // radius é CSS ('18px'), não hex.
    radius: { type: String, default: '18px', maxlength: 12 }
  },
  { _id: false }
);

const posicaoSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true, min: 0, max: LARGURA_TURZX },
    y: { type: Number, required: true, min: 0, max: ALTURA_TURZX }
  },
  { _id: false }
);

// Arte escolhida na aba Arts & HUDs (estilo + paleta como um pacote).
const artSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 60 },
    name: { type: String, default: '', maxlength: 80 },
    style: { type: String, enum: ESTILOS_HUD, required: true },
    primary: { type: String, match: HEX, default: null },
    secondary: { type: String, match: HEX, default: null }
  },
  { _id: false }
);

const soWidgetsConhecidos = {
  validator: (mapa) => !mapa || [...mapa.keys()].every((id) => IDS_WIDGETS_SET.has(id)),
  message: 'O layout contém widget que não existe na biblioteca do painel.'
};

const hudSchema = new mongoose.Schema(
  {
    style: { type: String, enum: ESTILOS_HUD, required: true },
    layout: { type: Map, of: Boolean, default: undefined, validate: soWidgetsConhecidos },
    posicoes: { type: Map, of: posicaoSchema, default: undefined, validate: soWidgetsConhecidos },
    art: { type: artSchema, default: null },
    autoSync: { type: Boolean, default: true }
  },
  { _id: false }
);

// Só os ajustes de reprodução. QUAL mídia é o fundo fica em `fundo`.
const videoSchema = new mongoose.Schema(
  {
    opacity: { type: Number, default: 0.85, min: 0, max: 1 },
    blur: { type: Number, default: 0, min: 0, max: 40 },
    brightness: { type: Number, default: 1, min: 0, max: 3 },
    saturation: { type: Number, default: 1, min: 0, max: 3 },
    speed: { type: Number, default: 1, min: 0.1, max: 4 },
    paused: { type: Boolean, default: false },
    loop: { type: Boolean, default: true },
    muted: { type: Boolean, default: true },
    fit: { type: String, enum: AJUSTES_FUNDO, default: 'cover' }
  },
  { _id: false }
);

const manifestSchema = new mongoose.Schema(
  {
    schemaVersion: { type: Number, default: SCHEMA_VERSION_MANIFEST, min: 1 },
    // id do preset de paleta do painel ('dark', 'gamer'…) ou 'custom'.
    theme: { type: String, default: 'custom', maxlength: 40 },
    customColors: { type: coresSchema, required: true },
    hud: { type: hudSchema, required: true },
    video: { type: videoSchema, default: () => ({}) }
  },
  { _id: false }
);

// ---------------------------------------------------------------------------
// fundo — de onde vem a mídia
// ---------------------------------------------------------------------------
const fundoSchema = new mongoose.Schema(
  {
    origem: { type: String, enum: ORIGENS_FUNDO, required: true },
    // Cena do pacote nativo (as 50 de /public). Chamada de sceneId e não
    // gifNativoId porque cada cena existe em gif, mp4 e jpg.
    sceneId: {
      type: String,
      default: null,
      validate: {
        validator: (v) => v === null || IDS_CENAS_NATIVAS.includes(v),
        message: 'Cena nativa desconhecida.'
      }
    },
    formato: { type: String, enum: [...FORMATOS_NATIVOS, 'webm'], default: 'gif' },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null }
  },
  { _id: false }
);

const themeSchema = new mongoose.Schema(
  {
    autorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: false },
    titulo: { type: String, required: true, trim: true, minlength: 3, maxlength: 60 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    descricao: { type: String, default: '', maxlength: 800, trim: true },
    categoria: { type: String, enum: CATEGORIAS_TEMA, required: true },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (v) => v.length <= 8,
        message: 'Use no máximo 8 tags.'
      }
    },
    manifest: { type: manifestSchema, required: true },
    fundo: { type: fundoSchema, required: true },
    capaAssetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
    resolucao: { type: String, default: RESOLUCAO_TURZX },
    status: { type: String, enum: STATUS_TEMA, default: 'rascunho' },
    motivoRejeicao: { type: String, default: null, maxlength: 300 },
    visibilidade: { type: String, enum: VISIBILIDADES, default: 'publico' },
    licenca: { type: String, enum: LICENCAS, default: 'CC-BY' },
    // Marca os 50 temas do pacote base, para o feed poder destacá-los.
    oficial: { type: Boolean, default: false },
    metrics: {
      downloads: { type: Number, default: 0, min: 0 },
      visualizacoes: { type: Number, default: 0, min: 0 },
      comentarios: { type: Number, default: 0, min: 0 },
      reacoes: { type: Number, default: 0, min: 0 },
      reacoesPorTipo: Object.fromEntries(
        TIPOS_REACAO.map((t) => [t, { type: Number, default: 0, min: 0 }])
      )
    },
    hotScore: { type: Number, default: 0 },
    publicadoEm: { type: Date, default: null },
    deletedAt: { type: Date, default: null }
  },
  { ...opcoesPadrao, minimize: false }
);

// --- índices ---------------------------------------------------------------
// Toda ordenação do feed precisa ser servida por índice composto: o M0 aborta
// sort em memória acima de 32 MB e ignora allowDiskUse.
themeSchema.index({ slug: 1 }, { unique: true });
themeSchema.index({ status: 1, publicadoEm: -1, _id: -1 });
themeSchema.index({ status: 1, hotScore: -1, _id: -1 });
themeSchema.index({ status: 1, 'metrics.downloads': -1, _id: -1 });
themeSchema.index({ status: 1, 'metrics.reacoes': -1, _id: -1 });
themeSchema.index({ autorId: 1, createdAt: -1 });
themeSchema.index({ categoria: 1, status: 1, publicadoEm: -1 });
themeSchema.index({ tags: 1, status: 1 });
themeSchema.index({ 'manifest.hud.style': 1, status: 1, publicadoEm: -1 });
// Um índice de texto por coleção — este é o da busca do feed.
themeSchema.index(
  { titulo: 'text', descricao: 'text', tags: 'text' },
  { weights: { titulo: 5, tags: 3, descricao: 1 }, name: 'busca_texto', default_language: 'portuguese' }
);

themeSchema.methods.estaPublico = function estaPublico() {
  return this.status === 'publicado' && this.visibilidade === 'publico' && !this.deletedAt;
};

export const Theme = mongoose.models.Theme ?? mongoose.model('Theme', themeSchema);
