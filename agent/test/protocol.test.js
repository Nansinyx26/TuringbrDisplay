import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FrameParser, CMD, ENCODING, encodeFrame, crc16,
  buildFrameFull, buildFrameDelta, buildInfo, buildAck,
  parseFrameFull, parseFrameDelta, parseInfo, parseAck,
  HEADER_SIZE
} from '../src/protocol.js';
import {
  rgbaToRgb565, rgb565ToRgba, rgb565ToBuffer, bufferToRgb565,
  rleEncode, rleDecode, encodeRegion, decodeRegion, diffRegions, cropRegion, rgbToRgb565,
  rotateFramebuffer
} from '../src/pixels.js';

test('encode/parse de ida e volta preserva cmd, seq e payload', () => {
  const payload = Buffer.from([1, 2, 3, 4, 5]);
  const frame = encodeFrame(CMD.SET_BRIGHTNESS, payload, 42);
  const parser = new FrameParser();
  const [got] = parser.push(frame);
  assert.equal(got.cmd, CMD.SET_BRIGHTNESS);
  assert.equal(got.seq, 42);
  assert.deepEqual(got.payload, payload);
});

test('parser remonta quadro partido byte a byte', () => {
  const frame = encodeFrame(CMD.HELLO, Buffer.alloc(0), 7);
  const parser = new FrameParser();
  const out = [];
  for (const byte of frame) out.push(...parser.push(Buffer.from([byte])));
  assert.equal(out.length, 1);
  assert.equal(out[0].cmd, CMD.HELLO);
});

test('parser separa múltiplos quadros num único chunk', () => {
  const a = encodeFrame(CMD.WAKE, Buffer.alloc(0), 1);
  const b = encodeFrame(CMD.SLEEP, Buffer.alloc(0), 2);
  const c = encodeFrame(CMD.CLEAR, Buffer.from([0, 0]), 3);
  const parser = new FrameParser();
  const out = parser.push(Buffer.concat([a, b, c]));
  assert.deepEqual(out.map((f) => f.cmd), [CMD.WAKE, CMD.SLEEP, CMD.CLEAR]);
});

test('quadro com CRC errado é descartado e o seguinte ainda é lido', () => {
  const bad = encodeFrame(CMD.WAKE, Buffer.from([9]), 1);
  bad[bad.length - 1] ^= 0xff; // corrompe o CRC
  const good = encodeFrame(CMD.SLEEP, Buffer.alloc(0), 2);
  const parser = new FrameParser();
  const out = parser.push(Buffer.concat([bad, good]));
  assert.equal(out.length, 1);
  assert.equal(out[0].cmd, CMD.SLEEP);
  assert.equal(parser.stats.badCrc, 1);
});

test('parser ressincroniza depois de lixo na linha', () => {
  const junk = Buffer.from([0x00, 0xff, 0xaa, 0x13, 0x37]);
  const frame = encodeFrame(CMD.WAKE, Buffer.alloc(0), 5);
  const parser = new FrameParser();
  const out = parser.push(Buffer.concat([junk, frame]));
  assert.equal(out.length, 1);
  assert.equal(out[0].seq, 5);
});

test('len absurdo não trava nem estoura memória', () => {
  const evil = Buffer.alloc(HEADER_SIZE + 2);
  evil[0] = 0xaa; evil[1] = 0x55; evil[2] = 1; evil[3] = CMD.FRAME_FULL;
  evil.writeUInt32LE(0xffffffff, 5);
  const good = encodeFrame(CMD.WAKE, Buffer.alloc(0), 9);
  const parser = new FrameParser();
  const out = parser.push(Buffer.concat([evil, good]));
  assert.equal(out.length, 1);
  assert.equal(out[0].seq, 9);
});

test('crc16 é estável e sensível a um bit', () => {
  const a = crc16(Buffer.from('turzx'));
  assert.equal(a, crc16(Buffer.from('turzx')));
  assert.notEqual(a, crc16(Buffer.from('turzy')));
});

test('payloads de FRAME_FULL / FRAME_DELTA / INFO / ACK vão e voltam', () => {
  const data = Buffer.from([1, 2, 3, 4]);
  const full = parseFrameFull(buildFrameFull({ x: 5, y: 6, width: 7, height: 8, encoding: ENCODING.RLE565, data }));
  assert.deepEqual([full.x, full.y, full.width, full.height, full.encoding], [5, 6, 7, 8, ENCODING.RLE565]);
  assert.deepEqual(full.data, data);

  const regions = [
    { x: 0, y: 0, width: 4, height: 2, encoding: ENCODING.RAW565, data: Buffer.from([1, 2, 3]) },
    { x: 8, y: 16, width: 2, height: 2, encoding: ENCODING.RLE565, data: Buffer.from([9]) }
  ];
  const back = parseFrameDelta(buildFrameDelta(regions));
  assert.equal(back.length, 2);
  assert.deepEqual(back[1].data, regions[1].data);
  assert.equal(back[1].y, 16);

  assert.deepEqual(parseInfo(buildInfo({ width: 480, height: 320, fwVersion: 3 })),
    { width: 480, height: 320, fwVersion: 3, features: 0 });
  assert.deepEqual(parseAck(buildAck(11, 2)), { seq: 11, status: 2 });
});

// ---------------------------------------------------------------------------

test('RGBA -> RGB565 -> RGBA mantém a cor dentro do erro de quantização', () => {
  const rgba = Buffer.from([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 128, 255, 255]);
  const back = rgb565ToRgba(rgbaToRgb565(rgba, 4), 4);
  assert.deepEqual([...back.subarray(0, 4)], [255, 255, 255, 255], 'branco continua branco');
  assert.deepEqual([...back.subarray(4, 8)], [0, 0, 0, 255], 'preto continua preto');
  assert.deepEqual([...back.subarray(8, 12)], [255, 0, 0, 255], 'vermelho puro sobrevive');
  for (let ch = 0; ch < 3; ch++) {
    assert.ok(Math.abs(back[12 + ch] - [0, 128, 255][ch]) <= 4, 'erro de canal <= 4/255');
  }
});

test('buffer LE de RGB565 vai e volta', () => {
  const px = new Uint16Array([0x0000, 0xffff, 0xf800, 0x07e0, 0x001f]);
  assert.deepEqual([...bufferToRgb565(rgb565ToBuffer(px))], [...px]);
});

test('RLE vai e volta e comprime área chapada', () => {
  const px = new Uint16Array(1000).fill(0xf800);
  const enc = rleEncode(px);
  assert.deepEqual([...rleDecode(enc, px.length)], [...px]);
  assert.ok(enc.length < px.length * 2 / 50, 'área chapada deve comprimir muito');
});

test('RLE respeita o teto de 255 por run', () => {
  const px = new Uint16Array(600).fill(0x1234);
  const enc = rleEncode(px);
  for (let i = 0; i < enc.length; i += 3) assert.ok(enc[i] >= 1 && enc[i] <= 255);
  assert.deepEqual([...rleDecode(enc, 600)], [...px]);
});

test('encodeRegion escolhe RLE em área chapada e raw em ruído', () => {
  const flat = new Uint16Array(500).fill(0x07e0);
  assert.equal(encodeRegion(flat).encoding, ENCODING.RLE565);

  const noisy = new Uint16Array(500);
  for (let i = 0; i < noisy.length; i++) noisy[i] = (i * 7919) & 0xffff;
  const enc = encodeRegion(noisy);
  assert.equal(enc.encoding, ENCODING.RAW565);
  assert.deepEqual([...decodeRegion(enc.encoding, enc.data, 500)], [...noisy]);
});

test('diffRegions: sem prev pede tela cheia; sem mudança pede nada', () => {
  const a = new Uint16Array(480 * 320);
  assert.deepEqual(diffRegions(null, a, 480, 320), [{ x: 0, y: 0, width: 480, height: 320 }]);
  assert.deepEqual(diffRegions(a, a.slice(), 480, 320), []);
});

test('diffRegions cobre só a faixa alterada', () => {
  const w = 480, h = 320;
  const prev = new Uint16Array(w * h);
  const next = prev.slice();
  for (let y = 100; y < 110; y++) for (let x = 0; x < w; x++) next[y * w + x] = 0xffff;

  const regions = diffRegions(prev, next, w, h, 16);
  assert.ok(regions.length >= 1);
  const covered = regions.reduce((s, r) => s + r.height, 0);
  assert.ok(covered < h / 4, `faixa deve ser pequena, veio ${covered} linhas`);
  for (let y = 100; y < 110; y++) {
    assert.ok(regions.some((r) => y >= r.y && y < r.y + r.height), `linha ${y} precisa estar coberta`);
  }
});

test('cropRegion recorta o retângulo certo', () => {
  const w = 8, h = 4;
  const frame = new Uint16Array(w * h);
  for (let i = 0; i < frame.length; i++) frame[i] = i;
  const out = cropRegion(frame, w, { x: 2, y: 1, width: 3, height: 2 });
  assert.deepEqual([...out], [10, 11, 12, 18, 19, 20]);
});

test('rgbToRgb565 casa com a conversão via RGBA', () => {
  const rgba = Buffer.from([200, 100, 50, 255]);
  assert.equal(rgbToRgb565(200, 100, 50), rgbaToRgb565(rgba, 1)[0]);
});

test('rotateFramebuffer 90° troca os lados e leva a primeira linha para a última coluna', () => {
  // 3x2 numerado:  0 1 2
  //                3 4 5
  const src = new Uint16Array([0, 1, 2, 3, 4, 5]);
  const { data, width, height } = rotateFramebuffer(src, 3, 2, 90);

  assert.equal(width, 2);
  assert.equal(height, 3);
  // Girando no sentido horário: a coluna da esquerda vira a linha de cima.
  assert.deepEqual([...data], [3, 0, 4, 1, 5, 2]);
});

test('rotateFramebuffer 270° é o inverso de 90°', () => {
  const src = new Uint16Array([0, 1, 2, 3, 4, 5]);
  const meio = rotateFramebuffer(src, 3, 2, 90);
  const volta = rotateFramebuffer(meio.data, meio.width, meio.height, 270);

  assert.equal(volta.width, 3);
  assert.equal(volta.height, 2);
  assert.deepEqual([...volta.data], [...src]);
});

test('rotateFramebuffer 180° mantém o formato e inverte a ordem', () => {
  const src = new Uint16Array([0, 1, 2, 3, 4, 5]);
  const { data, width, height } = rotateFramebuffer(src, 3, 2, 180);

  assert.equal(width, 3);
  assert.equal(height, 2);
  assert.deepEqual([...data], [5, 4, 3, 2, 1, 0]);
});

test('telinha de pé: 320x480 girado vira exatamente o painel 480x320', () => {
  const desenho = new Uint16Array(320 * 480);
  const { width, height } = rotateFramebuffer(desenho, 320, 480, 270);
  assert.equal(width, 480);
  assert.equal(height, 320);
});

test('rotação de 0° (ou lixo) devolve o quadro intacto, sem cópia', () => {
  const src = new Uint16Array([1, 2, 3, 4]);
  assert.equal(rotateFramebuffer(src, 2, 2, 0).data, src);
  assert.equal(rotateFramebuffer(src, 2, 2, 360).data, src);
});
