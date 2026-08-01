// Ponte entre os nomes de sensor do PAINEL e o que o agente consegue ler.
//
// O painel (src/services/UserPreferences.js → SENSOR_FIELDS) fala `cpuUsage`,
// `netDl`, `diskUsage`. O SensorReader daqui fala `cpuLoad`, `netDown`,
// `diskPercent`. Sem esta tradução, um tema exportado do site chega no agente e
// mostra "--" em quase todo widget — que era exatamente o que acontecia.
//
// `derivar` recebe os valores crus do SensorReader e devolve o valor no nome do
// painel. Devolver `null` é resposta legítima: o agente não tem como ler
// ping, watts da fonte ou FPS de jogo, e o HUD mostra "--" em vez de inventar.
//
// test/manifest.test.js compara esta lista com a do painel e quebra se o site
// ganhar um sensor que aqui ninguém traduziu.

const nulo = () => null;

export const SENSOR_MAP = {
  // ---- CPU ---------------------------------------------------------------
  cpuTemp:   { label: 'CPU TEMP',  unit: '°C',   max: 100,  derivar: (v) => v.cpuTemp },
  cpuUsage:  { label: 'CPU',       unit: '%',    max: 100,  derivar: (v) => v.cpuLoad },
  cpuClock:  { label: 'CPU CLK',   unit: 'MHz',  max: 6000, derivar: (v) => (v.cpuSpeed == null ? null : v.cpuSpeed * 1000) },
  cpuWatts:  { label: 'CPU W',     unit: 'W',    max: 250,  derivar: nulo },
  cpuVolts:  { label: 'CPU V',     unit: 'V',    max: 2,    derivar: nulo },

  // ---- GPU ---------------------------------------------------------------
  gpuTemp:   { label: 'GPU TEMP',  unit: '°C',   max: 110,  derivar: (v) => v.gpuTemp },
  gpuUsage:  { label: 'GPU',       unit: '%',    max: 100,  derivar: (v) => v.gpuLoad },
  gpuClock:  { label: 'GPU CLK',   unit: 'MHz',  max: 3500, derivar: (v) => v.gpuClock ?? null },
  gpuWatts:  { label: 'GPU W',     unit: 'W',    max: 500,  derivar: nulo },
  gpuVram:   {
    label: 'VRAM', unit: '%', max: 100,
    derivar: (v) => (v.gpuVramTotal ? (v.gpuVramUsed / v.gpuVramTotal) * 100 : null)
  },

  // ---- Memória -----------------------------------------------------------
  ramPercent: { label: 'RAM',       unit: '%',  max: 100, derivar: (v) => v.ramPercent },
  ramUsed:    { label: 'RAM GB',    unit: 'GB', max: 64,  derivar: (v) => v.ramUsed },
  ramFree:    {
    label: 'RAM LIVRE', unit: 'GB', max: 64,
    derivar: (v) => (v.ramTotal ? Math.max(0, v.ramTotal - v.ramUsed) : null)
  },

  // ---- Armazenamento -----------------------------------------------------
  diskUsage: { label: 'DISCO',     unit: '%',    max: 100,  derivar: (v) => v.diskPercent },
  diskTemp:  { label: 'SSD TEMP',  unit: '°C',   max: 90,   derivar: (v) => v.diskTemp ?? null },
  diskRead:  { label: 'LEITURA',   unit: 'MB/s', max: 7000, derivar: (v) => v.diskRead ?? null },
  diskWrite: { label: 'ESCRITA',   unit: 'MB/s', max: 7000, derivar: (v) => v.diskWrite ?? null },

  // ---- Rede --------------------------------------------------------------
  netDl:    { label: 'DOWNLOAD', unit: 'MB/s', max: 500, derivar: (v) => v.netDown },
  netUl:    { label: 'UPLOAD',   unit: 'MB/s', max: 100, derivar: (v) => v.netUp },
  netTotal: {
    label: 'TRÁFEGO', unit: 'MB/s', max: 600,
    derivar: (v) => (v.netDown == null && v.netUp == null ? null : (v.netDown || 0) + (v.netUp || 0))
  },
  ping:     { label: 'PING', unit: 'ms', max: 200, derivar: (v) => v.ping ?? null },

  // ---- Refrigeração ------------------------------------------------------
  fanSpeed:    { label: 'FAN RPM', unit: 'RPM', max: 3000, derivar: (v) => v.fanSpeed },
  fanPercent:  {
    label: 'FAN %', unit: '%', max: 100,
    derivar: (v) => (v.fanSpeed == null ? null : Math.min(100, (v.fanSpeed / 3000) * 100))
  },
  pumpRpm:     { label: 'BOMBA',   unit: 'RPM', max: 4000, derivar: nulo },
  coolantTemp: { label: 'LÍQUIDO', unit: '°C',  max: 70,   derivar: nulo },

  // ---- Energia -----------------------------------------------------------
  psuWatts:   { label: 'FONTE W', unit: 'W', max: 1000, derivar: nulo },
  psuPercent: { label: 'CARGA',   unit: '%', max: 100,  derivar: nulo },
  volts12:    { label: '+12V',    unit: 'V', max: 14,   derivar: nulo },
  battery:    { label: 'BATERIA', unit: '%', max: 100,  derivar: (v) => v.battery ?? null },

  // ---- Sistema -----------------------------------------------------------
  ambientTemp: { label: 'GABINETE', unit: '°C', max: 60,  derivar: nulo },
  uptime:      {
    label: 'UPTIME', unit: 'h', max: 240,
    derivar: (v) => (v.uptime == null ? null : v.uptime / 3600)
  },
  processes:   { label: 'PROCS', unit: '', max: 600, derivar: (v) => v.processes ?? null },

  // ---- Jogos -------------------------------------------------------------
  // FPS e frame time exigem hook no jogo (RTSS/PresentMon). Sem isso, "--".
  fps:       { label: 'FPS',      unit: 'FPS', max: 240, derivar: (v) => v.fps ?? null },
  frameTime: { label: 'FRAME MS', unit: 'ms',  max: 40,  derivar: (v) => v.frameTime ?? null }
};

export const CAMPOS_DO_PAINEL = Object.keys(SENSOR_MAP);

/** Acrescenta ao snapshot cru os campos com os nomes que o painel usa. */
export function comCamposDoPainel(brutos) {
  const saida = { ...brutos };
  for (const [campo, meta] of Object.entries(SENSOR_MAP)) {
    let valor = null;
    try {
      valor = meta.derivar(brutos);
    } catch {
      valor = null;
    }
    saida[campo] = valor == null || Number.isNaN(valor) ? null : valor;
  }
  return saida;
}
