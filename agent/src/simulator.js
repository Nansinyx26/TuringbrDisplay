// Dispositivo virtual: consome o mesmo fluxo de bytes que o firmware real
// receberia, reconstrói o framebuffer e sabe exportar PNG.
//
// É o que permite validar o pipeline inteiro (render -> delta -> RLE -> serial)
// sem a telinha plugada, e serve de especificação executável para o firmware:
// se o simulador mostra certo, o firmware que seguir o mesmo parser mostra igual.

import { createCanvas } from '@napi-rs/canvas';
import {
  FrameParser, CMD, STATUS,
  encodeFrame, buildInfo, buildAck,
  parseFrameFull, parseFrameDelta
} from './protocol.js';
import { decodeRegion, rgb565ToRgba } from './pixels.js';

export class DeviceSimulator {
  constructor({ width = 480, height = 320, fwVersion = 1 } = {}) {
    this.width = width;
    this.height = height;
    this.fwVersion = fwVersion;
    this.framebuffer = new Uint16Array(width * height);
    this.parser = new FrameParser();
    this.brightness = 100;
    this.orientation = 0;
    this.asleep = false;
    this.stats = { framesFull: 0, framesDelta: 0, regions: 0, bytesIn: 0, unknownCmd: 0 };
    this.onReply = null; // (Buffer) => void
  }

  reply(buf) {
    if (this.onReply) this.onReply(buf);
  }

  /** Alimenta bytes crus vindos da "serial". */
  write(chunk) {
    this.stats.bytesIn += chunk.length;
    for (const frame of this.parser.push(chunk)) {
      this.handle(frame);
    }
  }

  handle({ cmd, seq, payload }) {
    switch (cmd) {
      case CMD.HELLO:
        this.reply(encodeFrame(CMD.INFO, buildInfo({
          width: this.width, height: this.height, fwVersion: this.fwVersion
        }), seq));
        return;

      case CMD.SET_BRIGHTNESS:
        this.brightness = Math.max(0, Math.min(100, payload[0]));
        break;

      case CMD.SET_ORIENTATION:
        this.orientation = payload[0] & 0x03;
        break;

      case CMD.CLEAR:
        this.framebuffer.fill(payload.readUInt16LE(0));
        break;

      case CMD.FRAME_FULL: {
        const r = parseFrameFull(payload);
        this.blit(r);
        this.stats.framesFull++;
        this.stats.regions++;
        break;
      }

      case CMD.FRAME_DELTA: {
        const regions = parseFrameDelta(payload);
        for (const r of regions) this.blit(r);
        this.stats.framesDelta++;
        this.stats.regions += regions.length;
        break;
      }

      case CMD.SLEEP:
        this.asleep = true;
        break;

      case CMD.WAKE:
        this.asleep = false;
        break;

      default:
        this.stats.unknownCmd++;
        this.reply(encodeFrame(CMD.ACK, buildAck(seq, STATUS.BAD_CMD), seq));
        return;
    }

    this.reply(encodeFrame(CMD.ACK, buildAck(seq, STATUS.OK), seq));
  }

  blit({ x, y, width, height, encoding, data }) {
    if (x + width > this.width || y + height > this.height) {
      throw new Error(`região fora da tela: ${x},${y} ${width}x${height}`);
    }
    const pixels = decodeRegion(encoding, data, width * height);
    for (let row = 0; row < height; row++) {
      this.framebuffer.set(
        pixels.subarray(row * width, (row + 1) * width),
        (y + row) * this.width + x
      );
    }
  }

  /** O que a tela está exibindo, como PNG (com o brilho aplicado). */
  toPNG() {
    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');
    const rgba = rgb565ToRgba(this.framebuffer, this.framebuffer.length);

    if (this.brightness < 100 || this.asleep) {
      const k = this.asleep ? 0 : this.brightness / 100;
      for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] *= k; rgba[i + 1] *= k; rgba[i + 2] *= k;
      }
    }

    const img = ctx.createImageData(this.width, this.height);
    img.data.set(rgba);
    ctx.putImageData(img, 0, 0);
    return canvas.toBuffer('image/png');
  }
}

/**
 * Transporte de teste: liga um agente ao simulador em memória, com um teto de
 * throughput para imitar o gargalo real do USB CDC (~1 MB/s em Full Speed).
 */
export class LoopbackTransport {
  constructor(device, { bytesPerSecond = 1_000_000 } = {}) {
    this.device = device;
    this.bytesPerSecond = bytesPerSecond;
    this.connected = true;
    this.inflight = 0;
    this.device.onReply = (buf) => this.onData?.(buf);
    this.onData = null;
  }

  /** Resolve depois do tempo que o link levaria de verdade para escoar os bytes. */
  async send(buf) {
    this.inflight += buf.length;
    const ms = (buf.length / this.bytesPerSecond) * 1000;
    await new Promise((r) => setTimeout(r, ms));
    this.device.write(buf);
    this.inflight -= buf.length;
    return buf.length;
  }

  async close() {
    this.connected = false;
  }
}
