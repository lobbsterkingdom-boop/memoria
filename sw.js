/* Never cache memories, audio, profiles, API responses or authenticated pages. */
const BASE = '/memoria/';
const CACHE = 'memoria-web-help-d5d50208ed05';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([`${BASE}offline.html`])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('memoria-web-help-') && key !== CACHE).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE) ||
      url.pathname.startsWith(`${BASE}api/`) || event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(async () => {
    const fallback = await caches.match(`${BASE}offline.html`);
    return fallback || new Response('Keine Internetverbindung. Bitte erneut versuchen.', { status: 503 });
  }));
});
