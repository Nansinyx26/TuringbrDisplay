// ARQUIVO GERADO — não edite à mão.
// Fonte: src/services/ do front  ·  Regerar: node scripts/syncCatalog.mjs

// Os 50 blocos da biblioteca de HUD do painel. O manifest de um tema
// liga/desliga por id e guarda a posição em pixels reais da tela 480×320.

export const WIDGETS_HUD = [
  {
    "id": "cpu",
    "nome": "Anel de CPU",
    "categoria": "CPU",
    "tipo": "gauge",
    "x": 25,
    "y": 70,
    "padrao": true
  },
  {
    "id": "cpu-load",
    "nome": "Barra de uso da CPU",
    "categoria": "CPU",
    "tipo": "bar",
    "x": 130,
    "y": 20,
    "padrao": false
  },
  {
    "id": "cpu-clock",
    "nome": "Clock da CPU",
    "categoria": "CPU",
    "tipo": "value",
    "x": 246,
    "y": 20,
    "padrao": false
  },
  {
    "id": "cpu-watts",
    "nome": "Consumo da CPU",
    "categoria": "CPU",
    "tipo": "value",
    "x": 362,
    "y": 20,
    "padrao": false
  },
  {
    "id": "cpu-volts",
    "nome": "Tensão da CPU",
    "categoria": "CPU",
    "tipo": "value",
    "x": 14,
    "y": 78,
    "padrao": false
  },
  {
    "id": "cpu-graph",
    "nome": "Histórico da CPU",
    "categoria": "CPU",
    "tipo": "graph",
    "x": 130,
    "y": 78,
    "padrao": false
  },
  {
    "id": "gpu",
    "nome": "Anel de GPU",
    "categoria": "GPU",
    "tipo": "gauge",
    "x": 325,
    "y": 70,
    "padrao": true
  },
  {
    "id": "core",
    "nome": "Núcleo central (GPU)",
    "categoria": "GPU",
    "tipo": "value",
    "x": 175,
    "y": 70,
    "padrao": true
  },
  {
    "id": "gpu-clock",
    "nome": "Clock da GPU",
    "categoria": "GPU",
    "tipo": "value",
    "x": 14,
    "y": 136,
    "padrao": false
  },
  {
    "id": "gpu-watts",
    "nome": "Consumo da GPU",
    "categoria": "GPU",
    "tipo": "value",
    "x": 130,
    "y": 136,
    "padrao": false
  },
  {
    "id": "gpu-vram",
    "nome": "Barra de VRAM",
    "categoria": "GPU",
    "tipo": "bar",
    "x": 246,
    "y": 136,
    "padrao": false
  },
  {
    "id": "gpu-graph",
    "nome": "Histórico da GPU",
    "categoria": "GPU",
    "tipo": "graph",
    "x": 362,
    "y": 136,
    "padrao": false
  },
  {
    "id": "ram",
    "nome": "Barra de RAM",
    "categoria": "Memória",
    "tipo": "bar",
    "x": 20,
    "y": 245,
    "padrao": true
  },
  {
    "id": "ram-used",
    "nome": "RAM usada (GB)",
    "categoria": "Memória",
    "tipo": "value",
    "x": 130,
    "y": 194,
    "padrao": false
  },
  {
    "id": "ram-free",
    "nome": "RAM livre (GB)",
    "categoria": "Memória",
    "tipo": "value",
    "x": 246,
    "y": 194,
    "padrao": false
  },
  {
    "id": "ram-graph",
    "nome": "Histórico da RAM",
    "categoria": "Memória",
    "tipo": "graph",
    "x": 362,
    "y": 194,
    "padrao": false
  },
  {
    "id": "disk",
    "nome": "Barra do disco",
    "categoria": "Armazenamento",
    "tipo": "bar",
    "x": 14,
    "y": 252,
    "padrao": false
  },
  {
    "id": "disk-gauge",
    "nome": "Anel do disco",
    "categoria": "Armazenamento",
    "tipo": "gauge",
    "x": 130,
    "y": 252,
    "padrao": false
  },
  {
    "id": "disk-temp",
    "nome": "Temperatura do SSD",
    "categoria": "Armazenamento",
    "tipo": "value",
    "x": 246,
    "y": 252,
    "padrao": false
  },
  {
    "id": "disk-read",
    "nome": "Leitura do disco",
    "categoria": "Armazenamento",
    "tipo": "value",
    "x": 362,
    "y": 252,
    "padrao": false
  },
  {
    "id": "disk-write",
    "nome": "Escrita do disco",
    "categoria": "Armazenamento",
    "tipo": "value",
    "x": 14,
    "y": 20,
    "padrao": false
  },
  {
    "id": "network",
    "nome": "Download da rede",
    "categoria": "Rede",
    "tipo": "value",
    "x": 12,
    "y": 12,
    "padrao": true
  },
  {
    "id": "net-up",
    "nome": "Upload da rede",
    "categoria": "Rede",
    "tipo": "value",
    "x": 246,
    "y": 20,
    "padrao": false
  },
  {
    "id": "net-total",
    "nome": "Tráfego total",
    "categoria": "Rede",
    "tipo": "value",
    "x": 362,
    "y": 20,
    "padrao": false
  },
  {
    "id": "net-gauge",
    "nome": "Anel de banda",
    "categoria": "Rede",
    "tipo": "gauge",
    "x": 14,
    "y": 78,
    "padrao": false
  },
  {
    "id": "net-graph",
    "nome": "Histórico de rede",
    "categoria": "Rede",
    "tipo": "graph",
    "x": 130,
    "y": 78,
    "padrao": false
  },
  {
    "id": "ping",
    "nome": "Ping",
    "categoria": "Rede",
    "tipo": "value",
    "x": 246,
    "y": 78,
    "padrao": false
  },
  {
    "id": "fan",
    "nome": "Rotação da ventoinha",
    "categoria": "Refrigeração",
    "tipo": "value",
    "x": 260,
    "y": 248,
    "padrao": true
  },
  {
    "id": "fan-gauge",
    "nome": "Anel da ventoinha",
    "categoria": "Refrigeração",
    "tipo": "gauge",
    "x": 14,
    "y": 136,
    "padrao": false
  },
  {
    "id": "fan-bar",
    "nome": "Curva do cooler",
    "categoria": "Refrigeração",
    "tipo": "bar",
    "x": 130,
    "y": 136,
    "padrao": false
  },
  {
    "id": "pump",
    "nome": "Bomba do water cooler",
    "categoria": "Refrigeração",
    "tipo": "value",
    "x": 246,
    "y": 136,
    "padrao": false
  },
  {
    "id": "coolant",
    "nome": "Temperatura do líquido",
    "categoria": "Refrigeração",
    "tipo": "value",
    "x": 362,
    "y": 136,
    "padrao": false
  },
  {
    "id": "psu",
    "nome": "Consumo da fonte",
    "categoria": "Energia",
    "tipo": "value",
    "x": 14,
    "y": 194,
    "padrao": false
  },
  {
    "id": "psu-bar",
    "nome": "Carga da fonte",
    "categoria": "Energia",
    "tipo": "bar",
    "x": 130,
    "y": 194,
    "padrao": false
  },
  {
    "id": "battery",
    "nome": "Bateria / nobreak",
    "categoria": "Energia",
    "tipo": "bar",
    "x": 246,
    "y": 194,
    "padrao": false
  },
  {
    "id": "volts12",
    "nome": "Trilho +12V",
    "categoria": "Energia",
    "tipo": "value",
    "x": 362,
    "y": 194,
    "padrao": false
  },
  {
    "id": "clock",
    "nome": "Relógio e data",
    "categoria": "Sistema",
    "tipo": "clock",
    "x": 270,
    "y": 12,
    "padrao": true
  },
  {
    "id": "clock-alt",
    "nome": "Relógio secundário",
    "categoria": "Sistema",
    "tipo": "clock",
    "x": 130,
    "y": 252,
    "padrao": false
  },
  {
    "id": "uptime",
    "nome": "Tempo ligado",
    "categoria": "Sistema",
    "tipo": "value",
    "x": 246,
    "y": 252,
    "padrao": false
  },
  {
    "id": "procs",
    "nome": "Processos ativos",
    "categoria": "Sistema",
    "tipo": "value",
    "x": 362,
    "y": 252,
    "padrao": false
  },
  {
    "id": "case-temp",
    "nome": "Temperatura do gabinete",
    "categoria": "Sistema",
    "tipo": "value",
    "x": 14,
    "y": 20,
    "padrao": false
  },
  {
    "id": "sys-gauge",
    "nome": "Anel de saúde do sistema",
    "categoria": "Sistema",
    "tipo": "gauge",
    "x": 130,
    "y": 20,
    "padrao": false
  },
  {
    "id": "bgtag",
    "nome": "Nome do fundo",
    "categoria": "Sistema",
    "tipo": "text",
    "x": 175,
    "y": 285,
    "padrao": true
  },
  {
    "id": "fps",
    "nome": "Contador de FPS",
    "categoria": "Jogos",
    "tipo": "value",
    "x": 195,
    "y": 175,
    "padrao": true
  },
  {
    "id": "fps-gauge",
    "nome": "Anel de FPS",
    "categoria": "Jogos",
    "tipo": "gauge",
    "x": 14,
    "y": 78,
    "padrao": false
  },
  {
    "id": "fps-bar",
    "nome": "Barra de FPS",
    "categoria": "Jogos",
    "tipo": "bar",
    "x": 130,
    "y": 78,
    "padrao": false
  },
  {
    "id": "fps-graph",
    "nome": "Histórico de FPS",
    "categoria": "Jogos",
    "tipo": "graph",
    "x": 246,
    "y": 78,
    "padrao": false
  },
  {
    "id": "frametime",
    "nome": "Frame time",
    "categoria": "Jogos",
    "tipo": "value",
    "x": 362,
    "y": 78,
    "padrao": false
  },
  {
    "id": "logo-tag",
    "nome": "Etiqueta TURZX",
    "categoria": "Decorativo",
    "tipo": "text",
    "x": 14,
    "y": 136,
    "padrao": false
  },
  {
    "id": "accent-bar",
    "nome": "Barra de destaque",
    "categoria": "Decorativo",
    "tipo": "bar",
    "x": 130,
    "y": 136,
    "padrao": false
  }
];

export const IDS_WIDGETS = WIDGETS_HUD.map((w) => w.id);
export const IDS_WIDGETS_SET = new Set(IDS_WIDGETS);

// Layout inicial: exatamente os widgets que o painel já traz ligados.
export const LAYOUT_PADRAO = Object.fromEntries(WIDGETS_HUD.map((w) => [w.id, w.padrao]));
export const POSICOES_PADRAO = Object.fromEntries(WIDGETS_HUD.map((w) => [w.id, { x: w.x, y: w.y }]));

export const ESTILOS_HUD = ["cyber","neon","minimal","retro"];
export const CATEGORIAS_TEMA = ["Minimalista","Elegante","Gaming","Cyberpunk","Natureza","Profissional","Retro","Vibrante","Relaxamento","Tecnologia","Espaço","Abstrato"];
