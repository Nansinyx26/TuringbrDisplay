// Dump do banco — o M0 não tem backup automático.
//
//   node scripts/backup.mjs                    # dump em ./backups/<data>/
//   node scripts/backup.mjs --saida=/tmp/dump  # destino alternativo
//
// Precisa do mongodump instalado (MongoDB Database Tools). A GitHub Action
// semanal em .github/workflows/backup.yml roda isto e guarda o artifact.
//
// Restaurar:
//   mongorestore --uri="$MONGODB_URI" --drop --nsInclude='auravision.*' <pasta>

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { env } from '../src/config/env.js';

const saidaArg = /--saida=(\S+)/.exec(process.argv.join(' '))?.[1];
const carimbo = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const destino = resolve(saidaArg ?? `backups/${carimbo}`);

await mkdir(destino, { recursive: true });

// A URI tem senha: nunca imprimir.
const uriMascarada = env.MONGODB_URI.replace(/\/\/[^@]+@/, '//***:***@');
console.log(`[backup] ${uriMascarada} → ${destino}`);

const processo = spawn(
  'mongodump',
  [`--uri=${env.MONGODB_URI}`, `--out=${destino}`, '--gzip'],
  { stdio: ['ignore', 'inherit', 'pipe'] }
);

let erroStd = '';
processo.stderr.on('data', (c) => {
  const texto = String(c);
  erroStd += texto;
  // mongodump escreve o progresso normal em stderr; só mascaramos a URI.
  process.stderr.write(texto.replaceAll(env.MONGODB_URI, uriMascarada));
});

processo.on('error', (erro) => {
  if (erro.code === 'ENOENT') {
    console.error(
      '[backup] mongodump não encontrado. Instale o MongoDB Database Tools:\n' +
        '  https://www.mongodb.com/try/download/database-tools'
    );
  } else {
    console.error('[backup] falhou:', erro.message);
  }
  process.exitCode = 1;
});

processo.on('close', (codigo) => {
  if (codigo === 0) {
    console.log(`[backup] concluído em ${destino}`);
    console.log('[backup] restaurar: mongorestore --uri="$MONGODB_URI" --drop --gzip <pasta>');
  } else {
    console.error(`[backup] mongodump saiu com código ${codigo}`);
    if (erroStd.includes('Authentication failed')) {
      console.error('[backup] dica: senha da URI incorreta ou usuário sem permissão de leitura.');
    }
    process.exitCode = 1;
  }
});
