// Cria/atualiza os índices de TODOS os models no banco da MONGODB_URI.
//
// O config/db.js sobe com `autoIndex: false` de propósito: deixar o Mongoose
// recriar índice a cada boot queima o teto de operações do cluster M0. Então a
// criação é explícita e roda aqui — no deploy ou à mão.
//
// Uso:  npm run indexes        (dentro de server/)

import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { conectar, desconectar } from '../src/config/db.js';

// Importar cada model registra o schema no mongoose. O barrel importa todos —
// model que não estiver listado em src/models/index.js nunca ganha índice.
import '../src/models/index.js';

async function main() {
  const alvo = env.MONGODB_URI.replace(/\/\/[^@]+@/, '//***:***@');
  console.log(`[indexes] conectando em ${alvo}`);
  await conectar();

  const nomes = Object.keys(mongoose.models);
  if (nomes.length === 0) {
    console.warn('[indexes] nenhum model registrado — nada a fazer.');
    return;
  }

  for (const nome of nomes) {
    const model = mongoose.models[nome];
    const antes = await model.collection.indexes().catch(() => []);
    // syncIndexes remove índices órfãos além de criar os que faltam.
    await model.syncIndexes();
    const depois = await model.collection.indexes();
    console.log(
      `[indexes] ${nome}: ${antes.length} → ${depois.length} `
      + `(${depois.map((i) => i.name).join(', ')})`
    );
  }
}

main()
  .then(() => console.log('[indexes] concluído.'))
  .catch((erro) => {
    console.error('[indexes] falhou:', erro?.message ?? erro);
    if (erro?.dica) console.error('[indexes] dica:', erro.dica);
    process.exitCode = 1;
  })
  .finally(async () => {
    await desconectar().catch(() => {});
  });
