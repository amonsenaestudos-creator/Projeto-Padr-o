/*
 * Service Worker da Central de Rotina.
 *
 * Objetivo: o app instala e abre mesmo sem internet, sem servir versão velha.
 * - Precache do "shell" (HTML, manifest, ícones) na instalação.
 * - Assets com hash (/assets/*) em cache-first (nome muda a cada build).
 * - Navegação em network-first, caindo para o index.html em cache.
 * - Nada de cache para outras origens (clima, câmbio, feriados): são opcionais.
 * - Atualização só quando o usuário aceita o aviso ("Nova versão disponível").
 */
const VERSION = 'v2';
const CACHE = `central-rotina-${VERSION}`;
const SCOPE = self.registration.scope;

const SHELL = ['', 'index.html', 'manifest.webmanifest', 'icon.svg', 'favicon-32.png', 'icon-180.png', 'icon-192.png', 'icon-512.png']
  .map((path) => new URL(path, SCOPE).toString());

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await Promise.all(
        SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)),
      );
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('central-rotina-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function offlineFallback() {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem conexão · Central de Rotina</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1115;color:#e8eaf0;font:15px/1.6 system-ui,sans-serif;padding:24px}main{max-width:32rem;text-align:center}h1{font-size:1.15rem;margin:0 0 .5rem}p{color:#a7adba;margin:.25rem 0}a{display:inline-block;margin-top:1rem;padding:.7rem 1.1rem;border-radius:.75rem;background:#7c9cff;color:#0b0d12;font-weight:600;text-decoration:none}</style></head><body><main><h1>Sem conexão e sem cópia local desta página</h1><p>Seus dados continuam salvos neste aparelho. Assim que a internet voltar, esta tela abre normalmente.</p><a href="./">Tentar novamente</a></main></body></html>`;
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone()).catch(() => undefined);
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const shell = await cache.match(new URL('index.html', SCOPE).toString());
    if (shell) return shell;
    return offlineFallback();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) await cache.put(request, response.clone()).catch(() => undefined);
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response && response.ok) void cache.put(request, response.clone()).catch(() => undefined);
    return response;
  }).catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(SCOPE).pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (/\/assets\//.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
