// SGPC: guarda uma cópia da página para abrir mesmo sem rede.
// Vai sempre primeiro à rede (assim aparece logo a versão nova); só usa a cópia se não houver rede.
// Os dados do Supabase nunca são guardados aqui.
const CACHE = 'sgpc-v1';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put(r, c)); }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }))
  );
});
