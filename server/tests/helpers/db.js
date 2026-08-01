import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { conectar, desconectar } from '../../src/config/db.js';

// Replica set de um nó, não instância avulsa: transação multi-documento só
// existe em replica set, e o Atlas M0 é réplica de 3 nós. Testar contra um
// standalone esconderia justamente o caminho do download (criar o registro e
// incrementar o contador têm que cair juntos ou não cair).
let servidor = null;

export async function subirBancoEmMemoria() {
  servidor = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await conectar(servidor.getUri('auravision_test'));
  return servidor;
}

export async function derrubarBancoEmMemoria() {
  await desconectar();
  await servidor?.stop();
  servidor = null;
}

export async function limparColecoes() {
  const colecoes = await mongoose.connection.db.collections();
  await Promise.all(colecoes.map((c) => c.deleteMany({})));
}
