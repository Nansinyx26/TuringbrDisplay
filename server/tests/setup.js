// A suíte NUNCA toca o Atlas e NUNCA lê o .env de quem roda: o config/env.js
// pula o dotenv quando NODE_ENV=test, e os valores que a suíte precisa ficam
// fixados aqui. Foi isso que impediu uma flag mudada na máquina de alguém de
// quebrar o teste na máquina dos outros.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

// O google-auth-library é mockado nos testes, mas o googleService recusa com
// 503 quando não há client ID configurado — então ele precisa existir.
process.env.GOOGLE_CLIENT_ID = 'client-id-de-teste.apps.googleusercontent.com';

// As rotas de job recusam quando CRON_SECRET está vazio — que é o correto em
// produção, e por isso a suíte precisa de um valor.
process.env.CRON_SECRET = 'segredo-de-cron-para-teste';

// Comportamento padrão da suíte: conta local ligada e verificação exigida.
// tests/authSemSmtp.test.js sobrescreve no próprio arquivo (cada um roda em
// processo separado).
process.env.AUTH_SOMENTE_GOOGLE = 'false';
process.env.EXIGIR_VERIFICACAO_EMAIL = 'true';
