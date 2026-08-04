// Banco de mídia, temas e modelos de HUD da Telinha Turzx 3.5" IPS (480×320).
//
// IMPORTANTE: todo o pacote base é servido localmente a partir de /public.
// As CDNs usadas antes estão bloqueadas para hotlink (Mixkit devolve 403 e a
// chave pública do Giphy foi banida), então o painel não depende mais delas.
//
// São 50 cenas, cada uma em três formatos (GIF animado, MP4 e JPG estático):
//   Regerar tudo:      python tools/generate_media_pack.py
//   Regerar o índice:  python tools/emit_media_catalog.py

import { MEDIA_CATALOG, MEDIA_CATEGORIES } from './mediaCatalog';

const BASE = import.meta.env.BASE_URL || '/';
const gif = (file) => `${BASE}gifs/${file}.gif`;
const mp4 = (file) => `${BASE}videos/${file}.mp4`;
const jpg = (file) => `${BASE}images/${file}.jpg`;

export const TURZX_NATIVE_RESOLUTION = '480×320';

// ============================================================
// ORIENTAÇÃO — como a telinha está parafusada no gabinete
// ============================================================
// O painel físico é SEMPRE 480×320; girar não muda o hardware. O que muda é:
//
//   1. a área de desenho (de pé vira 320×480, e é nessa caixa que os widgets
//      são posicionados e arrastados);
//   2. o lado por onde o cabo USB-C sai;
//   3. o quanto o agente precisa girar o framebuffer antes de mandar os pixels
//      — o conteúdo gira ao contrário da telinha, senão sai de cabeça pra baixo.
//
// `id` = graus no sentido horário em relação à posição nativa (deitada, cabo à
// direita). Escolha a que bate com o seu suporte: quem monta a telinha em pé
// usa 90° ou 270°; quem monta deitada mas com o cabo do outro lado usa 180°.
export const TURZX_PANEL = { width: 480, height: 320 };

export const SCREEN_ROTATIONS = [
  {
    id: 0,
    name: 'Deitada · 0°',
    short: '0°',
    posture: 'landscape',
    width: 480,
    height: 320,
    usb: 'right',
    description: 'Posição nativa de fábrica, cabo USB-C saindo pela direita.'
  },
  {
    id: 90,
    name: 'De pé · 90°',
    short: '90°',
    posture: 'portrait',
    width: 320,
    height: 480,
    usb: 'bottom',
    description: 'Em pé, girada no sentido horário — o cabo desce por baixo.'
  },
  {
    id: 180,
    name: 'Deitada · 180°',
    short: '180°',
    posture: 'landscape',
    width: 480,
    height: 320,
    usb: 'left',
    description: 'Deitada de cabeça para baixo, cabo saindo pela esquerda.'
  },
  {
    id: 270,
    name: 'De pé · 270°',
    short: '270°',
    posture: 'portrait',
    width: 320,
    height: 480,
    usb: 'top',
    description: 'Em pé, girada no anti-horário — o cabo sobe por cima.'
  }
];

export const ROTATION_BY_ID = SCREEN_ROTATIONS.reduce((acc, r) => {
  acc[r.id] = r;
  return acc;
}, {});

/** Área de desenho para uma rotação. Valor inválido cai na posição nativa. */
export const screenSizeFor = (rotation) =>
  ROTATION_BY_ID[Number(rotation) || 0] || SCREEN_ROTATIONS[0];

// ============================================================
// PACOTE NATIVO — 50 cenas × 3 formatos, geradas em 480×320
// ============================================================

// A prévia é sempre o JPG: 50 miniaturas animadas na galeria travariam o
// navegador, e o formato real só entra quando o fundo é aplicado.
const mediaItem = (item, kind) => ({
  id: kind === 'gif' ? item.id : `${item.id}-${kind}`,
  sceneId: item.id,
  title: item.title,
  category: item.category,
  url: kind === 'gif' ? gif(item.id) : kind === 'mp4' ? mp4(item.id) : jpg(item.id),
  previewUrl: jpg(item.id),
  type: kind === 'jpg' ? 'image' : kind,
  format: kind,
  isGif: kind === 'gif',
  isImage: kind === 'jpg',
  isLocal: true,
  resolution: TURZX_NATIVE_RESOLUTION,
  source: 'Pacote Nativo Turzx',
  hud: item.hud,
  accent: item.accent
});

export const PRESET_GIFS_DATABASE = MEDIA_CATALOG.map((item) => mediaItem(item, 'gif'));
export const PRESET_MP4_DATABASE = MEDIA_CATALOG.map((item) => mediaItem(item, 'mp4'));
export const PRESET_IMAGES_DATABASE = MEDIA_CATALOG.map((item) => mediaItem(item, 'jpg'));

// A galeria mostra os três formatos juntos (150 fundos).
export const PRESET_VIDEOS_DATABASE = [
  ...PRESET_GIFS_DATABASE,
  ...PRESET_MP4_DATABASE,
  ...PRESET_IMAGES_DATABASE
];

export const MEDIA_FORMATS = [
  { id: 'all', label: 'Todos os formatos' },
  { id: 'gif', label: 'GIF animado' },
  { id: 'mp4', label: 'Vídeo MP4' },
  { id: 'jpg', label: 'Imagem estática' }
];

// ============================================================
// MODELOS DE HUD — o desenho da telemetria sobreposta na telinha
// ============================================================
export const HUD_MODELS = [
  {
    id: 'cyber',
    name: 'Cyber HUD',
    description: 'Anéis de telemetria estilo ROG com leitura verde/ciano e cantos chanfrados.',
    accent: '#00f0ff',
    secondary: '#00ff8c'
  },
  {
    id: 'neon',
    name: 'Neon Pulse',
    description: 'Aros roxo e rosa com bloom forte, ideal para fundos synthwave e espaciais.',
    accent: '#7c3aed',
    secondary: '#ec4899'
  },
  {
    id: 'minimal',
    name: 'Clean Minimal',
    description: 'Traço fino sem brilho, máxima legibilidade sobre fundos claros ou suaves.',
    accent: '#38bdf8',
    secondary: '#81a1c1'
  },
  {
    id: 'retro',
    name: 'Retro Arcade',
    description: 'Tipografia de fliperama com contorno grosso e paleta rosa/ciano dos anos 80.',
    accent: '#ff71ce',
    secondary: '#01cdfe'
  }
];

// ============================================================
// SENSORES — o que o agente do PC alimenta e o widget lê
// ============================================================
// `max` serve para gauge/barra converterem a leitura em porcentagem;
// `sim` é a faixa usada na telemetria simulada da prévia do navegador.
export const SENSOR_FIELDS = [
  { id: 'cpuTemp',     label: 'CPU · Temperatura',      short: 'CPU TEMP',  unit: '°C',   max: 100,   sim: [35, 85] },
  { id: 'cpuUsage',    label: 'CPU · Uso',              short: 'CPU',       unit: '%',    max: 100,   sim: [8, 100] },
  { id: 'cpuClock',    label: 'CPU · Clock',            short: 'CPU CLK',   unit: 'MHz',  max: 6000,  sim: [3200, 5600] },
  { id: 'cpuWatts',    label: 'CPU · Consumo',          short: 'CPU W',     unit: 'W',    max: 250,   sim: [25, 190] },
  { id: 'cpuVolts',    label: 'CPU · Tensão',           short: 'CPU V',     unit: 'V',    max: 2,     sim: [1.05, 1.42] },
  { id: 'gpuTemp',     label: 'GPU · Temperatura',      short: 'GPU TEMP',  unit: '°C',   max: 110,   sim: [38, 88] },
  { id: 'gpuUsage',    label: 'GPU · Uso',              short: 'GPU',       unit: '%',    max: 100,   sim: [10, 100] },
  { id: 'gpuClock',    label: 'GPU · Clock',            short: 'GPU CLK',   unit: 'MHz',  max: 3500,  sim: [1400, 2850] },
  { id: 'gpuWatts',    label: 'GPU · Consumo',          short: 'GPU W',     unit: 'W',    max: 500,   sim: [40, 420] },
  { id: 'gpuVram',     label: 'GPU · VRAM usada',       short: 'VRAM',      unit: '%',    max: 100,   sim: [15, 96] },
  { id: 'ramPercent',  label: 'RAM · Uso',              short: 'RAM',       unit: '%',    max: 100,   sim: [20, 92] },
  { id: 'ramUsed',     label: 'RAM · Usada',            short: 'RAM GB',    unit: 'GB',   max: 64,    sim: [6, 30] },
  { id: 'ramFree',     label: 'RAM · Livre',            short: 'RAM LIVRE', unit: 'GB',   max: 64,    sim: [2, 26] },
  { id: 'diskUsage',   label: 'Disco · Ocupação',       short: 'DISCO',     unit: '%',    max: 100,   sim: [40, 95] },
  { id: 'diskTemp',    label: 'Disco · Temperatura',    short: 'SSD TEMP',  unit: '°C',   max: 90,    sim: [30, 62] },
  { id: 'diskRead',    label: 'Disco · Leitura',        short: 'LEITURA',   unit: 'MB/s', max: 7000,  sim: [0, 3200] },
  { id: 'diskWrite',   label: 'Disco · Escrita',        short: 'ESCRITA',   unit: 'MB/s', max: 7000,  sim: [0, 2600] },
  { id: 'netDl',       label: 'Rede · Download',        short: 'DOWNLOAD',  unit: 'MB/s', max: 500,   sim: [0, 240] },
  { id: 'netUl',       label: 'Rede · Upload',          short: 'UPLOAD',    unit: 'MB/s', max: 100,   sim: [0, 60] },
  { id: 'netTotal',    label: 'Rede · Tráfego total',   short: 'TRÁFEGO',   unit: 'MB/s', max: 600,   sim: [0, 300] },
  { id: 'ping',        label: 'Rede · Ping',            short: 'PING',      unit: 'ms',   max: 200,   sim: [4, 90] },
  { id: 'fanSpeed',    label: 'Cooler · Rotação',       short: 'FAN RPM',   unit: 'RPM',  max: 3000,  sim: [700, 2600] },
  { id: 'fanPercent',  label: 'Cooler · Curva',         short: 'FAN %',     unit: '%',    max: 100,   sim: [20, 100] },
  { id: 'pumpRpm',     label: 'Bomba do water cooler',  short: 'BOMBA',     unit: 'RPM',  max: 4000,  sim: [1800, 3400] },
  { id: 'coolantTemp', label: 'Líquido de arrefecimento', short: 'LÍQUIDO', unit: '°C',   max: 70,    sim: [24, 48] },
  { id: 'psuWatts',    label: 'Fonte · Consumo total',  short: 'FONTE W',   unit: 'W',    max: 1000,  sim: [120, 780] },
  { id: 'psuPercent',  label: 'Fonte · Carga',          short: 'CARGA',     unit: '%',    max: 100,   sim: [15, 88] },
  { id: 'volts12',     label: 'Trilho +12V',            short: '+12V',      unit: 'V',    max: 14,    sim: [11.8, 12.3] },
  { id: 'battery',     label: 'Bateria / Nobreak',      short: 'BATERIA',   unit: '%',    max: 100,   sim: [45, 100] },
  { id: 'ambientTemp', label: 'Temperatura do gabinete', short: 'GABINETE', unit: '°C',   max: 60,    sim: [22, 42] },
  { id: 'uptime',      label: 'Tempo ligado',           short: 'UPTIME',    unit: 'h',    max: 240,   sim: [1, 96] },
  { id: 'processes',   label: 'Processos ativos',       short: 'PROCS',     unit: '',     max: 600,   sim: [180, 420] },
  { id: 'fps',         label: 'Taxa de quadros',        short: 'FPS',       unit: 'FPS',  max: 240,   sim: [45, 240] },
  { id: 'frameTime',   label: 'Frame time',             short: 'FRAME MS',  unit: 'ms',   max: 40,    sim: [3, 22] }
];

export const SENSOR_BY_ID = SENSOR_FIELDS.reduce((acc, s) => {
  acc[s.id] = s;
  return acc;
}, {});

// ============================================================
// BIBLIOTECA DE WIDGETS — 50 blocos prontos para montar o HUD
// ============================================================
// `default: true` = já vem na tela ao abrir o painel. Os demais entram pela
// aba de blocos (ligar o bloco adiciona o widget na telinha).
// `x`/`y` são a posição inicial em pixels reais da tela 480×320.
const WIDGET_DEFS = [
  // --- CPU ---------------------------------------------------------------
  { id: 'cpu',         name: 'Anel de CPU',            category: 'CPU', type: 'gauge', field: 'cpuTemp',    label: 'CPU',       color: '#00ff8c', x: 25,  y: 70,  default: true },
  { id: 'cpu-load',    name: 'Barra de uso da CPU',    category: 'CPU', type: 'bar',   field: 'cpuUsage',   label: 'CPU LOAD',  color: '#00ff8c' },
  { id: 'cpu-clock',   name: 'Clock da CPU',           category: 'CPU', type: 'value', field: 'cpuClock',   label: 'CPU CLK',   color: '#22d3ee' },
  { id: 'cpu-watts',   name: 'Consumo da CPU',         category: 'CPU', type: 'value', field: 'cpuWatts',   label: 'CPU W',     color: '#fbbf24' },
  { id: 'cpu-volts',   name: 'Tensão da CPU',          category: 'CPU', type: 'value', field: 'cpuVolts',   label: 'CPU V',     color: '#a3e635' },
  { id: 'cpu-graph',   name: 'Histórico da CPU',       category: 'CPU', type: 'graph', field: 'cpuUsage',   label: 'CPU',       color: '#00ff8c' },

  // --- GPU ---------------------------------------------------------------
  { id: 'gpu',         name: 'Anel de GPU',            category: 'GPU', type: 'gauge', field: 'gpuUsage',   label: 'GPU',       color: '#ff0055', x: 325, y: 70,  default: true },
  { id: 'core',        name: 'Núcleo central (GPU)',   category: 'GPU', type: 'value', field: 'gpuTemp',    label: 'GPU TEMP',  color: '#00f0ff', x: 175, y: 70,  default: true },
  { id: 'gpu-clock',   name: 'Clock da GPU',           category: 'GPU', type: 'value', field: 'gpuClock',   label: 'GPU CLK',   color: '#38bdf8' },
  { id: 'gpu-watts',   name: 'Consumo da GPU',         category: 'GPU', type: 'value', field: 'gpuWatts',   label: 'GPU W',     color: '#fbbf24' },
  { id: 'gpu-vram',    name: 'Barra de VRAM',          category: 'GPU', type: 'bar',   field: 'gpuVram',    label: 'VRAM',      color: '#ff0055' },
  { id: 'gpu-graph',   name: 'Histórico da GPU',       category: 'GPU', type: 'graph', field: 'gpuTemp',    label: 'GPU',       color: '#ff0055' },

  // --- Memória -----------------------------------------------------------
  { id: 'ram',         name: 'Barra de RAM',           category: 'Memória', type: 'bar',   field: 'ramPercent', label: 'RAM',      color: '#a855f7', x: 20, y: 245, default: true },
  { id: 'ram-used',    name: 'RAM usada (GB)',         category: 'Memória', type: 'value', field: 'ramUsed',    label: 'RAM GB',   color: '#a855f7' },
  { id: 'ram-free',    name: 'RAM livre (GB)',         category: 'Memória', type: 'value', field: 'ramFree',    label: 'RAM LIVRE', color: '#c084fc' },
  { id: 'ram-graph',   name: 'Histórico da RAM',       category: 'Memória', type: 'graph', field: 'ramPercent', label: 'RAM',      color: '#a855f7' },

  // --- Armazenamento -----------------------------------------------------
  { id: 'disk',        name: 'Barra do disco',         category: 'Armazenamento', type: 'bar',   field: 'diskUsage', label: 'DISCO',   color: '#f59e0b' },
  { id: 'disk-gauge',  name: 'Anel do disco',          category: 'Armazenamento', type: 'gauge', field: 'diskUsage', label: 'SSD',     color: '#f59e0b' },
  { id: 'disk-temp',   name: 'Temperatura do SSD',     category: 'Armazenamento', type: 'value', field: 'diskTemp',  label: 'SSD TEMP', color: '#fb923c' },
  { id: 'disk-read',   name: 'Leitura do disco',       category: 'Armazenamento', type: 'value', field: 'diskRead',  label: 'LEITURA', color: '#34d399' },
  { id: 'disk-write',  name: 'Escrita do disco',       category: 'Armazenamento', type: 'value', field: 'diskWrite', label: 'ESCRITA', color: '#f87171' },

  // --- Rede --------------------------------------------------------------
  { id: 'network',     name: 'Download da rede',       category: 'Rede', type: 'value', field: 'netDl',    label: 'DL/UL',    color: '#38bdf8', x: 12, y: 12, default: true },
  { id: 'net-up',      name: 'Upload da rede',         category: 'Rede', type: 'value', field: 'netUl',    label: 'UPLOAD',   color: '#818cf8' },
  { id: 'net-total',   name: 'Tráfego total',          category: 'Rede', type: 'value', field: 'netTotal', label: 'TRÁFEGO',  color: '#38bdf8' },
  { id: 'net-gauge',   name: 'Anel de banda',          category: 'Rede', type: 'gauge', field: 'netDl',    label: 'REDE',     color: '#38bdf8' },
  { id: 'net-graph',   name: 'Histórico de rede',      category: 'Rede', type: 'graph', field: 'netDl',    label: 'REDE',     color: '#38bdf8' },
  { id: 'ping',        name: 'Ping',                   category: 'Rede', type: 'value', field: 'ping',     label: 'PING',     color: '#facc15' },

  // --- Refrigeração ------------------------------------------------------
  { id: 'fan',         name: 'Rotação da ventoinha',   category: 'Refrigeração', type: 'value', field: 'fanSpeed',    label: 'FAN RPM', color: '#94a3b8', x: 260, y: 248, default: true },
  { id: 'fan-gauge',   name: 'Anel da ventoinha',      category: 'Refrigeração', type: 'gauge', field: 'fanPercent',  label: 'FAN',     color: '#94a3b8' },
  { id: 'fan-bar',     name: 'Curva do cooler',        category: 'Refrigeração', type: 'bar',   field: 'fanPercent',  label: 'CURVA',   color: '#cbd5e1' },
  { id: 'pump',        name: 'Bomba do water cooler',  category: 'Refrigeração', type: 'value', field: 'pumpRpm',     label: 'BOMBA',   color: '#22d3ee' },
  { id: 'coolant',     name: 'Temperatura do líquido', category: 'Refrigeração', type: 'value', field: 'coolantTemp', label: 'LÍQUIDO', color: '#67e8f9' },

  // --- Energia -----------------------------------------------------------
  { id: 'psu',         name: 'Consumo da fonte',       category: 'Energia', type: 'value', field: 'psuWatts',   label: 'FONTE W', color: '#fbbf24' },
  { id: 'psu-bar',     name: 'Carga da fonte',         category: 'Energia', type: 'bar',   field: 'psuPercent', label: 'CARGA',   color: '#fbbf24' },
  { id: 'battery',     name: 'Bateria / nobreak',      category: 'Energia', type: 'bar',   field: 'battery',    label: 'BATERIA', color: '#4ade80' },
  { id: 'volts12',     name: 'Trilho +12V',            category: 'Energia', type: 'value', field: 'volts12',    label: '+12V',    color: '#fde047' },

  // --- Sistema -----------------------------------------------------------
  { id: 'clock',       name: 'Relógio e data',         category: 'Sistema', type: 'clock', field: '',            label: 'HORA',     color: '#00f0ff', x: 270, y: 12, default: true },
  { id: 'clock-alt',   name: 'Relógio secundário',     category: 'Sistema', type: 'clock', field: '',            label: 'UTC',      color: '#94a3b8' },
  { id: 'uptime',      name: 'Tempo ligado',           category: 'Sistema', type: 'value', field: 'uptime',      label: 'UPTIME',   color: '#a3e635' },
  { id: 'procs',       name: 'Processos ativos',       category: 'Sistema', type: 'value', field: 'processes',   label: 'PROCS',    color: '#cbd5e1' },
  { id: 'case-temp',   name: 'Temperatura do gabinete', category: 'Sistema', type: 'value', field: 'ambientTemp', label: 'GABINETE', color: '#fb923c' },
  { id: 'sys-gauge',   name: 'Anel de saúde do sistema', category: 'Sistema', type: 'gauge', field: 'ambientTemp', label: 'SISTEMA', color: '#22d3ee' },
  { id: 'bgtag',       name: 'Nome do fundo',          category: 'Sistema', type: 'text',  field: '',            label: 'FUNDO',    color: '#94a3b8', x: 175, y: 285, default: true },

  // --- Jogos -------------------------------------------------------------
  { id: 'fps',         name: 'Contador de FPS',        category: 'Jogos', type: 'value', field: 'fps',       label: 'FPS',      color: '#fbbf24', x: 195, y: 175, default: true },
  { id: 'fps-gauge',   name: 'Anel de FPS',            category: 'Jogos', type: 'gauge', field: 'fps',       label: 'FPS',      color: '#fbbf24' },
  { id: 'fps-bar',     name: 'Barra de FPS',           category: 'Jogos', type: 'bar',   field: 'fps',       label: 'FPS',      color: '#facc15' },
  { id: 'fps-graph',   name: 'Histórico de FPS',       category: 'Jogos', type: 'graph', field: 'fps',       label: 'FPS',      color: '#fbbf24' },
  { id: 'frametime',   name: 'Frame time',             category: 'Jogos', type: 'value', field: 'frameTime', label: 'FRAME MS', color: '#f472b6' },

  // --- Decorativo --------------------------------------------------------
  { id: 'logo-tag',    name: 'Etiqueta TURZX',         category: 'Decorativo', type: 'text',  field: '',         label: 'TURZX',  color: '#00f0ff', text: 'TURZX 3.5"' },
  { id: 'accent-bar',  name: 'Barra de destaque',      category: 'Decorativo', type: 'bar',   field: 'cpuUsage', label: 'SYSTEM', color: '#7c3aed' }
];

// Posição inicial dos blocos que não vêm ligados: grade de 4 colunas para não
// empilharem todos no mesmo ponto ao serem adicionados.
export const WIDGET_LIBRARY = WIDGET_DEFS.map((w, index) => ({
  ...w,
  default: Boolean(w.default),
  x: w.x ?? 14 + (index % 4) * 116,
  y: w.y ?? 20 + (Math.floor(index / 4) % 5) * 58
}));

export const WIDGET_CATEGORIES = WIDGET_LIBRARY.reduce(
  (acc, w) => (acc.includes(w.category) ? acc : [...acc, w.category]),
  ['Todos']
);

// Compatibilidade: a lista de blocos ligáveis do HUD é a própria biblioteca.
export const HUD_WIDGETS = WIDGET_LIBRARY.map((w) => ({
  id: w.id,
  label: w.name,
  category: w.category,
  default: w.default
}));

export const DEFAULT_HUD_LAYOUT = HUD_WIDGETS.reduce((acc, w) => {
  acc[w.id] = w.default;
  return acc;
}, {});

// ============================================================
// COMBOS PRONTOS — HUD + fundo pareados, prontos pra subir (50)
// ============================================================
// Cada cena do pacote nativo vira um combo montado: o HUD sugerido pela cena,
// a cor de destaque dela e uma cor secundária derivada do modelo de HUD.
const COMBO_SECONDARY = {
  cyber: '#ff0055',
  neon: '#ec4899',
  minimal: '#81a1c1',
  retro: '#01cdfe',
  nature: '#34d399'
};

const COMBO_VIBE = {
  Cyberpunk: 'telemetria neon sobre cenário cyberpunk',
  Tecnologia: 'leitura técnica sobre animação de laboratório',
  Retro: 'tipografia de fliperama sobre fundo oitentista',
  'Espaço': 'sensores discretos sobre céu profundo',
  Abstrato: 'formas em movimento com telemetria flutuante',
  Natureza: 'traço fino sobre cena natural, sem poluir a imagem',
  Relaxamento: 'HUD calmo para a máquina em repouso'
};

export const READY_HUD_GIF_THEMES = MEDIA_CATALOG.map((scene) => {
  const model = HUD_MODELS.find((m) => m.id === scene.hud) || HUD_MODELS[0];
  return {
    id: `combo-${scene.id}`,
    name: `${scene.title} · ${model.name}`,
    hudStyle: model.id,
    category: scene.category,
    primary: scene.accent,
    secondary: COMBO_SECONDARY[scene.hud] || model.secondary,
    gifId: scene.id,
    gifTitle: scene.title,
    gifUrl: gif(scene.id),
    previewUrl: jpg(scene.id),
    resolution: TURZX_NATIVE_RESOLUTION,
    description: `${scene.title} em 480×320 — ${COMBO_VIBE[scene.category] || 'HUD montado sobre o fundo nativo'}.`
  };
});

// ============================================================
// TEMA DA INTERFACE DO SITE
// ============================================================
// O site tem dois temas e só dois: 'black' (padrão) e 'light'. As 60 paletas
// que existiam aqui repintavam a interface inteira e foram removidas — quem
// manda na aparência do site agora é o CSS (src/themes/black.css e light.css).
//
// As categorias abaixo continuam: elas classificam os temas da COMUNIDADE
// (FeedPage, PublishPage), não a cor do site.

export const THEME_CATEGORIES = ['Todos', 'Minimalista', 'Elegante', 'Gaming', 'Cyberpunk', 'Natureza', 'Profissional', 'Retro', 'Vibrante', 'Relaxamento'];

// Filtros da galeria: as categorias vêm do próprio catálogo gerado, então
// nunca ficam desalinhadas com o pacote de mídia.
export const CATEGORIES = ['Todos', ...MEDIA_CATEGORIES, 'Favoritos', 'Meus Vídeos'];

export const DEFAULT_PREFERENCES = {
  // 'black' ou 'light' — ver src/themes/themeManager.js
  theme: 'black',
  // Paleta que acompanha o tema publicado na comunidade (PublishPage) e o
  // pacote exportado. Não pinta mais o site: a interface é só black/claro.
  customColors: {
    primary: '#3b82f6',
    secondary: '#60a5fa',
    background: '#000000',
    surface: '#0a0a0c',
    card: '#121216',
    text: '#ffffff',
    border: '#26262e',
    radius: '18px'
  },
  video: {
    ...PRESET_GIFS_DATABASE[0],
    opacity: 0.85,
    blur: 0,
    brightness: 1,
    saturation: 1,
    speed: 1,
    paused: false,
    loop: true,
    muted: true,
    fit: 'cover'
  },
  hud: {
    style: 'cyber',
    layout: { ...DEFAULT_HUD_LAYOUT },
    autoSync: true,
    // Graus no sentido horário em que a telinha está montada (0/90/180/270).
    rotation: 0,
    // Arte escolhida na aba Arts & HUDs (id, nome e cores). `null` = usa só o
    // modelo de estilo padrão.
    art: null
  },
  // Painel Clássico — os mesmos controles da janela do app original da telinha.
  // A rotação NÃO vive aqui: é a mesma `hud.rotation` do resto do painel, senão
  // as duas abas discordariam sobre como a telinha está montada.
  classico: {
    fundoDeTexto: false,
    // 0 = apagada, 100 = brilho máximo (é o que o agente manda em SET_BRIGHTNESS).
    brilho: 100,
    barraFrente: { estilo: 'corPersonalizada', cor: '#00e5ff' },
    barraFundo: { estilo: 'corPersonalizada', cor: '#000000' },
    // Nome de cada peça, como os slots userDefine1..4 do original.
    nomes: { userDefine1: '', userDefine2: '', userDefine3: '', userDefine4: '' },
    clima: ''
  },
  accessibility: { reducedMotion: false, highContrast: false, lowHardwareMode: false },
  favorites: ['cyber-city', 'matrix-rain', 'synthwave-grid', 'deep-space'],
  history: []
};
