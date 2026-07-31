// Banco de mídia, temas e modelos de HUD da Telinha Turzx 3.5" IPS (480×320).
//
// IMPORTANTE: todo o pacote base é servido localmente a partir de /public/gifs.
// As CDNs usadas antes estão bloqueadas para hotlink (Mixkit devolve 403 e a
// chave pública do Giphy foi banida), então o painel não depende mais delas.
// Regenerar o pacote:  python tools/generate_gif_pack.py

const BASE = import.meta.env.BASE_URL || '/';
const gif = (file) => `${BASE}gifs/${file}.gif`;

export const TURZX_NATIVE_RESOLUTION = '480×320';

// ============================================================
// PACOTE NATIVO DE GIFs — gerados em 480×320, loop perfeito
// ============================================================
const GIF_PACK = [
  { id: 'cyber-city', title: 'Cidade Cyberpunk Neon', category: 'Cyberpunk', hud: 'cyber', accent: '#00ff8c' },
  { id: 'matrix-rain', title: 'Chuva de Código Matrix', category: 'Cyberpunk', hud: 'cyber', accent: '#00ff41' },
  { id: 'synthwave-grid', title: 'Grade Synthwave 80s', category: 'Retro', hud: 'retro', accent: '#ff71ce' },
  { id: 'vhs-glitch', title: 'Glitch VHS Tracking', category: 'Retro', hud: 'retro', accent: '#01cdfe' },
  { id: 'neon-tunnel', title: 'Túnel Neon Infinito', category: 'Abstrato', hud: 'neon', accent: '#a855f7' },
  { id: 'reactor-core', title: 'Núcleo do Reator Sci-Fi', category: 'Tecnologia', hud: 'cyber', accent: '#00f0ff' },
  { id: 'circuit-pulse', title: 'Placa de Circuito Pulsante', category: 'Tecnologia', hud: 'minimal', accent: '#78ffc6' },
  { id: 'hologram-globe', title: 'Globo Holográfico Orbital', category: 'Tecnologia', hud: 'minimal', accent: '#00c8ff' },
  { id: 'aurora-borealis', title: 'Aurora Boreal', category: 'Natureza', hud: 'minimal', accent: '#2dd4bf' },
  { id: 'ocean-waves', title: 'Pôr do Sol no Oceano', category: 'Natureza', hud: 'minimal', accent: '#f97316' },
  { id: 'deep-space', title: 'Nebulosa do Espaço Profundo', category: 'Espaço', hud: 'neon', accent: '#7c3aed' },
  { id: 'lofi-rain', title: 'Chuva Lo-Fi na Janela', category: 'Relaxamento', hud: 'minimal', accent: '#38bdf8' },
  { id: 'fireplace', title: 'Lareira Aconchegante', category: 'Relaxamento', hud: 'retro', accent: '#ff8a3d' }
];

export const PRESET_GIFS_DATABASE = GIF_PACK.map((item) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  url: gif(item.id),
  previewUrl: gif(item.id),
  type: 'gif',
  isGif: true,
  isLocal: true,
  resolution: TURZX_NATIVE_RESOLUTION,
  source: 'Pacote Nativo Turzx',
  hud: item.hud,
  accent: item.accent
}));

export const PRESET_VIDEOS_DATABASE = PRESET_GIFS_DATABASE;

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

// Blocos de telemetria que podem ser ligados/desligados no modelo de HUD
export const HUD_WIDGETS = [
  { id: 'clock', label: 'Relógio e Data', default: true },
  { id: 'network', label: 'Rede (DL/UL)', default: true },
  { id: 'cpu', label: 'Anel de CPU', default: true },
  { id: 'gpu', label: 'Anel de GPU', default: true },
  { id: 'core', label: 'Núcleo Central', default: true },
  { id: 'fps', label: 'Contador de FPS', default: true },
  { id: 'ram', label: 'Barra de RAM', default: true },
  { id: 'fan', label: 'Rotação da Ventoinha', default: true },
  { id: 'bgtag', label: 'Nome do Fundo', default: true }
];

export const DEFAULT_HUD_LAYOUT = HUD_WIDGETS.reduce((acc, w) => {
  acc[w.id] = w.default;
  return acc;
}, {});

// ============================================================
// COMBOS PRONTOS — HUD + GIF pareados, prontos pra subir
// ============================================================
export const READY_HUD_GIF_THEMES = [
  {
    id: 'combo-cyber-city',
    name: 'Cyberpunk HUD 2077',
    hudStyle: 'cyber',
    category: 'Cyberpunk',
    primary: '#00ff8c',
    secondary: '#ff0055',
    gifId: 'cyber-city',
    description: 'HUD sci-fi com telemetria verde neon sobre a cidade cyberpunk sob chuva.'
  },
  {
    id: 'combo-matrix',
    name: 'Matrix Operator Terminal',
    hudStyle: 'cyber',
    category: 'Cyberpunk',
    primary: '#00ff41',
    secondary: '#008f11',
    gifId: 'matrix-rain',
    description: 'Chuva de código verde estilo mainframe com sensores em tempo real.'
  },
  {
    id: 'combo-reactor',
    name: 'Sci-Fi Core Reactor',
    hudStyle: 'cyber',
    category: 'Tecnologia',
    primary: '#00f0ff',
    secondary: '#7000ff',
    gifId: 'reactor-core',
    description: 'Núcleo de reator holográfico girando atrás da telemetria quântica.'
  },
  {
    id: 'combo-neon-tunnel',
    name: 'Neon Pulse Speed',
    hudStyle: 'neon',
    category: 'Abstrato',
    primary: '#7c3aed',
    secondary: '#ec4899',
    gifId: 'neon-tunnel',
    description: 'Anéis roxo e rosa mergulhando num túnel synthwave ultra fluido.'
  },
  {
    id: 'combo-deep-space',
    name: 'Deep Space Observer',
    hudStyle: 'neon',
    category: 'Espaço',
    primary: '#a855f7',
    secondary: '#38bdf8',
    gifId: 'deep-space',
    description: 'Nebulosa e campo de estrelas em deriva sob leitura roxa de alto brilho.'
  },
  {
    id: 'combo-synthwave',
    name: 'Synthwave Arcade 80s',
    hudStyle: 'retro',
    category: 'Retro',
    primary: '#ff71ce',
    secondary: '#01cdfe',
    gifId: 'synthwave-grid',
    description: 'Horizonte vetorizado de fliperama com sol em faixas e grade correndo.'
  },
  {
    id: 'combo-vhs',
    name: 'VHS Tracking Error',
    hudStyle: 'retro',
    category: 'Retro',
    primary: '#01cdfe',
    secondary: '#ff71ce',
    gifId: 'vhs-glitch',
    description: 'Barras de teste com erro de tracking e separação RGB analógica.'
  },
  {
    id: 'combo-lofi',
    name: 'Lo-Fi Cozy Monitor',
    hudStyle: 'minimal',
    category: 'Relaxamento',
    primary: '#38bdf8',
    secondary: '#81a1c1',
    gifId: 'lofi-rain',
    description: 'Desenho limpo para monitoramento silencioso com chuva na janela.'
  },
  {
    id: 'combo-aurora',
    name: 'Aurora Frost Monitor',
    hudStyle: 'minimal',
    category: 'Natureza',
    primary: '#2dd4bf',
    secondary: '#a855f7',
    gifId: 'aurora-borealis',
    description: 'Cortinas de aurora sobre céu estrelado com traço fino e discreto.'
  },
  {
    id: 'combo-ocean',
    name: 'Sunset Ocean Calm',
    hudStyle: 'minimal',
    category: 'Natureza',
    primary: '#f97316',
    secondary: '#eab308',
    gifId: 'ocean-waves',
    description: 'Pôr do sol refletindo nas ondas com telemetria quase invisível.'
  },
  {
    id: 'combo-circuit',
    name: 'Circuit Diagnostics',
    hudStyle: 'minimal',
    category: 'Tecnologia',
    primary: '#78ffc6',
    secondary: '#10b981',
    gifId: 'circuit-pulse',
    description: 'Pulsos percorrendo trilhas de PCB sob leitura técnica sóbria.'
  },
  {
    id: 'combo-hologram',
    name: 'Orbital Hologram Link',
    hudStyle: 'minimal',
    category: 'Tecnologia',
    primary: '#00c8ff',
    secondary: '#0284c7',
    gifId: 'hologram-globe',
    description: 'Globo holográfico com varredura e barra de sincronização orbital.'
  },
  {
    id: 'combo-fireplace',
    name: 'Fireplace Warm Idle',
    hudStyle: 'retro',
    category: 'Relaxamento',
    primary: '#ff8a3d',
    secondary: '#eab308',
    gifId: 'fireplace',
    description: 'Chamas e brasas subindo com HUD âmbar para máquina em repouso.'
  }
].map((combo) => {
  const media = PRESET_GIFS_DATABASE.find((g) => g.id === combo.gifId);
  return {
    ...combo,
    gifTitle: media?.title || combo.name,
    gifUrl: media?.url || '',
    resolution: TURZX_NATIVE_RESOLUTION
  };
});

// ============================================================
// TEMAS DA INTERFACE DO PAINEL
// ============================================================
export const PRESET_THEMES_DATABASE = [
  { id: 'light', name: 'Claro Moderno', category: 'Minimalista', primary: '#2563eb', secondary: '#4f46e5', bg: '#ffffff', surface: '#f8fafc', card: '#ffffff', text: '#0f172a', border: '#e2e8f0', radius: '18px', suggestedVideo: 'ocean-waves' },
  { id: 'dark', name: 'Escuro Elegante', category: 'Elegante', primary: '#3b82f6', secondary: '#60a5fa', bg: '#0f172a', surface: '#111827', card: '#1e293b', text: '#ffffff', border: '#334155', radius: '18px', suggestedVideo: 'deep-space' },
  { id: 'gamer', name: 'Gamer RGB', category: 'Gaming', primary: '#00ff66', secondary: '#ff0055', bg: '#050505', surface: '#0a0a0f', card: '#0f172a', text: '#ffffff', border: '#00ff66', radius: '14px', suggestedVideo: 'cyber-city' },
  { id: 'neon', name: 'Cyber Neon', category: 'Cyberpunk', primary: '#7c3aed', secondary: '#ec4899', bg: '#09090b', surface: '#120e24', card: '#18181b', text: '#ffffff', border: '#9333ea', radius: '20px', suggestedVideo: 'neon-tunnel' },
  { id: 'nature', name: 'Natureza Verde', category: 'Natureza', primary: '#10b981', secondary: '#34d399', bg: '#061a14', surface: '#0b2920', card: '#10382c', text: '#ecfdf5', border: '#059669', radius: '18px', suggestedVideo: 'aurora-borealis' },
  { id: 'corporate', name: 'Corporativo Blue', category: 'Profissional', primary: '#0284c7', secondary: '#38bdf8', bg: '#0f172a', surface: '#1e293b', card: '#334155', text: '#f8fafc', border: '#475569', radius: '12px', suggestedVideo: 'hologram-globe' },
  { id: 'vaporwave', name: 'Vaporwave 80s', category: 'Retro', primary: '#ff71ce', secondary: '#01cdfe', bg: '#12002b', surface: '#1d0042', card: '#29005e', text: '#fffbfe', border: '#ff71ce', radius: '22px', suggestedVideo: 'synthwave-grid' },
  { id: 'sunset', name: 'Pôr do Sol Dourado', category: 'Vibrante', primary: '#f97316', secondary: '#eab308', bg: '#1c0a00', surface: '#2e1202', card: '#421a03', text: '#fff7ed', border: '#ea580c', radius: '18px', suggestedVideo: 'fireplace' },
  { id: 'ocean', name: 'Oceano Profundo', category: 'Relaxamento', primary: '#06b6d4', secondary: '#3b82f6', bg: '#031b2e', surface: '#072a45', card: '#0a385c', text: '#ecfeff', border: '#0891b2', radius: '20px', suggestedVideo: 'ocean-waves' },
  { id: 'dracula', name: 'Dracula Gothic', category: 'Elegante', primary: '#bd93f9', secondary: '#ff79c6', bg: '#282a36', surface: '#343746', card: '#44475a', text: '#f8f8f2', border: '#6272a4', radius: '16px', suggestedVideo: 'deep-space' },
  { id: 'aurora', name: 'Aurora Boreal', category: 'Natureza', primary: '#2dd4bf', secondary: '#a855f7', bg: '#051923', surface: '#002b3d', card: '#003554', text: '#e0f2fe', border: '#00a6fb', radius: '18px', suggestedVideo: 'aurora-borealis' },
  { id: 'nord', name: 'Nordic Frost', category: 'Minimalista', primary: '#88c0d0', secondary: '#81a1c1', bg: '#2e3440', surface: '#3b4252', card: '#434c5e', text: '#eceff4', border: '#4c566a', radius: '14px', suggestedVideo: 'lofi-rain' },
  { id: 'matrix', name: 'Matrix Terminal', category: 'Gaming', primary: '#00ff41', secondary: '#008f11', bg: '#000803', surface: '#02160a', card: '#04220f', text: '#c8ffd8', border: '#00b52e', radius: '10px', suggestedVideo: 'matrix-rain' }
];

export const THEME_CATEGORIES = ['Todos', 'Minimalista', 'Elegante', 'Gaming', 'Cyberpunk', 'Natureza', 'Profissional', 'Retro', 'Vibrante', 'Relaxamento'];

export const CATEGORIES = ['Todos', 'Cyberpunk', 'Tecnologia', 'Natureza', 'Espaço', 'Retro', 'Abstrato', 'Relaxamento', 'Favoritos', 'Meus Vídeos'];

export const DEFAULT_PREFERENCES = {
  theme: 'dark',
  customColors: {
    primary: '#3b82f6',
    secondary: '#60a5fa',
    background: '#0f172a',
    surface: '#111827',
    card: '#1e293b',
    text: '#ffffff',
    border: '#334155',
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
    autoSync: true
  },
  accessibility: { reducedMotion: false, highContrast: false, lowHardwareMode: false },
  favorites: ['cyber-city', 'matrix-rain', 'synthwave-grid', 'deep-space'],
  history: []
};
