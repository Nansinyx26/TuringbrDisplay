// Entrypoint de processo longo (Render e desenvolvimento local).
// O Vercel NÃO usa este arquivo — lá o entrypoint é api/index.js.

import { app, PREFIXO_API } from './app.js';
import { env, avisosDeConfiguracao } from './config/env.js';
import { logger } from './config/logger.js';
import { conectar, desconectar } from './config/db.js';

for (const aviso of avisosDeConfiguracao()) {
  logger.warn(`[config] ${aviso}`);
}

// O servidor sobe mesmo se o Mongo demorar: /health responde com db:'down' e o
// health check da plataforma consegue distinguir "processo morto" de "banco fora".
conectar().catch((erro) => {
  logger.error({ err: erro, dica: erro?.dica }, 'Não foi possível conectar ao Mongo no boot');
});

const servidor = app.listen(env.PORT, () => {
  logger.info(
    { porta: env.PORT, ambiente: env.NODE_ENV },
    `AuraVision API no ar em ${env.API_URL}${PREFIXO_API}/health`
  );
});

// O Render manda SIGTERM em todo deploy. Nada de dado pode depender só deste
// caminho (no Vercel ele não existe) — aqui é só cortesia de encerramento.
async function encerrar(sinal) {
  logger.info({ sinal }, 'Encerrando o servidor');
  const prazo = setTimeout(() => process.exit(1), 10_000);
  prazo.unref();

  await new Promise((resolve) => servidor.close(resolve));
  await desconectar().catch(() => {});
  process.exit(0);
}

process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));

process.on('unhandledRejection', (motivo) => {
  logger.error({ err: motivo }, 'Promise rejeitada sem tratamento');
});
