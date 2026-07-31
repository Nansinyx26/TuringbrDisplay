// Busca de mídia externa (opcional).
//
// O painel funciona 100% offline com o pacote nativo em /public/gifs. Este
// serviço é só uma camada extra: se o usuário colar uma chave própria do Giphy,
// a galeria ganha busca online. A antiga chave pública de demonstração
// ("dc6zaTOxFJmzC") foi banida pelo Giphy e devolve 403 BANNED, por isso nada
// aqui é assumido como disponível — sem chave válida o serviço se declara
// indisponível em vez de falhar silenciosamente.

const GIPHY_BASE = 'https://api.giphy.com/v1/gifs';
const KEY_STORAGE = 'turzx_giphy_api_key';

let cachedKey = null;

function readKey() {
  if (cachedKey !== null) return cachedKey;
  try {
    cachedKey = localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    cachedKey = '';
  }
  return cachedKey;
}

function mapGif(raw, index, fallbackTitle) {
  const original = raw.images?.original || {};
  const url = original.url || raw.images?.downsized_medium?.url || '';
  return {
    id: `giphy-${raw.id}`,
    title: raw.title?.trim() || `${fallbackTitle} #${index + 1}`,
    category: 'Online (Giphy)',
    url,
    previewUrl: raw.images?.fixed_height?.url || url,
    type: 'gif',
    isGif: true,
    isOnline: true,
    resolution: original.width ? `${original.width}×${original.height}` : '—',
    source: 'Giphy',
    sourceUrl: raw.url || '',
    tags: fallbackTitle
  };
}

async function giphyRequest(endpoint, params, fallbackTitle) {
  const key = readKey();
  if (!key) {
    const err = new Error('Nenhuma chave do Giphy configurada.');
    err.code = 'NO_KEY';
    throw err;
  }

  const query = new URLSearchParams({ api_key: key, rating: 'g', ...params });
  let res;
  try {
    res = await fetch(`${GIPHY_BASE}/${endpoint}?${query}`);
  } catch (cause) {
    const err = new Error('Sem conexão com o Giphy.');
    err.code = 'NETWORK';
    err.cause = cause;
    throw err;
  }

  const data = await res.json().catch(() => ({}));
  const status = data?.meta?.status ?? res.status;

  if (!res.ok || status >= 400) {
    const err = new Error(
      status === 403
        ? 'Chave do Giphy recusada (403). Gere uma nova em developers.giphy.com.'
        : `Giphy respondeu ${status}.`
    );
    err.code = status === 403 ? 'BAD_KEY' : 'HTTP';
    throw err;
  }

  return (data.data || [])
    .map((raw, i) => mapGif(raw, i, fallbackTitle))
    .filter((item) => item.url);
}

export const MediaFetchService = {
  isConfigured: () => Boolean(readKey()),

  getApiKey: () => readKey(),

  setApiKey: (key) => {
    cachedKey = (key || '').trim();
    try {
      if (cachedKey) {
        localStorage.setItem(KEY_STORAGE, cachedKey);
      } else {
        localStorage.removeItem(KEY_STORAGE);
      }
    } catch {
      // armazenamento indisponível: a chave vale só para esta sessão
    }
    return cachedKey;
  },

  searchGifs: (text, limit = 24) =>
    giphyRequest('search', { q: text, limit: String(limit), lang: 'pt' }, text),

  fetchTrending: (limit = 24) =>
    giphyRequest('trending', { limit: String(limit) }, 'Trending')
};
