#!/usr/bin/env node
// Agente da Telinha Turzx 3.5" IPS — o processo que roda no PC.
//
// Junta as peças que já existiam soltas: lê os sensores, decodifica a mídia de
// fundo, compõe o HUD do tema exportado pelo painel e empurra os pixels para a
// telinha por serial — mandando só o que mudou entre um frame e o outro.
//
//   npm run sim                                  # sem hardware: usa o simulador
//   npm start -- --theme tema.json --port COM5   # telinha de verdade
//   node src/index.js --list-ports               # descobre a porta
//
// Sem --theme, sobe um HUD padrão para dar sinal de vida.

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SensorReader } from './sensors.js';
import { HudRenderer } from './renderer.js';
import { loadMedia, solidClip } from './media.js';
import { manifestoParaTema, caminhoDoFundo } from './manifest.js';
import { DeviceSimulator, LoopbackTransport } from './simulator.js';
import {
  CMD, encodeFrame, buildFrameFull, buildFrameDelta, buildU8, FrameParser, parseAck, CMD_NAME
} from './protocol.js';
import { encodeRegion, cropRegion, diffRegions, rgb565ToRgba } from './pixels.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_PUBLIC = path.resolve(AQUI, '../../public');

const LARGURA = 480;
const ALTURA = 320;

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------

function lerArgs(argv) {
  const args = { fps: 10, brilho: 100, blockSize: 16 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valor = () => argv[++i];
    if (a === '--simulate' || a === '-s') args.simular = true;
    else if (a === '--theme' || a === '-t') args.tema = valor();
    else if (a === '--port' || a === '-p') args.porta = valor();
    else if (a === '--baud') args.baud = Number(valor());
    else if (a === '--fps') args.fps = Number(valor());
    else if (a === '--brightness') args.brilho = Number(valor());
    else if (a === '--out') args.saida = valor();
    else if (a === '--frames') args.limiteFrames = Number(valor());
    else if (a === '--list-ports') args.listarPortas = true;
    else if (a === '--help' || a === '-h') args.ajuda = true;
  }
  return args;
}

const AJUDA = `
Agente da Telinha Turzx 3.5" IPS (480x320)

  --simulate, -s        roda sem hardware, contra o dispositivo virtual
  --theme, -t <arq>     manifesto .json exportado pelo painel
  --port, -p <porta>    porta serial (COM5, /dev/ttyUSB0...)
  --baud <n>            baud rate (padrão 115200)
  --fps <n>             quadros por segundo (padrão 10)
  --brightness <0-100>  brilho da telinha
  --out <arq.png>       no modo simulado, grava um PNG do que a telinha mostra
  --frames <n>          para depois de N quadros (útil em teste/CI)
  --list-ports          lista as portas seriais e sai
  --help, -h            esta ajuda
`;

// ---------------------------------------------------------------------------
// Transporte serial (import dinâmico: o pacote é opcional no modo simulado)
// ---------------------------------------------------------------------------

async function abrirSerial(porta, baudRate = 115200) {
  const { SerialPort } = await import('serialport');

  const dispositivo = new SerialPort({ path: porta, baudRate, autoOpen: false });
  await new Promise((resolve, reject) => {
    dispositivo.open((erro) => (erro ? reject(erro) : resolve()));
  });

  return {
    connected: true,
    onData: null,
    send: (buf) => new Promise((resolve, reject) => {
      dispositivo.write(buf, (erro) => (erro ? reject(erro) : dispositivo.drain(() => resolve(buf.length))));
    }),
    close: () => new Promise((resolve) => dispositivo.close(() => resolve())),
    _dispositivo: dispositivo
  };
}

async function listarPortas() {
  try {
    const { SerialPort } = await import('serialport');
    const portas = await SerialPort.list();
    if (!portas.length) {
      console.log('Nenhuma porta serial encontrada. A telinha está plugada?');
      return;
    }
    for (const p of portas) {
      console.log(`  ${p.path.padEnd(14)} ${p.manufacturer || 'fabricante desconhecido'}`
        + `${p.serialNumber ? ` · nº ${p.serialNumber}` : ''}`);
    }
  } catch (erro) {
    console.error('Não foi possível listar as portas:', erro.message);
    console.error('Instale as dependências do agente: cd agent && npm install');
  }
}

// ---------------------------------------------------------------------------
// Tema e mídia
// ---------------------------------------------------------------------------

const TEMA_PADRAO = {
  nome: 'Padrão',
  accent: '#00f0ff',
  muted: '#94a3b8',
  overlay: 0.35,
  widgets: [
    { type: 'clock', x: 270, y: 12, size: 26, color: '#00f0ff' },
    { type: 'gauge', x: 25, y: 70, field: 'cpuTemp', label: 'CPU', unit: '°C', max: 100, color: '#00ff8c', radius: 34, thickness: 7, size: 15, labelSize: 9 },
    { type: 'gauge', x: 325, y: 70, field: 'gpuUsage', label: 'GPU', unit: '%', max: 100, color: '#ff0055', radius: 34, thickness: 7, size: 15, labelSize: 9 },
    { type: 'value', x: 175, y: 70, field: 'gpuTemp', label: 'GPU TEMP', unit: '°C', color: '#00f0ff', size: 22, labelSize: 11 },
    { type: 'bar', x: 20, y: 245, field: 'ramPercent', label: 'RAM', unit: '%', max: 100, color: '#a855f7', width: 130, height: 8, labelSize: 10 },
    { type: 'value', x: 260, y: 248, field: 'fanSpeed', label: 'FAN RPM', unit: 'RPM', color: '#94a3b8', size: 18, labelSize: 10 }
  ]
};

async function carregarTema(caminho) {
  if (!caminho) return { theme: TEMA_PADRAO, background: null };

  const bruto = JSON.parse(await readFile(caminho, 'utf8'));
  const { theme, background } = manifestoParaTema(bruto, { largura: LARGURA, altura: ALTURA });

  if (!theme.widgets.length) {
    console.warn('[tema] o manifesto não trouxe nenhum widget ligado — usando o HUD padrão.');
    return { theme: TEMA_PADRAO, background };
  }
  return { theme, background };
}

async function carregarFundo(background, pastaDoTema) {
  const candidatos = [];

  if (background?.arquivo && pastaDoTema) {
    // Pacote exportado pelo painel: o GIF vem ao lado do .json.
    candidatos.push(path.resolve(pastaDoTema, background.arquivo));
  }
  const nativo = caminhoDoFundo(background, RAIZ_PUBLIC);
  if (nativo) candidatos.push(nativo);

  for (const caminho of candidatos) {
    if (!existsSync(caminho)) continue;
    try {
      const clip = await loadMedia(caminho, { width: LARGURA, height: ALTURA, fit: background?.fit || 'cover' });
      console.log(`[fundo] ${path.basename(caminho)} · ${clip.frameCount} quadro(s) · ${clip.kind}`);
      return clip;
    } catch (erro) {
      console.warn(`[fundo] falhou ao abrir ${path.basename(caminho)}: ${erro.message}`);
    }
  }

  if (background?.id) {
    console.warn(`[fundo] "${background.id}" não encontrado no pacote — usando gradiente.`);
  }
  return solidClip({ width: LARGURA, height: ALTURA });
}

// ---------------------------------------------------------------------------
// Laço principal
// ---------------------------------------------------------------------------

async function main() {
  const args = lerArgs(process.argv.slice(2));

  if (args.ajuda) return console.log(AJUDA);
  if (args.listarPortas) return listarPortas();

  const { theme, background } = await carregarTema(args.tema);
  const clip = await carregarFundo(background, args.tema ? path.dirname(path.resolve(args.tema)) : null);

  const sensores = new SensorReader({ intervalMs: 1000 });
  sensores.start();

  const renderer = new HudRenderer({ width: LARGURA, height: ALTURA });

  // --- transporte ---------------------------------------------------------
  let transporte;
  let simulador = null;

  if (args.simular || !args.porta) {
    if (!args.simular) {
      console.log('Nenhuma --port informada: subindo em modo simulado.');
      console.log('Use --list-ports para descobrir a porta da telinha.\n');
    }
    simulador = new DeviceSimulator({ width: LARGURA, height: ALTURA });
    transporte = new LoopbackTransport(simulador);
  } else {
    try {
      transporte = await abrirSerial(args.porta, args.baud || 115200);
      console.log(`[serial] ${args.porta} aberta a ${args.baud || 115200} baud.`);
    } catch (erro) {
      console.error(`[serial] não foi possível abrir ${args.porta}: ${erro.message}`);
      console.error('Feche qualquer programa usando a porta (IDE, monitor serial) e tente de novo.');
      process.exitCode = 1;
      return;
    }
  }

  // ACKs do dispositivo: só contamos, mas o parser valida o CRC de volta.
  const parser = new FrameParser();
  let acks = 0;
  transporte.onData = (chunk) => {
    for (const quadro of parser.push(chunk)) {
      if (quadro.cmd === CMD.ACK) {
        acks++;
        const { status } = parseAck(quadro.payload);
        if (status !== 0) console.warn(`[link] ACK com status ${status} (${CMD_NAME[quadro.cmd]})`);
      }
    }
  };

  let seq = 0;
  const enviar = (cmd, payload) => transporte.send(encodeFrame(cmd, payload, seq++ & 0xff));

  await enviar(CMD.HELLO, Buffer.alloc(0));
  await enviar(CMD.SET_BRIGHTNESS, buildU8(Math.max(0, Math.min(100, args.brilho))));

  // --- loop ---------------------------------------------------------------
  const intervalo = Math.max(33, Math.round(1000 / (args.fps || 10)));
  const inicio = Date.now();
  let anterior = null;
  let quadros = 0;
  let bytes = 0;
  let rodando = true;

  const encerrar = async (sinal) => {
    if (!rodando) return;
    rodando = false;
    console.log(`\n[${sinal}] encerrando…`);
    sensores.stop();
    await transporte.close?.().catch?.(() => {});
    const seg = (Date.now() - inicio) / 1000;
    console.log(
      `${quadros} quadros em ${seg.toFixed(1)}s (${(quadros / seg).toFixed(1)} fps) · `
      + `${(bytes / 1024).toFixed(0)} KB enviados · ${acks} ACKs`
    );
    if (args.saida && simulador) {
      await writeFile(args.saida, await pngDoSimulador(simulador));
      console.log(`PNG do que a telinha mostra: ${args.saida}`);
    }
    process.exit(0);
  };

  process.on('SIGINT', () => encerrar('SIGINT'));
  process.on('SIGTERM', () => encerrar('SIGTERM'));

  console.log(
    `[hud] "${theme.nome || 'tema'}" · ${theme.widgets.length} widget(s) · `
    + `${args.fps} fps · ${simulador ? 'simulado' : args.porta}\n`
  );

  while (rodando) {
    const t0 = Date.now();
    const frame = renderer.render(clip.frameAt(t0 - inicio), theme, sensores.snapshot());

    // Primeiro quadro vai inteiro; os seguintes, só as faixas que mudaram.
    const regioes = diffRegions(anterior, frame, LARGURA, ALTURA, args.blockSize);

    if (regioes.length === 1 && regioes[0].height === ALTURA) {
      const { encoding, data } = encodeRegion(frame);
      bytes += await enviar(CMD.FRAME_FULL, buildFrameFull({
        x: 0, y: 0, width: LARGURA, height: ALTURA, encoding, data
      }));
    } else if (regioes.length > 0) {
      const partes = regioes.map((r) => {
        const recorte = cropRegion(frame, LARGURA, r);
        const { encoding, data } = encodeRegion(recorte);
        return { ...r, encoding, data };
      });
      bytes += await enviar(CMD.FRAME_DELTA, buildFrameDelta(partes));
    }

    anterior = frame;
    quadros++;

    if (args.limiteFrames && quadros >= args.limiteFrames) return encerrar('limite');

    const resto = intervalo - (Date.now() - t0);
    if (resto > 0) await new Promise((r) => setTimeout(r, resto));
  }
}

// PNG do framebuffer do simulador — prova visual sem hardware.
async function pngDoSimulador(simulador) {
  const { createCanvas } = await import('@napi-rs/canvas');
  const canvas = createCanvas(simulador.width, simulador.height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(simulador.width, simulador.height);
  img.data.set(rgb565ToRgba(simulador.framebuffer, simulador.width * simulador.height));
  ctx.putImageData(img, 0, 0);
  return canvas.encode('png');
}

main().catch((erro) => {
  console.error('[agente] falhou:', erro?.message || erro);
  process.exitCode = 1;
});
