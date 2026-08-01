import mongoose from 'mongoose';
import { logger } from '../config/logger.js';

// Store de rate limit em MongoDB.
//
// Por que existe: o store padrão do express-rate-limit é um Map em memória. No
// Render free (uma instância) isso funciona. No Vercel, cada invocação pode
// cair numa instância diferente — com 5 instâncias vivas, um limite de 10/15min
// vira 50/15min na prática. O contador precisa ser compartilhado.
//
// Mongo em vez de Redis porque o Atlas já está aí: uma coleção pequena com TTL
// custa quase nada dos 512 MB do M0, e evita mais um serviço para manter.
const COLECAO = 'rate_limits';

let indicesProntos = false;

async function colecao() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('sem conexão com o Mongo');

  if (!indicesProntos) {
    // TTL limpa a janela expirada sozinho — sem job de faxina.
    await db
      .collection(COLECAO)
      .createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0 })
      .catch(() => {});
    indicesProntos = true;
  }
  return db.collection(COLECAO);
}

export class MongoRateLimitStore {
  constructor() {
    this.janelaMs = 60_000;
  }

  // O express-rate-limit chama isto passando as opções do limitador.
  init(opcoes) {
    this.janelaMs = opcoes.windowMs;
  }

  // Um findOneAndUpdate atômico por requisição: incrementa e devolve o total.
  // Sem transação e sem leitura prévia — duas requisições simultâneas não
  // podem ler o mesmo valor e gravar o mesmo +1.
  async increment(chave) {
    const agora = Date.now();
    const expiraEm = new Date(agora + this.janelaMs);

    try {
      const col = await colecao();
      const doc = await col.findOneAndUpdate(
        { _id: chave, expiraEm: { $gt: new Date(agora) } },
        { $inc: { total: 1 }, $setOnInsert: { expiraEm } },
        { upsert: true, returnDocument: 'after' }
      );

      return { totalHits: doc?.total ?? 1, resetTime: doc?.expiraEm ?? expiraEm };
    } catch (erro) {
      // Rate limit é proteção, não funcionalidade: se o store falhar, a
      // requisição passa. Derrubar a API inteira porque o contador caiu seria
      // trocar um problema pequeno por um grande.
      logger.warn({ err: erro }, 'Store de rate limit indisponível — requisição liberada');
      return { totalHits: 1, resetTime: expiraEm };
    }
  }

  async decrement(chave) {
    try {
      const col = await colecao();
      await col.updateOne({ _id: chave, total: { $gt: 0 } }, { $inc: { total: -1 } });
    } catch {
      /* ver comentário acima */
    }
  }

  async resetKey(chave) {
    try {
      const col = await colecao();
      await col.deleteOne({ _id: chave });
    } catch {
      /* ver comentário acima */
    }
  }
}
