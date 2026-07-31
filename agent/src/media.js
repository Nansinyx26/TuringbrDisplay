// Pipeline de mídia: decodifica a mídia de fundo UMA vez e guarda em cache a
// sequência de frames já no tamanho do display, em RGBA pronto pro compositor.
//
// Decodificar GIF a cada volta do loop queimaria CPU à toa (a spec pede < 5% em
// idle), então o custo é pago no carregamento e o loop só indexa um array.

import { createCanvas, loadImage } from '@napi-rs/canvas';
import { GifReader } from 'omggif';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';

const execFileAsync = promisify(execFile);

/** Desenha `img` cobrindo w×h preservando proporção (equivale a object-fit: cover). */
function drawCover(ctx, img, w, h, fit = 'cover') {
  const scale = fit === 'contain'
    ? Math.min(w / img.width, h / img.height)
    : Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export class MediaClip {
  constructor({ frames, delays, width, height, source, kind }) {
    this.frames = frames;      // Array<Buffer RGBA>
    this.delays = delays;      // ms por frame
    this.width = width;
    this.height = height;
    this.source = source;
    this.kind = kind;
    this.totalMs = delays.reduce((a, b) => a + b, 0) || 1;
  }

  get frameCount() { return this.frames.length; }
  get isAnimated() { return this.frames.length > 1; }

  /** Frame correspondente a um instante do loop (ms desde o início). */
  frameAt(elapsedMs) {
    if (this.frames.length === 1) return this.frames[0];
    let t = elapsedMs % this.totalMs;
    for (let i = 0; i < this.delays.length; i++) {
      if (t < this.delays[i]) return this.frames[i];
      t -= this.delays[i];
    }
    return this.frames[this.frames.length - 1];
  }
}

async function decodeGif(buf, width, height, fit, maxFrames) {
  const reader = new GifReader(buf);
  const count = Math.min(reader.numFrames(), maxFrames);

  // O GIF é montado incrementalmente: cada frame pode ser um patch do anterior,
  // então mantemos uma tela persistente e aplicamos frame a frame.
  const full = createCanvas(reader.width, reader.height);
  const fullCtx = full.getContext('2d');
  const composed = fullCtx.createImageData(reader.width, reader.height);

  const out = createCanvas(width, height);
  const outCtx = out.getContext('2d');

  const frames = [];
  const delays = [];

  for (let i = 0; i < count; i++) {
    const info = reader.frameInfo(i);
    reader.decodeAndBlitFrameRGBA(i, composed.data);
    fullCtx.putImageData(composed, 0, 0);

    outCtx.clearRect(0, 0, width, height);
    drawCover(outCtx, full, width, height, fit);

    frames.push(Buffer.from(outCtx.getImageData(0, 0, width, height).data));
    // delay do GIF vem em centésimos de segundo; 0 é "o mais rápido possível"
    delays.push(Math.max(20, (info.delay || 10) * 10));
  }

  return { frames, delays };
}

async function decodeStill(buf, width, height, fit) {
  const img = await loadImage(buf);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  drawCover(ctx, img, width, height, fit);
  return {
    frames: [Buffer.from(ctx.getImageData(0, 0, width, height).data)],
    delays: [1000]
  };
}

export async function hasFfmpeg() {
  try {
    await execFileAsync('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
}

async function decodeVideo(filePath, width, height, fit, maxFrames, fps) {
  if (!(await hasFfmpeg())) {
    throw new Error('Vídeo exige ffmpeg no PATH. Instale o ffmpeg ou use GIF/imagem.');
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'turzx-'));
  try {
    // Extrai PNGs já no tamanho do display; -vframes limita o cache.
    const filter = fit === 'contain'
      ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`
      : `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
    await execFileAsync('ffmpeg', [
      '-v', 'error', '-i', filePath,
      '-vf', `fps=${fps},${filter}`,
      '-vframes', String(maxFrames),
      path.join(dir, 'f%05d.png')
    ]);

    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.png')).sort();
    if (!files.length) throw new Error('ffmpeg não extraiu nenhum frame.');

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const frames = [];
    for (const file of files) {
      const img = await loadImage(await readFile(path.join(dir, file)));
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      frames.push(Buffer.from(ctx.getImageData(0, 0, width, height).data));
    }
    return { frames, delays: frames.map(() => Math.round(1000 / fps)) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/**
 * Carrega qualquer mídia de fundo suportada e devolve um MediaClip em cache.
 * `maxFrames` existe para vídeo/GIF longo não estourar a memória: 300 frames de
 * 480x320 RGBA já são ~184 MB, então o padrão é bem mais conservador.
 */
export async function loadMedia(filePath, {
  width = 480,
  height = 320,
  fit = 'cover',
  maxFrames = 120,
  fps = 15
} = {}) {
  const ext = path.extname(filePath).toLowerCase();
  let decoded;
  let kind;

  if (ext === '.gif') {
    kind = 'gif';
    decoded = await decodeGif(await readFile(filePath), width, height, fit, maxFrames);
  } else if (['.mp4', '.webm', '.mkv', '.mov', '.avi'].includes(ext)) {
    kind = 'video';
    decoded = await decodeVideo(filePath, width, height, fit, maxFrames, fps);
  } else {
    kind = 'image';
    decoded = await decodeStill(await readFile(filePath), width, height, fit);
  }

  return new MediaClip({ ...decoded, width, height, source: filePath, kind });
}

/** Fundo sólido/gradiente quando não há mídia escolhida. */
export function solidClip({ width = 480, height = 320, from = '#0f172a', to = '#020617' } = {}) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  return new MediaClip({
    frames: [Buffer.from(ctx.getImageData(0, 0, width, height).data)],
    delays: [1000], width, height, source: 'solid', kind: 'solid'
  });
}
