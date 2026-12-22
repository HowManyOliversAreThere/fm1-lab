// Generated from src/sw.js by build.mjs. Saves the whole app on first visit, then serves it without a network.
const CACHE = 'fm1-lab-457b2ee97f';
const FILES = ['./', './index.html', './app.js', './style.css', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(async f => { const r = await fetch(f + '?v=457b2ee97f', { cache: 'reload' }); if (!r.ok) throw new Error(f); return [f, r]; })).then(all => Promise.all(all.map(([f, r]) => c.put(f, r))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fm1-lab-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.endsWith('/version.json')) return; // always from the network
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await c.match('./index.html') : undefined) ?? fetch(e.request)));
});
