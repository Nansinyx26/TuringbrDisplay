#!/usr/bin/env node
// Detector de revisão da telinha Turing Smart Screen.
//
// Rev A, Rev B e Flagship falam protocolos diferentes. Este script descobre
// qual é a sua SEM adivinhar: ele tenta o handshake de cada revisão e mostra o
// que voltou na fita, byte a byte.
//
//   node src/detect.js                 # varre todas as portas
//   node src/detect.js --port COM5     # só uma porta
//   node src/detect.js --no-visual     # pula o teste que pisca a tela
//
// Como cada revisão se entrega:
//
//   Rev B / Flagship  respondem ao handshake com uma string ASCII legível
//                     (algo como "chs_35inch"). Prova definitiva, sem depender
//                     de você olhar para nada.
//
//   Rev A             não responde a comando nenhum — é mão única. Mas ela
//                     obedece SCREEN_OFF/SCREEN_ON (6 bytes cada), então a
//                     prova é visual: a tela pisca. Se piscou, é Rev A.
//
// Nada aqui é destrutivo: os comandos apagam/acendem o backlight e desenham um
// retângulo pequeno. Basta desconectar e reconectar para voltar ao normal.

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Empacotadores de comando, um por revisão
// ---------------------------------------------------------------------------

// Rev A: todo comando é um pacote de 6 bytes com o retângulo espremido em bits.
//   [0] x>>2                     [3] ((ex&63)<<2) + (ey>>8)
//   [1] ((x&3)<<6) + (y>>4)      [4] ey & 255
//   [2] ((y&15)<<4) + (ex>>6)    [5] comando
function comandoRevA(cmd, x = 0, y = 0, ex = 0, ey = 0) {
  const b = Buffer.alloc(6);
  b[0] = x >> 2;
  b[1] = ((x & 3) << 6) + (y >> 4);
  b[2] = ((y & 15) << 4) + (ex >> 6);
  b[3] = ((ex & 63) << 2) + (ey >> 8);
  b[4] = ey & 255;
  b[5] = cmd;
  return b;
}

const REV_A = {
  RESET: 101,
  CLEAR: 102,
  TO_BLACK: 103,
  SCREEN_OFF: 108,
  SCREEN_ON: 109,
  SET_BRIGHTNESS: 110,
  SET_ORIENTATION: 121,
  DISPLAY_BITMAP: 197
};

// Rev B: o handshake é o próprio byte de comando repetido 6 vezes, e o
// dispositivo responde com o modelo em ASCII.
const HELLO_REV_B = Buffer.from([0xca, 0xca, 0xca, 0xca, 0xca, 0xca]);

// Flagship: mesmo formato de 6 bytes, outro opcode de saudação.
const HELLO_FLAGSHIP = Buffer.from([0x01, 0xef, 0x69, 0x00, 0x00, 0x01]);

// ---------------------------------------------------------------------------
// Serial
// ---------------------------------------------------------------------------

async function carregarSerialPort() {
  try {
    const { SerialPort } = await import('serialport');
    return SerialPort;
  } catch {
    console.error('O pacote "serialport" não está instalado.');
    console.error('Rode:  cd agent && npm install\n');
    process.exit(1);
  }
}

async function abrir(SerialPort, caminho, baudRate = 115200) {
  const porta = new SerialPort({ path: caminho, baudRate, autoOpen: false });
  await new Promise((ok, falhou) => porta.open((e) => (e ? falhou(e) : ok())));

  let recebido = Buffer.alloc(0);
  porta.on('data', (pedaco) => {
    recebido = Buffer.concat([recebido, pedaco]);
  });

  return {
    porta,
    limpar: () => {
      recebido = Buffer.alloc(0);
    },
    lido: () => recebido,
    escrever: (buf) =>
      new Promise((ok, falhou) => {
        porta.write(buf, (e) => (e ? falhou(e) : porta.drain(() => ok())));
      }),
    fechar: () => new Promise((ok) => porta.close(() => ok()))
  };
}

// Mostra o que voltou de um jeito que dá para ler: hex + os trechos de texto.
function descreverResposta(buf) {
  if (!buf.length) return null;
  const hex = [...buf.subarray(0, 48)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
  const texto = buf.toString('latin1').replace(/[^\x20-\x7e]/g, '.');
  return {
    bytes: buf.length,
    hex: hex + (buf.length > 48 ? ` … (+${buf.length - 48} bytes)` : ''),
    texto
  };
}

// ---------------------------------------------------------------------------
// Sondas
// ---------------------------------------------------------------------------

async function sondarHandshake(link, nome, pacote, esperaMs = 1200) {
  link.limpar();
  await link.escrever(pacote);
  await espera(esperaMs);

  const resposta = descreverResposta(link.lido());
  if (!resposta) {
    console.log(`   ${nome.padEnd(20)} sem resposta`);
    return null;
  }

  console.log(`   ${nome.padEnd(20)} RESPONDEU — ${resposta.bytes} byte(s)`);
  console.log(`   ${' '.repeat(20)} hex   ${resposta.hex}`);
  console.log(`   ${' '.repeat(20)} ascii ${resposta.texto}`);
  return resposta;
}

// Rev A não fala. Então pedimos para ela piscar.
async function sondarRevAVisual(link) {
  console.log('   Rev A               piscando a tela 3x (olhe para a telinha)…');

  for (let i = 0; i < 3; i++) {
    await link.escrever(comandoRevA(REV_A.SCREEN_OFF));
    await espera(600);
    await link.escrever(comandoRevA(REV_A.SCREEN_ON));
    await espera(600);
  }

  // Segunda confirmação: um retângulo vermelho de 80x80 no canto superior
  // esquerdo. Pequeno de propósito — 12,8 KB sobem rápido mesmo num link lento.
  const L = 80;
  const vermelho = Buffer.alloc(L * L * 2);
  for (let i = 0; i < L * L; i++) {
    vermelho.writeUInt16LE(0xf800, i * 2); // RGB565 vermelho puro
  }
  await link.escrever(comandoRevA(REV_A.DISPLAY_BITMAP, 0, 0, L - 1, L - 1));
  await link.escrever(vermelho);
  await espera(800);
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------

function lerArgs(argv) {
  const args = { visual: true };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' || argv[i] === '-p') args.porta = argv[++i];
    else if (argv[i] === '--no-visual') args.visual = false;
    else if (argv[i] === '--baud') args.baud = Number(argv[++i]);
  }
  return args;
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  const SerialPort = await carregarSerialPort();

  console.log('\n=== Detector de telinha Turing Smart Screen ===\n');

  // --- 1. quais portas existem -------------------------------------------
  const todas = await SerialPort.list();
  if (!todas.length) {
    console.log('Nenhuma porta serial encontrada.\n');
    console.log('A telinha está plugada? Confira também:');
    console.log('  · cabo USB de DADOS (cabo só de carga não enumera nada)');
    console.log('  · driver USB-serial instalado (CH340 / CP210x / FTDI)');
    console.log('  · Gerenciador de Dispositivos > Portas (COM e LPT)\n');
    return;
  }

  console.log(`Portas encontradas (${todas.length}):\n`);
  for (const p of todas) {
    const id = p.vendorId && p.productId ? `VID:PID ${p.vendorId}:${p.productId}` : 'sem VID:PID';
    console.log(`  ${p.path.padEnd(12)} ${id.padEnd(22)} ${p.manufacturer || 'fabricante desconhecido'}`);
  }
  console.log('');

  const alvos = args.porta ? todas.filter((p) => p.path.toLowerCase() === args.porta.toLowerCase()) : todas;

  if (!alvos.length) {
    console.log(`A porta "${args.porta}" não está na lista acima.\n`);
    return;
  }

  const veredito = [];

  // --- 2. sondar cada porta ----------------------------------------------
  for (const p of alvos) {
    console.log(`--- ${p.path} ---`);

    let link;
    try {
      link = await abrir(SerialPort, p.path, args.baud || 115200);
    } catch (erro) {
      console.log(`   não abriu: ${erro.message}`);
      console.log('   (feche o app oficial da telinha e qualquer monitor serial)\n');
      continue;
    }

    try {
      const revB = await sondarHandshake(link, 'Rev B', HELLO_REV_B);
      const flagship = await sondarHandshake(link, 'Flagship', HELLO_FLAGSHIP);

      // Uma string ASCII de volta é a assinatura das revisões que conversam.
      const assinatura = [revB, flagship].find((r) => r && /chs|inch|turing/i.test(r.texto));

      if (assinatura) {
        const rev = revB && assinatura === revB ? 'Rev B' : 'Flagship';
        console.log(`\n   >>> ${p.path} respondeu como ${rev} <<<\n`);
        veredito.push({ porta: p.path, rev, prova: assinatura.texto });
        continue;
      }

      if (revB || flagship) {
        console.log('\n   Respondeu algo, mas sem assinatura conhecida.');
        console.log('   Me mande o hex acima que eu identifico.\n');
        veredito.push({ porta: p.path, rev: 'desconhecida', prova: (revB || flagship).hex });
        continue;
      }

      if (!args.visual) {
        console.log('   (teste visual pulado por --no-visual)\n');
        continue;
      }

      await sondarRevAVisual(link);

      const rl = createInterface({ input: stdin, output: stdout });
      const r = (await rl.question('   A telinha piscou ou apareceu um quadrado vermelho? [s/N] ')).trim().toLowerCase();
      rl.close();

      if (r === 's' || r === 'sim' || r === 'y') {
        console.log(`\n   >>> ${p.path} é Rev A <<<\n`);
        veredito.push({ porta: p.path, rev: 'Rev A', prova: 'reagiu ao teste visual' });
      } else {
        console.log('   Nada aconteceu — provavelmente não é a telinha.\n');
      }
    } finally {
      await link.fechar();
    }
  }

  // --- 3. veredito --------------------------------------------------------
  console.log('=== Resultado ===\n');
  if (!veredito.length) {
    console.log('Nenhuma porta se identificou como telinha Turing.\n');
    console.log('Se a telinha está plugada e acesa, me mande a lista de portas');
    console.log('acima (com VID:PID) que eu investigo.\n');
    return;
  }
  for (const v of veredito) {
    console.log(`  ${v.porta}  →  ${v.rev}`);
    console.log(`             prova: ${v.prova}\n`);
  }
  console.log('Me diga o resultado que eu implemento o protocolo certo.\n');
}

main().catch((erro) => {
  console.error('\n[detect] falhou:', erro?.message || erro);
  process.exitCode = 1;
});
