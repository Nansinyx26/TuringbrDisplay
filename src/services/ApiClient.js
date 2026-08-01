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

const RAW_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const TIMEOUT_MS = 8000;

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

export const ApiClient = {
  baseUrl: BASE_URL,

  // Sem VITE_API_URL o painel roda offline: nada de fetch para lugar nenhum.
  isConfigured: () => Boolean(BASE_URL),

  async request(caminho, { method = 'GET', body, signal } = {}) {
    if (!BASE_URL) {
      throw erroDeApi('API_NAO_CONFIGURADA', 'VITE_API_URL não está definida no .env do painel.');
    }

    // AbortController próprio para o timeout, encadeado com o signal de fora.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });

    let resposta;
    try {
      resposta = await fetch(`${BASE_URL}${caminho}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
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
      throw erroDeApi(
        erro.codigo || `HTTP_${resposta.status}`,
        erro.mensagem || `A API respondeu ${resposta.status}.`,
        { status: resposta.status, detalhes: erro.detalhes || [] }
      );
    }

    return corpo?.dados ?? null;
  },

  get: (caminho, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'GET' }),
  put: (caminho, body, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'PUT', body }),
  del: (caminho, opcoes) => ApiClient.request(caminho, { ...opcoes, method: 'DELETE' }),

  // Checagem barata de disponibilidade — /ping não toca no banco.
  async ping() {
    await ApiClient.request('/ping');
    return true;
  },

  // /health diz também o estado do Mongo ('up' | 'down' | 'conectando').
  health: () => ApiClient.get('/health')
};
