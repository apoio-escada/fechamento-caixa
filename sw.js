// Service worker do Fechamento de Caixa: abre o app mais rápido e mostra a última versão salva sem internet.
// Ao publicar uma versão nova, trocar o nome do CACHE.
const CACHE = 'fechamento-caixa-v37';
const ARQUIVOS = ['./', './index.html', './config.js?v=1.10.0', './adaptador.js?v=1.10.0', './calc.js?v=1.10.0', './pdv/leitor.js?v=1.8.1', './pdv/cofre.js?v=1.9.7', './verifica.js?v=1.17.0', '../parciais-venda/login-unico.js?v=1.2.2', './manifest.webmanifest', './icon-192.png', './icon-512.png', './logo-pichilau.png?v=1.6.0'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fechamento-caixa-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // servidor e bibliotecas: direto
  if (u.pathname.includes('/ocr/')) return;                                   // arquivo grande do leitor de prints: cache do navegador
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
