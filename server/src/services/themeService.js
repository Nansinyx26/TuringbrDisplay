import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Theme } from '../models/Theme.js';
import { Tag } from '../models/Tag.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { gerarSlug, normalizarTag } from '../utils/slug.js';
import { hotScoreDoTema } from '../utils/hotScore.js';
import { urlsDoAsset, carregarAssets } from './mediaService.js';
import {
  CENAS_NATIVAS_POR_ID,
  IDS_WIDGETS_SET,
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  ESTILOS_HUD,
  CATEGORIAS_TEMA,
  RESOLUCAO_TURZX,
  SCHEMA_VERSION_MANIFEST
} from '../constants/dominio.js';

// ---------------------------------------------------------------------------
// conversão: config do painel → manifest
// ---------------------------------------------------------------------------
// Recebe exatamente o que ThemeStorage.exportConfigAsJSON grava, para que
// publicar não exija refazer nada. `favorites` e `history` ficam de fora: são
// dado pessoal, vão em users.preferencias.

// O painel usa ids compostos para os formatos não-GIF (`deep-space-mp4`).
export function separarCenaEFormato(idDoVideo) {
  const bruto = String(idDoVideo ?? '');
  const m = /^(.*)-(mp4|jpg)$/.exec(bruto);
  if (m && CENAS_NATIVAS_POR_ID[m[1]]) return { sceneId: m[1], formato: m[2] };
  if (CENAS_NATIVAS_POR_ID[bruto]) return { sceneId: bruto, formato: 'gif' };
  return { sceneId: null, formato: null };
}

function apenasWidgetsConhecidos(mapa, padrao) {
  if (!mapa || typeof mapa !== 'object') return { ...padrao };
  const saida = { ...padrao };
  for (const [id, valor] of Object.entries(mapa)) {
    if (IDS_WIDGETS_SET.has(id)) saida[id] = valor;
  }
  return saida;
}

function posicoesValidas(posicoes) {
  const saida = { ...POSICOES_PADRAO };
  if (!posicoes || typeof posicoes !== 'object') return saida;

  for (const [id, pos] of Object.entries(posicoes)) {
    if (!IDS_WIDGETS_SET.has(id)) continue;
    const x = Number(pos?.x);
    const y = Number(pos?.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      // Clamp em vez de rejeitar: widget arrastado meio para fora da tela é
      // situação normal no painel, não erro de quem publica.
      saida[id] = { x: Math.min(Math.max(x, 0), 480), y: Math.min(Math.max(y, 0), 320) };
    }
  }
  return saida;
}

export function manifestDoPainel(config) {
  if (!config || typeof config !== 'object') {
    throw ApiError.invalido('CONFIG_INVALIDA', 'Envie a configuração do painel para publicar.');
  }

  const cores = config.customColors ?? {};
  const hud = config.hud ?? {};
  const video = config.video ?? {};

  const manifest = {
    schemaVersion: SCHEMA_VERSION_MANIFEST,
    theme: typeof config.theme === 'string' ? config.theme.slice(0, 40) : 'custom',
    customColors: {
      primary: cores.primary,
      secondary: cores.secondary,
      background: cores.background,
      surface: cores.surface,
      card: cores.card,
      text: cores.text,
      border: cores.border,
      radius: cores.radius ?? '18px'
    },
    hud: {
      style: ESTILOS_HUD.includes(hud.style) ? hud.style : 'cyber',
      layout: apenasWidgetsConhecidos(hud.layout, LAYOUT_PADRAO),
      posicoes: posicoesValidas(hud.posicoes ?? hud.positions),
      art: hud.art?.id
        ? {
            id: String(hud.art.id).slice(0, 60),
            name: String(hud.art.name ?? '').slice(0, 80),
            style: ESTILOS_HUD.includes(hud.art.style) ? hud.art.style : 'cyber',
            primary: hud.art.primary ?? null,
            secondary: hud.art.secondary ?? null
          }
        : null,
      autoSync: hud.autoSync !== false
    },
    video: {
      opacity: numero(video.opacity, 0.85, 0, 1),
      blur: numero(video.blur, 0, 0, 40),
      brightness: numero(video.brightness, 1, 0, 3),
      saturation: numero(video.saturation, 1, 0, 3),
      speed: numero(video.speed, 1, 0.1, 4),
      paused: video.paused === true,
      loop: video.loop !== false,
      muted: video.muted !== false,
      fit: video.fit === 'contain' ? 'contain' : 'cover'
    }
  };

  const { sceneId, formato } = separarCenaEFormato(video.id);
  const fundo = sceneId
    ? { origem: 'nativo', sceneId, formato, assetId: null }
    : { origem: 'upload', sceneId: null, formato: video.type ?? 'gif', assetId: null };

  return { manifest, fundo, cenaNativa: Boolean(sceneId) };
}

function numero(valor, padrao, minimo, maximo) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(Math.max(n, minimo), maximo);
}

// Categoria sugerida pela cena, quando quem publica não escolheu.
export function categoriaSugerida(sceneId) {
  const cena = CENAS_NATIVAS_POR_ID[sceneId];
  return cena && CATEGORIAS_TEMA.includes(cena.categoria) ? cena.categoria : 'Abstrato';
}

// ---------------------------------------------------------------------------
// ciclo de vida
// ---------------------------------------------------------------------------
// MODERACAO_PREVIA=true → pendente até um moderador aprovar.
export function statusAoPublicar() {
  return env.MODERACAO_PREVIA ? 'pendente' : 'publicado';
}

export async function slugUnico(titulo) {
  for (let tentativa = 0; tentativa < 5; tentativa += 1) {
    const candidato = gerarSlug(titulo);
    if (!(await Theme.exists({ slug: candidato }))) return candidato;
  }
  return gerarSlug(`${titulo}-${Date.now()}`);
}

export function normalizarTags(tags) {
  if (!Array.isArray(tags)) return [];
  const limpas = tags.map(normalizarTag).filter(Boolean);
  return [...new Set(limpas)].slice(0, 8);
}

export async function contabilizarTags(tags, delta = 1) {
  if (!tags?.length) return;
  await Tag.bulkWrite(
    tags.map((nome) => ({
      updateOne: {
        filter: { nome },
        update: { $inc: { contagem: delta }, $setOnInsert: { nome } },
        upsert: true
      }
    })),
    { ordered: false }
  ).catch((erro) => logger.warn({ err: erro }, 'Falha ao contabilizar tags'));
}

// ---------------------------------------------------------------------------
// visualizações em buffer
// ---------------------------------------------------------------------------
// Contar view com um $inc por request estouraria o teto de 100 ops/s do M0.
// O buffer é cache BEST-EFFORT: se a instância morrer, perde-se contagem de
// visualização e nada mais — nenhum dado de verdade depende dele (regra 12.3).
const bufferVisualizacoes = new Map();
const LIMITE_BUFFER = 20;

export function registrarVisualizacao(themeId) {
  const chave = String(themeId);
  bufferVisualizacoes.set(chave, (bufferVisualizacoes.get(chave) ?? 0) + 1);
  return bufferVisualizacoes.size >= LIMITE_BUFFER;
}

export async function flushVisualizacoes() {
  if (bufferVisualizacoes.size === 0) return 0;

  // Copia e limpa antes do await: uma requisição concorrente não pode perder
  // o incremento dela no meio do flush.
  const pendentes = [...bufferVisualizacoes.entries()];
  bufferVisualizacoes.clear();

  await Theme.bulkWrite(
    pendentes.map(([id, quantas]) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(id) },
        update: { $inc: { 'metrics.visualizacoes': quantas } }
      }
    })),
    { ordered: false }
  ).catch((erro) => {
    logger.error({ err: erro }, 'Falha ao gravar visualizações — contagem perdida');
  });

  return pendentes.length;
}

// ---------------------------------------------------------------------------
// projeções de saída
// ---------------------------------------------------------------------------
export function temaParaCard(tema, { assets = new Map(), autor = null, minhaReacao = null, favoritado = false } = {}) {
  const capa = assets.get(String(tema.capaAssetId));
  const fundoAsset = assets.get(String(tema.fundo?.assetId));

  return {
    id: String(tema._id ?? tema.id),
    titulo: tema.titulo,
    slug: tema.slug,
    categoria: tema.categoria,
    tags: tema.tags ?? [],
    resolucao: tema.resolucao ?? RESOLUCAO_TURZX,
    licenca: tema.licenca,
    oficial: Boolean(tema.oficial),
    status: tema.status,
    hudStyle: tema.manifest?.hud?.style ?? null,
    cores: tema.manifest?.customColors ?? null,
    fundo: {
      origem: tema.fundo?.origem,
      sceneId: tema.fundo?.sceneId ?? null,
      formato: tema.fundo?.formato ?? null
    },
    capa: urlsDoAsset(capa) ?? urlsDoAsset(fundoAsset),
    metrics: tema.metrics,
    hotScore: tema.hotScore,
    autor: autor ? { id: String(autor._id ?? autor.id), nome: autor.nome, handle: autor.handle, avatarUrl: autor.avatarUrl } : null,
    minhaReacao,
    favoritado,
    publicadoEm: tema.publicadoEm,
    criadoEm: tema.createdAt
  };
}

export async function temaParaDetalhe(tema, extras = {}) {
  const assets = await carregarAssets([tema.capaAssetId, tema.fundo?.assetId]);
  const autor = extras.autor ?? (await User.findById(tema.autorId).lean());

  const manifest = tema.manifest?.toObject ? tema.manifest.toObject() : tema.manifest;

  return {
    ...temaParaCard(tema, { ...extras, assets, autor }),
    descricao: tema.descricao,
    visibilidade: tema.visibilidade,
    motivoRejeicao: tema.motivoRejeicao ?? null,
    // O manifest completo só sai no detalhe — na listagem ele estouraria o
    // orçamento de tráfego de saída do M0.
    manifest: normalizarMapas(manifest),
    midia: urlsDoAsset(assets.get(String(tema.fundo?.assetId))),
    atualizadoEm: tema.updatedAt
  };
}

// Map do Mongoose vira objeto puro no JSON; documentos .lean() já vêm assim.
function normalizarMapas(manifest) {
  if (!manifest?.hud) return manifest;
  const hud = { ...manifest.hud };
  if (hud.layout instanceof Map) hud.layout = Object.fromEntries(hud.layout);
  if (hud.posicoes instanceof Map) hud.posicoes = Object.fromEntries(hud.posicoes);
  return { ...manifest, hud };
}

export function recalcularHotScore(tema) {
  tema.hotScore = hotScoreDoTema(tema);
  return tema.hotScore;
}

// Só o autor ou a administração mexe no tema.
export function exigirAutoria(tema, usuario) {
  const ehAutor = String(tema.autorId) === String(usuario._id);
  const ehAdmin = ['admin', 'moderator'].includes(usuario.papel);
  if (!ehAutor && !ehAdmin) {
    throw ApiError.semPermissao('Este tema é de outra pessoa.');
  }
  return { ehAutor, ehAdmin };
}
