// Conversão RGBA -> RGB565 e compressão RLE, mais o rastreio de regiões sujas.
//
// Por que isso importa: 480x320 em RGB565 dá 307.200 bytes por frame cheio. Um
// CDC-ACM em USB Full Speed entrega ~1 MB/s na prática, ou seja ~3 FPS se
// mandarmos a tela inteira toda vez. Enviar só o que mudou (e comprimir áreas
// chapadas) é o que torna o HUD fluido — ver README do agente.

import { ENCODING } from './protocol.js';

/** RGBA (Uint8ClampedArray/Buffer, 4 bytes por pixel) -> Uint16Array RGB565 */
export function rgbaToRgb565(rgba, pixelCount) {
  const out = new Uint16Array(pixelCount);
  for (let i = 0, p = 0; p < pixelCount; i += 4, p++) {
    out[p] = ((rgba[i] & 0xf8) << 8) | ((rgba[i + 1] & 0xfc) << 3) | (rgba[i + 2] >> 3);
  }
  return out;
}

export function rgb565ToRgba(src, pixelCount) {
  const out = Buffer.allocUnsafe(pixelCount * 4);
  for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
    const v = src[p];
    const r5 = (v >> 11) & 0x1f;
    const g6 = (v >> 5) & 0x3f;
    const b5 = v & 0x1f;
    // replica os bits altos para reexpandir sem escurecer os brancos
    out[i] = (r5 << 3) | (r5 >> 2);
    out[i + 1] = (g6 << 2) | (g6 >> 4);
    out[i + 2] = (b5 << 3) | (b5 >> 2);
    out[i + 3] = 255;
  }
  return out;
}

export function rgbToRgb565(r, g, b) {
  return ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
}

/** Uint16Array -> Buffer little-endian */
export function rgb565ToBuffer(src) {
  const out = Buffer.allocUnsafe(src.length * 2);
  for (let i = 0; i < src.length; i++) out.writeUInt16LE(src[i], i * 2);
  return out;
}

export function bufferToRgb565(buf) {
  const out = new Uint16Array(buf.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = buf.readUInt16LE(i * 2);
  return out;
}

/**
 * RLE: sequência de [count u8 (1..255)][cor u16LE].
 * Bom em HUD/gradiente chapado, ruim em foto ruidosa — por isso `encodeRegion`
 * compara com o raw e manda o menor dos dois.
 */
export function rleEncode(src) {
  const chunks = [];
  let i = 0;
  while (i < src.length) {
    const color = src[i];
    let run = 1;
    while (run < 255 && i + run < src.length && src[i + run] === color) run++;
    const b = Buffer.allocUnsafe(3);
    b[0] = run;
    b.writeUInt16LE(color, 1);
    chunks.push(b);
    i += run;
  }
  return Buffer.concat(chunks);
}

export function rleDecode(buf, pixelCount) {
  const out = new Uint16Array(pixelCount);
  let p = 0;
  for (let i = 0; i + 2 < buf.length + 0 && p < pixelCount; i += 3) {
    const run = buf[i];
    const color = buf.readUInt16LE(i + 1);
    const end = Math.min(p + run, pixelCount);
    out.fill(color, p, end);
    p = end;
  }
  return out;
}

/** Escolhe raw ou RLE, o que for menor. */
export function encodeRegion(pixels) {
  const raw = rgb565ToBuffer(pixels);
  const rle = rleEncode(pixels);
  return rle.length < raw.length
    ? { encoding: ENCODING.RLE565, data: rle }
    : { encoding: ENCODING.RAW565, data: raw };
}

export function decodeRegion(encoding, data, pixelCount) {
  return encoding === ENCODING.RLE565 ? rleDecode(data, pixelCount) : bufferToRgb565(data);
}

/**
 * Gira um framebuffer RGB565 em múltiplos de 90°, no sentido horário.
 *
 * É isto que sustenta a telinha montada de pé ou de cabeça para baixo: o HUD é
 * composto na área de desenho que o usuário vê (320×480 em pé) e girado aqui
 * para o formato nativo do painel (480×320) antes de virar bytes na serial.
 *
 * @returns {{ data: Uint16Array, width: number, height: number }} em 90°/270°
 *          os lados trocam de lugar.
 */
export function rotateFramebuffer(src, width, height, degrees = 0) {
  const deg = (((Math.round(degrees / 90) * 90) % 360) + 360) % 360;
  if (deg === 0) return { data: src, width, height };

  const out = new Uint16Array(width * height);

  if (deg === 180) {
    const last = width * height - 1;
    for (let i = 0; i <= last; i++) out[i] = src[last - i];
    return { data: out, width, height };
  }

  // 90° e 270° trocam os lados do retângulo.
  const outWidth = height;
  const outHeight = width;

  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const source = deg === 90
        ? (height - 1 - x) * width + y   // horário
        : x * width + (width - 1 - y);   // anti-horário (270° horário)
      out[y * outWidth + x] = src[source];
    }
  }

  return { data: out, width: outWidth, height: outHeight };
}

/** Recorta um retângulo de um framebuffer RGB565. */
export function cropRegion(frame, frameWidth, { x, y, width, height }) {
  const out = new Uint16Array(width * height);
  for (let row = 0; row < height; row++) {
    const src = (y + row) * frameWidth + x;
    out.set(frame.subarray(src, src + width), row * width);
  }
  return out;
}

/**
 * Compara dois framebuffers e devolve retângulos que cobrem o que mudou,
 * agrupando em faixas de `blockSize` linhas para não gerar centenas de regiões
 * minúsculas (cada uma custa 13 bytes de cabeçalho).
 */
export function diffRegions(prev, next, width, height, blockSize = 16) {
  if (!prev) return [{ x: 0, y: 0, width, height }];

  const regions = [];
  let bandStart = -1;

  const flush = (endRow) => {
    if (bandStart < 0) return;
    regions.push({ x: 0, y: bandStart, width, height: endRow - bandStart });
    bandStart = -1;
  };

  for (let y = 0; y < height; y += blockSize) {
    const rows = Math.min(blockSize, height - y);
    const from = y * width;
    const to = from + rows * width;

    let changed = false;
    for (let i = from; i < to; i++) {
      if (prev[i] !== next[i]) { changed = true; break; }
    }

    if (changed) {
      if (bandStart < 0) bandStart = y;
    } else {
      flush(y);
    }
  }
  flush(height);
  return regions;
}
