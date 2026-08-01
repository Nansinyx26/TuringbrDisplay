// Entrypoint serverless do Vercel. Nada de lógica aqui: o app já é exportado
// sem listen, e a conexão do Mongo fica em cache global (config/db.js), então
// a mesma instância reaproveita entre invocações.

import app from '../src/app.js';
import { conectar } from '../src/config/db.js';

// Dispara a conexão no cold start sem bloquear o export; as rotas que tocam o
// banco aguardam a mesma promessa em cache.
conectar().catch(() => {});

export default app;
