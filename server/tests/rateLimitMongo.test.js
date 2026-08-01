import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { subirBancoEmMemoria, derrubarBancoEmMemoria } from './helpers/db.js';
import { MongoRateLimitStore } from '../src/middleware/rateLimitMongo.js';

// Este store existe por causa do Vercel: com várias instâncias, o contador em
// memória do express-rate-limit vira um por instância e o limite fura.
describe('store de rate limit em Mongo', () => {
  let store;

  beforeAll(async () => {
    await subirBancoEmMemoria();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await mongoose.connection.db.collection('rate_limits').deleteMany({});
    store = new MongoRateLimitStore();
    store.init({ windowMs: 60_000 });
  });

  it('conta a partir de 1 e vai somando', async () => {
    expect((await store.increment('ip:abc')).totalHits).toBe(1);
    expect((await store.increment('ip:abc')).totalHits).toBe(2);
    expect((await store.increment('ip:abc')).totalHits).toBe(3);
  });

  it('conta cada chave separadamente', async () => {
    await store.increment('ip:abc');
    await store.increment('ip:abc');

    expect((await store.increment('ip:xyz')).totalHits).toBe(1);
  });

  it('é o MESMO contador para duas instâncias — o ponto do store externo', async () => {
    const instanciaA = new MongoRateLimitStore();
    const instanciaB = new MongoRateLimitStore();
    instanciaA.init({ windowMs: 60_000 });
    instanciaB.init({ windowMs: 60_000 });

    await instanciaA.increment('ip:compartilhado');
    await instanciaB.increment('ip:compartilhado');
    const terceiro = await instanciaA.increment('ip:compartilhado');

    // Em memória cada instância teria contado 1 e 1. Aqui o total é 3.
    expect(terceiro.totalHits).toBe(3);
  });

  it('não perde incremento sob chamadas simultâneas', async () => {
    // 20 requisições ao mesmo tempo: findOneAndUpdate é atômico, então nenhuma
    // pode ler o mesmo valor e gravar o mesmo +1.
    await Promise.all(Array.from({ length: 20 }, () => store.increment('ip:corrida')));

    const doc = await mongoose.connection.db.collection('rate_limits').findOne({ _id: 'ip:corrida' });
    expect(doc.total).toBe(20);
  });

  it('recomeça a contagem quando a janela expira', async () => {
    await store.increment('ip:janela');
    await store.increment('ip:janela');

    // Empurra a expiração para o passado, como o TTL faria.
    await mongoose.connection.db
      .collection('rate_limits')
      .updateOne({ _id: 'ip:janela' }, { $set: { expiraEm: new Date(Date.now() - 1000) } });

    expect((await store.increment('ip:janela')).totalHits).toBe(1);
  });

  it('decrement e resetKey funcionam', async () => {
    await store.increment('ip:reset');
    await store.increment('ip:reset');
    await store.decrement('ip:reset');

    expect((await store.increment('ip:reset')).totalHits).toBe(2);

    await store.resetKey('ip:reset');
    expect((await store.increment('ip:reset')).totalHits).toBe(1);
  });

  it('cria o índice TTL para a coleção se limpar sozinha', async () => {
    await store.increment('ip:ttl');

    const indices = await mongoose.connection.db.collection('rate_limits').indexes();
    const ttl = indices.find((i) => i.expireAfterSeconds !== undefined);

    expect(ttl).toBeDefined();
    expect(ttl.key).toHaveProperty('expiraEm');
  });

  it('libera a requisição quando o store falha — proteção não pode derrubar a API', async () => {
    const quebrado = new MongoRateLimitStore();
    quebrado.init({ windowMs: 60_000 });

    // Simula banco fora: sem conexão, o acesso à coleção lança.
    const dbOriginal = mongoose.connection.db;
    Object.defineProperty(mongoose.connection, 'db', { value: null, configurable: true });

    const resultado = await quebrado.increment('ip:sem-banco');

    Object.defineProperty(mongoose.connection, 'db', { value: dbOriginal, configurable: true });

    // Passa como se fosse a primeira requisição, em vez de estourar 500.
    expect(resultado.totalHits).toBe(1);
  });
});
