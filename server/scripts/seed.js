// Popula o banco de desenvolvimento.
//
//   node scripts/seed.js --force          # limpa e recria (usuário demo + 50 temas oficiais)
//   node scripts/seed.js --force --extra=450   # + temas sintéticos para medir o feed (Fase 4)
//
// RECUSA rodar com NODE_ENV=production. O seed apaga coleções inteiras.

import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { conectar, desconectar } from '../src/config/db.js';
import { User, Theme, Tag } from '../src/models/index.js';
import {
  CENAS_NATIVAS,
  ESTILOS_HUD,
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  CATEGORIAS_TEMA,
  RESOLUCAO_TURZX,
  SCHEMA_VERSION_MANIFEST
} from '../src/constants/dominio.js';
import { gerarSlug, normalizarTag } from '../src/utils/slug.js';
import { calcularHotScore } from '../src/utils/hotScore.js';

if (env.ehProducao) {
  console.error('[seed] recusado: NODE_ENV=production. Este script apaga dados.');
  process.exit(1);
}

const forcar = process.argv.includes('--force');
const extra = Number(/--extra=(\d+)/.exec(process.argv.join(' '))?.[1] ?? 0);

if (!forcar) {
  console.error('[seed] passe --force para confirmar que pode limpar o banco de dev.');
  process.exit(1);
}

// Paletas do painel (PRESET_THEMES_DATABASE), usadas para colorir os oficiais.
const PALETAS = [
  { id: 'dark', nome: 'Escuro Elegante', categoria: 'Elegante', primary: '#3b82f6', secondary: '#60a5fa', background: '#0f172a', surface: '#111827', card: '#1e293b', text: '#ffffff', border: '#334155', radius: '18px' },
  { id: 'gamer', nome: 'Gamer RGB', categoria: 'Gaming', primary: '#00ff66', secondary: '#ff0055', background: '#050505', surface: '#0a0a0f', card: '#0f172a', text: '#ffffff', border: '#00ff66', radius: '14px' },
  { id: 'neon', nome: 'Cyber Neon', categoria: 'Cyberpunk', primary: '#7c3aed', secondary: '#ec4899', background: '#09090b', surface: '#120e24', card: '#18181b', text: '#ffffff', border: '#9333ea', radius: '20px' },
  { id: 'nature', nome: 'Natureza Verde', categoria: 'Natureza', primary: '#10b981', secondary: '#34d399', background: '#061a14', surface: '#0b2920', card: '#10382c', text: '#ecfdf5', border: '#059669', radius: '18px' },
  { id: 'vaporwave', nome: 'Vaporwave 80s', categoria: 'Retro', primary: '#ff71ce', secondary: '#01cdfe', background: '#12002b', surface: '#1d0042', card: '#29005e', text: '#fffbfe', border: '#ff71ce', radius: '22px' },
  { id: 'ocean', nome: 'Oceano Profundo', categoria: 'Relaxamento', primary: '#06b6d4', secondary: '#3b82f6', background: '#031b2e', surface: '#072a45', card: '#0a385c', text: '#ecfeff', border: '#0891b2', radius: '20px' },
  { id: 'nord', nome: 'Nordic Frost', categoria: 'Minimalista', primary: '#88c0d0', secondary: '#81a1c1', background: '#2e3440', surface: '#3b4252', card: '#434c5e', text: '#eceff4', border: '#4c566a', radius: '14px' },
  { id: 'matrix', nome: 'Matrix Terminal', categoria: 'Gaming', primary: '#00ff41', secondary: '#008f11', background: '#000803', surface: '#02160a', card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px' }
];

// Cor de destaque da cena manda na paleta: o HUD tem que combinar com o fundo.
function paletaParaCena(cena, indice) {
  const base = PALETAS[indice % PALETAS.length];
  return { ...base, primary: cena.accent, id: base.id };
}

function manifestDaCena(cena, indice) {
  const paleta = paletaParaCena(cena, indice);
  return {
    schemaVersion: SCHEMA_VERSION_MANIFEST,
    theme: paleta.id,
    customColors: {
      primary: paleta.primary,
      secondary: paleta.secondary,
      background: paleta.background,
      surface: paleta.surface,
      card: paleta.card,
      text: paleta.text,
      border: paleta.border,
      radius: paleta.radius
    },
    hud: {
      // A cena já sugere o HUD que combina; 'nature' não é estilo, cai em minimal.
      style: ESTILOS_HUD.includes(cena.hud) ? cena.hud : 'minimal',
      layout: { ...LAYOUT_PADRAO },
      posicoes: { ...POSICOES_PADRAO },
      art: null,
      autoSync: true
    },
    video: {
      opacity: 0.85, blur: 0, brightness: 1, saturation: 1, speed: 1,
      paused: false, loop: true, muted: true, fit: 'cover'
    }
  };
}

await conectar();
console.log(`[seed] banco: ${mongoose.connection.name}`);

const colecoes = [User, Theme, Tag];
for (const M of colecoes) await M.deleteMany({});
console.log('[seed] coleções limpas:', colecoes.map((m) => m.collection.collectionName).join(', '));

// --- usuário demo -----------------------------------------------------------
// Sem senha: o hash entra na Fase 2, quando o argon2 existir. Conta de sistema,
// dona dos temas do pacote base.
const demo = await User.create({
  nome: 'AuraVision Oficial',
  handle: 'auravision',
  email: 'oficial@auravision.app',
  emailVerificado: true,
  papel: 'admin',
  bio: 'Conta oficial — pacote base de 50 cenas nativas 480×320 da Telinha Turzx 3.5".',
  provedores: [{ provider: 'local', providerId: null }]
});
console.log(`[seed] usuário demo: @${demo.handle} (${demo.papel})`);

// --- 50 temas oficiais, um por cena nativa ---------------------------------
const agora = Date.now();
const documentos = CENAS_NATIVAS.map((cena, i) => {
  // Espalha as datas para o feed "recentes" ter ordem real de teste.
  const publicadoEm = new Date(agora - i * 3_600_000);
  const metrics = {
    downloads: (i * 7) % 43,
    visualizacoes: (i * 31) % 400,
    comentarios: i % 5,
    reacoes: (i * 3) % 25,
    reacoesPorTipo: { like: (i * 3) % 25, fire: i % 7, mind: i % 4, star: i % 3, rocket: i % 2 }
  };

  return {
    autorId: demo._id,
    titulo: cena.titulo,
    slug: gerarSlug(cena.titulo),
    descricao: `Cena nativa ${cena.titulo} em ${RESOLUCAO_TURZX}, com HUD ${cena.hud} pareado à paleta da própria cena.`,
    categoria: CATEGORIAS_TEMA.includes(cena.categoria) ? cena.categoria : 'Abstrato',
    tags: [cena.categoria, cena.hud, 'nativo'].map(normalizarTag),
    manifest: manifestDaCena(cena, i),
    fundo: { origem: 'nativo', sceneId: cena.id, formato: 'gif', assetId: null },
    resolucao: RESOLUCAO_TURZX,
    status: 'publicado',
    visibilidade: 'publico',
    licenca: 'CC0',
    oficial: true,
    metrics,
    hotScore: calcularHotScore({ ...metrics, publicadoEm }),
    publicadoEm
  };
});

// --- temas sintéticos para medir o feed da Fase 4 ---------------------------
if (extra > 0) {
  for (let i = 0; i < extra; i += 1) {
    const cena = CENAS_NATIVAS[i % CENAS_NATIVAS.length];
    const publicadoEm = new Date(agora - (CENAS_NATIVAS.length + i) * 600_000);
    const metrics = {
      downloads: (i * 13) % 500,
      visualizacoes: (i * 97) % 5000,
      comentarios: i % 17,
      reacoes: (i * 11) % 300,
      reacoesPorTipo: { like: (i * 11) % 300, fire: i % 23, mind: i % 13, star: i % 9, rocket: i % 5 }
    };
    documentos.push({
      autorId: demo._id,
      titulo: `Volume ${String(i + 1).padStart(4, '0')} · ${cena.titulo}`.slice(0, 60),
      slug: gerarSlug(`volume-${i + 1}-${cena.id}`),
      descricao: 'Tema sintético gerado pelo seed para medir a performance do feed.',
      categoria: CATEGORIAS_TEMA[i % CATEGORIAS_TEMA.length],
      tags: [cena.categoria, 'sintetico'].map(normalizarTag),
      manifest: manifestDaCena(cena, i),
      fundo: { origem: 'nativo', sceneId: cena.id, formato: 'gif', assetId: null },
      resolucao: RESOLUCAO_TURZX,
      status: 'publicado',
      visibilidade: 'publico',
      licenca: 'CC0',
      oficial: false,
      metrics,
      hotScore: calcularHotScore({ ...metrics, publicadoEm }),
      publicadoEm
    });
  }
}

const criados = await Theme.insertMany(documentos, { ordered: false });
console.log(`[seed] temas criados: ${criados.length} (${CENAS_NATIVAS.length} oficiais + ${extra} sintéticos)`);

await User.updateOne({ _id: demo._id }, { $set: { 'stats.temasPublicados': criados.length } });

// --- nuvem de tags ----------------------------------------------------------
const contagem = new Map();
for (const t of documentos) for (const tag of t.tags) contagem.set(tag, (contagem.get(tag) ?? 0) + 1);
await Tag.insertMany([...contagem].map(([nome, qtd]) => ({ nome, contagem: qtd })), { ordered: false });
console.log(`[seed] tags: ${contagem.size}`);

await desconectar();
console.log('[seed] concluído. Rode `npm run indexes` se ainda não criou os índices.');
console.log(
  '[seed] atenção: metrics.reacoes e metrics.comentarios são números fictícios, para dar\n' +
    '       variedade às ordenações do feed. Não há Comment nem Reaction por trás deles, então\n' +
    '       POST /jobs/reconcile vai zerar os dois — é o job funcionando, não um bug.'
);
