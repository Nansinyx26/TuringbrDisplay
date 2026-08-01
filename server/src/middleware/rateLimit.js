import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { ipDaRequisicao, ipHash } from '../utils/ipHash.js';

// O store fica plugável de propósito: no Vercel, contagem em memória por
// instância fura o limite. Na Fase 9 isso troca para um store externo sem
// mexer em nenhuma rota.
function resolverStore() {
  if (env.RATE_LIMIT_STORE === 'memory') return undefined;
  // 'mongo' entra na Fase 9 (coleção com TTL). Até lá, cai no padrão.
  return undefined;
}

export function criarRateLimit({ janelaMs, maximo, codigo, mensagem }) {
  return rateLimit({
    windowMs: janelaMs,
    limit: maximo,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: resolverStore(),
    // Chave por usuário autenticado; anônimo, por hash do IP (nunca IP cru).
    keyGenerator: (req) => req.usuario?.id ?? ipHash(ipDaRequisicao(req)),
    // Sem limite na suíte: os testes disparam dezenas de chamadas de propósito.
    skip: () => env.ehTeste,
    handler: (_req, res) =>
      res.status(429).json({
        ok: false,
        erro: { codigo, mensagem, detalhes: [] }
      })
  });
}

const MINUTO = 60 * 1000;

export const limiteLeitura = criarRateLimit({
  janelaMs: 15 * MINUTO,
  maximo: 300,
  codigo: 'MUITAS_REQUISICOES',
  mensagem: 'Você fez muitas requisições. Aguarde alguns minutos e tente de novo.'
});
