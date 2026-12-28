// Yard Alert: segue o comboio com o GPS e diz a próxima estação, os metros que faltam, quilómetro (PK), velocidade máxima da linha (TVM) e avisos.
// As linhas (estações, PK e TVM) vêm do Supabase (função rede_linhas) e ficam guardadas no telemóvel, para funcionar sem rede.
const GPS_PADRAO = {m1: 1000, m2: 500, m3: 0, mv: 1000, mv2: 500, vmax: 0, pendular: false, sobe: false, excesso: true, voz: true, som: true, vibra: true};
const gpsDef = () => { let t = null; try { t = localStorage.getItem('gps-def'); } catch (e) { /* sem memória */ } return lerGuardado(GPS_PADRAO, t); };
const gpsGravaDef = (d) => { try { localStorage.setItem('gps-def', JSON.stringify(d)); } catch (e) { /* sem memória */ } };
// velocidades que cada pessoa acrescenta (afrouxamentos): só neste telemóvel
function gpsMeus() {
  let l = null; try { l = JSON.parse(localStorage.getItem('gps-meus') || '[]'); } catch (e) { /* estragado: fica vazio */ }
  return (Array.isArray(l) ? l : []).filter((x) => x && typeof x.n === 'string' && [x.i, x.f, x.v].every(Number.isFinite) && x.i < x.f && x.v >= 5 && x.v <= 220).slice(0, 50).map((x) => ({n: limpo(x.n, 60), i: x.i, f: x.f, v: x.v}));
}
const gpsGravaMeus = (l) => { try { localStorage.setItem('gps-meus', JSON.stringify(l)); } catch (e) { /* sem memória */ } };

// ---------- a rede: estações ligadas pelos quilómetros ----------
let REDE = null;
function montarRede(dados) {
  const pontos = new Map(), nomes = new Map();
  for (const [id, g] of Object.entries(dados.linhas)) {
    g.p.forEach(([cod, nome, pk, lat, lon], i) => {
      let p = pontos.get(cod);
      if (!p) { p = {cod, nome, lat, lon, viz: []}; pontos.set(cod, p); const k = gpsNorm(nome); if (!nomes.has(k)) nomes.set(k, cod); }
      if (p.lat == null && lat != null) { p.lat = lat; p.lon = lon; }
      if (!i) return;
      const a = g.p[i - 1]; const salto = (g.s || []).filter((s) => a[2] < s[0] && pk > s[1]).reduce((t, s) => t + s[1] - s[0], 0);
      const m = Math.round((pk - a[2] - salto) * 1000);
      p.viz.push({id, para: a[0], m, k0: pk, k1: a[2]}); pontos.get(a[0]).viz.push({id, para: cod, m, k0: a[2], k1: pk});
    });
  }
  return {linhas: dados.linhas, versao: dados.versao, tvm: dados.tvm || '', pontos, nomes};
}
async function carregarRede() {
  if (REDE) return REDE;
  const local = await IDB.get('rede-linhas').then((t) => t && JSON.parse(t)).catch(() => null);
  const buscar = async () => { const r = await sb.rpc('rede_linhas'); if (r.error || !r.data || !r.data.linhas) return null; IDB.set('rede-linhas', JSON.stringify(r.data)).catch(() => {}); return r.data; };
  // com cópia no telemóvel começa logo; a versão nova (se houver) fica para a próxima vez que abrir
  if (local && local.linhas) { buscar().catch(() => {}); REDE = montarRede(local); return REDE; }
  const d = await buscar().catch(() => null); if (d) REDE = montarRede(d);
  return REDE;
}
const GPS_ALIAS = {'LISBOA APOLONIA': 'LISBOA SANTA APOLONIA', 'SANTA APOLONIA': 'LISBOA SANTA APOLONIA', 'ORIENTE': 'LISBOA ORIENTE', 'ROSSIO': 'LISBOA ROSSIO', 'CAMPANHA': 'PORTO CAMPANHA', 'VILA NOVA DE GAIA': 'GAIA', 'VILA NOVA DE GAIA DEVESAS': 'GAIA', 'GAIA DEVESAS': 'GAIA', 'ALFARELOS': 'GRANJA DO ULMEIRO ALFARELOS', 'LUSO': 'LUSO BUCACO', 'VALADO NAZARE ALCOBACA': 'VALADO', 'MARTINGANCA MACEIRA': 'MARTINGANCA', 'VILA VELHA DE RODAO': 'RODAO', 'TUA': 'SAO MAMEDE DO TUA', 'CACEM': 'AGUALVA CACEM', 'SAO BENTO': 'PORTO SAO BENTO', 'PESO DA REGUA': 'REGUA', 'MARCO DE CANAVEZES': 'MARCO DE CANAVESES', 'RECESINHOS': 'RECEZINHOS', 'VACARICA': 'QUINTA DO VALONGO VACARICA', 'MONTE DE LOBOS': 'MONTE DOS LOBOS', 'ESPADANAL DA AZAMBUJA': 'ESPADANAL DE AZAMBUJA', 'SAO JOAO LOURE': 'SAO JOAO DE LOURE', 'CARVALHAL PORTELA': 'CARVALHAL DA PORTELA'};
const gpsNorm = (s) => geoNorm(s).replace(/\bSTO?\b/g, 'SANTO');
// estação da IP -> ponto da rede: pelo código ("94-35006") ou, se faltar, pelo nome
function acharPonto(rede, x) {
  const i = /^94-?(\d{1,5})$/.exec(String(x.id || '')); const c = i && i[1].padStart(5, '0'); if (c && rede.pontos.has(c)) return c;
  const n0 = gpsNorm(x.estacao); const n = GPS_ALIAS[n0] && rede.nomes.has(GPS_ALIAS[n0]) ? GPS_ALIAS[n0] : n0; if (!n) return null;
  if (rede.nomes.has(n)) return rede.nomes.get(n);
  // "ALBERGARIA" = "Albergaria dos Doze": só quando há uma única estação com todas essas palavras
  const ps = n.split(' '); const l = [...rede.nomes].filter(([k]) => { const ks = k.split(' '); return ps.every((p) => ks.some((q) => q === p || (p.length >= 4 && q.startsWith(p)))); });
  return l.length === 1 ? l[0][1] : null;
}
function caminhoRede(rede, de, para) {
  const dist = new Map([[de, 0]]), antes = new Map(), feito = new Set();
  for (;;) {
    let c = null, m = Infinity; for (const [k, v] of dist) if (!feito.has(k) && v < m) { m = v; c = k; }
    if (c == null) return null;
    if (c === para) break;
    feito.add(c);
    for (const v of rede.pontos.get(c).viz) { const n = m + v.m; if (n < (dist.get(v.para) ?? Infinity)) { dist.set(v.para, n); antes.set(v.para, [c, v]); } }
  }
  const r = []; let c = para; while (c !== de) { const [a, v] = antes.get(c); r.unshift(v); c = a; }
  return r;
}
// o horário guardado tem alguns comboios com as estações fora de ordem: põe por horas (e passa a meia-noite)
function ordenarHoras(ps) {
  const m = ps.map((x) => { const h = /(\d{1,2}):(\d{2})/.exec(x.prog || ''); return h ? +h[1] * 60 + +h[2] : null; }); if (m.includes(null)) return ps;
  const noite = Math.max(...m) - Math.min(...m) > 720; const t = m.map((x) => (noite && x < 720 ? x + 1440 : x));
  return ps.map((x, i) => [t[i], i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
// percurso do comboio: pontos com os metros desde a origem, e troços com a linha e os quilómetros
function montarRota(rede, paragens) {
  const pts = [], tro = [], faltam = []; let d = 0, ult = null;
  const poe = (cod, par, i) => { const p = rede.pontos.get(cod); pts.push({cod, nome: p.nome, lat: p.lat, lon: p.lon, d, par: par || null, i}); };
  paragens.forEach((x, i) => {
    const cod = acharPonto(rede, x); if (!cod) { faltam.push(x.estacao); return; }
    if (!ult) { poe(cod, x, i); ult = cod; return; }
    if (cod === ult) return;
    const cam = caminhoRede(rede, ult, cod); if (!cam) { faltam.push(x.estacao); return; }
    cam.forEach((v, k) => {
      const g = rede.linhas[v.id]; const sobe = v.k1 > v.k0; const d0 = d; d += v.m;
      const s = (g.s || []).find((y) => Math.min(v.k0, v.k1) < y[0] && Math.max(v.k0, v.k1) > y[1]);
      if (s) { const [m1, m2] = sobe ? [s[0], s[1]] : [s[1], s[0]]; const dm = d0 + Math.round(Math.abs(m1 - v.k0) * 1000); tro.push({id: v.id, n: g.n, sobe, k0: v.k0, k1: m1, d0, d1: dm}, {id: v.id, n: g.n, sobe, k0: m2, k1: v.k1, d0: dm, d1: d}); }
      else tro.push({id: v.id, n: g.n, sobe, k0: v.k0, k1: v.k1, d0, d1: d});
      poe(v.para, k === cam.length - 1 ? x : null, i);
    });
    ult = cod;
  });
  return {pts, tro, total: d, faltam};
}
// velocidades máximas ao longo do percurso: [{d0, d1, v, mot}], já com o limite do comboio e as da pessoa
function velocidadesRota(rede, rota, def, meus) {
  const out = []; const pend = def.pendular;
  for (const t of rota.tro) {
    const g = rede.linhas[t.id]; const lo = Math.min(t.k0, t.k1), hi = Math.max(t.k0, t.k1); if (hi <= lo) continue;
    const m = (k) => t.d0 + Math.abs(k - t.k0) / (hi - lo) * (t.d1 - t.d0);
    const cortes = [lo, hi]; const rs = [];
    for (const r of (t.sobe ? g.a : g.d) || []) { const i = Math.max(lo, Math.min(r[0], r[1])), f = Math.min(hi, Math.max(r[0], r[1])); if (f > i) { rs.push([i, f, pend ? r[3] : r[2], r[4]]); cortes.push(i, f); } }
    for (const x of meus) if (x.n === t.n) { const i = Math.max(lo, x.i), f = Math.min(hi, x.f); if (f > i) { rs.push([i, f, x.v, 'meu']); cortes.push(i, f); } }
    const cs = [...new Set(cortes)].sort((a, b) => a - b); const l = [];
    for (let i = 1; i < cs.length; i++) {
      const c = (cs[i - 1] + cs[i]) / 2; const val = rs.filter((r) => r[0] < c && r[1] > c).sort((a, b) => a[2] - b[2])[0];
      if (val) { const a = m(cs[i - 1]), b = m(cs[i]); l.push({d0: Math.min(a, b), d1: Math.max(a, b), v: def.vmax ? Math.min(val[2], def.vmax) : val[2], mot: val[3]}); }
    }
    out.push(...l.sort((a, b) => a.d0 - b.d0));
  }
  const j = []; for (const x of out) { const u = j[j.length - 1]; if (u && u.v === x.v && Math.abs(u.d1 - x.d0) < 2) u.d1 = x.d1; else j.push({...x}); }
  return j;
}
// ---------- onde está o telemóvel no percurso ----------
function projetar(rota, lat, lon, perto) {
  const ps = rota.pts.filter((p) => p.lat != null); const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110574; let m = null;
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], b = ps[i]; const ax = (a.lon - lon) * kx, ay = (a.lat - lat) * ky, bx = (b.lon - lon) * kx, by = (b.lat - lat) * ky;
    const vx = bx - ax, vy = by - ay, c2 = vx * vx + vy * vy; if (!c2) continue;
    const f = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / c2)); const fora = Math.hypot(ax + vx * f, ay + vy * f);
    // a meio do troço conta a proporção; perto de uma estação conta a distância a direito até ela, que aí é mais certa do que a proporção
    const da = Math.hypot(ax, ay), db = Math.hypot(bx, by); const w = Math.max(0, Math.min(1, (3000 - Math.min(da, db)) / 1500)); const meio = a.d + (b.d - a.d) * f;
    const d = f > 0 && f < 1 ? Math.max(a.d, Math.min(b.d, w * (da < db ? a.d + da : b.d - db) + (1 - w) * meio)) : meio;
    const nota = fora + (perto == null ? 0 : Math.min(3000, Math.abs(d - perto) * 0.2));
    if (!m || nota < m.nota) m = {d, fora, nota, corda: Math.sqrt(c2)};
  }
  // entre estações afastadas a linha faz curvas: aceita mais desvio nos troços compridos
  return m ? {...m, longe: m.fora > Math.max(1500, m.corda * 0.35)} : null;
}
function pkEm(rota, d) {
  const t = rota.tro.find((x) => d >= x.d0 && d <= x.d1) || (d <= 0 ? rota.tro[0] : rota.tro[rota.tro.length - 1]); if (!t) return null;
  const f = t.d1 > t.d0 ? Math.max(0, Math.min(1, (d - t.d0) / (t.d1 - t.d0))) : 0; return {n: t.n, pk: t.k0 + (t.k1 - t.k0) * f, sobe: t.sobe};
}
const txtPk = (k) => { const m = Math.round(Math.abs(k) * 1000); return (k < 0 && m ? '-' : '') + Math.floor(m / 1000) + ',' + String(m % 1000).padStart(3, '0'); };
// "850 m", "2 350 m", "12,4 km"
function txtMetros(m) { m = Math.max(0, m); if (m >= 10000) return (Math.round(m / 100) / 10).toFixed(1).replace('.', ',') + ' km'; const r = Math.round(m / 10) * 10; return (r >= 1000 ? Math.floor(r / 1000) + ' ' + String(r % 1000).padStart(3, '0') : r) + ' m'; }
const falaMetros = (m) => m === 1000 ? 'mil metros' : m + ' metros';

// ---------- avisos: som, vibração e voz ----------
let GPS_AUDIO = null;
function gpsPrepararSom() { try { GPS_AUDIO = GPS_AUDIO || new (window.AudioContext || window.webkitAudioContext)(); GPS_AUDIO.resume(); } catch (e) { GPS_AUDIO = null; } }
function gpsApito(vezes, hz) {
  if (!GPS_AUDIO) return;
  try { for (let i = 0; i < vezes; i++) { const t = GPS_AUDIO.currentTime + i * 0.28; const o = GPS_AUDIO.createOscillator(), g = GPS_AUDIO.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(GPS_AUDIO.destination); o.start(t); o.stop(t + 0.22); } } catch (e) { /* sem som */ }
}
function gpsAvisar(def, frase, forte) {
  if (def.som) gpsApito(forte ? 3 : 2, forte ? 1150 : 820);
  if (def.vibra && navigator.vibrate) { try { navigator.vibrate(forte ? [250, 120, 250, 120, 250] : [200, 120, 200]); } catch (e) { /* sem vibração */ } }
  if (def.voz && window.speechSynthesis) { try { const u = new SpeechSynthesisUtterance(frase); u.lang = 'pt-PT'; const v = speechSynthesis.getVoices().find((x) => /^pt[-_]PT/i.test(x.lang)); if (v) u.voice = v; setTimeout(() => speechSynthesis.speak(u), def.som ? 700 : 0); } catch (e) { /* sem voz */ } }
}
// o que há para avisar ao passar de "antes" para "d" (metros no percurso); cada aviso só sai uma vez
function gpsNovosAvisos(rota, vels, def, antes, d, feitos) {
  const out = []; const passou = (alvo, m) => alvo - d <= m && alvo - d > 0 && (antes == null || alvo - antes > m);
  const ms = [...new Set([def.m1, def.m2, def.m3].filter((m) => m > 0))].sort((a, b) => a - b);
  const prox = rota.pts.find((p) => p.par && p.d > d + 30);
  if (prox) { const m = ms.find((x) => passou(prox.d, x)); if (m && !feitos.has('e' + prox.d + '|' + m)) { feitos.add('e' + prox.d + '|' + m); if (antes != null) out.push({t: 'Faltam ' + falaMetros(m) + ' para a estação ' + prox.nome, c: 'Faltam ' + txtMetros(m) + ' para ' + prox.nome}); } }
  const vs = [...new Set([def.mv, def.mv2].filter((m) => m > 0))].sort((a, b) => a - b);
  for (let i = 1; i < vels.length; i++) {
    const a = vels[i - 1], b = vels[i]; if (b.v === a.v || (b.v > a.v && !def.sobe)) continue;
    const m = vs.find((x) => passou(b.d0, x)); const k = 'v' + Math.round(b.d0) + '|' + b.v + '|' + m; if (!m || feitos.has(k)) continue; feitos.add(k);
    const falta = antes == null ? Math.round((b.d0 - d) / 50) * 50 : m;
    if (falta > 0) out.push({t: 'Faltam ' + falaMetros(falta) + ' para os ' + b.v + ' quilómetros por hora', c: 'Faltam ' + txtMetros(falta) + ' para os ' + b.v + ' km/h', vel: true, forte: b.v < a.v});
  }
  return out;
}

// ---------- o ecrã ----------
const irKm = (c, data) => { S.km = {c: String(c), data: data || hojeIso()}; irPara('km'); };
$('b-km').addEventListener('click', () => { if (!S.perfil) return; try { fecharDefs(); } catch (e) { /* nada */ } if (window.ferAberta && window.ferAberta()) window.ferFechar(); irPara('km'); });
// abre com o comboio que já se estava a seguir; sem nenhum, escolhe-se pelo número ou pelos do serviço de hoje
function vistaKm(v) {
  if (S.km && S.km.c) { vistaSeguir(v); return; }
  const txt = el('input', {type: 'search', placeholder: 'Nº do comboio', maxLength: 6}); txt.inputMode = 'numeric'; txt.setAttribute('aria-label', 'Número do comboio');
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Abrir'}); const msg = el('p', {className: 'nota'});
  const ir = () => { const c = txt.value.trim(); if (!/^\d{2,6}$/.test(c)) { msg.textContent = 'Escreve o número do comboio.'; return; } irKm(c); };
  b.addEventListener('click', ir); txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
  const hoje = hojeIso(); const meu = S.dados.filter((r) => r.data === hoje && r.matricula === S.perfil.matricula);
  const cbs = [...new Set(meu.flatMap((r) => String(r.comboios || '').match(/\b\d{3,6}\b/g) || []))];
  v.append(el('section', {className: 'card km-esc'}, el('h2', {textContent: 'Yard Alert'}),
    el('p', {textContent: 'Escolhe o comboio. O GPS do telemóvel diz a próxima estação, os metros que faltam e avisa antes das mudanças de velocidade.'}),
    el('div', {className: 'km-f'}, txt, b), msg,
    ...(cbs.length ? [el('h3', {textContent: 'Os teus comboios de hoje'}), el('div', {className: 'km-cbs'}, ...cbs.map((c) => { const x = el('button', {type: 'button', className: 'btn', textContent: c}); x.addEventListener('click', () => irKm(c)); return x; }))] : [])));
}
function vistaSeguir(v) {
  const q = S.km; let def = gpsDef(), meus = gpsMeus();
  let rede = null, rota = null, vels = [], paragens = [], horario = null, fix = null, pos = null, antes = null, feitos = q.feitos || new Set(), seguir = null, trava = null, tExc = 0, erroGps = '', atrasoIP = null;
  const voltar = el('button', {className: 'btn', type: 'button', textContent: '‹ Outro comboio'}); const estado = el('span', {className: 'gps-est', textContent: 'GPS desligado'});
  const cx = el('section', {className: 'card gps'}); const lista = el('section', {className: 'card'}); const ajustes = el('section', {className: 'card gps-aj'});
  voltar.addEventListener('click', () => { q.ligado = false; parar(); S.km = null; desenhar(); });
  v.append(el('div', {className: 'pcal-nav'}, voltar, estado), cx, lista, ajustes);
  cx.append(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: 'A preparar o percurso…'})); lista.hidden = true;
  const vivo = () => cx.isConnected;
  const aberto = {dono: false};

  const e = {};   // partes do ecrã que mudam a cada segundo
  const bloco = (cls, rot) => { const b = el('b', {textContent: '—'}); return [el('div', {className: 'gps-b ' + cls}, el('small', {textContent: rot}), b), b]; };
  function montarEcra() {
    const [bV, nV] = bloco('gps-v', 'Velocidade'); const [bM, nM] = bloco('gps-m', 'Máxima da linha');
    Object.assign(e, {bV, nV, nM, rot: el('small', {textContent: 'Próxima paragem'}), nome: el('div', {className: 'gps-nome', textContent: '—'}), falta: el('div', {className: 'gps-falta', textContent: '—'}), hora: el('div', {className: 'nota gps-hora'}), passa: el('div', {className: 'gps-passa'}), pk: el('div', {className: 'gps-pk'}), pv: el('div', {className: 'gps-pv'}), av: el('div', {className: 'gps-av', hidden: true}), msg: el('p', {className: 'nota gps-msg'}), ir: el('button', {type: 'button', className: 'btn pri gps-ir', textContent: 'Começar'})});
    e.av.setAttribute('aria-live', 'assertive');
    e.ir.addEventListener('click', () => (seguir == null ? comecar() : (q.ligado = false, parar(), pintar())));
    cx.replaceChildren(el('div', {className: 'gps-topo'}, el('div', {className: 'nota', textContent: 'Yard Alert · Comboio ' + q.c}), e.rot, e.nome, e.falta, e.hora, e.passa), e.av, el('div', {className: 'gps-g'}, bV, bM), e.pv, e.pk, e.msg, e.ir,
      el('p', {className: 'nota', textContent: 'Só ajuda: mandam sempre os sinais, o CONVEL, a folha de marcha e a regulamentação. Entre estações a distância é aproximada. Mantém este ecrã aberto.' + (rede && rede.tvm ? ' ' + rede.tvm + '.' : '')}));
  }
  function comecar() {
    if (!navigator.geolocation) { erroGps = 'Este telemóvel não dá a localização ao site.'; pintar(); return; }
    gpsPrepararSom(); if (window.speechSynthesis && def.voz) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (x) { /* nada */ } }
    erroGps = ''; antes = null; if (!q.ligado) feitos = new Set(); q.ligado = true; q.feitos = feitos; fix = null; pos = null;
    seguir = navigator.geolocation.watchPosition(novaPosicao, (x) => {
      const naApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
      if (x.code === 1) { q.ligado = false; parar(); erroGps = naApp ? 'A app Android ainda não tem autorização para a localização. Por agora abre h102.pt no Chrome para usar isto.' : 'Falta autorizar a localização: nas definições do browser, permite a localização para este site e carrega em Começar.'; }
      else if (!fix) erroGps = 'Sem sinal de GPS. A tentar…';
      pintar();
    }, {enableHighAccuracy: true, maximumAge: 1000, timeout: 20000});
    travar(); pintar();
  }
  async function travar() { try { if (seguir != null && navigator.wakeLock && !document.hidden) trava = await navigator.wakeLock.request('screen'); } catch (x) { trava = null; } }
  const aoVoltar = () => { if (!document.hidden) travar(); };
  document.addEventListener('visibilitychange', aoVoltar);
  function parar() { if (seguir != null) navigator.geolocation.clearWatch(seguir); seguir = null; if (trava) { trava.release().catch(() => {}); trava = null; } if (window.speechSynthesis) speechSynthesis.cancel(); }
  function novaPosicao(g) {
    if (!vivo()) { parar(); return; }
    const c = g.coords; const t = Date.now(); let vel = Number.isFinite(c.speed) && c.speed >= 0 ? c.speed : null; erroGps = '';
    if (!rota || rota.pts.length < 2) { fix = {t, vel, prec: c.accuracy}; pintar(); return; }
    // posição muito má (dentro de um túnel ou de casa): fica a última boa
    if (c.accuracy > 500 && fix) return;
    const p = projetar(rota, c.latitude, c.longitude, pos ? pos.d : null); if (!p) return;
    if (vel == null && fix && pos && !pos.longe && t - fix.t > 800) vel = Math.min(70, Math.abs(p.d - pos.d) / ((t - fix.t) / 1000));
    fix = {t, vel, prec: c.accuracy}; pos = p; avancar(p.d);
  }
  function avancar(d) {
    if (pos.longe) { antes = null; pintar(); return; }
    const novos = gpsNovosAvisos(rota, vels, def, antes, d, feitos); antes = antes == null ? d : Math.max(antes, d);
    if (novos.length) { gpsAvisar(def, novos.map((n) => n.t).join('. '), novos.some((n) => n.forte)); e.av.textContent = novos.map((n) => n.c).join(' · '); e.av.classList.toggle('vel', novos.some((n) => n.vel)); e.av.hidden = false; clearTimeout(e.avT); e.avT = setTimeout(() => { e.av.hidden = true; }, 12000); }
    const at = vels.find((x) => d >= x.d0 && d < x.d1); const k = fix && fix.vel != null ? fix.vel * 3.6 : null;
    if (def.excesso && at && k != null && k > at.v + 3 && Date.now() - tExc > 15000) { tExc = Date.now(); gpsAvisar(def, 'Atenção à velocidade, máxima ' + at.v, true); }
    pintar();
  }
  const mmHora = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  // diferença para o horário neste ponto, em minutos (+ atrasado)
  function diferenca(d) {
    const ps = rota.pts.filter((p) => p.par && mmHora(p.par.prog) != null); const i = ps.findIndex((p) => p.d > d); if (i <= 0) return null;
    const a = ps[i - 1], b = ps[i]; const ta = mmHora(a.par.prog); const dt = (mmHora(b.par.prog) - ta + 1440) % 1440; const n = new Date();
    let x = n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60 - (ta + dt * (d - a.d) / (b.d - a.d)); if (x < -720) x += 1440; if (x > 720) x -= 1440;
    return Math.abs(x) > 180 ? null : Math.round(x);
  }
  function pintar() {
    if (!e.ir) return;
    const liga = seguir != null; e.ir.textContent = liga ? 'Parar' : 'Começar'; e.ir.classList.toggle('pri', !liga);
    const velho = fix ? (Date.now() - fix.t) / 1000 : null; const semSinal = liga && velho != null && velho > 8;
    estado.textContent = !liga ? 'GPS desligado' : !fix ? 'À procura do GPS…' : semSinal ? 'Sem GPS · estimado' : 'GPS · ± ' + Math.round(fix.prec) + ' m';
    estado.className = 'gps-est' + (!liga || !fix ? '' : semSinal || fix.prec > 60 ? ' fraco' : ' ok');
    const k = liga && fix && fix.vel != null ? Math.round(fix.vel * 3.6) : null; e.nV.textContent = k == null ? '—' : String(k);
    const ok = !!(liga && pos && !pos.longe && rota); const d = ok ? pos.d : 0;
    const ps = rota ? rota.pts.filter((p) => p.par) : []; const prox = ok ? ps.find((p) => p.d > d + 30) : ps[1] || null;
    const na = ok ? ps.find((p) => Math.abs(p.d - d) <= 150) : null; const parado = k != null && k < 5;
    e.rot.textContent = ok && !prox ? 'Fim do percurso' : na && parado ? 'Na estação de ' + na.nome + ' · a seguir' : 'Próxima paragem';
    e.nome.textContent = prox ? prox.nome : ok && ps.length ? ps[ps.length - 1].nome : '—';
    e.falta.textContent = ok ? (prox ? txtMetros(prox.d - d) : 'Chegaste') : '—';
    const x = prox && prox.par; const df = ok ? diferenca(d) : null;
    e.hora.textContent = x ? ['Hora ' + (x.prog || '—') + (x.real && x.real !== x.prog ? ' (prevista ' + x.real + ')' : ''), df == null ? '' : df === 0 ? 'vais a horas' : df > 0 ? 'cerca de +' + df + ' min' : 'cerca de ' + (-df) + ' min adiantado'].filter(Boolean).join(' · ') : '';
    // estação que se passa sem parar, antes da próxima paragem
    const ps1 = ok && prox ? rota.pts.find((y) => y.d > d + 30 && !/^(Bifurca|In[ií]cio|Extremo)/.test(y.nome)) : null; e.passa.textContent = ps1 && ps1.d < prox.d - 30 ? 'Antes passas em ' + ps1.nome + ', a ' + txtMetros(ps1.d - d) : '';
    const at = ok ? vels.find((y) => d >= y.d0 && d < y.d1) : null; e.nM.textContent = at ? String(at.v) : '—';
    e.bV.classList.toggle('mal', !!(at && k != null && k > at.v + 3));
    const s = at ? vels.find((y) => y.d0 >= at.d1 - 2 && y.v !== at.v) : null;
    e.pv.textContent = s ? 'A seguir: ' + s.v + ' km/h daqui a ' + txtMetros(s.d0 - d) : ok && !vels.length ? 'Sem tabela de velocidades neste percurso.' : ''; e.pv.classList.toggle('desce', !!(s && s.v < at.v));
    const p = ok ? pkEm(rota, d) : null; e.pk.textContent = p ? 'PK ' + txtPk(p.pk) + ' · ' + p.n : '';
    e.msg.textContent = erroGps || (liga && pos && pos.longe ? 'Estás a ' + txtMetros(pos.fora) + ' do percurso deste comboio. Começa a contar quando estiveres na linha.' : !rota ? '' : rota.faltam.length ? 'Sem posição para: ' + rota.faltam.join(', ') + '.' : '');
    e.msg.hidden = !e.msg.textContent;
    pintarLista(ok ? d : null);
  }
  let linhasP = [];
  function montarLista() {
    lista.hidden = false; linhasP = [];
    const pln = el('div', {className: 'pln'}, ...rota.pts.filter((p) => p.par).map((p, i, a) => {
      const dist = el('small', {className: 'gps-ld'}); const l = el('div', {className: 'pln-p' + (i === 0 ? ' ini' : '') + (i === a.length - 1 ? ' fim' : '')}, el('i'), el('span', {className: 'pln-e'}, p.nome, dist),
        el('span', {className: 'pln-h'}, el('span', {className: 'pln-pr', textContent: p.par.prog || ''}), p.par.real && p.par.real !== p.par.prog ? el('b', {textContent: p.par.real}) : ''));
      linhasP.push({p, l, dist}); return l;
    }));
    lista.replaceChildren(el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Paragens e horas', style: 'margin:0'}), el('span', {className: 'nota', textContent: horario === 'ip' ? 'IP' + (atrasoIP == null ? '' : atrasoIP > 0 ? ' · +' + atrasoIP + ' min' : ' · a horas') : 'horário guardado'})), pln);
  }
  function pintarLista(d) {
    let achou = false;
    for (const {p, l, dist} of linhasP) { const foi = d != null && p.d <= d + 30; l.classList.toggle('ok', foi); const seg = d != null && !foi && !achou; if (seg) achou = true; l.classList.toggle('gps-seg', seg); dist.textContent = d != null && !foi ? txtMetros(p.d - d) : 'km ' + (p.d / 1000).toFixed(1).replace('.', ','); }
  }
  function recalcular() { vels = rota && rede ? velocidadesRota(rede, rota, def, meus) : []; }
  function montarAjustes() {
    const grava = () => { gpsGravaDef(def); recalcular(); pintar(); };
    const escolha = (rot, k, ops) => { const s = el('select', {}, ...ops.map(([val, n]) => el('option', {value: String(val), textContent: n}))); if (!ops.some((o) => o[0] === def[k])) s.append(el('option', {value: String(def[k]), textContent: String(def[k])})); s.value = String(def[k]); s.addEventListener('change', () => { def = {...def, [k]: Number(s.value)}; grava(); }); return el('label', {className: 'gps-l'}, el('span', {textContent: rot}), s); };
    const liga = (rot, k) => { const i = el('input', {type: 'checkbox', checked: def[k]}); i.addEventListener('change', () => { def = {...def, [k]: i.checked}; grava(); }); return el('label', {className: 'gps-l'}, el('span', {textContent: rot}), i); };
    const ms = [[0, 'Não avisar'], ...[100, 200, 300, 500, 800, 1000, 1500, 2000, 3000, 5000].map((m) => [m, txtMetros(m)])];
    const linhas = rota ? [...new Set(rota.tro.map((t) => t.n))] : [];
    const sL = el('select', {}, ...linhas.map((n) => el('option', {value: n, textContent: n}))); sL.setAttribute('aria-label', 'Linha');
    const campo = (rot, modo) => { const i = el('input', {type: 'text', placeholder: rot, maxLength: 8}); i.inputMode = modo; i.setAttribute('aria-label', rot); return i; };
    const iI = campo('PK início', 'decimal'), iF = campo('PK fim', 'decimal'), iV = campo('km/h', 'numeric'); const msg = el('p', {className: 'nota'});
    const mais = el('button', {type: 'button', className: 'btn', textContent: 'Juntar'});
    mais.addEventListener('click', () => {
      const n = (i) => (/^\d{1,3}([.,]\d{1,3})?$/.test(i.value.trim()) ? Number(i.value.trim().replace(',', '.')) : NaN); const a = n(iI), b = n(iF), vv = /^\d{1,3}$/.test(iV.value.trim()) ? Number(iV.value) : NaN;
      if (!sL.value || !Number.isFinite(a) || !Number.isFinite(b) || a === b || !(vv >= 5 && vv <= 220)) { msg.textContent = 'Escreve o PK de início e de fim (ex.: 301,244) e a velocidade entre 5 e 220.'; return; }
      meus = [...meus, {n: sL.value, i: Math.min(a, b), f: Math.max(a, b), v: vv}].slice(-50); gpsGravaMeus(meus); aberto.dono = true; recalcular(); montarAjustes(); pintar();
    });
    const os = meus.map((x) => { const t = el('button', {type: 'button', className: 'btn', textContent: 'Tirar'}); t.addEventListener('click', () => { meus = meus.filter((y) => y !== x); gpsGravaMeus(meus); aberto.dono = true; recalcular(); montarAjustes(); pintar(); }); return el('div', {className: 'gps-l'}, el('span', {textContent: x.n + ' · PK ' + txtPk(x.i) + ' a ' + txtPk(x.f) + ' · ' + x.v + ' km/h'}), t); });
    const ouvir = el('button', {type: 'button', className: 'btn', textContent: 'Ouvir um exemplo'}); ouvir.addEventListener('click', () => { gpsPrepararSom(); gpsAvisar(def, 'Faltam 500 metros para os 80 quilómetros por hora', true); });
    const det = el('details', {open: aberto.dono}, el('summary', {textContent: 'Avisos e velocidades'}),
      el('h3', {textContent: 'Antes de cada paragem'}), escolha('1.º aviso', 'm1', ms), escolha('2.º aviso', 'm2', ms), escolha('3.º aviso', 'm3', ms),
      el('h3', {textContent: 'Velocidade'}), escolha('1.º aviso antes de mudar', 'mv', ms), escolha('2.º aviso antes de mudar', 'mv2', ms), escolha('Máxima do meu comboio', 'vmax', [[0, 'Sem limite'], ...[30, 50, 60, 80, 90, 100, 120, 140, 160, 200, 220].map((x) => [x, x + ' km/h'])]),
      liga('É pendular', 'pendular'), liga('Avisar também quando sobe', 'sobe'), liga('Avisar se for acima da máxima', 'excesso'),
      el('h3', {textContent: 'Como avisa'}), liga('Voz (diz o aviso)', 'voz'), ouvir, liga('Som', 'som'), liga('Vibração', 'vibra'),
      el('h3', {textContent: 'Os meus afrouxamentos'}), ...os, ...(linhas.length ? [el('div', {className: 'gps-novo'}, sL, iI, iF, iV, mais), msg] : []),
      el('p', {className: 'nota', textContent: 'Ficam só neste telemóvel. Se houver duas velocidades no mesmo sítio, conta a mais baixa.'}));
    det.addEventListener('toggle', () => { aberto.dono = det.open; });
    ajustes.replaceChildren(det);
  }
  async function horas() {
    const r = await atrasoDe(q.c, q.data).catch(() => null); let ps = r && r.ok ? r.paragens || [] : [];
    if (ps.length > 1) { horario = 'ip'; atrasoIP = r.atraso; return ps; }
    if (horario === 'ip') return null;   // a rede falhou a meio: ficam as horas que já cá estavam
    const g = await horasCb(q.c, q.data).catch(() => null); ps = g ? g.ps.map(([estacao, prog]) => ({estacao, prog, real: null})) : (COMBOIOS[q.c] || []).filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i).map(([estacao, prog]) => ({estacao, prog, real: null}));
    horario = 'guardado'; return ordenarHoras(ps);
  }
  (async () => {
    const [rd, ps] = await Promise.all([carregarRede(), horas()]); if (!vivo()) return;
    if (!rd || !ps || ps.length < 2) { cx.replaceChildren(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: !rd ? 'Não consegui ir buscar as linhas. Vê se tens rede e tenta outra vez.' : 'A IP não tem as paragens deste comboio neste dia.'})); return; }
    rede = rd; paragens = ps; rota = montarRota(rede, paragens);
    if (rota.pts.filter((p) => p.lat != null).length < 2) { cx.replaceChildren(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: 'Não consegui pôr as estações deste comboio na linha.'})); return; }
    recalcular(); montarEcra(); montarLista(); montarAjustes(); pintar();
    if (q.ligado) comecar();   // o site redesenhou-se a meio da viagem: continua sozinho
  })();
  // a cada segundo: se o GPS falhar (túnel), continua com a última velocidade até 3 minutos; a cada 30 s, horas novas da IP
  let conta = 0;
  const relogio = setInterval(async () => {
    if (!vivo()) { clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); parar(); return; }
    if (seguir != null && fix && pos && !pos.longe && fix.vel > 1.5) { const s = (Date.now() - fix.t) / 1000; if (s > 8 && s < 180) { pos = {...pos, d: Math.min(rota.total, pos.d + fix.vel)}; avancar(pos.d); } else if (s >= 180) { pos = null; erroGps = 'Sem GPS há mais de 3 minutos.'; } }
    if (e.ir) pintar();
    if (++conta % 30 === 0 && rota && !document.hidden) { const ps = await horas(); if (!vivo() || !ps || ps.length !== paragens.length || horario !== 'ip') return; paragens = ps; rota.pts.forEach((p) => { if (p.par) p.par = ps[p.i]; }); montarLista(); pintar(); }
  }, 1000);
}
