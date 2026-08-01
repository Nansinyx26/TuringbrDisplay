// LocalStorage (config), IndexedDB (blobs de vídeo) e sincronização com o
// MongoDB Atlas através da API (server/), configurada pelo .env.

import { CloudSync } from './CloudSync';

const STORAGE_KEY = 'video_theme_dashboard_config';
const DB_NAME = 'VideoThemeDB';
const STORE_NAME = 'custom_videos';

// Open IndexedDB for large blob storage (Uploaded videos)
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

// Mescla a config salva sobre os padrões atuais. Sem isso, qualquer config
// gravada por uma versão anterior (sem `hud`, `accessibility`, etc.) derruba o
// painel na primeira renderização ao ler uma chave inexistente.
function mergeWithDefaults(saved, defaults) {
  if (!saved || typeof saved !== 'object') return defaults;
  const out = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const savedValue = saved[key];
    if (savedValue === undefined || savedValue === null) continue;
    const defaultValue = defaults[key];
    const bothPlainObjects =
      typeof defaultValue === 'object' && !Array.isArray(defaultValue) &&
      typeof savedValue === 'object' && !Array.isArray(savedValue);
    out[key] = bothPlainObjects ? mergeWithDefaults(savedValue, defaultValue) : savedValue;
  }
  return out;
}

export const ThemeStorage = {
  mergeWithDefaults,

  // Load configuration from local storage, reconciled against current defaults
  loadConfig: (defaults) => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return mergeWithDefaults(JSON.parse(raw), defaults);
      }
    } catch (e) {
      console.error('Failed to load from LocalStorage:', e);
    }
    return defaults;
  },

  // Grava local (fonte que a tela lê) e agenda a subida para o banco.
  // A ordem importa: se a nuvem estiver fora, o painel não pode perder nada.
  saveConfig: (config) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) {
      console.error('Failed to save to LocalStorage:', e);
    }
    ThemeStorage.syncToDatabase(config);
  },

  // Sincroniza com o MongoDB Atlas via API. Sem VITE_API_URL (ou com
  // VITE_CLOUD_SYNC=false) vira no-op: o painel segue offline-first.
  syncToDatabase: (config) => CloudSync.agendar(config),

  // Puxa a config da nuvem no boot; null = usar o que já está local.
  pullFromDatabase: () => CloudSync.iniciar(),

  cloudStatus: () => CloudSync.estadoAtual(),

  // Store video file blob into IndexedDB
  saveVideoBlob: async (id, file) => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put({ id, blob: file, name: file.name, type: file.type });
        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e.target.error);
      });
    } catch (e) {
      console.error('Error saving video blob to IndexedDB:', e);
    }
  },

  // Get video blob URL from IndexedDB
  getVideoBlobUrl: async (id) => {
    try {
      const db = await openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => {
          if (req.result && req.result.blob) {
            resolve(URL.createObjectURL(req.result.blob));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      console.error('Error reading video blob from IndexedDB:', e);
      return null;
    }
  },

  // Download any serializable payload as a .json file
  downloadJSON: (payload, filename) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = href;
    downloadAnchor.download = filename;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(href);
  },

  // Export Theme settings as JSON
  exportConfigAsJSON: (config) => {
    ThemeStorage.downloadJSON(config, `theme-config-${Date.now()}.json`);
  },

  // Import JSON theme config
  importConfigFromJSON: (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('shape');
          }
          resolve(parsed);
        } catch {
          reject(new Error('Formato de arquivo JSON inválido.'));
        }
      };
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
      reader.readAsText(file);
    });
  }
};
