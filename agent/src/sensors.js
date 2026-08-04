// Leitura de sensores do host.
//
// `systeminformation` cobre CPU/RAM/disco/rede em todo lugar. Temperatura é o
// ponto fraco: no Windows a leitura via WMI costuma voltar vazia sem um
// provedor como o LibreHardwareMonitor rodando. Quando não há valor, o campo
// vem `null` — o HUD mostra "--" em vez de inventar um número.

import si from 'systeminformation';
import { comCamposDoPainel } from './sensorMap.js';

const EMPTY = {
  cpuLoad: 0, cpuTemp: null, cpuSpeed: null,
  gpuLoad: null, gpuTemp: null, gpuClock: null, gpuVramUsed: null, gpuVramTotal: null,
  ramUsed: 0, ramTotal: 0, ramPercent: 0,
  diskUsed: 0, diskTotal: 0, diskPercent: 0, diskTemp: null, diskRead: null, diskWrite: null,
  netDown: 0, netUp: 0, ping: null,
  fanSpeed: null,
  battery: null, processes: null,
  // Só um hook no jogo (RTSS/PresentMon) sabe estes dois; ficam null aqui.
  fps: null, frameTime: null,
  uptime: 0
};

const toGiB = (bytes) => (bytes ? bytes / 1024 ** 3 : 0);

export class SensorReader {
  constructor({ intervalMs = 1000, slowIntervalMs = 5000 } = {}) {
    this.intervalMs = intervalMs;
    // Nunca mais rápido que o tier rápido: só faria a sonda cara rodar sempre.
    this.slowIntervalMs = Math.max(slowIntervalMs, intervalMs);
    this.values = { ...EMPTY };
    this.timer = null;
    this.lastError = null;
    // histórico curto para os widgets de gráfico
    this.history = { cpuLoad: [], gpuLoad: [], netDown: [] };
    this.historyLimit = 60;
    this.rodando = false;
    // Trava de reentrância: uma amostra em voo barra a próxima.
    this.amostrando = false;
    this.proximaLenta = 0;
  }

  // setInterval não servia: no Windows uma amostra completa leva ~4 s (WMI), e
  // um intervalo de 1 s deixava quatro rodadas em voo ao mesmo tempo, cada uma
  // abrindo os próprios processos do WMI. O laço de render do agente ficava sem
  // CPU e caía de 10 fps para 0,2. Agora cada rodada só é agendada depois que a
  // anterior termina, e as sondas caras têm cadência própria.
  start() {
    if (this.rodando) return;
    this.rodando = true;

    const tick = async () => {
      try {
        await this.sample();
      } catch (err) {
        this.lastError = err.message;
      }
      if (!this.rodando) return;
      this.timer = setTimeout(tick, this.intervalMs);
      this.timer.unref?.();
    };

    tick();
  }

  stop() {
    this.rodando = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  pushHistory(key, value) {
    const arr = this.history[key];
    if (!arr) return;
    arr.push(value);
    if (arr.length > this.historyLimit) arr.shift();
  }

  /**
   * @param {{incluirLentas?: boolean}} opcoes  força (ou pula) o tier caro.
   *   Sem o parâmetro, ele entra sozinho a cada `slowIntervalMs`.
   */
  async sample({ incluirLentas } = {}) {
    // Chamada enquanto a anterior ainda está em voo: devolve o último valor bom
    // em vez de abrir uma segunda leva de processos do WMI.
    if (this.amostrando) return this.values;

    const lentas = incluirLentas ?? Date.now() >= this.proximaLenta;
    this.amostrando = true;

    try {
      // Uma falha em qualquer sonda não pode derrubar as outras.
      // Tier rápido (~0,5 s no Windows): tudo que muda de segundo a segundo.
      const [load, mem, time, speed, io] = await Promise.all([
        si.currentLoad().catch(() => null),
        si.mem().catch(() => null),
        si.time(),
        si.cpuCurrentSpeed().catch(() => null),
        si.fsStats().catch(() => null)
      ]);

      // Tier caro: `networkStats` sozinho leva ~4 s no Windows, `graphics` ~2 s
      // e `cpuTemperature` ~1 s. Nada aqui muda rápido o bastante para pagar
      // esse preço todo segundo — e as taxas de rede continuam certas, porque o
      // systeminformation as calcula sobre o intervalo desde a última chamada.
      const [temp, fs, net, graphics, procs, bateria] = lentas
        ? await Promise.all([
          si.cpuTemperature().catch(() => null),
          si.fsSize().catch(() => null),
          si.networkStats().catch(() => null),
          si.graphics().catch(() => null),
          si.processes().catch(() => null),
          si.battery().catch(() => null)
        ])
        : [];

      // Cada bloco abaixo já é condicional, então a rodada sem o tier caro
      // simplesmente preserva o último valor lido de temperatura/GPU/disco.
      const v = { ...this.values };

      if (load) v.cpuLoad = Math.round(load.currentLoad * 10) / 10;
      if (speed?.avg) v.cpuSpeed = speed.avg;                 // GHz
      if (procs?.all != null) v.processes = procs.all;
      if (bateria?.hasBattery) v.battery = bateria.percent;
      if (Array.isArray(io) ? io.length : io) {
        const disco = Array.isArray(io) ? io[0] : io;
        if (disco?.rIO_sec != null) v.diskRead = disco.rIO_sec / 1024 / 1024;
        if (disco?.wIO_sec != null) v.diskWrite = disco.wIO_sec / 1024 / 1024;
      }
      // 0 costuma significar "sem provedor de temperatura", não "0 grau"
      if (temp && typeof temp.main === 'number' && temp.main > 0) v.cpuTemp = Math.round(temp.main);

      if (mem) {
        v.ramTotal = toGiB(mem.total);
        v.ramUsed = toGiB(mem.active ?? mem.used);
        v.ramPercent = v.ramTotal ? (v.ramUsed / v.ramTotal) * 100 : 0;
      }

      if (Array.isArray(fs) && fs.length) {
        const totals = fs.reduce((acc, d) => {
          acc.size += d.size || 0;
          acc.used += d.used || 0;
          return acc;
        }, { size: 0, used: 0 });
        v.diskTotal = toGiB(totals.size);
        v.diskUsed = toGiB(totals.used);
        v.diskPercent = totals.size ? (totals.used / totals.size) * 100 : 0;
      }

      if (Array.isArray(net) && net.length) {
        // soma as interfaces ativas; systeminformation já entrega por segundo
        const down = net.reduce((s, n) => s + Math.max(0, n.rx_sec || 0), 0);
        const up = net.reduce((s, n) => s + Math.max(0, n.tx_sec || 0), 0);
        v.netDown = down / 1024 / 1024;
        v.netUp = up / 1024 / 1024;
      }

      const gpu = graphics?.controllers?.find((c) => c.utilizationGpu != null || c.temperatureGpu != null)
        || graphics?.controllers?.[0];
      if (gpu) {
        if (gpu.utilizationGpu != null) v.gpuLoad = Math.round(gpu.utilizationGpu);
        if (gpu.temperatureGpu) v.gpuTemp = Math.round(gpu.temperatureGpu);
        if (gpu.memoryUsed != null) v.gpuVramUsed = gpu.memoryUsed / 1024;
        if (gpu.memoryTotal != null) v.gpuVramTotal = gpu.memoryTotal / 1024;
        if (gpu.fanSpeed) v.fanSpeed = gpu.fanSpeed;
      }

      if (time) v.uptime = time.uptime;

      this.values = v;
      this.pushHistory('cpuLoad', v.cpuLoad);
      this.pushHistory('gpuLoad', v.gpuLoad ?? 0);
      this.pushHistory('netDown', v.netDown);
      this.lastError = null;
      return v;
    } finally {
      this.amostrando = false;
      // Reagenda a partir do FIM da leitura: contar do início encavalaria o
      // tier caro de novo justamente quando ele demora mais que o intervalo.
      if (lentas) this.proximaLenta = Date.now() + this.slowIntervalMs;
    }
  }

  /** Snapshot pronto para o renderer, com strings já formatadas. */
  snapshot() {
    const v = this.values;
    const n = (value, digits = 0, suffix = '') =>
      value == null || Number.isNaN(value) ? '--' : `${value.toFixed(digits)}${suffix}`;

    return {
      // `raw` carrega os dois vocabulários: os nomes internos do agente e os
      // do painel (cpuUsage, netDl, diskUsage…), para um tema exportado do
      // site funcionar sem tradução no meio do caminho.
      raw: comCamposDoPainel(v),
      history: this.history,
      text: {
        cpuLoad: n(v.cpuLoad, 0, '%'),
        cpuTemp: n(v.cpuTemp, 0, '°C'),
        gpuLoad: n(v.gpuLoad, 0, '%'),
        gpuTemp: n(v.gpuTemp, 0, '°C'),
        ram: `${n(v.ramUsed, 1)}/${n(v.ramTotal, 0)}GB`,
        ramPercent: n(v.ramPercent, 0, '%'),
        disk: `${n(v.diskUsed, 0)}/${n(v.diskTotal, 0)}GB`,
        netDown: n(v.netDown, 1, ' MB/s'),
        netUp: n(v.netUp, 1, ' MB/s'),
        fan: v.fanSpeed == null ? '--' : `${v.fanSpeed} RPM`
      }
    };
  }
}
