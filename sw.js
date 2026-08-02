// Service Worker — AuraVision PWA (Offline Cache v2)
const CACHE_NAME = 'auravision-v3';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './pwa-192.png',
  './pwa-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Always fetch HTML dynamically first to prevent stale white screen issues
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }

  // A API NUNCA entra em cache. Servir feed, sessão ou notificação de um cache
  // offline mostraria dado velho como se fosse atual — e um 401 cacheado
  // deslogaria a pessoa sem motivo. Falhou, falhou: quem trata é a tela.
  if (event.request.url.includes('/api/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Mídia de terceiros: rede primeiro, cache como rede de segurança.
  if (event.request.url.includes('giphy.com') || event.request.url.includes('res.cloudinary.com')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
  } else {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
  }
});

