// Conexão com o MongoDB Atlas (cluster Free M0).
//
// O cache global é o que faz este arquivo funcionar nos dois destinos: em
// processo longo (Render) roda uma vez; no serverless (Vercel) a mesma
// instância reaproveita a conexão entre invocações em vez de abrir uma nova a
// cada requisição — que é o erro clássico que estoura o limite de conexões.

import mongoose from 'mongoose';
import { env } from './env.js';
import { logger, LIMITE_QUERY_LENTA_MS } from './logger.js';

mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

// Sem Performance Advisor no M0: registramos nós mesmos toda query lenta.
mongoose.set('debug', (colecao, metodo, ...args) => {
  const inicio = Date.now();
  process.nextTick(() => {
    const duracao = Date.now() - inicio;
    if (duracao >= LIMITE_QUERY_LENTA_MS) {
      logger.warn({ colecao, metodo, duracao, filtro: args[0] }, 'Query lenta no Mongo');
    }
  });
});

let promessaConexao = globalThis.__auravisionMongoose ?? null;

export async function conectar(uri = env.MONGODB_URI) {
  if (promessaConexao) return promessaConexao;

  registrarEventos();

  promessaConexao = mongoose
    .connect(uri, {
      // Serverless: várias instâncias × pool grande estoura as conexões do M0.
      maxPoolSize: env.SERVERLESS ? 3 : 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
      // Sempre false: índices são criados por scripts/syncIndexes.mjs. Deixar o
      // Mongoose recriá-los a cada boot queima o teto de 100 ops/s do M0.
      autoIndex: false
    })
    .catch((erro) => {
      // Libera o cache para que a próxima requisição possa tentar de novo.
      promessaConexao = null;
      globalThis.__auravisionMongoose = null;
      throw enriquecerErro(erro);
    });

  globalThis.__auravisionMongoose = promessaConexao;
  return promessaConexao;
}

export async function desconectar() {
  if (!promessaConexao) return;
  promessaConexao = null;
  globalThis.__auravisionMongoose = null;
  await mongoose.disconnect();
}

const ESTADOS = ['down', 'up', 'conectando', 'desconectando', 'indisponível'];

export function estadoDoBanco() {
  return ESTADOS[mongoose.connection.readyState] ?? 'indisponível';
}

export function bancoConectado() {
  return mongoose.connection.readyState === 1;
}

let eventosRegistrados = false;

function registrarEventos() {
  if (eventosRegistrados) return;
  eventosRegistrados = true;

  mongoose.connection.on('connected', () => {
    logger.info({ banco: mongoose.connection.name }, 'Mongo conectado');
  });
  mongoose.connection.on('disconnected', () => {
    logger.warn('Mongo desconectado');
  });
  mongoose.connection.on('error', (erro) => {
    logger.error({ err: enriquecerErro(erro) }, 'Erro na conexão com o Mongo');
  });
}

// MongoServerSelectionError em produção quase sempre é uma destas duas coisas.
function enriquecerErro(erro) {
  if (erro?.name === 'MongoServerSelectionError') {
    erro.dica =
      'Falha ao selecionar o servidor. Verifique: 1) Network Access do Atlas liberando 0.0.0.0/0; ' +
      '2) cluster pausado por inatividade (o M0 pausa após 30 dias sem conexão); ' +
      '3) senha da URI correta e com encodeURIComponent se tiver caractere especial.';
  }
  return erro;
}
