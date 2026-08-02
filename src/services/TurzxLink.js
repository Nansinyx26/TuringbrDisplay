// Ponte com a Telinha Turzx 3.5" IPS.
//
// Usa a Web Serial API quando o navegador oferece (Chrome/Edge/Opera em
// contexto seguro). Onde não há suporte, o estado é reportado como
// "indisponível" e o caminho de entrega passa a ser o pacote exportado —
// nunca fingimos uma conexão que não existe.

import { screenSizeFor } from './UserPreferences';

const DEVICE = {
  model: 'Turzx 3.5" IPS',
  width: 480,
  height: 320,
  diagonalIn: 3.5,
  physicalMm: '85 × 55',
  bus: 'USB-C',
  baudRate: 115200
};

// Nem toda telinha/adaptador USB-serial aceita 115200 de primeira (CH340, CP2102
// e FTDI clonados variam). Tentamos o baud nativo e caímos para os comuns.
const BAUD_FALLBACKS = [115200, 921600, 230400, 57600, 9600];

const encoder = new TextEncoder();

let port = null;
let writer = null;
const listeners = new Set();

function emit(state) {
  listeners.forEach((fn) => fn(state));
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Um F5 com a porta aberta deixa a COM travada e o próximo open() falha.
// Solta tudo antes da página sumir.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    try {
      writer?.releaseLock();
    } catch {
      // stream já pode ter sido derrubado
    }
    port?.close?.().catch?.(() => {});
    writer = null;
    port = null;
  });
}

// Traduz a falha crua da Web Serial em algo que dá pra agir.
function describeFailure(cause) {
  const raw = cause?.message || String(cause || '');
  const name = cause?.name;

  if (name === 'NotFoundError') {
    return { code: 'CANCELLED', message: 'Nenhuma porta selecionada.' };
  }
  if (name === 'SecurityError') {
    return {
      code: 'BLOCKED',
      message: 'O navegador bloqueou o acesso à porta. Abra o painel em HTTPS (ou localhost) e permita o acesso quando pedir.'
    };
  }
  if (name === 'InvalidStateError') {
    return {
      code: 'ALREADY_OPEN',
      message: 'A porta já estava aberta nesta aba. Clique em "Desconectar" e conecte de novo.'
    };
  }
  // NetworkError / "Failed to open serial port" — porta tomada por outro programa
  // ou driver/cabo incapaz de dados.
  return {
    code: 'OPEN_FAILED',
    message:
      `Não foi possível abrir a porta (${raw}). Verifique: 1) feche qualquer programa usando a COM ` +
      '(Arduino IDE / Serial Monitor / app da Turzx / PuTTY); 2) use um cabo USB de DADOS, não só de carga; ' +
      '3) confirme o driver USB-serial (CH340 / CP210x / FTDI) no Gerenciador de Dispositivos; ' +
      '4) desconecte e reconecte a telinha e tente outra vez.'
  };
}

// Abre a porta com tolerância: reaproveita porta já aberta, tenta outros bauds
// e dá uma segunda chance após o cabo assentar.
async function openPort(candidate) {
  // Porta já aberta (ex.: aba recarregada sem fechar) — só pegar o writer.
  if (candidate.readable || candidate.writable) {
    return { baudRate: DEVICE.baudRate, reused: true };
  }

  let lastError = null;

  for (const baudRate of BAUD_FALLBACKS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await candidate.open({ baudRate, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none' });
        return { baudRate, reused: false };
      } catch (cause) {
        lastError = cause;

        if (cause?.name === 'InvalidStateError') {
          // Já aberta por baixo dos panos: aproveita em vez de falhar.
          if (candidate.writable) return { baudRate, reused: true };
        }
        if (cause?.name === 'NotFoundError' || cause?.name === 'SecurityError') {
          throw cause;
        }

        // Garante estado limpo antes da próxima tentativa.
        await candidate.close().catch(() => {});
        await wait(220);
      }
    }
  }

  throw lastError || new Error('Falha desconhecida ao abrir a porta.');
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

  // Baud efetivamente negociado (pode diferir do nativo por fallback)
  activeBaudRate: DEVICE.baudRate,

  // Abre a porta escolhida pelo usuário. Lança erro com `code` legível.
  async connect() {
    if (!TurzxLink.isSupported()) {
      const err = new Error('Este navegador não expõe a Web Serial API. Use Chrome ou Edge, ou exporte o pacote.');
      err.code = 'UNSUPPORTED';
      throw err;
    }
    if (writer) return true;

    let candidate = null;
    try {
      candidate = await navigator.serial.requestPort();
      const { baudRate } = await openPort(candidate);

      port = candidate;
      writer = port.writable.getWriter();
      TurzxLink.activeBaudRate = baudRate;
      emit({ connected: true, reason: 'opened', baudRate });
      return true;
    } catch (cause) {
      // Não deixa uma porta meio-aberta travando a próxima tentativa.
      if (candidate) await candidate.close().catch(() => {});
      port = null;
      writer = null;

      const { code, message } = describeFailure(cause);
      const err = new Error(message);
      err.code = code;
      err.cause = cause;
      throw err;
    }
  },

  // Reconecta sem diálogo usando uma porta já autorizada antes (F5, por exemplo).
  async autoConnect() {
    if (!TurzxLink.isSupported()) return false;
    if (writer) return true;

    const granted = await navigator.serial.getPorts().catch(() => []);
    for (const candidate of granted) {
      try {
        const { baudRate } = await openPort(candidate);
        port = candidate;
        writer = port.writable.getWriter();
        TurzxLink.activeBaudRate = baudRate;
        emit({ connected: true, reason: 'opened', baudRate });
        return true;
      } catch {
        await candidate.close().catch(() => {});
      }
    }
    return false;
  },

  async disconnect() {
    // Cada passo é isolado: se fechar o writer falhar, a porta ainda precisa
    // ser fechada — senão ela fica travada e o próximo connect() dá
    // "Failed to open serial port".
    const current = port;
    const currentWriter = writer;
    writer = null;
    port = null;

    if (currentWriter) {
      await currentWriter.close().catch(() => {});
      try {
        currentWriter.releaseLock();
      } catch {
        // lock já liberado com o stream
      }
    }
    if (current) await current.close().catch(() => {});

    emit({ connected: false, reason: 'closed' });
  },

  // Envia o manifesto como uma linha JSON terminada em \n
  async send(payload) {
    if (!writer) {
      const err = new Error('Telinha não conectada.');
      err.code = 'NOT_CONNECTED';
      throw err;
    }
    try {
      await writer.write(encoder.encode(`${JSON.stringify(payload)}\n`));
      return true;
    } catch (cause) {
      // Cabo arrancado no meio do envio: derruba o estado em vez de fingir
      // que continua conectado.
      writer = null;
      port = null;
      emit({ connected: false, reason: 'write-failed' });
      const err = new Error(`Envio interrompido: ${cause?.message || cause}. Reconecte a telinha.`);
      err.code = 'WRITE_FAILED';
      throw err;
    }
  },

  // Monta o manifesto que a telinha (ou o app Turzx) consome.
  //
  // `resolution`/`width`/`height` descrevem a ÁREA DE DESENHO (320×480 com a
  // telinha de pé), que é onde os widgets foram posicionados. O painel físico
  // continua 480×320 e vai separado em `panel` — quem gira os pixels é o agente.
  // `classico` é opcional: só o Painel Clássico o preenche, com os controles
  // herdados da janela do app original (brilho, barras de status e fundo de
  // texto). Sem ele o manifesto sai idêntico ao de antes.
  buildManifest({ media, hudStyle, hudLayout, colors, hudModel, rotation = 0, classico = null }) {
    const screen = screenSizeFor(rotation);
    const barra = (b) => (b?.estilo === 'oculta' ? null : { estilo: b?.estilo || 'transparente', cor: b?.cor || null });

    return {
      format: 'turzx-screen-theme',
      version: '1.0',
      generatedAt: new Date().toISOString(),
      device: {
        model: DEVICE.model,
        resolution: `${screen.width}x${screen.height}`,
        width: screen.width,
        height: screen.height,
        rotation: screen.id,
        orientation: screen.posture,
        panel: {
          width: DEVICE.width,
          height: DEVICE.height,
          resolution: `${DEVICE.width}x${DEVICE.height}`
        },
        bus: DEVICE.bus,
        // 0–100. O agente manda isso em SET_BRIGHTNESS; a flag --brightness
        // continua ganhando quando informada na linha de comando.
        brightness: Math.max(0, Math.min(100, Number(classico?.brilho ?? 100)))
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
        art: hudModel?.artId || null,
        name: hudModel?.name || hudStyle,
        accent: hudModel?.accent || colors?.primary || '#00f0ff',
        secondary: hudModel?.secondary || colors?.secondary || '#7c3aed',
        widgets: hudLayout,
        // Herdados do app original: tarja atrás do texto e as duas barras de
        // status (frente e fundo). `null` = a barra não é desenhada.
        textBackground: Boolean(classico?.fundoDeTexto),
        statusBar: classico
          ? { front: barra(classico.barraFrente), back: barra(classico.barraFundo) }
          : null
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
