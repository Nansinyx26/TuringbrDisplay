// Catálogo de 50 artes de HUD da aba "Arts & HUDs".
//
// Cada arte é um pacote fechado: paleta (accent/secondary), estilo base do HUD
// (cyber/neon/minimal/retro — o que define forma e tipografia no CSS), o
// desenho da prévia e o fundo nativo pareado.
//
// `gif` precisa ser um id existente em src/services/mediaCatalog.js — o smoke
// test (tools/smoke.mjs) quebra se algum apontar para cena inexistente.

// Desenhos de prévia disponíveis (MiniHudPreview em HudShowcasePage.jsx):
//   gauge    — dois anéis + barras (padrão)
//   terminal — texto de terminal em coluna
//   tactical — mira + barras militares
//   arcade   — números grandes de fliperama
//   panel    — grade de cartões com valores
export const HUD_ART_CATALOG = [
  // ---------------------------------------------------------------- Gaming
  { id: 'cyber-rog', name: 'Cyber ROG', category: 'Gaming', style: 'cyber', preview: 'gauge', accent: '#00ff8c', secondary: '#ff0055', gif: 'cyber-city', description: 'Anéis de telemetria estilo ROG com verde neon e cantos chanfrados.', tags: ['gaming', 'rog', 'neon', 'verde'] },
  { id: 'blood-red', name: 'Blood Red Gaming', category: 'Gaming', style: 'cyber', preview: 'gauge', accent: '#ef4444', secondary: '#dc2626', gif: 'lava-lamp', description: 'Vermelho intenso e preto para setup gaming agressivo.', tags: ['vermelho', 'gaming', 'agressivo'] },
  { id: 'matrix-terminal', name: 'Matrix Terminal', category: 'Gaming', style: 'cyber', preview: 'terminal', accent: '#00ff41', secondary: '#008f11', gif: 'matrix-rain', description: 'Verde mainframe puro, estilo terminal de hacker com dados em cascata.', tags: ['matrix', 'hacker', 'terminal'] },
  { id: 'toxic-lime-hud', name: 'Toxic Lime', category: 'Gaming', style: 'cyber', preview: 'gauge', accent: '#a3e635', secondary: '#facc15', gif: 'hex-grid-pulse', description: 'Verde-limão radioativo com leitura de alto contraste.', tags: ['lima', 'toxico', 'contraste'] },
  { id: 'fps-competitive', name: 'FPS Competitivo', category: 'Gaming', style: 'minimal', preview: 'panel', accent: '#22d3ee', secondary: '#f472b6', gif: 'data-stream-bars', description: 'Números grandes de FPS e frametime, sem enfeite que atrapalhe.', tags: ['fps', 'competitivo', 'limpo'] },
  { id: 'overclock-orange', name: 'Overclock Laranja', category: 'Gaming', style: 'cyber', preview: 'panel', accent: '#f97316', secondary: '#fbbf24', gif: 'plasma-magma', description: 'Painel de bancada de overclock com watts e tensões em destaque.', tags: ['overclock', 'laranja', 'watts'] },

  // ------------------------------------------------------------- Cyberpunk
  { id: 'neon-tokyo', name: 'Neon Tóquio', category: 'Cyberpunk', style: 'neon', preview: 'gauge', accent: '#ff3ca0', secondary: '#00e5ff', gif: 'tokyo-night', description: 'Rosa elétrico e ciano sobre a cidade japonesa à noite.', tags: ['tokyo', 'rosa', 'ciano'] },
  { id: 'data-stream', name: 'Data Stream', category: 'Cyberpunk', style: 'minimal', preview: 'terminal', accent: '#38bdf8', secondary: '#a5f3fc', gif: 'data-rain-blue', description: 'Fluxo de pacotes azul com fonte monoespaçada fina.', tags: ['dados', 'azul', 'mono'] },
  { id: 'binary-amber', name: 'Binário Âmbar', category: 'Cyberpunk', style: 'retro', preview: 'terminal', accent: '#fbbf24', secondary: '#f59e0b', gif: 'binary-flow', description: 'Zeros e uns em âmbar de terminal antigo.', tags: ['binario', 'ambar', 'terminal'] },
  { id: 'ghost-protocol', name: 'Ghost Protocol', category: 'Cyberpunk', style: 'neon', preview: 'tactical', accent: '#c084fc', secondary: '#7c3aed', gif: 'vortex-spiral', description: 'Violeta espectral com retículo de mira e leitura discreta.', tags: ['violeta', 'ghost', 'mira'] },
  { id: 'acid-teal-hud', name: 'Ácido Turquesa', category: 'Cyberpunk', style: 'cyber', preview: 'gauge', accent: '#00ffbe', secondary: '#0ea5e9', gif: 'hex-tunnel', description: 'Turquesa ácido com anéis hexagonais e brilho alto.', tags: ['turquesa', 'hexagono', 'acido'] },

  // ---------------------------------------------------------------- Sci-Fi
  { id: 'space-nebula', name: 'Space Nebula HUD', category: 'Sci-Fi', style: 'neon', preview: 'gauge', accent: '#818cf8', secondary: '#60a5fa', gif: 'deep-space', description: 'Violeta estelar e azul profundo sobre fundo de nebulosa.', tags: ['espaco', 'nebulosa', 'violeta'] },
  { id: 'hologram-teal', name: 'Hologram Teal', category: 'Sci-Fi', style: 'cyber', preview: 'gauge', accent: '#2dd4bf', secondary: '#0d9488', gif: 'hologram-globe', description: 'Projeção holográfica turquesa com linhas de varredura.', tags: ['holograma', 'turquesa', 'scan'] },
  { id: 'reactor-blue', name: 'Reator Azul', category: 'Sci-Fi', style: 'cyber', preview: 'gauge', accent: '#00f0ff', secondary: '#7000ff', gif: 'reactor-core', description: 'Núcleo de reator com anéis concêntricos girando.', tags: ['reator', 'azul', 'aneis'] },
  { id: 'warp-drive', name: 'Warp Drive', category: 'Sci-Fi', style: 'cyber', preview: 'panel', accent: '#e0f2fe', secondary: '#38bdf8', gif: 'warp-speed', description: 'Leitura de ponte de comando durante salto para velocidade luz.', tags: ['warp', 'nave', 'branco'] },
  { id: 'orbital-mesh', name: 'Malha Orbital', category: 'Sci-Fi', style: 'minimal', preview: 'panel', accent: '#22d3ee', secondary: '#67e8f9', gif: 'holo-cube', description: 'Wireframe orbital com cartões de dados translúcidos.', tags: ['wireframe', 'orbital', 'malha'] },
  { id: 'bio-scan', name: 'Bio Scan', category: 'Sci-Fi', style: 'neon', preview: 'panel', accent: '#34d399', secondary: '#a7f3d0', gif: 'dna-helix', description: 'Painel de laboratório com hélice de DNA e leitura verde.', tags: ['bio', 'dna', 'verde'] },
  { id: 'galaxy-drift', name: 'Galaxy Drift', category: 'Sci-Fi', style: 'neon', preview: 'gauge', accent: '#c084fc', secondary: '#f0abfc', gif: 'galaxy-spiral', description: 'Braços de galáxia com anéis roxos de baixa opacidade.', tags: ['galaxia', 'roxo', 'espiral'] },
  { id: 'meteor-watch', name: 'Meteor Watch', category: 'Sci-Fi', style: 'minimal', preview: 'tactical', accent: '#93c5fd', secondary: '#e0f2fe', gif: 'meteor-shower', description: 'Observatório noturno com rastreio de objetos em queda.', tags: ['meteoro', 'azul', 'observatorio'] },

  // -------------------------------------------------------------- Tactical
  { id: 'military-tactical', name: 'Military Tactical', category: 'Tactical', style: 'minimal', preview: 'tactical', accent: '#84cc16', secondary: '#a3e635', gif: 'radar-sweep', description: 'Visão noturna militar com verde oliva e crosshair de mira.', tags: ['militar', 'tactical', 'night-vision'] },
  { id: 'radar-ops', name: 'Radar Ops', category: 'Tactical', style: 'cyber', preview: 'tactical', accent: '#00ff8c', secondary: '#22c55e', gif: 'radar-sweep', description: 'Sala de operações com varredura de radar e alvos marcados.', tags: ['radar', 'ops', 'verde'] },
  { id: 'sonar-deep', name: 'Sonar Profundo', category: 'Tactical', style: 'minimal', preview: 'tactical', accent: '#22d3ee', secondary: '#0ea5e9', gif: 'ocean-night', description: 'Submarino: pings de sonar e leitura fria em azul.', tags: ['sonar', 'submarino', 'azul'] },
  { id: 'thermal-cam', name: 'Câmera Térmica', category: 'Tactical', style: 'cyber', preview: 'tactical', accent: '#fb923c', secondary: '#ef4444', gif: 'ember-glow', description: 'Paleta térmica quente para leitura de temperaturas.', tags: ['termico', 'laranja', 'calor'] },
  { id: 'ekg-monitor', name: 'Monitor EKG', category: 'Tactical', style: 'cyber', preview: 'terminal', accent: '#22c55e', secondary: '#4ade80', gif: 'heartbeat-ekg', description: 'Traço de eletrocardiograma para "saúde" da máquina.', tags: ['ekg', 'monitor', 'verde'] },

  // --------------------------------------------------------------- Minimal
  { id: 'clean-minimal', name: 'Clean Minimal', category: 'Minimal', style: 'minimal', preview: 'gauge', accent: '#38bdf8', secondary: '#7dd3fc', gif: 'circuit-pulse', description: 'Traço fino sem brilho, máxima legibilidade sobre qualquer fundo.', tags: ['minimal', 'clean', 'azul'] },
  { id: 'ice-cold', name: 'Ice Cold System', category: 'Minimal', style: 'minimal', preview: 'panel', accent: '#bae6fd', secondary: '#38bdf8', gif: 'snowfall', description: 'Azul gelo cristalino com bordas finas e frosted glass.', tags: ['gelo', 'azul', 'cristal'] },
  { id: 'mono-slate', name: 'Mono Slate', category: 'Minimal', style: 'minimal', preview: 'panel', accent: '#cbd5e1', secondary: '#94a3b8', gif: 'liquid-metal', description: 'Escala de cinza absoluta: nenhuma cor compete com o fundo.', tags: ['cinza', 'mono', 'sobrio'] },
  { id: 'blueprint-hud', name: 'Blueprint', category: 'Minimal', style: 'minimal', preview: 'panel', accent: '#60a5fa', secondary: '#bfdbfe', gif: 'pcb-blue', description: 'Planta técnica: linhas azuis finas sobre fundo escuro.', tags: ['planta', 'tecnico', 'azul'] },
  { id: 'dot-matrix-hud', name: 'Dot Matrix', category: 'Minimal', style: 'minimal', preview: 'terminal', accent: '#22d3ee', secondary: '#67e8f9', gif: 'dot-matrix', description: 'Leitura pontilhada de painel industrial antigo.', tags: ['pontos', 'industrial', 'ciano'] },
  { id: 'breathe-calm', name: 'Respiro Calmo', category: 'Minimal', style: 'minimal', preview: 'panel', accent: '#38bdf8', secondary: '#818cf8', gif: 'breathe-dark', description: 'Quase invisível: só o essencial pulsando devagar.', tags: ['calmo', 'discreto', 'respiro'] },
  { id: 'scope-line', name: 'Linha de Osciloscópio', category: 'Minimal', style: 'minimal', preview: 'terminal', accent: '#00f0ff', secondary: '#22d3ee', gif: 'oscilloscope', description: 'Uma linha de onda e números pequenos, nada mais.', tags: ['onda', 'scope', 'fino'] },

  // ----------------------------------------------------------------- Retro
  { id: 'retro-arcade', name: 'Retro Arcade 80s', category: 'Retro', style: 'retro', preview: 'arcade', accent: '#ff71ce', secondary: '#01cdfe', gif: 'synthwave-grid', description: 'Tipografia fliperama com paleta rosa/ciano dos anos 80.', tags: ['retro', '80s', 'arcade'] },
  { id: 'outrun-hud', name: 'Outrun', category: 'Retro', style: 'retro', preview: 'arcade', accent: '#01cdfe', secondary: '#ff2d6f', gif: 'outrun-mountains', description: 'Corrida noturna: velocímetro estilizado e horizonte vetorial.', tags: ['outrun', 'corrida', 'vetor'] },
  { id: 'vhs-tracking', name: 'VHS Tracking', category: 'Retro', style: 'retro', preview: 'arcade', accent: '#01cdfe', secondary: '#ff71ce', gif: 'vhs-glitch', description: 'Erro de tracking analógico com separação RGB.', tags: ['vhs', 'glitch', 'analogico'] },
  { id: 'crt-amber-hud', name: 'CRT Âmbar', category: 'Retro', style: 'retro', preview: 'terminal', accent: '#ffb000', secondary: '#ff8c00', gif: 'static-noise', description: 'Monitor âmbar de terminal dos anos 70 com chuvisco.', tags: ['crt', 'ambar', 'terminal'] },
  { id: 'pixel-kaleido', name: 'Pixel Caleidoscópio', category: 'Retro', style: 'retro', preview: 'arcade', accent: '#ff71ce', secondary: '#ffd21e', gif: 'arcade-kaleido', description: 'Espelhamento colorido de fliperama com números grandes.', tags: ['pixel', 'caleidoscopio', 'colorido'] },
  { id: 'lava-retro', name: 'Lava Retro', category: 'Retro', style: 'retro', preview: 'arcade', accent: '#ff5a1f', secondary: '#ffd21e', gif: 'lava-lamp', description: 'Bolhas de lava com leitura laranja de cartucho antigo.', tags: ['lava', 'laranja', 'bolhas'] },

  // ------------------------------------------------------------- Synthwave
  { id: 'neon-pulse-violet', name: 'Neon Pulse Violeta', category: 'Synthwave', style: 'neon', preview: 'gauge', accent: '#a855f7', secondary: '#ec4899', gif: 'neon-tunnel', description: 'Aros roxo e rosa com bloom forte, ideal para fundos synthwave.', tags: ['synthwave', 'roxo', 'bloom'] },
  { id: 'vaporwave-sunset', name: 'Vaporwave Sunset', category: 'Synthwave', style: 'retro', preview: 'arcade', accent: '#f472b6', secondary: '#fb923c', gif: 'plasma-flow', description: 'Rosa pastel e laranja pôr do sol com grade dos anos 90.', tags: ['vaporwave', 'rosa', 'laranja'] },
  { id: 'spectrum-wave', name: 'Spectrum Wave', category: 'Synthwave', style: 'neon', preview: 'arcade', accent: '#a855f7', secondary: '#22d3ee', gif: 'spectrum-analyzer', description: 'Barras de espectro de áudio reagindo à telemetria.', tags: ['espectro', 'audio', 'barras'] },
  { id: 'mandala-neon', name: 'Mandala Neon', category: 'Synthwave', style: 'neon', preview: 'gauge', accent: '#a855f7', secondary: '#f0abfc', gif: 'mandala-spin', description: 'Anéis concêntricos girando como uma mandala luminosa.', tags: ['mandala', 'giro', 'neon'] },

  // -------------------------------------------------------------- Aesthetic
  { id: 'sakura-soft-hud', name: 'Sakura Suave', category: 'Aesthetic', style: 'neon', preview: 'panel', accent: '#f9a8d4', secondary: '#fbcfe8', gif: 'sakura-petals', description: 'Rosa pastel delicado com cartões arredondados.', tags: ['sakura', 'rosa', 'suave'] },
  { id: 'aurora-frost', name: 'Aurora Frost', category: 'Aesthetic', style: 'minimal', preview: 'gauge', accent: '#2dd4bf', secondary: '#a855f7', gif: 'aurora-borealis', description: 'Traço fino sobre cortinas de aurora, quase transparente.', tags: ['aurora', 'frio', 'discreto'] },
  { id: 'sunset-warm', name: 'Pôr do Sol Quente', category: 'Aesthetic', style: 'minimal', preview: 'panel', accent: '#f97316', secondary: '#facc15', gif: 'ocean-waves', description: 'Laranja e dourado do fim de tarde sobre o mar.', tags: ['sunset', 'laranja', 'mar'] },
  { id: 'bubble-glass', name: 'Vidro e Bolhas', category: 'Aesthetic', style: 'minimal', preview: 'panel', accent: '#7dd3fc', secondary: '#e0f2fe', gif: 'bubbles-rise', description: 'Cartões de vidro fosco com bolhas subindo atrás.', tags: ['vidro', 'bolhas', 'claro'] },
  { id: 'cloud-soft', name: 'Nuvem Suave', category: 'Aesthetic', style: 'minimal', preview: 'panel', accent: '#cbd5e1', secondary: '#94a3b8', gif: 'cloud-drift', description: 'Cinza-azulado calmo, para deixar na mesa o dia todo.', tags: ['nuvem', 'calmo', 'cinza'] },
  { id: 'firefly-glow', name: 'Vaga-lume', category: 'Aesthetic', style: 'minimal', preview: 'gauge', accent: '#a3e635', secondary: '#bef264', gif: 'firefly-night', description: 'Pontos verdes piscando na mata com leitura mínima.', tags: ['vagalume', 'verde', 'noite'] },

  // ---------------------------------------------------------------- Premium
  { id: 'gold-premium', name: 'Gold Premium', category: 'Premium', style: 'minimal', preview: 'panel', accent: '#fbbf24', secondary: '#f59e0b', gif: 'arc-reactor-gold', description: 'Dourado luxuoso com gradiente âmbar, visual de painel premium.', tags: ['premium', 'dourado', 'luxo'] },
  { id: 'platinum-line', name: 'Platina', category: 'Premium', style: 'minimal', preview: 'panel', accent: '#e2e8f0', secondary: '#cbd5e1', gif: 'liquid-metal', description: 'Metal escovado com tipografia clara e espaçada.', tags: ['platina', 'metal', 'sobrio'] },
  { id: 'emerald-exec', name: 'Esmeralda Executivo', category: 'Premium', style: 'minimal', preview: 'panel', accent: '#10b981', secondary: '#6ee7b7', gif: 'voronoi-cells', description: 'Verde esmeralda com cartões de dados bem espaçados.', tags: ['esmeralda', 'executivo', 'verde'] },
  { id: 'obsidian-cyan', name: 'Obsidiana Ciano', category: 'Premium', style: 'cyber', preview: 'gauge', accent: '#22d3ee', secondary: '#0891b2', gif: 'particle-swarm', description: 'Preto profundo com um único acento ciano bem colocado.', tags: ['obsidiana', 'ciano', 'escuro'] },
  { id: 'fireside-copper', name: 'Cobre da Lareira', category: 'Premium', style: 'retro', preview: 'panel', accent: '#ff8a3d', secondary: '#eab308', gif: 'fireplace', description: 'Cobre quente para a máquina em repouso à noite.', tags: ['cobre', 'lareira', 'quente'] },
  { id: 'lofi-desk', name: 'Lo-Fi de Mesa', category: 'Premium', style: 'minimal', preview: 'panel', accent: '#38bdf8', secondary: '#818cf8', gif: 'lofi-rain', description: 'Painel silencioso de escrivaninha com chuva na janela.', tags: ['lofi', 'mesa', 'chuva'] }
];

export const HUD_ART_CATEGORIES = HUD_ART_CATALOG.reduce(
  (acc, art) => (acc.includes(art.category) ? acc : [...acc, art.category]),
  ['Todos']
);

// Fundo pareado de cada arte — consumido ao aplicar a arte na telinha.
export const ART_GIF_MAP = HUD_ART_CATALOG.reduce((acc, art) => {
  acc[art.id] = art.gif;
  return acc;
}, {});
