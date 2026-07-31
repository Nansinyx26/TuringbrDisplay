// Ponte com a Telinha Turzx 3.5" IPS.
//
// Usa a Web Serial API quando o navegador oferece (Chrome/Edge/Opera em
// contexto seguro). Onde não há suporte, o estado é reportado como
// "indisponível" e o caminho de entrega passa a ser o pacote exportado —
// nunca fingimos uma conexão que não existe.

const DEVICE = {
  model: 'Turzx 3.5" IPS',
  width: 480,
  height: 320,
  diagonalIn: 3.5,
  physicalMm: '85 × 55',
  bus: 'USB-C',
  baudRate: 115200
};

const encoder = new TextEncoder();

let port = null;
let writer = null;
const listeners = new Set();

function emit(state) {
  listeners.forEach((fn) => fn(state));
}

export const TurzxLink = {
  DEVICE,

  isSupported: () => typeof navigator !== 'undefined' && 'serial' in navigator,

  isConnected: () => Boolean(writer),

  // Assina mudanças de estado da porta: { connected, reason }
  subscribe(fn) {
    listeners.add(fn);
    if (!TurzxLink.isSupported()) return () => listeners.delete(fn);

    const onConnect = () => emit({ connected: TurzxLink.isConnected(), reason: 'device-plugged' });
    const onDisconnect = () => {
      writer = null;
      port = null;
      emit({ connected: false, reason: 'device-unplugged' });
    };

    navigator.serial.addEventListener('connect', onConnect);
    navigator.serial.addEventListener('disconnect', onDisconnect);

    return () => {
      listeners.delete(fn);
      navigator.serial.removeEventListener('connect', onConnect);
      navigator.serial.removeEventListener('disconnect', onDisconnect);
    };
  },

  // Abre a porta escolhida pelo usuário. Lança erro com `code` legível.
  async connect() {
    if (!TurzxLink.isSupported()) {
      const err = new Error('Este navegador não expõe a Web Serial API. Use Chrome ou Edge, ou exporte o pacote.');
      err.code = 'UNSUPPORTED';
      throw err;
    }
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: DEVICE.baudRate });
      writer = port.writable.getWriter();
      emit({ connected: true, reason: 'opened' });
      return true;
    } catch (cause) {
      port = null;
      writer = null;
      const err = new Error(
        cause?.name === 'NotFoundError'
          ? 'Nenhuma porta selecionada.'
          : `Não foi possível abrir a porta: ${cause?.message || cause}`
      );
      err.code = cause?.name === 'NotFoundError' ? 'CANCELLED' : 'OPEN_FAILED';
      throw err;
    }
  },

  async disconnect() {
    try {
      if (writer) {
        await writer.close();
        writer.releaseLock?.();
      }
      if (port) await port.close();
    } catch {
      // porta já pode ter sumido junto com o cabo
    }
    writer = null;
    port = null;
    emit({ connected: false, reason: 'closed' });
  },

  // Envia o manifesto como uma linha JSON terminada em \n
  async send(payload) {
    if (!writer) {
      const err = new Error('Telinha não conectada.');
      err.code = 'NOT_CONNECTED';
      throw err;
    }
    await writer.write(encoder.encode(`${JSON.stringify(payload)}\n`));
    return true;
  },

  // Monta o manifesto que a telinha (ou o app Turzx) consome
  buildManifest({ media, hudStyle, hudLayout, colors, hudModel }) {
    return {
      format: 'turzx-screen-theme',
      version: '1.0',
      generatedAt: new Date().toISOString(),
      device: {
        model: DEVICE.model,
        resolution: `${DEVICE.width}x${DEVICE.height}`,
        width: DEVICE.width,
        height: DEVICE.height,
        orientation: 'landscape',
        bus: DEVICE.bus
      },
      background: {
        id: media?.id || null,
        title: media?.title || null,
        type: media?.type || 'gif',
        file: media?.isLocal ? `${media.id}.gif` : null,
        url: media?.url || null,
        fit: media?.fit || 'cover',
        opacity: media?.opacity ?? 1,
        blur: media?.blur ?? 0,
        brightness: media?.brightness ?? 1,
        saturation: media?.saturation ?? 1,
        speed: media?.speed ?? 1
      },
      hud: {
        style: hudStyle,
        name: hudModel?.name || hudStyle,
        accent: hudModel?.accent || colors?.primary || '#00f0ff',
        secondary: hudModel?.secondary || colors?.secondary || '#7c3aed',
        widgets: hudLayout
      },
      telemetry: {
        source: 'host-agent',
        pollMs: 1000,
        fields: Object.entries(hudLayout || {})
          .filter(([, on]) => on)
          .map(([id]) => id)
      }
    };
  }
};
