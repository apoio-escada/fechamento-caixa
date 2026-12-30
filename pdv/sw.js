// Service worker do PDV Fechamento. Ao publicar uma versão nova, trocar o nome do CACHE.
const CACHE = 'pdv-fechamento-v24';
const ARQUIVOS = ['./', './index.html', './pdv.css?v=1.10.0', './pdv.js?v=1.10.0', './leitor.js?v=1.10.0', './arquivos.js?v=1.10.0', './cofre.js?v=1.10.0', './foguete.js?v=1.10.0', './imprime.js?v=1.10.0', './subir.html', './subir.js?v=1.10.0', '../config.js?v=1.10.0', '../../parciais-venda/login-unico.js?v=1.7.0', './manifest.webmanifest', './icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pdv-fechamento-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/ocr/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
