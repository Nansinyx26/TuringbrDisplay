// Cliente HTTP da API AuraVision (server/), configurado pelo .env do painel.
//
// O painel NUNCA fala com o MongoDB direto — a URI do Atlas mora em
// server/.env e só o servidor a enxerga. Aqui só existe a URL pública da API.
//
// Toda resposta da API usa o mesmo envelope:
//   sucesso: { ok: true,  dados: {...} }
//   erro:    { ok: false, erro: { codigo, mensagem, detalhes: [] } }
// Este módulo desembrulha `dados` e transforma `erro` numa exceção com
// `codigo` legível — quem chama nunca precisa olhar status HTTP cru.

const TIMEOUT_MS = 8000;

// Toda rota da API vive sob este prefixo (server/src/app.js: PREFIXO_API).
const PREFIXO_API = '/api/v1';

// VITE_API_URL só com o host — `https://minha-api.onrender.com` — é o erro de
// configuração mais fácil de cometer no painel do Vercel/Render, e o sintoma é
// enganoso: as chamadas viram /auth/refresh e /feed, a API responde 404 e o
// navegador reporta como falha de CORS. Completar o prefixo aqui evita o
// deploy quebrado; o aviso existe para a variável ser corrigida na origem.
function comPrefixo(base) {
  if (!base) return '';
  try {
    const url = new URL(base);
    if (url.pathname !== '/' && url.pathname !== '') return base;
  } catch {
    // Não é URL absoluta (caminho relativo, proxy): respeita o que veio.
    return base;
  }
  console.warn(
    `[ApiClient] VITE_API_URL não tem caminho — usando ${base}${PREFIXO_API}. `
    + `Ajuste a variável para "${base}${PREFIXO_API}" no painel do deploy.`
  );
  return `${base}${PREFIXO_API}`;
}

const RAW_BASE = comPrefixo((import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, ''));

// Rede de segurança para o deploy: o .env local aponta para
// http://localhost:3000, e um `npm run deploy` feito da máquina de dev
// publicaria esse valor no GitHub Pages — onde localhost é o PC de quem
// visita. Nessa combinação, melhor cair para o modo offline do que tentar
// falar com uma API que não existe (e ainda esbarrar em mixed content).
function baseUtilizavel(base) {
  if (!base) return '';
  if (typeof window === 'undefined') return base;

  const apiLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i.test(base);
  const paginaLocal = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

  if (apiLocal && !paginaLocal) {
    console.warn(
      '[ApiClient] VITE_API_URL aponta para localhost, mas a página está em '
      + `${window.location.hostname}. Sincronização com a nuvem desligada. `
      + 'Defina VITE_API_URL com a URL pública da API antes de publicar.'
    );
    return '';
  }
  return base;
}

const BASE_URL = baseUtilizavel(RAW_BASE);

function erroDeApi(codigo, mensagem, extra = {}) {
  const err = new Error(mensagem);
  err.codigo = codigo;
  Object.assign(err, extra);
  return err;
}

// ---------------------------------------------------------------------------
// sessão
// ---------------------------------------------------------------------------
// O access token vive só em memória: guardá-lo em localStorage o deixaria
// legível por qualquer script injetado na página. Quem sobrevive ao reload é o
// refresh token, no cookie httpOnly (ou em localStorage quando a API estiver
// em AUTH_REFRESH_TRANSPORT=body, porque Safari/ITP bloqueia cookie de
// terceiro).
const CHAVE_REFRESH = 'auravision_refresh';

let accessToken = null;
let aoPerderSessao = null;
// Uma renovação por vez: com 4 requisições recebendo 401 juntas, sem esta fila
// seriam 4 refresh simultâneos e três deles cairiam na detecção de reuso de
// token — que revoga a família inteira e desloga a pessoa.
let renovacaoEmAndamento = null;

export const Sessao = {
  definirAccessToken(token) {
    accessToken = token ?? null;
  },
  accessToken: () => accessToken,

  guardarRefresh(token) {
    if (!ehNavegador) return;
    if (token) localStorage.setItem(CHAVE_REFRESH, token);
  },
  lerRefresh: () => (ehNavegador ? localStorage.getItem(CHAVE_REFRESH) : null),
  limparRefresh() {
    if (ehNavegador) localStorage.removeItem(CHAVE_REFRESH);
  },

  limpar() {
    accessToken = null;
    Sessao.limparRefresh();
  },

  aoExpirar(callback) {
    aoPerderSessao = callback;
  },
  notificarExpiracao() {
    Sessao.limpar();
    aoPerderSessao?.();
  }
};

const ehNavegador = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

// Rotas que não devem tentar renovar em caso de 401 — senão o refresh que
// falhou dispararia outro refresh, em laço.
const SEM_RENOVACAO = ['/auth/refresh', '/auth/login', '/auth/register', '/auth/google'];

async function renovarSessao() {
  if (renovacaoEmAndamento) return renovacaoEmAndamento;

  renovacaoEmAndamento = (async () => {
    try {
      // Primeiro por cookie; se a API estiver no modo body (ou o navegador
      // tiver descartado o cookie de terceiro), manda o que guardamos.
      const dados = await ApiClient.request('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: Sessao.lerRefresh() ?? undefined },
        semRenovacao: true
      });

      Sessao.definirAccessToken(dados.accessToken);
      if (dados.refreshToken) Sessao.guardarRefresh(dados.refreshToken);
      return dados;
    } finally {
      renovacaoEmAndamento = null;
    }
  })();

  return renovacaoEmAndamento;
}

export const ApiClient = {
  baseUrl: BASE_URL,

  // Sem VITE_API_URL o painel roda offline: nada de fetch para lugar nenhum.
  isConfigured: () => Boolean(BASE_URL),

  // `comMeta: true` devolve { dados, meta } em vez de só `dados` — as listagens
  // paginadas precisam do meta.proximoCursor, que fica fora de `dados`.
  async request(caminho, { method = 'GET', body, signal, semRenovacao = false, comMeta = false } = {}) {
    if (!BASE_URL) {
      throw erroDeApi('API_NAO_CONFIGURADA', 'VITE_API_URL não está definida no .env do painel.');
    }

    // AbortController próprio para o timeout, encadeado com o signal de fora.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });

    const cabecalhos = {};
    if (body) cabecalhos['Content-Type'] = 'application/json';
    if (accessToken) cabecalhos.Authorization = `Bearer ${accessToken}`;

    let resposta;
    try {
      resposta = await fetch(`${BASE_URL}${caminho}`, {
        method,
        headers: Object.keys(cabecalhos).length ? cabecalhos : undefined,
        body: body ? JSON.stringify(body) : undefined,
        // O refresh token viaja em cookie httpOnly de outra origem.
        credentials: 'include',
        signal: controller.signal
      });
    } catch (causa) {
      // Rede fora, API dormindo (cold start) ou CORS barrando: tudo cai aqui.
      throw erroDeApi(
        causa?.name === 'AbortError' ? 'TEMPO_ESGOTADO' : 'SEM_CONEXAO',
        causa?.name === 'AbortError'
          ? 'A API demorou demais para responder.'
          : 'Não foi possível falar com a API. Ela está no ar e liberada no CORS?',
        { causa }
      );
    } finally {
      clearTimeout(timer);
    }

    // 204 e afins não têm corpo; /ping responde texto puro ("pong").
    const texto = await resposta.text();
    const ehJson = (resposta.headers.get('content-type') || '').includes('application/json');

    if (!ehJson) {
      if (resposta.ok) return texto;
      throw erroDeApi(`HTTP_${resposta.status}`, `A API respondeu ${resposta.status}.`, {
        status: resposta.status
      });
    }

    let corpo = null;
    if (texto) {
      try {
        corpo = JSON.parse(texto);
      } catch {
        throw erroDeApi('RESPOSTA_INVALIDA', 'A API respondeu algo que não é JSON.', {
          status: resposta.status
        });
      }
    }

    if (!resposta.ok || corpo?.ok === false) {
      const erro = corpo?.erro || {};

      // Access token venceu (ele dura 15 min): renova uma vez e repete a
      // requisição original. Quem chamou nem percebe.
      const podeRenovar =
        resposta.status === 401 &&
        !semRenovacao &&
        !SEM_RENOVACAO.some((rota) => caminho.startsWith(rota)) &&
        (accessToken || Sessao.lerRefresh());

      if (podeRenovar) {
        try {
          await renovarSessao();
          return await ApiClient.request(caminho, { method, body, signal, comMeta, semRenovacao: true });
        } catch {
          Sessao.notificarExpiracao();
        }
      }

      throw erroDeApi(
        erro.codigo || `HTTP_${resposta.status}`,
        erro.mensagem || `A API respondeu ${resposta.status}.`,
        { status: resposta.status, detalhes: erro.detalhes || [] }
      );
    }

    if (comMeta) return { dados: corpo?.dados ?? null, meta: corpo?.meta ?? {} };
    return corpo?.dados ?? null;
  },

  get: (caminho, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'GET' }),
  // Listagens paginadas: devolve { dados, meta }.
  lista: (caminho, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'GET', comMeta: true }),
  post: (caminho, body, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'POST', body }),
  put: (caminho, body, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'PUT', body }),
  patch: (caminho, body, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'PATCH', body }),
  del: (caminho, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'DELETE' }),

  // Checagem barata de disponibilidade — /ping não toca no banco.
  async ping() {
    await ApiClient.request('/ping');
    return true;
  },

  // /health diz também o estado do Mongo ('up' | 'down' | 'conectando').
  health: () => ApiClient.get('/health')
};
