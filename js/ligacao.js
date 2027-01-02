// Ligação ao Supabase, sessão guardada e cópia dos dados para usar sem internet.
// ====== CONFIGURAÇÃO (preencher, ver LEIA-ME.md) ======
const SUPABASE_URL = 'https://zvwkttuflgkjctnmyyea.supabase.co';
const SUPABASE_KEY = 'sb_publishable_62dHvjCEYEbrftTlEF3SMg_Sq3KOyDY';   // publishable / anon: pode estar na página
const DOMINIO = 'agentes.sgpc';                        // igual ao de config.py
// =======================================================

// Sessão: com "Manter sessão" fica guardada em IndexedDB (não em localStorage) e continua depois de fechar;
// sem isso fica só em sessionStorage e apaga-se ao fechar o separador.
try { localStorage.removeItem('sgpc-sessao'); localStorage.removeItem('sgpc-lembrar'); Object.keys(localStorage).filter((k) => k.startsWith('sb-')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* nada */ }
const IDB = (() => {
  let db = null;
  const abrir = () => db || (db = new Promise((ok, ko) => { try { const r = indexedDB.open(window.DEMO ? 'sgpc-demo' : 'sgpc', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); } catch (e) { ko(e); } }));
  const op = (modo, f) => abrir().then((d) => new Promise((ok, ko) => { const t = d.transaction('kv', modo); const st = t.objectStore('kv'); const r = f(st); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }));
  return {get: (k) => op('readonly', (st) => st.get(k)).catch(() => null), set: (k, v) => op('readwrite', (st) => st.put(v, k)).catch(() => null), del: (k) => op('readwrite', (st) => st.delete(k)).catch(() => null)};
})();
const lembrar = () => { try { return sessionStorage.getItem('sgpc-temp') !== '1'; } catch (e) { return true; } };
const ARMAZEM = {
  getItem: async (k) => { try { const v = sessionStorage.getItem(k); if (v != null) return v; } catch (e) { /* nada */ } return lembrar() ? ((await IDB.get(k)) ?? null) : null; },
  setItem: async (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* nada */ } if (lembrar()) await IDB.set(k, v); },
  removeItem: async (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* nada */ } await IDB.del(k); }
};
// ---------- Sem ligação: cópia dos dados no telemóvel ----------
// Cada leitura ao Supabase que corre bem fica guardada neste telemóvel (Cache do browser, "sgpc-dados-v1").
// Se a internet ou o servidor falharem, a página usa a última cópia e mostra o aviso "Sem ligação".
// O que escreve no servidor (trocas, alterações, Ferroviário) não tem cópia: falha até voltar a ligação.
// Só se guarda com "Manter sessão" ligado, e a cópia apaga-se ao sair da conta ou ao entrar outra pessoa.
const OFF = (() => {
  const CACHE = 'sgpc-dados-v1', INDICE = 'sgpc-dados-indice', DONO = 'sgpc-dados-dono';
  const ESPERA = 10000;   // ms: com a rede muito lenta, ao fim deste tempo mostra a cópia (e continua a esperar pela resposta)
  const ESPERA_CURTA = 1500;   // ms: o mesmo, depois de uma falha (para não esperar 10 s em cada pedido)
  // funções do Supabase que só leem (as outras escrevem e nunca vêm da cópia)
  const LEITURAS = new Set(['escala_do_dia', 'escala_do_dia_cat', 'escala_pessoa', 'escala_pessoa_cat', 'escala_pessoa_nacional', 'quem_faz', 'quem_faz_nacional', 'trocas_do_dia', 'servico_da_posicao', 'servico_da_posicao_cat', 'n_posicoes', 'escalas_coimbra_lista', 've_horas', 'categorias_resumo', 'agentes_por_categoria', 'procurar_colegas', 'pode_verificar_escalas']);
  const HDR = ['accept', 'range', 'prefer', 'accept-profile'];
  const st = {semAuth: false, semRede: false, desde: null, aviso: null, sonda: null};
  const pode = () => !window.DEMO && typeof caches !== 'undefined' && !!(window.crypto && crypto.subtle) && lembrar();
  const lerIndice = () => { try { return JSON.parse(localStorage.getItem(INDICE) || '{}'); } catch (e) { return {}; } };
  const gravarIndice = (x) => { try { localStorage.setItem(INDICE, JSON.stringify(x)); } catch (e) { /* cheio: fica sem índice */ } };
  const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const DATA_RE = /^(gte|lte|gt|lt)\.\d{4}-\d{2}-\d{2}/;
  // o que é: leitura (guarda e usa a cópia) ou outra coisa (vai sempre à rede)
  function descrever(url, metodo, headers, body) {
    let u; try { u = new URL(url); } catch (e) { return null; }
    if (!url.startsWith(SUPABASE_URL + '/rest/v1/')) return null;
    const cab = HDR.map((h) => h + '=' + (headers.get(h) || '')).join('&');
    const rpc = u.pathname.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
    if (rpc) {
      if (metodo !== 'POST' || !LEITURAS.has(rpc[1])) return null;
      let a = {}; try { a = JSON.parse(body || '{}') || {}; } catch (e) { return null; }
      const d = {exata: 'rpc ' + rpc[1] + ' ' + (body || '') + ' ' + cab, familia: null};
      if (a.p_ini && a.p_fim) {   // intervalo de dias: um mês, os 35 dias do widget…
        const resto = {...a}; delete resto.p_ini; delete resto.p_fim;
        d.familia = 'rpc ' + rpc[1] + ' ' + JSON.stringify(Object.keys(resto).sort().map((k) => [k, resto[k]])) + ' ' + cab; d.ini = a.p_ini; d.fim = a.p_fim;
      }
      return d;
    }
    if (metodo !== 'GET' && metodo !== 'HEAD') return null;
    const ps = [...u.searchParams.entries()].sort((x, y) => (x[0] + x[1]).localeCompare(y[0] + y[1]));
    // as tabelas pedem "data entre hoje-400 e hoje+400": muda todos os dias, por isso a família ignora essas datas
    const fam = ps.filter(([, v]) => !DATA_RE.test(v));
    return {exata: metodo + ' ' + u.pathname + '?' + new URLSearchParams(ps) + ' ' + cab, familia: fam.length !== ps.length ? metodo + ' ' + u.pathname + '?' + new URLSearchParams(fam) + ' ' + cab : null};
  }
  const chaveUrl = (h) => location.origin + '/__sgpc-dados/' + h;
  async function guardar(d, h, r) {
    try {
      const corpo = await r.arrayBuffer();
      const hs = new Headers(); r.headers.forEach((v, k) => { if (/^(content-type|content-range|preference-applied)$/i.test(k)) hs.set(k, v); });
      const agora = Date.now(); hs.set('x-sgpc-guardado', String(agora)); hs.set('x-sgpc-status', String(r.status));
      await (await caches.open(CACHE)).put(chaveUrl(h), new Response(corpo, {status: 200, headers: hs}));
      if (d.familia) {
        const fh = await hex(d.familia);
        const ix = lerIndice();   // ler e gravar o índice sem "await" no meio: várias páginas chegam ao mesmo tempo
        const l = (ix[fh] || []).filter((x) => x.h !== h); l.push({h, t: agora, ini: d.ini || null, fim: d.fim || null});
        ix[fh] = l.slice(-40); gravarIndice(ix);
      }
    } catch (e) { /* sem espaço ou cache indisponível: segue sem cópia */ }
  }
  const responder = (g) => {
    const t = +g.headers.get('x-sgpc-guardado') || Date.now();
    st.desde = st.desde == null ? t : Math.min(st.desde, t);
    const hs = new Headers(g.headers); hs.delete('x-sgpc-status');
    return g.arrayBuffer().then((b) => new Response(g.headers.get('x-sgpc-status') === '204' ? null : b, {status: +g.headers.get('x-sgpc-status') || 200, headers: hs}));
  };
  async function daCopia(d, h) {
    let c; try { c = await caches.open(CACHE); } catch (e) { return null; }
    const g = await c.match(chaveUrl(h));
    if (g) return responder(g);
    if (!d.familia) return null;
    const l = (lerIndice()[await hex(d.familia)] || []).slice().sort((a, b) => b.t - a.t);
    if (d.ini) {   // junta as cópias que cobrem estes dias (ex.: o mês do calendário a partir dos 35 dias do widget)
      const usar = l.filter((x) => x.ini && x.fim && x.ini <= d.fim && x.fim >= d.ini);
      const dias = new Map(); let t = Infinity, cabeca = null;
      for (const x of usar) {
        const r = await c.match(chaveUrl(x.h)); if (!r) continue;
        let rows; try { rows = await r.clone().json(); } catch (e) { continue; }
        if (!Array.isArray(rows)) continue;
        cabeca = cabeca || r; t = Math.min(t, +r.headers.get('x-sgpc-guardado') || Date.now());
        for (const y of rows) { const k = String(y && y.data || '').slice(0, 10); if (k >= d.ini && k <= d.fim && !dias.has(k)) dias.set(k, y); }
      }
      if (!cabeca) return null;
      st.desde = st.desde == null ? t : Math.min(st.desde, t);
      const rows = [...dias.values()].sort((a, b) => String(a.data).localeCompare(String(b.data)));
      return new Response(JSON.stringify(rows), {status: 200, headers: {'content-type': 'application/json'}});
    }
    for (const x of l) { const r = await c.match(chaveUrl(x.h)); if (r) return responder(r); }
    return null;
  }
  // a ligação falhou: aviso no topo
  function semLigacao() {
    if (!st.semRede) { st.semRede = true; if (!st.sonda) st.sonda = setInterval(sondar, 30000); }
    aviso();
  }
  function comLigacao() { if (st.semRede && !st.semAuth) { st.semRede = false; clearInterval(st.sonda); st.sonda = null; st.desde = null; aviso(); } }
  async function sondar() {
    try { const r = await fetch(SUPABASE_URL + '/auth/v1/health', {headers: {apikey: SUPABASE_KEY}, cache: 'no-store'}); if (r.ok) { clearInterval(st.sonda); st.sonda = null; aviso(true); } } catch (e) { /* continua sem ligação */ }
  }
  function aviso(voltou) {
    const app = $('ecra-app'); if (!app) return;
    let a = $('aviso-rede');
    if (!st.semRede) { if (a) a.hidden = true; return; }
    if (!a) {
      a = el('div', {id: 'aviso-rede', className: 'aviso-rede', role: 'status'});
      app.insertBefore(a, app.firstChild);
    }
    const quando = st.desde ? new Date(st.desde) : null;
    const q = quando ? ' de ' + quando.toLocaleDateString('pt-PT', {day: '2-digit', month: '2-digit'}) + ' às ' + quando.toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit'}) : '';
    const b = el('button', {type: 'button', className: 'btn', textContent: voltou ? 'Atualizar' : 'Tentar outra vez'});
    b.addEventListener('click', () => location.reload());
    a.classList.toggle('voltou', !!voltou);
    a.replaceChildren(el('div', {},
      el('b', {textContent: voltou ? 'A ligação voltou.' : 'Sem ligação.'}), ' ',
      el('span', {textContent: voltou ? 'Carrega em Atualizar para veres os dados mais recentes.' : 'Estás a ver a cópia guardada neste telemóvel' + q + '. Trocas, alterações e Ferroviário voltam quando houver ligação.'})), b);
    a.hidden = false;
  }
  addEventListener('online', () => { if (st.semRede) sondar(); });
  addEventListener('offline', () => { if (S && S.perfil) semLigacao(); });
  // o fetch que o Supabase usa
  async function buscar(input, init) {
    init = init || {};
    const url = String(input && input.url ? input.url : input);
    const metodo = String(init.method || (input && input.method) || 'GET').toUpperCase();
    const headers = new Headers(init.headers || (input && input.headers) || {});
    const d = pode() ? descrever(url, metodo, headers, typeof init.body === 'string' ? init.body : '') : null;
    if (!d) {
      try { const r = await fetch(input, init); if (r.status < 500) comLigacao(); return r; }
      catch (e) { if (e && e.name !== 'AbortError' && S && S.perfil && url.startsWith(SUPABASE_URL)) semLigacao(); throw falhou(e, url); }
    }
    const h = await hex(d.exata);
    const rede = fetch(input, init).then((r) => { if (r.ok) guardar(d, h, r.clone()); return r; });
    // já se sabe que a rede está mal: espera pouco antes de usar a cópia (a resposta, se chegar, atualiza a cópia na mesma)
    let t; const tempo = new Promise((ok) => { t = setTimeout(() => ok(null), st.semRede ? ESPERA_CURTA : ESPERA); });
    try {
      const r = await Promise.race([rede, tempo]);
      if (r && r.status < 500) { clearTimeout(t); comLigacao(); return r; }
      const g = await daCopia(d, h);
      if (g) { rede.catch(() => null); semLigacao(); return g; }
      clearTimeout(t);
      return r || await rede;
    } catch (e) {
      clearTimeout(t);
      if (e && e.name === 'AbortError') throw e;
      const g = await daCopia(d, h);
      if (g) { semLigacao(); return g; }
      throw falhou(e, url);
    }
  }
  // erro de rede nas leituras e escritas da base de dados: mensagem em português em vez de "TypeError: Failed to fetch"
  function falhou(e, url) {
    if (!e || e.name === 'AbortError' || !/\/(rest|functions)\/v1\//.test(url)) return e;
    const x = new Error('isto volta a funcionar quando houver internet'); x.name = 'Sem ligação'; return x;
  }
  return {
    fetch: buscar, st,
    // sessão que ficou guardada (para abrir com a cópia quando não dá para renovar a sessão sem rede)
    async sessaoGuardada() { try { const s = JSON.parse(await ARMAZEM.getItem('sgpc-sessao') || 'null'); return s && s.user && s.user.id ? s : null; } catch (e) { return null; } },
    entrarSemRede() { st.semAuth = true; semLigacao(); },
    async apagar() { try { localStorage.removeItem(INDICE); localStorage.removeItem(DONO); localStorage.removeItem('sgpc-dados-aquecido'); await caches.delete(CACHE); } catch (e) { /* nada */ } },
    // a cópia é de uma pessoa só: se entrar outra, começa do zero
    async dono(id) { let a = null; try { a = localStorage.getItem(DONO); } catch (e) { /* nada */ } if (a && a !== id) await this.apagar(); try { localStorage.setItem(DONO, id); } catch (e) { /* nada */ } },
    aviso,
    // com ligação, de 6 em 6 horas: guarda já o calendário (mês anterior a daqui a 2 meses) e o serviço de ontem a daqui a 7 dias,
    // para estarem no telemóvel mesmo que a pessoa não os tenha aberto
    async aquecer() {
      if (!pode() || st.semRede || st.semAuth || !S.perfil) return;
      const K = 'sgpc-dados-aquecido'; let ult = 0; try { ult = +localStorage.getItem(K) || 0; } catch (e) { /* nada */ }
      if (Date.now() - ult < 6 * 36e5) return;
      try { localStorage.setItem(K, String(Date.now())); } catch (e) { /* nada */ }
      const hoje = hojeIso(), mat = S.perfil.matricula, [a, m] = hoje.split('-').map(Number), ps = [];
      for (let i = -1; i <= 2; i++) {
        const d = new Date(Date.UTC(a, m - 1 + i, 1));
        const ini = d.toISOString().slice(0, 10), fim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
        ps.push(() => sb.rpc('escala_pessoa', {p_matricula: mat, p_ini: ini, p_fim: fim}));
      }
      for (let i = -1; i <= 7; i++) { const d = somaDias(hoje, i); ps.push(() => sb.rpc('escala_do_dia', {p_data: d}), () => sb.rpc('trocas_do_dia', {p_data: d, p_cat: minhaCat()})); }
      for (const p of ps) { if (st.semRede || !S.perfil) return; try { await p(); } catch (e) { return; } await new Promise((ok) => setTimeout(ok, 300)); }
    }
  };
})();
const sbVivo = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sgpc-sessao', storage: ARMAZEM}, global: {fetch: OFF.fetch}});
// sem rede e com a sessão por renovar, o Supabase ficaria ~30 s a tentar renová-la antes de cada leitura:
// nesse caso as leituras vão por este cliente sem sessão, que responde logo com a cópia guardada
let sbCopia = null;   // só se cria quando é preciso
const sb = new Proxy(sbVivo, {get(t, k) {
  let o = t;
  if (OFF.st.semAuth && !window.DEMO && (k === 'from' || k === 'rpc' || k === 'functions')) o = sbCopia || (sbCopia = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sgpc-copia'}, global: {fetch: OFF.fetch}}));
  const v = Reflect.get(o, k); return typeof v === 'function' ? v.bind(o) : v;
}});
