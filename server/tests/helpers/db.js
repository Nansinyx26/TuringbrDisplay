import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { conectar, desconectar } from '../../src/config/db.js';

let servidor = null;

export async function subirBancoEmMemoria() {
  servidor = await MongoMemoryServer.create();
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
