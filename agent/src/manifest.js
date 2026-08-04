// Converte o manifesto exportado pelo PAINEL no `theme` que o HudRenderer
// consome.
//
// O painel exporta (TurzxLink.buildManifest):
//   { format, version, device, background:{...}, hud:{ style, art, accent,
//     secondary, widgets:{id:boolean}, customWidgets:[{id,type,field,label,
//     text,color,x,y}] }, telemetry:{ fields:[...] } }
//
// O renderer espera:
//   { accent, muted, overlay, widgets:[{type,x,y,field,label,color,...}] }
//
// Os dois formatos são próximos de propósito, mas não iguais: o renderer não
// conhece `layout`, o painel não conhece `radius`/`width` de cada desenho. É
// aqui que essa diferença se resolve — e é aqui que o tamanho de cada widget é
// escolhido, porque a tela tem 480×320 px reais e o site desenha em CSS.

import { SENSOR_MAP } from './sensorMap.js';

const PADRAO_POR_TIPO = {
  gauge: { radius: 34, thickness: 7, size: 15, labelSize: 9 },
  bar: { width: 130, height: 8, size: 12, labelSize: 10 },
  value: { size: 22, labelSize: 11 },
  graph: { width: 130, height: 42, points: 40 },
  clock: { size: 26, labelSize: 10 },
  text: { size: 16 }
};

// O painel tem 'text' para etiqueta fixa; o renderer chama isso de 'text'
// também, mas trata 'date' à parte. Tipos desconhecidos viram 'value'.
const TIPOS_DO_RENDERER = new Set(['text', 'value', 'bar', 'gauge', 'graph', 'clock', 'date']);

function tipoValido(tipo) {
  return TIPOS_DO_RENDERER.has(tipo) ? tipo : 'value';
}

export const ROTACOES_VALIDAS = [0, 90, 180, 270];

/** Qualquer coisa que não seja 0/90/180/270 vira 0 — telinha deitada, o padrão. */
export function normalizarRotacao(valor) {
  const graus = Number(valor);
  return ROTACOES_VALIDAS.includes(graus) ? graus : 0;
}

/**
 * Área de desenho para uma rotação, dado o painel físico. De pé (90/270) os
 * lados trocam: os widgets foram posicionados em 320×480, não em 480×320.
 */
export function areaDeDesenho(rotacao, largura = 480, altura = 320) {
  const graus = normalizarRotacao(rotacao);
  return graus === 90 || graus === 270
    ? { rotacao: graus, largura: altura, altura: largura }
    : { rotacao: graus, largura, altura };
}

/**
 * @param {object} manifest manifesto do painel (ou já no formato do renderer)
 * @param {object} opcoes   { largura, altura } do PAINEL FÍSICO e `rotacao`
 *                          opcional para sobrepor a do manifesto (flag da CLI)
 * @returns {{ theme: object, background: object }} — `theme.rotacao`,
 *          `theme.largura` e `theme.altura` descrevem a área de desenho.
 */
export function manifestoParaTema(manifest, { largura = 480, altura = 320, rotacao } = {}) {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('Manifesto vazio ou inválido.');
  }

  // Tema já no formato do renderer (arquivo escrito à mão): passa direto.
  if (Array.isArray(manifest.widgets)) {
    return { theme: manifest, background: manifest.background || null };
  }

  const tela = areaDeDesenho(
    rotacao ?? manifest.device?.rotation,
    largura,
    altura
  );

  const hud = manifest.hud || {};
  const layout = hud.widgets || {};
  const accent = hud.accent || '#00f0ff';
  const secondary = hud.secondary || '#94a3b8';

  const brutos = Array.isArray(hud.customWidgets) ? hud.customWidgets : [];

  const widgets = brutos
    // `customWidgets` já vem filtrado pelo painel, mas um manifesto editado à
    // mão pode trazer bloco desligado — o layout continua sendo a palavra final.
    .filter((w) => (Object.keys(layout).length === 0 ? true : layout[w.id] !== false))
    .map((w) => {
      const tipo = tipoValido(w.type);
      const meta = SENSOR_MAP[w.field] || {};
      return {
        id: w.id,
        type: tipo,
        field: w.field || undefined,
        // Nome escolhido no inspetor do painel manda; senão, o do sensor.
        label: w.label || meta.label || '',
        unit: meta.unit ?? '',
        max: meta.max ?? 100,
        text: w.text || undefined,
        color: w.color || accent,
        x: Math.max(0, Math.round(w.x ?? 0)),
        y: Math.max(0, Math.round(w.y ?? 0)),
        // Valores com casa decimal (tensão, GB, MB/s) precisam de 1 dígito.
        digits: ['V', 'GB', 'MB/s', 'h', 'ms'].includes(meta.unit) ? 1 : 0,
        ...PADRAO_POR_TIPO[tipo]
      };
    })
    // Widget fora da tela não é erro do usuário: o site permite arrastar até a
    // borda. Empurramos para dentro em vez de descartar. Com a telinha de pé a
    // caixa é 320×480, então é contra ela que o limite é medido.
    .map((w) => ({
      ...w,
      x: Math.min(w.x, tela.largura - 20),
      y: Math.min(w.y, tela.altura - 14)
    }));

  const fundo = manifest.background || {};

  return {
    theme: {
      nome: hud.name || hud.style || 'HUD',
      style: hud.style || 'cyber',
      art: hud.art || null,
      // Como a telinha está montada e, por consequência, em que caixa este HUD
      // foi desenhado. O agente gira o framebuffer com base nisso.
      rotacao: tela.rotacao,
      largura: tela.largura,
      altura: tela.altura,
      // Brilho salvo no Painel Clássico (0–100). `undefined` quando o manifesto
      // vem de uma versão anterior — aí vale o padrão da CLI.
      brilho: typeof manifest.device?.brightness === 'number' ? manifest.device.brightness : undefined,
      accent,
      muted: secondary,
      // O painel escurece o fundo por trás do HUD; a telinha precisa do mesmo
      // véu, senão o texto some sobre cena clara.
      overlay: fundo.opacity != null ? Math.min(0.6, 1 - fundo.opacity + 0.25) : 0.35,
      widgets
    },
    background: {
      id: fundo.id || null,
      arquivo: fundo.file || null,
      url: fundo.url || null,
      tipo: fundo.type || 'gif',
      fit: fundo.fit || 'cover'
    }
  };
}

// O manifesto NÃO é confiável: ele chega de um tema baixado da comunidade, ou
// seja, escrito por outra pessoa. Um `id` como `../../../../algo` sairia da
// pasta public/ ao ser interpolado no caminho. Os ids do pacote nativo são
// sempre minúsculas-com-hífen (ver src/services/mediaCatalog.js), então exigir
// esse formato não recusa nenhum tema legítimo.
const ID_DE_CENA = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Resolve o arquivo de fundo dentro do pacote nativo (public/). */
export function caminhoDoFundo(background, raizPublic) {
  if (!background?.id) return null;
  if (!ID_DE_CENA.test(String(background.id))) return null;

  const porTipo = { gif: ['gifs', 'gif'], mp4: ['videos', 'mp4'], image: ['images', 'jpg'] };
  const [pasta, ext] = porTipo[background.tipo] || porTipo.gif;
  return `${raizPublic}/${pasta}/${background.id}.${ext}`;
}
