// Protocolo serial da telinha (definido por nós — opção (a) da spec: hardware
// próprio / firmware nosso). O firmware de referência em firmware/ implementa
// o lado receptor exatamente destes bytes.
//
// Quadro:
//   0xAA 0x55 | ver u8 | cmd u8 | seq u8 | len u32LE | payload[len] | crc16 u16LE
//
// O CRC cobre de `ver` até o fim do payload. `seq` volta no ACK para o host
// saber qual comando foi confirmado.

export const MAGIC0 = 0xaa;
export const MAGIC1 = 0x55;
export const VERSION = 1;
export const HEADER_SIZE = 9; // magic(2) + ver + cmd + seq + len(4)
export const MAX_PAYLOAD = 1 << 22; // 4 MiB — trava de sanidade contra len corrompido

export const CMD = {
  HELLO: 0x01,
  INFO: 0x02,
  SET_BRIGHTNESS: 0x10,
  SET_ORIENTATION: 0x11,
  FRAME_FULL: 0x20,
  FRAME_DELTA: 0x21,
  CLEAR: 0x30,
  SLEEP: 0x40,
  WAKE: 0x41,
  ACK: 0x50
};

export const CMD_NAME = Object.fromEntries(Object.entries(CMD).map(([k, v]) => [v, k]));

export const ENCODING = { RAW565: 0, RLE565: 1 };

export const STATUS = { OK: 0, BAD_CRC: 1, BAD_CMD: 2, BAD_ARGS: 3, BUSY: 4 };

// CRC16-CCITT (poly 0x1021, init 0xFFFF) — barato o suficiente para um MCU
const CRC_TABLE = (() => {
  const table = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    table[i] = crc;
  }
  return table;
})();

export function crc16(buf, start = 0, end = buf.length) {
  let crc = 0xffff;
  for (let i = start; i < end; i++) {
    crc = ((crc << 8) ^ CRC_TABLE[((crc >> 8) ^ buf[i]) & 0xff]) & 0xffff;
  }
  return crc;
}

export function encodeFrame(cmd, payload = Buffer.alloc(0), seq = 0) {
  const body = Buffer.allocUnsafe(HEADER_SIZE + payload.length + 2);
  body[0] = MAGIC0;
  body[1] = MAGIC1;
  body[2] = VERSION;
  body[3] = cmd;
  body[4] = seq & 0xff;
  body.writeUInt32LE(payload.length, 5);
  payload.copy(body, HEADER_SIZE);
  // CRC de `ver` até o fim do payload
  const crc = crc16(body, 2, HEADER_SIZE + payload.length);
  body.writeUInt16LE(crc, HEADER_SIZE + payload.length);
  return body;
}

// ---------------------------------------------------------------------------
// Construtores de payload
// ---------------------------------------------------------------------------

export function buildFrameFull({ x = 0, y = 0, width, height, encoding, data }) {
  const head = Buffer.allocUnsafe(9);
  head.writeUInt16LE(x, 0);
  head.writeUInt16LE(y, 2);
  head.writeUInt16LE(width, 4);
  head.writeUInt16LE(height, 6);
  head[8] = encoding;
  return Buffer.concat([head, data]);
}

export function buildFrameDelta(regions) {
  const parts = [];
  const count = Buffer.allocUnsafe(2);
  count.writeUInt16LE(regions.length, 0);
  parts.push(count);
  for (const r of regions) {
    const head = Buffer.allocUnsafe(13);
    head.writeUInt16LE(r.x, 0);
    head.writeUInt16LE(r.y, 2);
    head.writeUInt16LE(r.width, 4);
    head.writeUInt16LE(r.height, 6);
    head[8] = r.encoding;
    head.writeUInt32LE(r.data.length, 9);
    parts.push(head, r.data);
  }
  return Buffer.concat(parts);
}

export function buildU8(value) {
  return Buffer.from([value & 0xff]);
}

export function buildClear(rgb565) {
  const b = Buffer.allocUnsafe(2);
  b.writeUInt16LE(rgb565 & 0xffff, 0);
  return b;
}

export function buildInfo({ width, height, fwVersion = 1, features = 0 }) {
  const b = Buffer.allocUnsafe(6);
  b.writeUInt16LE(width, 0);
  b.writeUInt16LE(height, 2);
  b[4] = fwVersion;
  b[5] = features;
  return b;
}

export function buildAck(seq, status = STATUS.OK) {
  return Buffer.from([seq & 0xff, status & 0xff]);
}

// ---------------------------------------------------------------------------
// Leitores de payload
// ---------------------------------------------------------------------------

export function parseFrameFull(payload) {
  return {
    x: payload.readUInt16LE(0),
    y: payload.readUInt16LE(2),
    width: payload.readUInt16LE(4),
    height: payload.readUInt16LE(6),
    encoding: payload[8],
    data: payload.subarray(9)
  };
}

export function parseFrameDelta(payload) {
  const count = payload.readUInt16LE(0);
  const regions = [];
  let off = 2;
  for (let i = 0; i < count; i++) {
    const len = payload.readUInt32LE(off + 9);
    regions.push({
      x: payload.readUInt16LE(off),
      y: payload.readUInt16LE(off + 2),
      width: payload.readUInt16LE(off + 4),
      height: payload.readUInt16LE(off + 6),
      encoding: payload[off + 8],
      data: payload.subarray(off + 13, off + 13 + len)
    });
    off += 13 + len;
  }
  return regions;
}

export function parseInfo(payload) {
  return {
    width: payload.readUInt16LE(0),
    height: payload.readUInt16LE(2),
    fwVersion: payload[4],
    features: payload[5]
  };
}

export function parseAck(payload) {
  return { seq: payload[0], status: payload[1] };
}

// ---------------------------------------------------------------------------
// Parser incremental — a serial entrega pedaços arbitrários, então o parser
// precisa aguentar quadro partido ao meio e ressincronizar em lixo.
// ---------------------------------------------------------------------------

export class FrameParser {
  constructor() {
    this.buffer = Buffer.alloc(0);
    this.stats = { frames: 0, badCrc: 0, resyncs: 0 };
  }

  // Retorna um array de { cmd, seq, payload }
  push(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    const out = [];

    for (;;) {
      // procura o magic; descarta lixo à frente
      let start = 0;
      while (start + 1 < this.buffer.length &&
             !(this.buffer[start] === MAGIC0 && this.buffer[start + 1] === MAGIC1)) {
        start++;
      }
      if (start > 0) {
        this.stats.resyncs++;
        this.buffer = this.buffer.subarray(start);
      }
      if (this.buffer.length < HEADER_SIZE) break;

      const len = this.buffer.readUInt32LE(5);
      if (len > MAX_PAYLOAD) {
        // len absurdo => quadro corrompido; pula o magic e ressincroniza
        this.stats.resyncs++;
        this.buffer = this.buffer.subarray(2);
        continue;
      }

      const total = HEADER_SIZE + len + 2;
      if (this.buffer.length < total) break; // aguarda mais bytes

      const expected = this.buffer.readUInt16LE(HEADER_SIZE + len);
      const actual = crc16(this.buffer, 2, HEADER_SIZE + len);

      if (expected === actual) {
        out.push({
          version: this.buffer[2],
          cmd: this.buffer[3],
          seq: this.buffer[4],
          payload: Buffer.from(this.buffer.subarray(HEADER_SIZE, HEADER_SIZE + len))
        });
        this.stats.frames++;
        this.buffer = this.buffer.subarray(total);
      } else {
        this.stats.badCrc++;
        this.buffer = this.buffer.subarray(2); // ressincroniza após o magic ruim
      }
    }

    return out;
  }
}
