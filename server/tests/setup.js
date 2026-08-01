// A suíte NUNCA toca o Atlas. NODE_ENV=test faz o config/env.js aceitar
// segredos de teste, e cada arquivo sobe seu próprio Mongo em memória via
// tests/helpers/db.js.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
