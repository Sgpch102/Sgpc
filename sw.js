// SGPC: cópia do site no telemóvel, para a app abrir mesmo sem internet ou com o site em baixo.
// Com ligação vai sempre buscar a versão mais recente à rede (e guarda-a). Sem ligação usa a última cópia guardada.
// Os dados das escalas não passam por aqui: a página guarda-os à parte (cache "sgpc-dados-…", ver index.html).
const VERSAO = 'sgpc-site-v1';
const ESPERA = 6000;   // ms: se a rede não responder neste tempo, abre a cópia guardada
const SUPA_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const BASE = ['manifest.webmanifest', 'icones/icon-180.png?v=3', 'icones/icon-192.png', 'icones/icon-512.png', 'imagens/comboio.jpg', 'privacidade.html', 'termos.html', 'app/atualizar.js?v=2'];
// vídeos, a APK e o modo demonstração são grandes: não ficam guardados
const NAO_GUARDAR = /\.(mp4|webm|apk|aab|zip)$|demo-dados\.js$/i;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(VERSAO);
  await Promise.all(BASE.map((u) => c.add(new Request(u, {cache: 'reload'})).catch(() => null)));
  await fetch(INICIO, {cache: 'reload'}).then(guardarPagina).catch(() => null);
  try { const r = await fetch(SUPA_JS, {mode: 'no-cors', cache: 'reload'}); if (r.ok || r.type === 'opaque') await c.put(SUPA_JS, r); } catch (err) { /* fica para a próxima */ }
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const ks = await caches.keys();
  // apaga cópias antigas do site; a cache dos dados ("sgpc-dados-…") é da página e fica
  await Promise.all(ks.filter((k) => k !== VERSAO && !k.startsWith('sgpc-dados-')).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

// chave da cópia: a página principal fica sempre em "./", seja qual for o ?parâmetro
const INICIO = new URL('./', self.registration.scope).href;
const eInicio = (req, url) => req.mode === 'navigate' && url.pathname.replace(/\/index\.html$/, '/') === new URL(INICIO).pathname;
const chave = (req, url) => eInicio(req, url) ? INICIO : req.url;

// A página e os ficheiros dela (js/ e css/, com a versão no endereço) têm de ser da mesma versão. Por isso a página nova
// só substitui a guardada depois de todos os ficheiros dela estarem guardados; a seguir apagam-se os da versão anterior.
const DO_SITE = /\/(js|css)\/[\w-]+\.(js|css|json)$/;
// só se guarda um ficheiro que veio bem: com o tipo certo (não uma página de erro ou de login do Wi-Fi) e com conteúdo
async function inteiro(r) { return r.ok && !r.redirected && /javascript|css|json/i.test(r.headers.get('content-type') || '') && (await r.clone().text()).trim().length > 0; }
async function guardarPagina(r) {
  if (!r.ok) return;
  const c = await caches.open(VERSAO), html = await r.clone().text();
  const v = (html.match(/name="versao" content="versão ([^ "]+)/) || [])[1]; if (!v) return;
  const fs = [...new Set(html.match(/\b(js|css)\/[\w-]+\.(js|css)\b/g))].map((f) => new URL(f + '?v=' + v, INICIO).href);
  await Promise.all(fs.map(async (f) => { if (await c.match(f)) return; const x = await fetch(f); if (!(await inteiro(x))) throw new Error('veio estragado: ' + f); await c.put(f, x); }));
  await c.put(INICIO, r);
  for (const k of await c.keys()) if (DO_SITE.test(new URL(k.url).pathname) && !fs.includes(k.url) && !k.url.endsWith('.json?v=' + v)) await c.delete(k);
}

async function redePrimeiro(req, url, guardar = () => null) {
  const c = await caches.open(VERSAO);
  const k = chave(req, url);
  const nav = req.mode === 'navigate';
  const rede = (nav ? fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}) : fetch(req)).then(async (r) => {
    if (k === INICIO) {
      const p = guardarPagina(r.clone()); guardar(p);
      // versão nova que não veio inteira: abre a guardada, que está completa. Telemóvel sem espaço não conta, senão nunca atualizava
      const g = r.ok && await c.match(INICIO);
      if (g && !(await p.then(() => true, (err) => err.name === 'QuotaExceededError'))) return g;
    } else if (r && (r.ok || r.type === 'opaque')) c.put(k, r.clone()).catch(() => null);
    return r;
  });
  let t;
  const tempo = new Promise((ok) => { t = setTimeout(() => ok(null), ESPERA); });
  try {
    const r = await Promise.race([rede, tempo]);
    if (r && r.status < 500) { clearTimeout(t); return r; }
    // rede lenta (passou o tempo) ou servidor com erro: usa a cópia, se houver
    const g = await c.match(k, {ignoreSearch: nav}) || (nav ? await c.match(INICIO) : null);
    if (g) { rede.catch(() => null); return g; }
    clearTimeout(t);
    return r || await rede;
  } catch (err) {
    clearTimeout(t);
    const g = await c.match(k, {ignoreSearch: nav}) || (nav ? await c.match(INICIO) : null);
    if (g) return g;
    throw err;
  }
}

// ficheiros com a versão no endereço nunca mudam: se já estão guardados, não é preciso ir à rede
async function copiaPrimeiro(req) {
  const c = await caches.open(VERSAO), g = await c.match(req.url); if (g) return g;
  const r = await fetch(req); if (await inteiro(r.clone()).catch(() => false)) await c.put(req.url, r.clone()).catch(() => null);
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.url === SUPA_JS) { e.respondWith(redePrimeiro(req, url)); return; }
  if (url.origin !== self.location.origin) return;   // Supabase e outros: a página trata disso
  if (NAO_GUARDAR.test(url.pathname) || req.headers.has('range')) return;
  if (DO_SITE.test(url.pathname) && url.searchParams.has('v')) { e.respondWith(copiaPrimeiro(req)); return; }
  e.respondWith(redePrimeiro(req, url, (p) => e.waitUntil(p.catch(() => null))));
});

// ---------- Notificações (enviadas pela função "notificacoes" do Supabase) ----------
self.addEventListener('push', (e) => {
  let a = {}; try { a = e.data.json() || {}; } catch (err) { /* aviso sem texto */ }
  e.waitUntil(self.registration.showNotification(a.titulo || 'SGPC', {body: a.texto || '', tag: a.tag || undefined, icon: 'icones/icon-192.png', lang: 'pt-PT', data: {url: a.url || './'}}));
});
// tocar no aviso abre a app (ou passa para ela, se já estiver aberta); só endereços do próprio site
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const u = new URL((e.notification.data || {}).url || './', self.registration.scope), alvo = u.origin === self.location.origin ? u.href : INICIO;
  e.waitUntil((async () => {
    const js = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const j = js.find((x) => new URL(x.url).pathname === new URL(INICIO).pathname);
    if (j) { await j.focus(); return; }
    await self.clients.openWindow(alvo);
  })());
});
