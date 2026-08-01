// Sincronização da configuração do painel com o MongoDB Atlas, via API.
//
// Substitui o `syncToDatabase` que só fingia salvar (setTimeout + evento).
// Regras que valem aqui:
//
//  1. Offline-first: o LocalStorage continua sendo a fonte que a tela lê. A
//     nuvem é cópia. Se a API estiver fora, o painel funciona igual.
//  2. Nada de gravar antes de ler: ao abrir, primeiro puxamos a config da
//     nuvem; só depois as alterações começam a subir. Sem isso, o estado
//     inicial local sobrescreveria a config boa que está no banco.
//  3. Escrita agrupada: trocar de tema dispara vários setState em sequência —
//     sobe uma vez só, depois do debounce.

import { ApiClient, Sessao } from './ApiClient';

// Com login, a config passa a ser da CONTA e acompanha a pessoa em qualquer
// máquina. Sem login, continua sendo do dispositivo (UUID no localStorage).
// A rota muda; o resto do fluxo — offline-first, ler antes de gravar, debounce
// — é o mesmo nos dois casos.
const logado = () => Boolean(Sessao.accessToken());

const DEVICE_KEY = 'turzx_device_id';
const SYNC_ENABLED = String(import.meta.env.VITE_CLOUD_SYNC ?? 'true').toLowerCase() !== 'false';
const DEVICE_NAME = import.meta.env.VITE_DEVICE_NAME || '';
const DEBOUNCE_MS = Number(import.meta.env.VITE_SYNC_DEBOUNCE_MS) || 1500;

const ehNavegador = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

let estado = {
  // 'desligado' | 'aguardando' | 'ok' | 'offline' | 'erro'
  status: SYNC_ENABLED && ApiClient.isConfigured() ? 'aguardando' : 'desligado',
  mensagem: SYNC_ENABLED && ApiClient.isConfigured()
    ? 'Sincronização com a nuvem pendente.'
    : 'Salvando só neste navegador (nuvem desligada no .env).',
  timestamp: null,
  revisao: null
};

let iniciado = false;
let pendente = null;      // última config aguardando subida
let temporizador = null;

function anunciar(parcial) {
  estado = { ...estado, ...parcial, timestamp: new Date() };
  if (!ehNavegador) return;
  // Mesmo evento que a Navbar já escutava — agora com estado de verdade.
  window.dispatchEvent(new CustomEvent('db-synced', { detail: { ...estado } }));
}

// Id estável por navegador. UUID é imprevisível de propósito: sem login
// (Fase 2 da API), ele é o que separa a config deste PC da de outro.
function idDoDispositivo() {
  if (!ehNavegador) return null;
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = (crypto.randomUUID?.() || `turzx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
      .replace(/[^A-Za-z0-9_-]/g, '');
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function traduzirFalha(erro) {
  if (erro?.codigo === 'SEM_CONEXAO' || erro?.codigo === 'TEMPO_ESGOTADO') {
    return { status: 'offline', mensagem: 'Nuvem fora do ar — salvo só neste navegador.' };
  }
  if (erro?.codigo === 'BANCO_INDISPONIVEL') {
    return { status: 'offline', mensagem: 'Banco indisponível — salvo só neste navegador.' };
  }
  if (erro?.codigo === 'MUITAS_ESCRITAS') {
    return { status: 'erro', mensagem: 'Muitas gravações seguidas; a nuvem pediu uma pausa.' };
  }
  return { status: 'erro', mensagem: erro?.mensagem || 'Falha ao salvar na nuvem.' };
}

export const CloudSync = {
  DEVICE_KEY,

  estaLigado: () => SYNC_ENABLED && ApiClient.isConfigured() && ehNavegador,

  idDoDispositivo,

  estadoAtual: () => ({ ...estado }),

  // Puxa a config da nuvem. Devolve null quando não há nada salvo, a nuvem
  // está fora, ou a sincronização está desligada — o painel segue com o local.
  async iniciar() {
    if (!CloudSync.estaLigado()) {
      iniciado = true;
      return null;
    }

    try {
      if (logado()) {
        const dados = await ApiClient.get('/users/me/preferencias');
        anunciar({ status: 'ok', mensagem: 'Config carregada da sua conta.' });
        return dados?.preferencias ?? null;
      }

      const dados = await ApiClient.get(`/config/${idDoDispositivo()}`);
      anunciar({
        status: 'ok',
        revisao: dados?.revisao ?? null,
        mensagem: `Config carregada da nuvem (revisão ${dados?.revisao ?? '?'}).`
      });
      return dados?.config ?? null;
    } catch (erro) {
      if (erro?.codigo === 'CONFIG_NAO_ENCONTRADA') {
        // Primeiro acesso deste dispositivo: nada na nuvem ainda, e isso é
        // normal — a primeira gravação cria o documento.
        anunciar({ status: 'ok', mensagem: 'Dispositivo novo: a config será criada na nuvem.' });
        return null;
      }
      anunciar(traduzirFalha(erro));
      return null;
    } finally {
      iniciado = true;
      // Alterações que chegaram durante a leitura sobem agora.
      if (pendente) CloudSync.agendar(pendente);
    }
  },

  // Agenda a subida da config (agrupando chamadas seguidas).
  agendar(config) {
    if (!CloudSync.estaLigado()) return;
    pendente = config;
    if (!iniciado) return;               // regra 2: nada de gravar antes de ler

    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      const alvo = pendente;
      pendente = null;
      CloudSync.enviar(alvo).catch(() => {});
    }, DEBOUNCE_MS);
  },

  // Sobe imediatamente (usado pelo debounce e por "salvar agora").
  async enviar(config) {
    if (!CloudSync.estaLigado() || !config) return false;

    try {
      if (logado()) {
        // Substitui o syncToDatabase() que o painel só simulava.
        await ApiClient.put('/users/me/preferencias', { preferencias: config });
        anunciar({ status: 'ok', mensagem: 'Salvo na sua conta.' });
        return true;
      }

      const dados = await ApiClient.put(`/config/${idDoDispositivo()}`, {
        config,
        ...(DEVICE_NAME ? { nome: DEVICE_NAME } : {}),
        origem: 'painel-web'
      });
      anunciar({
        status: 'ok',
        revisao: dados?.revisao ?? null,
        mensagem: `Salvo na nuvem (revisão ${dados?.revisao ?? '?'}).`
      });
      return true;
    } catch (erro) {
      anunciar(traduzirFalha(erro));
      return false;
    }
  },

  // Remove a cópia da nuvem; o LocalStorage permanece.
  async apagarNaNuvem() {
    if (!CloudSync.estaLigado()) return false;
    try {
      await ApiClient.del(`/config/${idDoDispositivo()}`);
      anunciar({ status: 'ok', revisao: null, mensagem: 'Config removida da nuvem.' });
      return true;
    } catch (erro) {
      if (erro?.codigo === 'CONFIG_NAO_ENCONTRADA') return true;
      anunciar(traduzirFalha(erro));
      return false;
    }
  }
};
