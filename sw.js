// SGPC: este service worker apenas se desliga a si próprio e apaga cópias antigas.
// Assim o telemóvel vai sempre buscar a versão mais recente do site à rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const ks = await caches.keys();
  await Promise.all(ks.map(k => caches.delete(k)));
  await self.registration.unregister();
  const cs = await self.clients.matchAll({ type: 'window' });
  cs.forEach(c => c.navigate(c.url));
})()));
