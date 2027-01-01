// Yard Alert: segue o comboio com o GPS e diz a próxima estação, os metros que faltam, quilómetro (PK), velocidade máxima da linha (TVM) e avisos.
// As linhas (estações, PK e TVM) vêm do Supabase (função rede_linhas) e ficam guardadas no telemóvel, para funcionar sem rede.
const GPS_PADRAO = {m1: 1000, m2: 500, m3: 0, mv: 1000, mv2: 500, mp: 500, vmax: 0, pendular: false, sobe: false, excesso: true, voz: true, som: true, vibra: true, hora: true, afr: true, par: true};
const gpsDef = () => { let t = null; try { t = localStorage.getItem('gps-def'); } catch (e) { /* sem memória */ } return lerGuardado(GPS_PADRAO, t); };
// tipo de marcha (T120, T100, T90…) de cada comboio: é a velocidade máxima dele, mesmo que a linha dê mais. Vem na folha de marcha,
// que a IP não publica; por isso escolhe-se uma vez e fica guardado por número de comboio. Aqui só os que já se conhecem.
const GPS_MARCHAS = {4619: 120}, GPS_TIPOS = [30, 50, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 220];
const gpsMarchas = () => { try { const x = JSON.parse(localStorage.getItem('gps-marchas') || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch (e) { return {}; } };
const gpsMarcha = (c) => { const g = gpsMarchas()[c]; return g === 0 || GPS_TIPOS.includes(g) ? g : GPS_MARCHAS[c] || gpsDef().vmax || 0; };
const gpsGravaMarcha = (c, t) => { const x = gpsMarchas(); delete x[c]; x[c] = t; try { localStorage.setItem('gps-marchas', JSON.stringify(x)); } catch (e) { /* sem memória */ } };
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
function velocidadesRota(rede, rota, def, meus, provis = []) {
  const out = []; const pend = def.pendular;
  for (const t of rota.tro) {
    const g = rede.linhas[t.id]; const lo = Math.min(t.k0, t.k1), hi = Math.max(t.k0, t.k1); if (hi <= lo) continue;
    const m = (k) => t.d0 + Math.abs(k - t.k0) / (hi - lo) * (t.d1 - t.d0);
    const cortes = [lo, hi]; const rs = [];
    for (const r of (t.sobe ? g.a : g.d) || []) { const i = Math.max(lo, Math.min(r[0], r[1])), f = Math.min(hi, Math.max(r[0], r[1])); if (f > i) { rs.push([i, f, pend ? r[3] : r[2], r[4]]); cortes.push(i, f); } }
    for (const x of meus) if (x.n === t.n) { const i = Math.max(lo, x.i), f = Math.min(hi, x.f); if (f > i) { rs.push([i, f, x.v, 'meu']); cortes.push(i, f); } }
    for (const x of provis) if (vpNoTroco(x, t)) { const i = Math.max(lo, x.i), f = Math.min(hi, x.f); rs.push([i, f, x.v, 'prov', !!x.at]); cortes.push(i, f); }
    const cs = [...new Set(cortes)].sort((a, b) => a - b); const l = [];
    for (let i = 1; i < cs.length; i++) {
      const c = (cs[i - 1] + cs[i]) / 2; const val = rs.filter((r) => r[0] < c && r[1] > c).sort((a, b) => a[2] - b[2] || !!b[4] - !!a[4])[0];
      if (val) { const a = m(cs[i - 1]), b = m(cs[i]); l.push({d0: Math.min(a, b), d1: Math.max(a, b), v: def.vmax ? Math.min(val[2], def.vmax) : val[2], mot: def.vmax && def.vmax < val[2] ? '' : val[3], at: !!val[4] && !(def.vmax && def.vmax < val[2]), lim: !!def.vmax && def.vmax < val[2]}); }
    }
    out.push(...l.sort((a, b) => a.d0 - b.d0));
  }
  const j = []; for (const x of out) { const u = j[j.length - 1]; if (u && u.v === x.v && (u.mot === 'prov') === (x.mot === 'prov') && u.at === x.at && Math.abs(u.d1 - x.d0) < 2) u.d1 = x.d1; else j.push({...x}); }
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
const GPS_PONTO = /^(Bifurca|In[ií]cio|Extremo)|Resguardo/;   // pontos da linha que não são estações
const txtPk = (k) => { const m = Math.round(Math.abs(k) * 1000); return (k < 0 && m ? '-' : '') + Math.floor(m / 1000) + ',' + String(m % 1000).padStart(3, '0'); };
// "850 m", "2 350 m", "12,4 km"
function txtMetros(m) { m = Math.max(0, m); if (m >= 10000) return (Math.round(m / 100) / 10).toFixed(1).replace('.', ',') + ' km'; const r = Math.round(m / 10) * 10; return (r >= 1000 ? Math.floor(r / 1000) + ' ' + String(r % 1000).padStart(3, '0') : r) + ' m'; }
const falaMetros = (m) => m === 1000 ? 'mil metros' : m + ' metros';

// ---------- avisos: som, vibração e voz ----------
let GPS_AUDIO = null, GPS_CANAL = null, GPS_VOZ_ERRO = '';
// No iPhone com o botão de silêncio, o som e a voz de um site só se ouvem com fones. Para sair sempre, o site diz que é "reprodução"
// (iOS 17 ou mais) e, nos iPhones, deixa a tocar um som vazio enquanto os avisos estão ligados. Só pode começar com um toque no ecrã.
const GPS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function somVazio() {
  const n = 8000, b = new DataView(new ArrayBuffer(44 + n)); const txt = (p, t) => [...t].forEach((c, i) => b.setUint8(p + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); b.setUint32(4, 36 + n, true); txt(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); txt(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); return URL.createObjectURL(new Blob([b.buffer], {type: 'audio/wav'}));
}
function gpsCanal() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* browser antigo */ }
  if (GPS_IOS) { try { if (!GPS_CANAL) { GPS_CANAL = new Audio(somVazio()); GPS_CANAL.loop = true; } const p = GPS_CANAL.play(); if (p) p.catch(() => {}); } catch (e) { /* sem canal */ } }
}
function gpsLargarSom() { if (GPS_CANAL) GPS_CANAL.pause(); try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* browser antigo */ } if (window.speechSynthesis) speechSynthesis.cancel(); }
// diz a frase; se a voz não arrancar em 3 segundos (fila presa), limpa e tenta outra vez
let GPS_FALA = null, GPS_ADIZER = null;   // guardada aqui: sem isto o Chrome pode deitar fora a frase a meio
function gpsFalar(frase, outraVez, vol = 1) {
  if (!window.speechSynthesis) { GPS_VOZ_ERRO = 'Este browser não tem voz. Abre h102.pt no Chrome ou no Safari.'; return; }
  try {
    const u = new SpeechSynthesisUtterance(frase); u.lang = 'pt-PT'; u.volume = vol; const vs = speechSynthesis.getVoices(); const v = vs.find((x) => /^pt[-_]PT/i.test(x.lang)) || vs.find((x) => /^pt/i.test(x.lang)); if (v) u.voice = v;
    let andou = false; const falhou = () => { if (!outraVez) { speechSynthesis.cancel(); gpsFalar(frase, true, vol); } else GPS_VOZ_ERRO = 'A voz não está a sair neste telemóvel. Sobe o volume e carrega em Parar e Começar.'; };
    const acabou = () => { if (GPS_ADIZER === u) GPS_ADIZER = null; };
    u.onstart = () => { andou = true; GPS_ADIZER = u; GPS_VOZ_ERRO = ''; }; u.onend = () => { andou = true; acabou(); }; u.onerror = (x) => { acabou(); if (andou || x.error === 'canceled' || x.error === 'interrupted') { andou = true; return; } andou = true; falhou(); };
    GPS_FALA = u; speechSynthesis.resume(); speechSynthesis.speak(u);
    // se ainda está a dizer a frase anterior, espera mais um bocado
    const ver = (n) => { if (andou || GPS_FALA !== u) return; if (GPS_ADIZER && n < 4) { setTimeout(ver, 3000, n + 1); return; } andou = true; GPS_ADIZER = null; falhou(); }; setTimeout(ver, 3000, 0);
  } catch (e) { GPS_VOZ_ERRO = 'A voz não está a sair neste telemóvel.'; }
}
function gpsPrepararSom() { gpsCanal(); try { GPS_AUDIO = GPS_AUDIO || new (window.AudioContext || window.webkitAudioContext)(); GPS_AUDIO.resume(); } catch (e) { GPS_AUDIO = null; } }
function gpsApito(vezes, hz, vol = 0.5) {
  if (!GPS_AUDIO) return; if (GPS_AUDIO.state !== 'running') GPS_AUDIO.resume();   // depois de uma chamada o iPhone deixa o som parado
  try { for (let i = 0; i < vezes; i++) { const t = GPS_AUDIO.currentTime + i * 0.28; const o = GPS_AUDIO.createOscillator(), g = GPS_AUDIO.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(GPS_AUDIO.destination); o.start(t); o.stop(t + 0.22); } } catch (e) { /* sem som */ }
}
function gpsAvisar(def, frase, forte, aten) {
  if (def.som) gpsApito(aten ? 6 : forte ? 3 : 2, forte ? 1150 : 820);
  if (def.vibra && navigator.vibrate) { try { navigator.vibrate(aten ? [500, 150, 500, 150, 500, 150, 500] : forte ? [250, 120, 250, 120, 250] : [200, 120, 200]); } catch (e) { /* sem vibração */ } }
  if (def.voz) setTimeout(() => gpsFalar(frase), def.som ? (aten ? 1700 : 700) : 0);
}
// afrouxamentos sem sinais na via nem Convel (a cinzento na folha): avisa-se também a 2000 m e o pop-up abre pelo menos a 1000 m
const GPS_ATENCAO = 'sem sinais na via nem Convel';
const semAvisoAfr = (def, x) => x.mot === 'prov' && def.afr === false;   // avisos dos afrouxamentos desligados pela pessoa
// o que há para avisar ao passar de "antes" para "d" (metros no percurso); cada aviso só sai uma vez
function gpsNovosAvisos(rota, vels, def, antes, d, feitos) {
  const out = []; const passou = (alvo, m) => alvo - d <= m && alvo - d > 0 && (antes == null || alvo - antes > m);
  const ms = [...new Set([def.m1, def.m2, def.m3].filter((m) => m > 0))].sort((a, b) => a - b);
  const prox = rota.pts.find((p) => p.par && p.d > d + 30);
  if (prox && def.par !== false) { const m = ms.find((x) => passou(prox.d, x)); if (m && !feitos.has('e' + prox.d + '|' + m)) { feitos.add('e' + prox.d + '|' + m); if (antes != null) out.push({t: 'Faltam ' + falaMetros(m) + (def.obrig ? ' para a paragem obrigatória em ' : ' para a estação ') + prox.nome, c: 'Faltam ' + txtMetros(m) + ' para ' + prox.nome}); } }
  const vs = [...new Set([def.mv, def.mv2].filter((m) => m > 0))].sort((a, b) => a - b);
  for (let i = 1; i < vels.length; i++) {
    const a = vels[i - 1], b = vels[i]; if (b.v === a.v || (b.v > a.v && !def.sobe) || semAvisoAfr(def, b)) continue;
    const at = b.at && b.v < a.v; const m = (at ? [...new Set([...vs, 1000, 2000])].sort((x, y) => x - y) : vs).find((x) => passou(b.d0, x)); const k = 'v' + Math.round(b.d0) + '|' + b.v + '|' + m; if (!m || feitos.has(k)) continue; feitos.add(k);
    const falta = antes == null ? Math.round((b.d0 - d) / 50) * 50 : m;
    if (falta > 0) out.push({t: (at ? 'Atenção. ' : '') + 'Faltam ' + falaMetros(falta) + ' para os ' + b.v + ' quilómetros por hora' + (at ? ', ' + GPS_ATENCAO : b.mot === 'prov' ? ', velocidade provisória' : ''), c: 'Faltam ' + txtMetros(falta) + ' para os ' + b.v + ' km/h' + (at ? ', ' + GPS_ATENCAO : b.mot === 'prov' ? ' (provisória)' : ''), vel: true, m: falta, forte: b.v < a.v, at});
  }
  return out;
}

// pop-up no ecrã a def.mp metros (500) da próxima paragem e de cada redução de velocidade; cada um só aparece uma vez
function gpsPopups(rota, vels, def, antes, d, feitos) {
  const out = []; const m = def.mp; if (!(m > 0)) return out;
  const passou = (alvo, a = m) => alvo - d <= a && alvo - d > 0 && (antes == null || alvo - antes > a);
  const novo = (k) => !feitos.has(k) && !!feitos.add(k);
  // ao ligar já dentro dos 500 m diz os metros que faltam mesmo
  const falta = (alvo, a = m) => txtMetros(antes == null ? Math.max(10, Math.round((alvo - d) / 10) * 10) : a);
  const prox = rota.pts.find((p) => p.par && p.d > d + 30);
  if (prox && def.par !== false && passou(prox.d) && novo('pe' + prox.d)) out.push({tipo: 'est', rot: def.obrig ? 'Paragem obrigatória' : 'Estação', m: falta(prox.d), txt: prox.nome});
  for (let i = 1; i < vels.length; i++) { const b = vels[i]; const a = b.at ? Math.max(m, 1000) : m; if (b.v < vels[i - 1].v && !semAvisoAfr(def, b) && passou(b.d0, a) && novo('pv' + Math.round(b.d0) + '|' + b.v)) out.push({tipo: 'afr' + (b.at ? ' at' : ''), rot: b.at ? '⚠ Afrouxamento ' + GPS_ATENCAO : b.mot === 'prov' ? 'Afrouxamento provisório' : 'Afrouxamento', m: falta(b.d0, a), txt: b.v + ' km/h'}); }
  return out;
}
// mostra os avisos por cima do ecrã; fecha com um toque ou sozinho
let GPS_POP = null, GPS_POPT = 0;
function gpsFecharPop() { clearTimeout(GPS_POPT); if (GPS_POP) GPS_POP.remove(); GPS_POP = null; }
function gpsMostrarPop(lista, seg) {
  gpsFecharPop();
  GPS_POP = el('button', {type: 'button', className: 'gps-pop'}, ...lista.map((x) => el('span', {className: 'gps-pp ' + x.tipo}, el('small', {textContent: x.rot}), el('b', {textContent: x.m}), el('span', {textContent: x.txt}))), el('em', {textContent: 'Toca para fechar'}));
  GPS_POP.setAttribute('aria-live', 'assertive'); GPS_POP.addEventListener('click', gpsFecharPop); document.body.append(GPS_POP); GPS_POPT = setTimeout(gpsFecharPop, seg * 1000);
}

// ---------- o ecrã ----------
// paragens e horas de um comboio: da IP; se não responder, o horário guardado
async function horasKm(c, data, soIp) {
  const r = await atrasoDe(c, data).catch(() => null); let ps = r && r.ok ? r.paragens || [] : [];
  if (ps.length > 1) return {ps, fonte: 'ip', atraso: r.atraso};
  if (soIp) return null;
  const g = await horasCb(c, data).catch(() => null);
  ps = (g ? g.ps : (COMBOIOS[c] || []).filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i)).map(([estacao, prog]) => ({estacao, prog, real: null}));
  return {ps: ordenarHoras(ps), fonte: 'guardado', atraso: null};
}
$('b-km').addEventListener('click', () => { if (!S.perfil) return; try { fecharDefs(); } catch (e) { /* sem definições abertas */ } if (window.ferAberta && window.ferAberta()) window.ferFechar(); irPara('km'); });
// horas certas de chegada e de partida (com meios minutos) dos comboios da CP: a IP só dá uma hora por estação, que é a de chegada.
// Cada comboio pode ter mais do que um horário (obras, datas): usa-se o que bate com as horas da IP. As que não batem ficam como a IP as dá
let CP_HORAS = null;
async function horasCp(c, ps) {
  if (!CP_HORAS) { try { const r = await fetch('js/paragens-cp.json?v=' + encodeURIComponent(VERSAO), {signal: AbortSignal.timeout(6000)}); if (r.ok) CP_HORAS = (await r.json()).c; } catch (e) { /* sem rede: ficam as horas da IP */ } }
  let melhor = null, n = 0; const minDe = (x) => { const m = /(\d{1,2}):(\d{2})/.exec(x.prog || ''); return m ? +m[1] * 60 + +m[2] : null; };
  for (const v of (CP_HORAS && CP_HORAS[c]) || []) {
    const h = new Map(); let t = 0; for (const x of v.split(' ')) { const [a, d] = x.split('+'); const che = t += +a; if (d != null) t += +(d || 1); h.set(Math.floor(che / 2) % 1440, {che: che * 30, sai: t * 30}); }
    const k = ps.filter((x) => h.has(minDe(x))).length; if (k > n) { n = k; melhor = h; }
  }
  if (melhor && n * 2 >= ps.length) for (const x of ps) { const y = melhor.get(minDe(x)); if (y) { x.che = y.che; x.sai = y.sai; } }
  return ps;
}
const horaS = (t) => { const m = Math.floor(t / 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + (t % 60 ? ':' + String(t % 60).padStart(2, '0') : ''); };
// as duas horas de uma paragem para mostrar: na origem só a partida, no destino só a chegada; a partida só quando se sabe
const duasHoras = (x, i, n) => ({che: i === 0 ? '' : x.che != null ? horaS(x.che) : x.prog || '—', sai: i === n - 1 ? '' : x.sai != null ? horaS(x.sai) : i === 0 ? x.prog || '—' : ''});
const irKm = (c, data) => { S.km = {c: String(c), data: data || hojeIso()}; irPara('km'); };
// autorização da localização: pede-se logo ao abrir o Yard Alert; se for recusada, uma caixa diz como a ligar neste aparelho
let GPS_LUGAR = null, GPS_RECUSA = false, GPS_PEDIDO = 0;
const naAppAndroid = () => { const C = window.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform() && (!C.getPlatform || C.getPlatform() === 'android')); };
function gpsPedirLugar(depois, ja) {
  if (!navigator.geolocation || (!ja && Date.now() - GPS_PEDIDO < 60000)) return; GPS_PEDIDO = Date.now();
  navigator.geolocation.getCurrentPosition((g) => { GPS_LUGAR = {lat: g.coords.latitude, lon: g.coords.longitude, prec: g.coords.accuracy, t: Date.now()}; GPS_RECUSA = false; depois(); },
    (x) => { if (x.code === 1) GPS_RECUSA = true; depois(); }, {enableHighAccuracy: true, maximumAge: 30000, timeout: 15000});
}
function gpsCaixaRecusa(depois) {
  const passos = GPS_IOS ? ['Abre as Definições do iPhone.', 'Privacidade e segurança › Serviços de localização: liga.', 'Na lista, abre Sites do Safari (ou o browser que usas) e escolhe Ao usar a app, com Localização exata.', 'Volta aqui e carrega em Tentar outra vez.']
    : ['Toca no símbolo ao lado do endereço h102.pt, em cima.', 'Permissões › Localização: Permitir.', 'Vê se a localização do telemóvel está ligada.', 'Volta aqui e carrega em Tentar outra vez.'];
  const ol = el('ol'); const bts = el('div', {className: 'gps-rb'});
  const bt = (t, faz, pri) => { const b = el('button', {type: 'button', className: 'btn' + (pri ? ' pri' : ''), textContent: t}); b.addEventListener('click', faz); return b; };
  const tentar = (pri) => bt('Tentar outra vez', () => gpsPedirLugar(depois, true), pri);
  const por = (ps, ...bs) => { ol.replaceChildren(...ps.map((t) => el('li', {textContent: t}))); bts.replaceChildren(...bs); };
  if (!naAppAndroid()) por(passos, tentar(true));
  else {
    // a app só pode pedir a localização a partir da 1.4 (versionCode 5); as mais antigas não respondem ou dizem um número menor
    const velha = () => por(['Precisas da versão 1.4 da app. Se a instalaste pela Play Store, atualiza lá; se foi pelo site, em h102.pt/aplicacoes.html.', 'Abre a app outra vez e aceita o pedido de localização.', 'Até lá, usa o Yard Alert em h102.pt no Chrome.']);
    velha();
    Promise.race([widgetNativo('info'), new Promise((ok) => setTimeout(ok, 3000))]).then((i) => {
      if (Number(i && i.versionCode) >= 5) por(['Carrega em Abrir definições da app.', 'Permissões › Localização: Permitir durante a utilização da app, com Localização exata.', 'Volta aqui e carrega em Tentar outra vez.'], bt('Abrir definições da app', () => widgetNativo('abrirDefinicoes'), true), tentar(false));
    });
  }
  return el('div', {className: 'gps-rec', hidden: !GPS_RECUSA}, el('b', {textContent: 'Falta autorizar a localização'}), el('p', {textContent: 'Sem ela o Yard Alert não sabe onde está o comboio.'}), ol, bts);
}
// abre com o comboio que já se estava a seguir; sem nenhum, escolhe-se pelo número ou pelos do serviço de hoje
// as abas ficam todas na página, só escondidas: ver a marcha ou a TVM não para o GPS nem os avisos
// os revisores não conduzem: não veem velocidades nem recebem avisos delas, nem têm a marcha T e a aba TVM
const semVel = () => minhaCat().startsWith('rev');
// Medway: mercadorias, sem passageiros a quem anunciar estações; as paragens do horário são as obrigatórias
const ehMedway = () => minhaCat().startsWith('mwm');
function vistaKm(v) {
  const abas = [['gps', 'GPS', S.km && S.km.c ? vistaSeguir : escolherComboio], ['marcha', 'Marcha', abaMarcha], ['tvm', 'TVM', abaTvm]].filter((x) => x[0] !== 'tvm' || !semVel());
  const barra = el('div', {className: 'km-abas'}); barra.setAttribute('role', 'tablist'); barra.classList.toggle('duas', abas.length === 2); const caixas = {};
  const abrir = (id) => {
    S.kmAba = id;
    for (const [k, , faz] of abas) { const c = caixas[k]; c.hidden = k !== id; if (k === id && !c.feita) { c.feita = true; faz(c); } }
    for (const b of barra.children) b.setAttribute('aria-selected', String(b.dataset.aba === id));
  };
  v.append(barra);
  for (const [k, nome] of abas) { const b = el('button', {type: 'button', className: 'btn', textContent: nome}); b.dataset.aba = k; b.setAttribute('role', 'tab'); b.addEventListener('click', () => abrir(k)); barra.append(b); caixas[k] = el('div', {hidden: true}); v.append(caixas[k]); }
  if (S.km && S.km.ligado) { caixas.gps.feita = true; abas[0][2](caixas.gps); }   // a viagem continua, mesmo que a aba aberta seja outra
  abrir(abas.some((x) => x[0] === S.kmAba) ? S.kmAba : 'gps');
}
// comboios do serviço da pessoa nesse dia, pela ordem em que os faz: do serviço que ela escreveu, do H102 ou, sem ele, da escala com as trocas.
// "802s/s" vai de passageiro; PR, RB, ET, RG e Man não são viagens
async function gpsTeusComboios(d) {
  const mat = S.perfil && S.perfil.matricula; if (!mat) return []; const t = S.troca && S.troca.get(d); if (t && t.pos && !escCoimbra()) await servicoDaPos(t.pos, d);
  let p = null, txt = '', nums = ''; try { p = diaPrevisto(mat, d); } catch (e) { /* sem escala */ }
  if (p && p.sit) return [];
  const r = p ? p.real : (S.dados || []).find((x) => x.matricula === mat && x.data === d), meu = p && servicoMeu(p);
  if (meu) txt = meu.texto; else if (r) { txt = r.servico || ''; nums = r.comboios || ''; } else if (p) txt = (p.partes || []).map((x) => x.servico || '').join(' - ');
  const viagens = new Map(); for (const m of String(txt).matchAll(/(?<![\w:.,/])(\d{3,6})(?![\d:])\s?(s\/s)?/gi)) if (!viagens.get(m[1])) viagens.set(m[1], !m[2]);
  const l = nums ? String(nums).match(/\b\d{3,6}\b/g) || [] : [...viagens.keys()];
  return [...new Set(l)].map((c) => ({c, passageiro: viagens.get(c) === false}));
}
const GPS_RESUMO = new Map();   // de onde e a que horas parte cada comboio, para não perguntar outra vez
async function gpsResumo(c, d) {
  const k = d + '|' + c; if (GPS_RESUMO.has(k)) return GPS_RESUMO.get(k);
  const h = await horasKm(c, d).catch(() => null), ps = h ? h.ps : []; if (ps.length < 2) return null;
  const a = ps[0], b = ps[ps.length - 1], hm5 = (x) => (/\d{1,2}:\d{2}/.exec(x.prog || x.real || '') || [''])[0]; const v = {ini: hm5(a), fim: hm5(b), de: a.estacao, para: b.estacao}; GPS_RESUMO.set(k, v); return v;
}
function escolherComboio(v) {
  const txt = el('input', {type: 'search', placeholder: 'Nº do comboio', maxLength: 6}); txt.inputMode = 'numeric'; txt.setAttribute('aria-label', 'Número do comboio');
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Abrir'}); const msg = el('p', {className: 'nota'});
  const ir = () => { const c = txt.value.trim(); if (!/^\d{2,6}$/.test(c)) { msg.textContent = 'Escreve o número do comboio.'; return; } irKm(c); };
  b.addEventListener('click', ir); txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
  const hoje = hojeIso(); const teus = el('div', {className: 'km-teus', hidden: true});
  gpsTeusComboios(hoje).then((l) => {
    if (!l.length) return; teus.hidden = false;
    const filas = l.map(({c, passageiro}) => { const n = el('span', {className: 'km-ti', textContent: '…'}); const x = el('button', {type: 'button', className: 'btn'}, el('b', {textContent: c}), n); x.addEventListener('click', () => irKm(c)); return {c, passageiro, n, x, r: null}; });
    teus.append(el('h3', {textContent: 'Os teus comboios de hoje'}), ...filas.map((f) => f.x));
    const min = (t) => { const [a, b] = t.split(':'); return +a * 60 + +b; };
    // a amarelo o que vai a andar ou, se não houver, o próximo a partir
    const marcar = () => { const n = new Date(), g = n.getHours() * 60 + n.getMinutes(); const ok = filas.filter((f) => f.r && f.r.ini && f.r.fim).map((f) => { const i = min(f.r.ini); let z = min(f.r.fim); if (z < i) z += 1440; return {f, i, z}; });
      const a = ok.find((y) => g >= y.i && g <= y.z) || ok.filter((y) => y.i > g).sort((y, w) => y.i - w.i)[0]; for (const f of filas) f.x.classList.toggle('ja', !!a && a.f === f); };
    filas.forEach(async (f) => { f.r = await gpsResumo(f.c, hoje); if (!f.x.isConnected) return; f.n.textContent = [f.r ? f.r.ini + ' ' + f.r.de + ' → ' + f.r.fim + ' ' + f.r.para : 'sem horas na IP', f.passageiro ? 'vais de passageiro' : ''].filter(Boolean).join(' · '); marcar(); });
  });
  const rec = gpsCaixaRecusa(() => { rec.hidden = !GPS_RECUSA; }); if ((S.kmAba !== 'tvm' || semVel()) && S.kmAba !== 'marcha') gpsPedirLugar(() => { rec.hidden = !GPS_RECUSA; });
  const video = el('button', {type: 'button', className: 'btn km-video', textContent: '▶ Como funciona'}); video.addEventListener('click', () => abrirVideo({nome: 'yard-alert', versao: 1, rotulo: 'Como funciona o Yard Alert', titulo: 'Como funciona o Yard Alert'}));
  v.append(el('section', {className: 'card km-esc'}, el('div', {className: 'km-tit'}, el('h2', {textContent: 'Yard Alert'}), video), rec, teus,
    el('p', {textContent: 'Escolhe o comboio ou escreve o número. O GPS do telemóvel diz a próxima estação, os metros que faltam e avisa antes ' + (semVel() ? 'de cada paragem' : 'das mudanças de velocidade') + '. Na Marcha vês as paragens e as horas.'}),
    el('div', {className: 'km-f'}, txt, b), msg));
}
function vistaSeguir(v) {
  const q = S.km, REV = semVel(); const MW = ehMedway(); let def = {...gpsDef(), vmax: REV ? 0 : gpsMarcha(q.c), obrig: MW}, meus = gpsMeus(), daFolha = REV ? [] : folhaLer(q.c, q.data);
  let rede = null, rota = null, vels = [], paragens = [], horario = null, fix = null, pos = null, antes = null, feitos = q.feitos || new Set(), seguir = null, trava = null, chaveVp = '', tExc = 0, erroGps = '', atrasoIP = null;
  const voltar = el('button', {className: 'btn', type: 'button', textContent: '‹ Outro comboio'}); const estado = el('span', {className: 'gps-est', textContent: 'GPS desligado'});
  const cx = el('section', {className: 'card gps'}); const lista = el('section', {className: 'card gps-per'}); const ajustes = el('section', {className: 'card gps-aj'});
  voltar.addEventListener('click', () => { q.ligado = false; parar(); S.km = null; desenhar(); });
  // com o GPS parado, os outros comboios do dia ficam à mão; a andar escondem-se, para não se trocar sem querer
  const teus = el('div', {className: 'km-cbs', hidden: true}); teus.setAttribute('aria-label', 'Os teus comboios de hoje'); let nTeus = 0;
  gpsTeusComboios(hojeIso()).then((l) => { nTeus = l.some((x) => x.c !== q.c) ? l.length : 0; teus.append(...l.map(({c}) => { const x = el('button', {type: 'button', className: 'btn', textContent: c}); if (c === q.c) x.setAttribute('aria-current', 'true'); else x.addEventListener('click', () => irKm(c)); return x; })); teus.hidden = !nTeus || seguir != null; });
  v.append(el('div', {className: 'pcal-nav'}, voltar, estado), teus, cx, ajustes, lista);
  cx.append(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: 'A preparar o percurso…'})); lista.hidden = true;
  const vivo = () => cx.isConnected;
  const guardaDef = () => { const {obrig, ...d} = def; gpsGravaDef({...d, vmax: gpsDef().vmax}); };
  const aberto = {dono: false};

  const e = {};   // partes do ecrã que mudam a cada segundo
  // um quadrado do ecrã: título em cima, valor e uma linha pequena por baixo
  const quadro = (k, cls, rot) => { const r = el('small', {textContent: rot}), b = el('b', {textContent: '—'}), n = el('span', {className: 'gps-n'}); e[k] = {q: el('div', {className: 'gps-b ' + cls}, r, b, n), r, b, n}; return e[k].q; };
  const por = (x, valor, nota, rot) => { x.b.textContent = valor; x.n.replaceChildren(...[nota].flat().filter(Boolean)); if (rot) x.r.textContent = rot; };
  function montarEcra() {
    Object.assign(e, {conta: el('div', {className: 'gps-conta', hidden: true}), av: el('div', {className: 'gps-av', hidden: true}), msg: el('p', {className: 'nota gps-msg'}), ir: el('button', {type: 'button', className: 'btn pri gps-ir', textContent: 'Começar'})});
    e.cRot = el('small'); e.cVal = el('b'); e.cBar = el('i'); e.conta.append(e.cRot, e.cVal, el('div', {className: 'gps-barra'}, e.cBar));
    e.av.setAttribute('aria-live', 'assertive');
    e.prov = el('button', {type: 'button', className: 'btn gps-prov'}); e.prov.addEventListener('click', () => { const b = document.querySelector('.km-abas [data-aba="tvm"]'); if (b) b.click(); });
    e.anun = el('button', {type: 'button', className: 'btn gps-anun'}); e.anun.addEventListener('click', anunciar);
    e.ir.addEventListener('click', () => (seguir == null ? (comecar(), cx.scrollIntoView({block: 'start'})) : (q.ligado = false, q.marca = null, parar(), pintar())));
    // enquanto não há posição do GPS: marca-se a estação à mão e o ecrã arranca logo dali
    e.onBt = el('button', {type: 'button', className: 'btn gps-aqui'}); e.onBt.addEventListener('click', () => { if (e.sug) { marcar(e.sug); cx.scrollIntoView({block: 'start'}); } });
    e.onSel = el('select', {}, el('option', {value: '', textContent: 'Outra estação…'}), ...estacoes().map((p) => el('option', {value: String(p.d), textContent: p.nome}))); e.onSel.setAttribute('aria-label', 'Outra estação');
    // enquanto a lista está aberta não se mexe nesta caixa: qualquer mudança faz o telemóvel fechar e abrir a lista outra vez
    for (const n of ['pointerdown', 'keydown']) e.onSel.addEventListener(n, () => { e.aEscolher = Date.now(); }); e.onSel.addEventListener('blur', () => { e.aEscolher = 0; });
    e.onSel.addEventListener('change', () => { const p = e.onSel.value && estacoes().find((x) => String(x.d) === e.onSel.value); e.onSel.value = ''; e.aEscolher = 0; if (seguir != null && pos && !pos.marca && !pos.longe) { pintar(); return; } if (p) { marcar(p); cx.scrollIntoView({block: 'start'}); } });
    e.onTx = el('b'); e.onde = el('div', {className: 'gps-onde'}, e.onTx, el('div', {className: 'gps-onl'}, e.onBt, e.onSel));
    const tipo = el('select', {className: 'gps-tipo'}, el('option', {value: '0', textContent: 'Marcha T?'}), ...GPS_TIPOS.map((t) => el('option', {value: String(t), textContent: 'Marcha T' + t}))); tipo.setAttribute('aria-label', 'Tipo de marcha'); tipo.value = String(def.vmax); if (tipo.selectedIndex < 0) tipo.value = '0';
    const verTipo = () => tipo.classList.toggle('falta', !def.vmax); verTipo();
    tipo.addEventListener('change', () => { gpsGravaMarcha(q.c, Number(tipo.value)); def = {...def, vmax: Number(tipo.value)}; verTipo(); recalcular(); pintar(); });
    let vista = 'q'; try { if (localStorage.getItem('gps-vista') === 't') vista = 't'; } catch (x) { /* sem memória */ }
    const bQ = el('button', {type: 'button', className: 'btn', textContent: 'Quadrados'}), bT = el('button', {type: 'button', className: 'btn', textContent: 'Tabela'});
    const troca = (x) => { vista = x; e.quad.hidden = x !== 'q'; e.tab.hidden = x !== 't'; bQ.setAttribute('aria-pressed', String(x === 'q')); bT.setAttribute('aria-pressed', String(x === 't')); try { localStorage.setItem('gps-vista', x); } catch (y) { /* sem memória */ } };
    bQ.addEventListener('click', () => troca('q')); bT.addEventListener('click', () => troca('t'));
    const cel = (k, rot) => { e[k] = el('b', {textContent: '—'}); return el('div', {}, el('small', {textContent: rot}), e[k]); };
    e.tab = el('div', {className: 'gps-tab'}, el('div', {className: 'gps-tc'}, cel('tD', 'Distância'), cel('tS', 'Próxima vel.'), cel('tM', 'Vel. máx.'), cel('tV', 'km/h'), cel('tK', 'PK'), cel('tH', 'Hora')), el('div', {className: 'gps-tc dois'}, cel('tA', 'Atraso'), cel('tF', 'Falta para a hora'), cel('tP', 'Chegada'), cel('tQ', 'Partida')), e.tl = el('div', {className: 'gps-tl'}));
    for (const x of ['tP', 'tQ']) e[x].after(e[x + 'h'] = el('small', {className: 'gps-hr'})); e.tFr = e.tF.previousSibling; e.tPr = e.tP.previousSibling; e.tQr = e.tQ.previousSibling; montarTabela();
    cx.replaceChildren(el('div', {className: 'gps-cab'}, el('b', {textContent: 'Comboio ' + q.c}), tipo), el('div', {className: 'gps-vis'}, bQ, bT), e.rec = gpsCaixaRecusa(() => { erroGps = ''; pintar(); }), e.conta, e.av, e.onde,
      e.tab, e.quad = el('div', {className: 'gps-g'}, quadro('qA', 'txt', 'Partida'), quadro('qP', 'txt prox', 'Próxima paragem'), quadro('qF', '', 'Faltam'), quadro('qH', '', 'Atraso agora'),
        quadro('qV', 'kmh', 'Velocidade'), quadro('qS', 'kmh', 'Próxima velocidade'), quadro('qK', '', 'Quilómetro (PK)'), quadro('qM', 'kmh', 'Máxima agora'), quadro('qE', 'txt', 'Passas em'), quadro('qD', 'txt', 'Destino')),
      e.anun, avisoPar(), REV ? '' : folhaCaixa(q, rede, rota, () => def, (l) => { daFolha = l; antes = null; recalcular(); pintar(); }, (x) => { def = {...def, afr: x}; guardaDef(); if (x) antes = null; }), e.prov, e.msg, e.ir,
      el('p', {className: 'nota', textContent: 'Só ajuda: mandam sempre os sinais, o CONVEL, a folha de marcha e a regulamentação. Entre estações a distância é aproximada. Mantém este ecrã aberto.' + (rede && rede.tvm && !REV ? ' ' + rede.tvm + '.' : '')}));
    // revisores: sem distância à próxima velocidade nem velocidades; ficam o PK e a hora
    if (REV) { tipo.remove(); e.prov.remove(); for (const x of [e.tD, e.tS, e.tM, e.tV]) x.parentNode.remove(); for (const x of [e.qV, e.qS, e.qM]) x.q.remove(); e.tab.firstChild.classList.add('par'); e.qD.q.classList.add('largo'); }
    troca(vista);
  }
  // interruptor dos avisos das paragens (voz, som e pop-up); as paragens continuam no ecrã
  function avisoPar() {
    const i = el('input', {type: 'checkbox', checked: def.par}); i.setAttribute('role', 'switch'); const t = el('small'); const ver = () => { t.textContent = i.checked ? 'Ligados: voz, som e pop-up' : 'Desligados: só ficam escritas no ecrã'; }; ver();
    i.addEventListener('change', () => { def = {...def, par: i.checked}; ver(); guardaDef(); }); return el('label', {className: 'gps-l fol-l gps-lp'}, el('span', {}, MW ? 'Avisos das paragens obrigatórias' : 'Avisos das paragens', t), i);
  }
  const txtMin = (m) => (m > 0 ? '+' : '−') + Math.abs(m) + ' min';
  // anúncio aos passageiros: diz a estação do botão sempre que se carrega, mesmo com o GPS desligado ou os avisos de voz sem som
  let anunEst = '', anunT = 0, anunciou = false;
  function anunciar() {
    if (!anunEst) return; gpsPrepararSom(); if (window.speechSynthesis) speechSynthesis.cancel(); anunciou = true;
    gpsFalar('Chegámos à estação de ' + anunEst.replace(/\s+-\s+/g, ', ').replace(/-/g, ' ')); pintar();
    clearTimeout(anunT); anunT = setTimeout(() => { if (seguir == null && !(S.km && S.km.ligado)) gpsLargarSom(); }, 12000);
  }
  const estacoes = () => rota.pts.filter((p) => p.par || !GPS_PONTO.test(p.nome));
  // a estação onde o comboio deve estar a esta hora: a última com a hora já passada (conta a hora prevista, com o atraso)
  function sugerida() {
    // com a localização já autorizada, vale mais a estação mais perto do que a hora
    if (GPS_LUGAR && Date.now() - GPS_LUGAR.t < 300000 && GPS_LUGAR.prec < 1500) { const p = projetar(rota, GPS_LUGAR.lat, GPS_LUGAR.lon, null); if (p && !p.longe) { e.sugGps = true; return estacoes().reduce((a, b) => (Math.abs(b.d - p.d) < Math.abs(a.d - p.d) ? b : a)); } }
    e.sugGps = false;
    const ps = rota.pts.filter((p) => p.par); if (q.data !== hojeIso()) return ps[0]; const n = new Date(); const agora = n.getHours() * 60 + n.getMinutes();
    return ps.filter((p) => { const t = mmHora(p.par.real) ?? mmHora(p.par.prog); if (t == null) return false; let x = agora - t; if (x < -720) x += 1440; if (x > 720) x -= 1440; return x >= -1; }).pop() || ps[0];
  }
  function marcar(p) { if (seguir == null) comecar(); if (seguir == null) return; q.marca = p.d; q.marcaLonge = !!(pos && (pos.longe || (pos.marca && q.marcaLonge))); fix = null; antes = null; pos = {d: p.d, fora: 0, marca: true}; e.av.hidden = true; pintar(); }
  // parado numa paragem: nos últimos 5 segundos antes da hora de partida faz "pi" a cada segundo e à hora diz "Está na hora", baixinho
  let paradoEm = null; const contou = new Set();
  function contarHora(na, fim) {
    paradoEm = seguir != null && na && na !== fim && na.par ? na : null; if (!paradoEm || !def.hora) return;
    const s = segT(saiS(na)); const k = na.d + '|' + na.par.prog; if (s == null || s < -6 || s > -2 || contou.has(k)) return; contou.add(k);
    const falta = -s * 1000 - new Date().getMilliseconds(); const se = (f) => () => { if (vivo() && def.hora && paradoEm && paradoEm.d === na.d) f(); };
    for (let i = 5; i > 0; i--) if (falta - i * 1000 >= -50) setTimeout(se(() => gpsApito(1, 1000, 0.15)), Math.max(0, falta - i * 1000));
    setTimeout(se(() => { if (def.voz) gpsFalar('Está na hora', false, 0.6); else gpsApito(2, 1300, 0.15); }), falta);
  }
  // chegada ao destino: parado lá 10 segundos (ou 1 minuto sem GPS, já no fim da linha), desliga o GPS, os avisos e o ecrã sempre ligado
  let noFim = 0;
  function verChegada(d, k, na, fim, semSinal) {
    const parado = k != null && k < 5; const la = !!fim && (na === fim || (d >= fim.d - 30 && (parado || semSinal || k == null))); if (!la) { noFim = 0; return; }
    if (!noFim) noFim = Date.now(); if (Date.now() - noFim < (parado ? 10000 : 60000)) return;
    noFim = 0; q.ligado = false; q.marca = null; paradoEm = null; parar(true); const h = new Date().toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit'});
    erroGps = 'Chegaste a ' + fim.nome + ' às ' + h + '. O Yard Alert desligou-se sozinho.';
    gpsMostrarPop([{tipo: 'fim', rot: 'Chegaste a', m: fim.nome, txt: 'Yard Alert desligado'}], 30);
    if (def.voz) gpsFalar('Chegaste a ' + fim.nome + '. Yard Alert desligado'); setTimeout(() => { if (!S.km || !S.km.ligado) gpsLargarSom(); }, 8000);
    setTimeout(pintar);
  }
  function comecar() {
    if (!navigator.geolocation) { erroGps = 'Este telemóvel não dá a localização ao site.'; pintar(); return; }
    gpsPrepararSom(); if (def.voz && !q.ligado) gpsFalar('Avisos de voz ligados');   // dita logo no toque: liga a voz no iPhone e ouve-se se está a sair
    erroGps = ''; antes = null; if (!q.ligado) { feitos = new Set(); q.medido = null; q.parado = null; q.andou = false; } q.ligado = true; q.feitos = feitos; fix = null; pos = null;
    seguir = navigator.geolocation.watchPosition(novaPosicao, (x) => {
      if (x.code === 1) { GPS_RECUSA = true; q.ligado = false; parar(); erroGps = 'Falta autorizar a localização: vê os passos em cima.'; cx.scrollIntoView({block: 'start'}); }
      else if (!fix) erroGps = 'Sem sinal de GPS. A tentar…';
      pintar();
    }, {enableHighAccuracy: true, maximumAge: 1000, timeout: 20000});
    travar(); pintar();
  }
  async function travar() { try { if (seguir != null && navigator.wakeLock && !document.hidden) trava = await navigator.wakeLock.request('screen'); } catch (x) { trava = null; } }
  const aoVoltar = () => { if (!document.hidden) { travar(); if (seguir != null) gpsPrepararSom(); } };
  document.addEventListener('visibilitychange', aoVoltar);
  function parar(comVoz) { if (seguir != null) navigator.geolocation.clearWatch(seguir); seguir = null; if (trava) { trava.release().catch(() => {}); trava = null; } if (comVoz) return; gpsFecharPop(); if (!q.ligado || !document.querySelector('.gps-ir')) gpsLargarSom(); }
  let medida = null;
  function novaPosicao(g) {
    if (!vivo()) { parar(); return; }
    const c = g.coords; const t = Date.now(); let vel = Number.isFinite(c.speed) && c.speed >= 0 ? c.speed : null; erroGps = '';
    if (!rota || rota.pts.length < 2) { fix = {t, vel, prec: c.accuracy}; pintar(); return; }
    // posição muito má (dentro de um túnel ou de casa): fica a última boa
    // e enquanto o GPS só dá uma posição grosseira, fica a estação marcada à mão
    if ((c.accuracy > 500 && fix) || (c.accuracy > 300 && pos && pos.marca)) return;
    GPS_RECUSA = false; const p = projetar(rota, c.latitude, c.longitude, pos && !pos.marca ? pos.d : null); if (!p) return;
    // longe da linha: o GPS não serve para este comboio, por isso fica a estação escolhida à mão
    if (pos && pos.marca) { q.marcaLonge = p.longe; if (p.longe) return; }
    if (pos && pos.marca) antes = null; q.marca = null;   // já há GPS: a partir daqui manda ele
    // o telemóvel nem sempre dá a velocidade: faz-se a conta entre posições com 1 segundo ou mais de diferença
    if (vel == null && !p.longe) { if (medida && t - medida.t < 15000) vel = t - medida.t >= 1000 ? Math.min(70, Math.abs(p.d - medida.d) / ((t - medida.t) / 1000)) : fix ? fix.vel : null; }
    if (!medida || t - medida.t >= 1000) medida = p.longe ? null : {t, d: p.d};
    fix = {t, vel, prec: c.accuracy}; pos = p; avancar(p.d);
  }
  function avancar(d) {
    if (pos.longe) { antes = null; pintar(); return; }
    const pops = gpsPopups(rota, REV ? [] : vels, def, antes, d, feitos); if (pops.length) gpsMostrarPop(pops, 8);
    const novos = gpsNovosAvisos(rota, REV ? [] : vels, def, antes, d, feitos); antes = antes == null ? d : Math.max(antes, d);
    if (novos.length) gpsAvisar(def, novos.map((n) => n.t).join('. '), novos.some((n) => n.forte), novos.some((n) => n.at));
    pintar(); const naFaixa = novos.filter((n) => n.vel && (n.m <= 500 || n.at));   // em cima só se mostra a 500 m ou menos (os que não têm sinais nem Convel, logo); mais longe, o aviso só se ouve
    if (naFaixa.length) { e.av.textContent = naFaixa.map((n) => n.c).join(' · '); e.av.classList.toggle('vel', naFaixa.some((n) => n.vel)); e.av.hidden = false; clearTimeout(e.avT); e.avT = setTimeout(() => { e.av.hidden = true; }, 12000); }
    const at = vels.find((x) => d >= x.d0 && d < x.d1); const k = fix && fix.vel != null ? fix.vel * 3.6 : null;
    if (!REV && def.excesso && at && !semAvisoAfr(def, at) && k != null && k > at.v + 3 && Date.now() - tExc > 15000) { tExc = Date.now(); gpsAvisar(def, 'Atenção à velocidade, máxima ' + at.v, true); }
  }
  const mmHora = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  // segundos entre agora e uma hora do horário (+ atrasado), e o texto "+1:05"
  const segT = (t) => { if (t == null) return null; const n = new Date(); let x = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds() - t; if (x < -43200) x += 86400; if (x > 43200) x -= 86400; return Math.abs(x) > 10800 ? null : x; };
  // a hora da IP é a de chegada (na origem, a de partida). A partida vem dos horários da CP; sem eles contam-se 30 segundos de paragem
  const ehPonta = (p) => { const ps = rota.pts.filter((x) => x.par); return p === ps[0] || p === ps[ps.length - 1]; };
  const cheS = (p) => { if (!p || !p.par) return null; if (p.par.che != null) return p.par.che; const m = mmHora(p.par.prog); return m == null ? null : m * 60; };
  const saiS = (p) => { if (p && p.par && p.par.sai != null) return p.par.sai; const x = cheS(p); return x == null ? null : x + (ehPonta(p) ? 0 : 30); };
  const paragem = (p) => (ehPonta(p) ? 0 : saiS(p) - cheS(p));
  const hhS = (t) => { if (t == null) return ''; const m = ((Math.floor(t / 60) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const hhCerta = (t) => hhS(t) + (t != null && t % 60 ? ':' + String(t % 60).padStart(2, '0') : '');   // com os 30 segundos, quando os há
  // horas previstas de cada paragem que falta. O atraso passa de umas para as outras e recupera-se nas paragens compridas (nunca se sai antes da hora)
  function preverHoras(ps, na, prox, atraso) {
    const h = new Map(); if (atraso == null) return h; let a = atraso;
    if (na && saiS(na) != null) {
      const t = saiS(na), agora = segT(t); const c = q.parado && q.parado.d === na.d ? q.parado.c : null; const minimo = c == null ? 0 : c - paragem(na) + Math.min(30, paragem(na));
      if (na === ps[ps.length - 1]) return h;
      a = Math.max(0, agora == null ? 0 : agora, minimo); h.set(na, {che: cheS(na) + (c == null ? a : c), sai: t + a});
    }
    for (const p of ps) { if (!prox || p.d < prox.d || saiS(p) == null) continue; const che = cheS(p) + a; a = Math.max(0, a - paragem(p) + Math.min(30, paragem(p))); h.set(p, {che, sai: saiS(p) + a}); }
    return h;
  }
  const txtSeg = (s) => (s === 0 ? 'A horas' : (s > 0 ? '+' : '−') + Math.floor(Math.abs(s) / 60) + ':' + String(Math.abs(s) % 60).padStart(2, '0'));
  // diferença para o horário neste ponto, em segundos (+ atrasado)
  function diferenca(d) {
    const ps = rota.pts.filter((p) => p.par && mmHora(p.par.prog) != null); const i = ps.findIndex((p) => p.d > d); if (i <= 0) return null;
    const a = ps[i - 1], b = ps[i]; const ta = saiS(a) / 60; const dt = (cheS(b) / 60 - ta + 1440) % 1440; const n = new Date();
    let x = n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60 - (ta + dt * (d - a.d) / (b.d - a.d)); if (x < -720) x += 1440; if (x > 720) x -= 1440;
    return Math.abs(x) > 180 ? null : Math.round(x * 60);
  }
  function pintar() {
    if (!e.ir) return;
    const liga = seguir != null; teus.hidden = !nTeus || liga; e.ir.textContent = liga ? 'Parar' : 'Começar'; e.ir.classList.toggle('pri', !liga);
    const velho = fix ? (Date.now() - fix.t) / 1000 : null; const semSinal = liga && velho != null && velho > 8;
    const marca = !!(liga && pos && pos.marca);
    estado.textContent = !liga ? 'GPS desligado' : marca ? (q.marcaLonge ? 'Marcado por ti · longe da linha' : 'Marcado por ti · à espera do GPS') : !fix ? 'À procura do GPS…' : semSinal ? 'Sem GPS · estimado' : 'GPS · ± ' + Math.round(fix.prec) + ' m';
    estado.className = 'gps-est' + (!liga || !fix ? '' : semSinal || fix.prec > 60 ? ' fraco' : ' ok');
    const k = liga && fix && fix.vel != null ? Math.round(fix.vel * 3.6) : null;
    const ok = !!(liga && pos && !pos.longe && rota); const d = ok ? pos.d : 0;
    const ps = rota ? rota.pts.filter((p) => p.par) : []; const fim = ps[ps.length - 1]; 
    // em grande a hora a cumprir (a do horário); ao lado a que a IP dá e a diferença em minutos
    const horaDe = (p) => {
      if (!p || !p.par || !(p.par.prog || p.par.real)) return '';
      const a = mmHora(p.par.prog), b = mmHora(p.par.real); let m = a == null || b == null ? null : b - a; if (m < -720) m += 1440; if (m > 720) m -= 1440;
      return el('span', {className: 'gps-hs'}, p.par.prog ? el('span', {className: 'h', textContent: ps.indexOf(p) === 0 ? horas2(p).sai : p.par.prog}) : '', ps.indexOf(p) > 0 && horas2(p).sai ? el('span', {className: 'ip', textContent: 'parte ' + horas2(p).sai}) : '', m || !p.par.prog ? el('span', {className: 'ip', textContent: 'IP ' + p.par.real}) : '', m == null ? '' : el('em', {className: m > 0 ? 'mais' : 'bem', textContent: m === 0 ? 'a horas' : txtMin(m)}));
    };
    // parado numa estação: a próxima paragem é a que vem depois dela, mesmo que ainda faltem uns metros para o meio do cais
    const na = marca ? rota.pts.find((p) => p.d === d) : ok && k != null && k < 5 ? ps.find((p) => Math.abs(p.d - d) <= 150) : null;
    const prox = ok ? ps.find((p) => p.d > (na ? na.d : d + 30)) : ps[1] || null; const ult = na || (ok ? ps.filter((p) => p.d <= d + 30).pop() : null) || ps[0];
    por(e.qA, ult ? ult.nome : '—', horaDe(ult), na ? 'Parado em' : !ok || (ult && ult.d > d + 30) ? 'Partida' : 'Última paragem'); e.qA.q.classList.toggle('aqui', !!na);
    por(e.qP, prox ? prox.nome : 'Fim do percurso', horaDe(prox), MW && prox ? 'Próxima paragem obrigatória' : 'Próxima paragem');
    e.rec.hidden = !GPS_RECUSA || liga;
    const longe = !!(liga && pos && pos.longe);
    if (!e.aEscolher || Date.now() - e.aEscolher > 60000) {
      e.onde.hidden = ok && !marca; if (!e.onde.hidden) e.sug = sugerida();
      const muda = (n, t) => { if (n.textContent !== t) n.textContent = t; };   // só se escreve o que mudou
      if (!e.onde.hidden) {
        if (e.onBt.hidden !== marca) e.onBt.hidden = marca; muda(e.onBt, 'Estou em ' + e.sug.nome); muda(e.onSel.options[0], marca ? 'Mudar de estação…' : 'Outra estação…');
        muda(e.onTx, marca ? 'Marcaste ' + na.nome + '. ' + (q.marcaLonge ? 'Estás longe da linha: fica esta estação até lá chegares.' : 'Quando o GPS apanhar, passa a mandar ele.') : longe ? 'Estás longe da linha deste comboio. Escolhe uma estação.' : liga ? 'O GPS ainda está à procura. Onde estás?' : e.sugGps ? 'Pelo GPS estás perto de ' + e.sug.nome + '. Carrega em Começar.' : 'Já vais a meio? Diz onde estás e o ecrã arranca logo.');
      }
    }
    const falta = ok && prox ? prox.d - d : null; const min = falta != null && k >= 20 ? Math.max(1, Math.round(falta / 60 / fix.vel)) : null;
    por(e.qF, falta != null ? txtMetros(falta) : ok ? 'Chegaste' : prox ? txtMetros(prox.d - ps[0].d) : '—', min != null && min < 100 ? 'cerca de ' + min + ' min' : '');
    // a 500 m da paragem aparece a contagem em cima: 500, 400, 300… e nos últimos 100 metros de 10 em 10
    const perto = falta != null && falta <= 500 && !na; e.conta.hidden = !perto;
    if (perto) { const m = falta > 100 ? Math.ceil(falta / 100) * 100 : Math.ceil(falta / 10) * 10; e.cRot.textContent = 'Faltam para ' + prox.nome; e.cVal.textContent = m + ' m'; e.cBar.style.width = Math.round((1 - falta / 500) * 100) + '%'; }
    const p = rota ? pkEm(rota, d) : null; por(e.qK, p ? txtPk(p.pk) : '—', p ? p.n : '');
    const at = ok ? vels.find((y) => d >= y.d0 && d < y.d1) : null; const s = at ? vels.find((y) => y.d0 >= at.d1 - 2 && y.v !== at.v) : null;
    por(e.qV, k == null ? '—' : String(k)); e.qV.q.classList.toggle('mal', !!(at && k != null && k > at.v + 3));
    por(e.qM, at ? String(at.v) : '—', ok && !vels.length ? 'sem tabela neste percurso' : at && at.at ? 'sem sinais nem Convel' : at && at.mot === 'prov' ? 'provisória' : at && def.vmax && at.v === def.vmax ? 'marcha T' + def.vmax : '');
    por(e.qS, s ? String(s.v) : '—', s ? (s.at ? '⚠ sem sinais nem Convel, a ' : s.mot === 'prov' ? 'provisória, a ' : 'daqui a ') + txtMetros(s.d0 - d) : at ? 'igual até ao fim' : ''); e.qS.q.classList.toggle('verm', !!s);
    // estação do anúncio: aquela onde está; a andar, a próxima (ou a última, se saiu dela há menos de 500 m); sem GPS, a sugerida pela hora
    const pa = na || (!ok ? e.sug : prox && !(ult && ult.d <= d && d - ult.d < 500 && prox.d - d > 1000) ? prox : ult) || ps[0]; anunEst = pa ? pa.nome : ''; e.anun.hidden = !anunEst || MW;
    const at2 = '🔊 Chegámos à estação de ' + anunEst; if (e.anun.textContent !== at2) e.anun.textContent = at2;
    contarHora(na, fim); if (ok && !marca) verChegada(d, k, na, fim, semSinal); else noFim = 0;
    // atraso com segundos: medido à saída da última paragem; se ainda não houve nenhuma, a conta entre a posição e o horário. A IP só dá minutos.
    if (ok && !marca && k >= 5) q.andou = true;
    if (ok && !marca) { if (na) { if (na.par && (!q.parado || q.parado.d !== na.d)) gpsRegista(q, na.par.estacao, 'c'); if (!q.parado || q.parado.d !== na.d) q.parado = {d: na.d, nome: na.nome, sai: saiS(na), est: na.par && na.par.estacao, c: q.andou ? segT(cheS(na)) : null}; } else if (q.parado && k >= 5) { if (Math.abs(d - q.parado.d) < 1000) gpsRegista(q, q.parado.est, 'p'); const x = segT(q.parado.sai); if (x != null && Math.abs(d - q.parado.d) < 1000) q.medido = {d: q.parado.d, nome: q.parado.nome, s: x, c: q.parado.c}; q.parado = null; } }
    const daIP = horario === 'ip' && atrasoIP != null; const aqui = ok && !marca && na ? segT(saiS(na)) : null; const cheg = ok && !marca && na && q.parado ? q.parado.c : null; const med = q.medido && ok && !marca && ult && q.medido.d === ult.d ? q.medido : null;
    // parado: à chegada conta a hora de chegada e fica assim durante o tempo de paragem; passada a hora de partida volta a contar
    const parado = () => (aqui == null ? null : na === fim ? (cheg == null ? Math.max(0, aqui) : cheg) : aqui < 0 ? (cheg == null ? 0 : cheg) : cheg != null && cheg > paragem(na) ? Math.max(cheg, aqui) : aqui);
    const aContar = aqui != null && na !== fim && aqui >= 0 && parado() === aqui;
    let df = !ok || marca ? null : na ? parado() : med ? med.s : diferenca(d);
    // parado a meio do caminho o atraso cresce: nunca é menos do que chegar daqui à paragem à velocidade máxima
    let cresceu = false;
    if (df != null && !na && falta != null) { const x = segT(cheS(prox)); const min = x == null ? null : Math.round(x + falta / ((at ? at.v : 120) / 3.6)); if (min != null && min > df) { df = min; cresceu = true; } }
    por(e.qH, df != null ? txtSeg(df) : daIP ? (atrasoIP === 0 ? 'A horas' : txtMin(atrasoIP)) : '—', [df == null ? (daIP ? 'dados da IP' : 'a IP ainda não diz') : na ? (aContar ? 'parado, a contar' : cheg != null ? 'à chegada' : 'parado') : med && !cresceu ? 'à saída de ' + med.nome : 'pelo GPS, aproximado', df != null && daIP ? el('span', {textContent: 'IP: ' + (atrasoIP === 0 ? 'a horas' : txtMin(atrasoIP))}) : '']);
    const at0 = df != null ? df : daIP ? atrasoIP * 60 : null;
    // previsão de cada paragem: a hora do horário mais o atraso
    const prevs = preverHoras(ps, na, ok ? prox : ps[0], marca || !ok ? (daIP ? atrasoIP * 60 : null) : at0); if (!ok) for (const p of ps) { const m = mmHora(p.par.real); if (m != null) prevs.set(p, {che: m * 60, sai: Math.max(saiS(p), m * 60 + Math.min(30, paragem(p)))}); } const pProx = prox ? prevs.get(prox) : null; const hPrev = pProx && pProx.che != null ? hhS(pProx.che) : '';
    if (hPrev) e.qF.n.append(el('span', {className: 'gps-pv', textContent: 'Chegas às ' + hPrev})); e.qF.q.classList.toggle('verm', falta != null && falta <= 1000);
    // tempo que falta para a hora do comboio: parado, a de partida; a andar, a de chegada. Verde enquanto falta, vermelho quando já passou
    const alvo = q.data !== hojeIso() && !ok ? null : na ? (na === fim ? null : {t: saiS(na), r: 'partida'}) : ok ? (prox ? {t: cheS(prox), r: 'chegada'} : null) : ps[0] ? {t: saiS(ps[0]), r: 'partida'} : null;
    const f0 = alvo ? segT(alvo.t) : null; const ff = f0 == null || (!ok && f0 > 0) ? null : f0; const txF = ff == null ? '—' : (ff > 0 ? '+' : '') + Math.floor(Math.abs(ff) / 60) + ':' + String(Math.abs(ff) % 60).padStart(2, '0');
    e.tF.textContent = txF; e.tF.className = ff == null ? '' : ff > 0 ? 'verm' : 'bem'; e.tFr.textContent = ff == null ? 'Falta para a hora' : (ff > 0 ? 'Já passou das' : 'Falta para a ' + alvo.r) + ' ' + hhCerta(alvo.t);
    if (ff != null) e.qH.n.append(el('span', {className: 'gps-ft ' + (ff > 0 ? 'mais' : 'bem'), textContent: ff > 0 ? 'passa ' + txF.slice(1) + ' das ' + hhCerta(alvo.t) : 'faltam ' + txF + ' para a ' + alvo.r}));
    const cel2 = (k, rot, prevista, certa, dif) => { e[k + 'r'].textContent = rot; const c5 = hhS(certa); e[k].textContent = prevista || c5 || '—'; e[k].className = prevista && c5 ? (prevista !== c5 && dif > 0 ? 'verm' : 'bem') : ''; e[k + 'h'].textContent = c5 ? 'horário ' + hhCerta(certa) : ''; };
    const verSai = (p, rot) => { const x = prevs.get(p), t = saiS(p); cel2('tQ', rot, x ? hhS(x.sai) : '', t, x ? x.sai - t : 0); if (p.par.sai == null && !ehPonta(p)) e.tQh.textContent = 'a contar 30 s parado'; };
    const verChe = (p) => { const x = prevs.get(p), t = cheS(p); cel2('tP', 'Chegada a ' + p.nome, x && x.che != null ? hhS(x.che) : '', t, x ? x.che - t : 0); };
    e.tP.parentNode.style.order = 1; e.tQ.parentNode.style.order = (na && na !== fim) || !ok ? 0 : 2;   // por ordem do que acontece primeiro
    if (prox) verChe(prox); else cel2('tP', 'Chegada', '', null, 0);
    // a andar: chegada e partida da próxima paragem; parado: a partida é a daqui
    if (na && na.par && na !== fim) verSai(na, 'Partida de ' + na.nome); else if (!ok && ps[0]) verSai(ps[0], 'Partida de ' + ps[0].nome); else if (prox && prox !== fim) verSai(prox, 'Partida de ' + prox.nome); else cel2('tQ', 'Partida', '', null, 0);
    e.tA.textContent = at0 == null ? '—' : df != null ? txtSeg(df) : at0 === 0 ? 'A horas' : txtMin(atrasoIP); e.tA.className = at0 == null ? '' : at0 >= 60 ? 'verm' : 'bem';
    e.qH.q.classList.toggle('tarde', at0 >= 60); e.qH.q.classList.toggle('bem', at0 != null && at0 < 60);
    // estação que se passa sem parar, antes da próxima paragem
    const ps1 = ok && prox ? rota.pts.find((y) => y.d > d + 30 && !GPS_PONTO.test(y.nome)) : null; const passa = ps1 && ps1.d < prox.d - 30 ? ps1 : null;
    por(e.qE, passa ? passa.nome : '—', passa ? 'a ' + txtMetros(passa.d - d) + ', sem parar' : ok ? 'nenhuma antes da paragem' : '');
    por(e.qD, fim ? fim.nome : '—', !fim ? '' : [horaDe(fim), ok ? 'a ' + txtMetros(fim.d - d) : '']);
    const pv = rota ? vpNaRota(rota, vpAtivas()).length : 0; const id = vpIdade();
    e.prov.textContent = VP.lida == null ? id || 'A ver as velocidades provisórias…' : (pv ? pv + (pv === 1 ? ' velocidade provisória' : ' velocidades provisórias') + ' neste percurso' : 'Nenhuma velocidade provisória partilhada neste percurso') + (id ? '. ' + id : ''); e.prov.classList.toggle('ha', !!pv);
    e.msg.textContent = erroGps || (liga && pos && pos.longe ? 'Estás a ' + txtMetros(pos.fora) + ' do percurso deste comboio. Começa a contar quando estiveres na linha.' : !rota ? '' : rota.faltam.length ? 'Sem posição para: ' + rota.faltam.join(', ') + '.' : '') || ((liga && def.voz) || anunciou ? GPS_VOZ_ERRO : '');
    e.msg.hidden = !e.msg.textContent;
    pintarLista(ok ? d : null, prevs);
    // vista em tabela
    e.tD.textContent = s ? txtMetros(s.d0 - d) : '—'; e.tS.textContent = s ? String(s.v) : '—'; e.tS.className = s ? 'verm' : ''; e.tM.textContent = at ? String(at.v) : def.vmax ? String(def.vmax) : '—'; e.tV.textContent = k == null ? '—' : String(k); e.tV.className = at && k != null && k > at.v + 3 ? 'mal' : '';
    e.tK.textContent = p ? txtPk(p.pk) : '—'; e.tH.textContent = new Date().toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit', second: '2-digit'});
    pintarTabela(ok ? d : null, prox, na, ult, passa, prevs);
  }
  // tabela do percurso: PK, estação, hora a cumprir, hora prevista com o atraso e, por baixo, o que há a dizer (paragem a tantos metros, atraso, passagem)
  let linhasT = [];
  const horas2 = (p) => { const ps = rota.pts.filter((x) => x.par); return duasHoras(p.par, ps.indexOf(p), ps.length); };
  function montarTabela() {
    const fila = (p) => { const x = p.par, k = pkEm(rota, p.d), obs = el('span', {className: 'o'}), r = el('span', {className: 'r'}), h2 = x ? horas2(p) : null; const a = x ? mmHora(x.prog) : null, b = x ? mmHora(x.real) : null; let m = a == null || b == null ? null : b - a; if (m < -720) m += 1440; if (m > 720) m -= 1440;
      const l = el('div', {className: 'gps-tr' + (x ? '' : ' passa')}, el('span', {className: 'k', textContent: k ? txtPk(k.pk) : ''}), el('span', {className: 'n', textContent: p.nome}), el('span', {className: 'h'}, h2 && h2.che ? el('span', {}, el('i', {textContent: 'C'}), h2.che) : '', h2 && h2.sai ? el('span', {}, el('i', {textContent: 'P'}), h2.sai) : ''), r, obs);
      return {p, l, obs, m, r, h2}; };
    linhasT = estacoes().map(fila);
    e.tl.replaceChildren(el('div', {className: 'gps-tr cab'}, el('span', {className: 'k', textContent: 'PK'}), el('span', {className: 'n', textContent: 'Estação'}), el('span', {className: 'h', textContent: 'Horário'}), el('span', {className: 'r', textContent: 'Prev.'}), el('span', {className: 'o', textContent: 'Observações'})), ...linhasT.map((x) => x.l), el('p', {className: 'gps-tn', textContent: 'C chegada · P partida'}));
  }
  // hora prevista de uma paragem; nas que já passaram, a medida pelo GPS ou a da IP
  const horaPrev = (p, prevs) => { if (!p.par) return ''; const x = prevs.get(p); return x ? hhS(x.che != null ? x.che : x.sai) : q.medido && q.medido.d === p.d ? hhS(cheS(p) + (q.medido.c == null ? Math.max(0, q.medido.s) : q.medido.c)) : p.par.real || ''; };
  function pintarTabela(d, prox, na, ult, passa, prevs) {
    for (const {p, l, obs, m, r, h2} of linhasT) {
      if (h2) {
        const x = prevs.get(p), md = q.medido && q.medido.d === p.d ? q.medido : null; const sai = x ? hhS(x.sai) : md ? hhS(saiS(p) + md.s) : '';
        const par = (t, certa) => el('span', {className: t && certa && t !== certa.slice(0, 5) && (mmHora(t) - mmHora(certa) + 1440) % 1440 < 720 ? 'mais' : '', textContent: t || '—'});
        r.replaceChildren(h2.che ? par(horaPrev(p, prevs), h2.che) : '', h2.sai ? par(sai, h2.sai) : '');
      }
      const foi = d != null && p.d <= d + 30 && p !== na; const seg = d != null && p === prox;
      l.hidden = foi && p.d < ult.d; l.classList.toggle('foi', foi); l.classList.toggle('seg', seg); l.classList.toggle('aqui', p === na);
      const dif = m == null ? '' : 'IP ' + (m === 0 ? 'a horas' : txtMin(m));
      obs.textContent = p === na ? 'Parado aqui' + (dif ? ' · ' + dif : '') : seg ? '' : MW && p.par && !foi ? 'Paragem obrigatória' : d != null && p === passa ? 'Passas a ' + txtMetros(p.d - d) : foi && p === ult ? (q.medido && q.medido.d === p.d ? txtSeg(q.medido.s) : dif) : '';
      // próxima paragem: os metros ficam a vermelho a partir dos 1000
      if (seg) obs.replaceChildren('Paragem a ', el('b', {className: p.d - d <= 1000 ? 'verm' : '', textContent: txtMetros(p.d - d)}), dif ? ' · ' + dif : '');
    }
  }
  let linhasP = [];
  function montarLista() {
    lista.hidden = false; linhasP = [];
    const pln = el('div', {className: 'pln'}, ...rota.pts.filter((p) => p.par).map((p, i, a) => {
      const dist = el('small', {className: 'gps-ld'}), hb = el('b'); const l = el('div', {className: 'pln-p' + (i === 0 ? ' ini' : '') + (i === a.length - 1 ? ' fim' : '')}, el('i'), el('span', {className: 'pln-e'}, p.nome, dist, i > 0 && horas2(p).sai ? el('small', {className: 'pln-sai', textContent: 'parte às ' + horas2(p).sai}) : ''),
        el('span', {className: 'pln-h'}, el('span', {className: 'pln-pr', textContent: i === 0 ? horas2(p).sai : p.par.prog || ''}), hb));
      linhasP.push({p, l, dist, hb}); return l;
    }));
    lista.replaceChildren(el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Paragens e horas', style: 'margin:0'}), el('span', {className: 'nota', textContent: horario === 'ip' ? 'IP' + (atrasoIP == null ? '' : atrasoIP > 0 ? ' · +' + atrasoIP + ' min' : ' · a horas') : 'horário guardado'})), pln);
  }
  function pintarLista(d, prevs) {
    let achou = false;
    for (const {p, l, dist, hb} of linhasP) { const hp = horaPrev(p, prevs); hb.textContent = hp && hp !== p.par.prog ? hp : ''; hb.hidden = !hb.textContent; const foi = d != null && p.d <= d + 30; l.classList.toggle('ok', foi); const seg = d != null && !foi && !achou; if (seg) achou = true; l.classList.toggle('gps-seg', seg); dist.textContent = d != null && !foi ? txtMetros(p.d - d) : 'km ' + (p.d / 1000).toFixed(1).replace('.', ','); }
  }
  function recalcular() {
    const k = vpChave(); if (k !== chaveVp) { chaveVp = k; antes = null; }   // uma provisória nova pode já estar a menos metros do que o aviso: volta a ver
    vels = rota && rede ? velocidadesRota(rede, rota, def, meus, [...vpAtivas(), ...daFolha]) : [];
  }
  function montarAjustes() {
    const grava = () => { guardaDef(); recalcular(); pintar(); };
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
    const ouvir = el('button', {type: 'button', className: 'btn', textContent: 'Ouvir um exemplo'}); ouvir.addEventListener('click', () => { gpsPrepararSom(); gpsAvisar(def, REV ? 'Faltam 500 metros para a estação' : 'Faltam 500 metros para os 80 quilómetros por hora', true); });
    const det = el('details', {open: aberto.dono}, el('summary', {textContent: REV ? 'Avisos' : 'Avisos e velocidades'}),
      el('h3', {textContent: 'Antes de cada paragem'}), escolha('1.º aviso', 'm1', ms), escolha('2.º aviso', 'm2', ms), escolha('3.º aviso', 'm3', ms),
      ...(REV ? [] : [el('h3', {textContent: 'Velocidade'}), escolha('1.º aviso antes de mudar', 'mv', ms), escolha('2.º aviso antes de mudar', 'mv2', ms)]),
      el('h3', {textContent: 'Pop-up no ecrã'}), escolha(REV ? 'Antes da estação' : 'Antes da estação e do afrouxamento', 'mp', ms.map(([m, n]) => [m, m ? n : 'Não mostrar'])),
     
      ...(REV ? [] : [liga('É pendular', 'pendular'), liga('Avisar também quando sobe', 'sobe'), liga('Avisar se for acima da máxima', 'excesso')]),
      el('h3', {textContent: 'Como avisa'}), liga('Voz (diz o aviso)', 'voz'), ouvir, liga('Som', 'som'), liga('Vibração', 'vibra'), liga('Contar os 5 segundos antes da partida', 'hora'),
      ...(REV ? [] : [el('h3', {textContent: 'Só para mim'}), ...os, ...(linhas.length ? [el('div', {className: 'gps-novo'}, sL, iI, iF, iV, mais), msg] : []),
      el('p', {className: 'nota', textContent: 'Ficam só neste telemóvel. Para partilhar com todos, usa a aba TVM. Se houver duas velocidades no mesmo sítio, conta a mais baixa.'})]));
    det.addEventListener('toggle', () => { aberto.dono = det.open; });
    ajustes.replaceChildren(det);
  }
  async function horas() {
    const r = await horasKm(q.c, q.data, horario === 'ip'); if (!r) return null;   // a rede falhou a meio: ficam as horas que já cá estavam
    horario = r.fonte; atrasoIP = r.atraso; return horasCp(q.c, r.ps);
  }
  (async () => {
    const [rd, ps] = await Promise.all([carregarRede(), horas()]); if (!vivo()) return;
    if (!rd || !ps || ps.length < 2) { cx.replaceChildren(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: !rd ? 'Não consegui ir buscar as linhas. Vê se tens rede e tenta outra vez.' : 'A IP não tem as paragens deste comboio neste dia.'})); return; }
    rede = rd; paragens = ps; rota = montarRota(rede, paragens);
    if (rota.pts.filter((p) => p.lat != null).length < 2) { cx.replaceChildren(el('h2', {textContent: 'Yard Alert · Comboio ' + q.c}), el('p', {className: 'nota', textContent: 'Não consegui pôr as estações deste comboio na linha.'})); return; }
    recalcular(); montarEcra(); montarLista(); montarAjustes(); pintar(); if (!q.ligado) gpsPedirLugar(() => { if (vivo()) pintar(); });
    if (q.ligado) { const m = q.marca == null ? null : estacoes().find((p) => p.d === q.marca); if (m) marcar(m); else comecar(); }   // o site redesenhou-se a meio da viagem: continua sozinho
  })();
  // a cada segundo: se o GPS falhar (túnel), continua com a última velocidade até 3 minutos; a cada 30 s, horas novas da IP
  let conta = 0;
  const relogio = setInterval(async () => {
    if (!vivo()) { clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); parar(); return; }
    if (seguir != null && fix && pos && !pos.longe && fix.vel > 1.5) { const s = (Date.now() - fix.t) / 1000; if (s > 8 && s < 180) { pos = {...pos, d: Math.min(rota.total, pos.d + fix.vel)}; avancar(pos.d); } else if (s >= 180) { pos = null; erroGps = 'Sem GPS há mais de 3 minutos.'; } }
    if (rota && vpChave() !== chaveVp) recalcular();
    if (e.ir) pintar();
    if (conta % (VP.semRede ? 60 : 300) === 0) vpLer();
    if (++conta % 30 === 0 && rota && !document.hidden) { const ps = await horas(); if (!vivo() || !ps || ps.length !== paragens.length || horario !== 'ip') return; paragens = ps; rota.pts.forEach((p) => { if (p.par) p.par = ps[p.i]; }); montarLista(); montarTabela(); pintar(); }
  }, 1000);
}

// ---------- aba Marcha: todas as estações do percurso, com quilómetro e horas ----------
function abaMarcha(v) {
  const q = S.km; if (!q || !q.c) { escolherComboio(v); return; }
  const corpo = el('div'); const dia = el('input', {type: 'date', value: q.data}); dia.setAttribute('aria-label', 'Dia da marcha');
  const passa = el('input', {type: 'checkbox', checked: true}); let ult = null; const MW = ehMedway();
  const outro = el('button', {type: 'button', className: 'btn', textContent: '‹ Outro comboio'}); outro.addEventListener('click', () => { S.km = null; desenhar(); });
  v.append(el('div', {className: 'pcal-nav'}, outro), el('section', {className: 'card km-m'}, el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Marcha do comboio ' + q.c, style: 'margin:0'}), dia),
    el('label', {className: 'gps-l'}, el('span', {textContent: 'Mostrar onde passa sem parar'}), passa), corpo));
  function desenha() {
    if (!ult) return; const {ps, fonte, atraso, rota} = ult;
    const doIp = new Map(); const linhas = [];
    if (rota) rota.pts.forEach((p) => { if (p.par) doIp.set(p.par, p); });
    // pela ordem das paragens da IP; pelo meio, as estações da linha onde não há hora
    let d = -1;
    ps.forEach((x) => { const p = doIp.get(x); if (p) { if (passa.checked) rota.pts.forEach((y) => { if (!y.par && y.d > d && y.d < p.d && !GPS_PONTO.test(y.nome)) linhas.push({p: y}); }); d = p.d; } linhas.push({x, p}); });
    // afrouxamentos no sítio onde começam: os da folha deste comboio neste dia e, hoje, os partilhados
    const lvs = rota && !semVel() ? [...folhaLer(q.c, dia.value || q.data), ...((dia.value || q.data) === hojeIso() ? vpAtivas() : [])].filter((y) => folhaNaRota(rota, y)).map((y) => ({lv: y, d: folhaOrdem(rota, y)})).sort((a, b) => a.d - b.d) : [];
    for (const y of lvs) { const i = linhas.findIndex((z) => (z.p ? z.p.d > y.d : false) || (z.lv && z.d > y.d)); linhas.splice(i < 0 ? linhas.length : i, 0, y); }
    const fila = ({x, p, lv}) => { if (lv) return el('div', {className: 'km-r km-lv' + (lv.at ? ' at' : '')}, el('span', {className: 'km-v', textContent: String(lv.v)}), el('span', {textContent: 'km/h'}), el('span', {className: 'km-n'}, 'Afrouxamento', el('small', {textContent: folhaPks(rota, lv)}), lv.at ? el('small', {className: 'fol-at', textContent: '⚠ Sem sinais na via nem Convel'}) : '', lv.hora ? el('small', {textContent: 'Hora: ' + lv.hora}) : ''), el('span', {className: 'km-d'}));
      const h2 = x ? duasHoras(x, ps.indexOf(x), ps.length) : null; const k = p && rota ? pkEm(rota, p.d) : null; const at = x && x.real && x.atraso ? x.atraso : 0; const daIp = x && x.real && x.real !== x.prog ? el('small', {className: at > 0 ? 'mais' : '', textContent: x.real}) : '';
      return el('div', {className: 'km-r' + (x ? '' : ' passa')}, el('span', {className: 'km-h'}, x ? h2.che || '·' : '·', h2 && h2.che ? daIp : ''), el('span', {className: 'km-h'}, h2 ? h2.sai || '·' : '', h2 && !h2.che ? daIp : ''),
        el('span', {className: 'km-n'}, p ? p.nome : x.estacao, k ? el('small', {textContent: 'PK ' + txtPk(k.pk) + ' · ' + k.n}) : '', MW && x && ps.indexOf(x) > 0 ? el('small', {className: 'km-ob', textContent: 'Paragem obrigatória'}) : ''), el('span', {className: 'km-d', textContent: p ? (p.d / 1000).toFixed(1).replace('.', ',') : ''})); };
    corpo.replaceChildren(el('div', {className: 'km-r km-cab'}, el('span', {textContent: 'Cheg.'}), el('span', {textContent: 'Part.'}), el('span', {textContent: 'Estação'}), el('span', {textContent: 'km'})), ...linhas.map(fila),
      el('p', {className: 'nota', textContent: (fonte === 'ip' ? 'Chegadas da IP' + (ps.some((x) => x.sai != null) ? ', partidas do horário da CP' : '') + (atraso == null ? '' : atraso > 0 ? ', agora com +' + atraso + ' min' : ', a horas') : 'Horário guardado (a IP não respondeu)') + '. Não é a folha de marcha oficial.'}));
  }
  async function ler() {
    corpo.replaceChildren(el('p', {className: 'nota', textContent: 'A perguntar à IP…'})); const d = dia.value || q.data; ult = null;
    const [rd, h] = await Promise.all([carregarRede().catch(() => null), horasKm(q.c, d).then(async (h) => { if (h) await horasCp(q.c, h.ps); return h; })]); if (!corpo.isConnected || d !== (dia.value || q.data)) return;
    if (!h || h.ps.length < 2) { corpo.replaceChildren(el('p', {className: 'nota', textContent: 'A IP não tem as paragens deste comboio neste dia.'})); return; }
    ult = {...h, rota: rd ? montarRota(rd, h.ps) : null}; desenha();
  }
  const outraVez = () => { if (!corpo.isConnected) { FOLHA_OUVEM.delete(outraVez); return; } desenha(); }; FOLHA_OUVEM.add(outraVez);
  dia.addEventListener('change', ler); passa.addEventListener('change', desenha); ler();
}

// ---------- aba TVM: velocidades de uma linha ou do percurso do comboio, e os PDF da IP ----------
const TVM_MOTIVOS = {AFR: 'Afrouxamento, pelo estado da infraestrutura', AL: 'Alisamento de velocidades', AMV: 'Aparelhos de mudança de via', CAT: 'Catenária', IT: 'Dispositivos dos aparelhos de mudança de via', PN: 'Passagens de nível', PT: 'Pontes, viadutos ou passagens hidráulicas', REG: 'Disposições regulamentares', SIN: 'Sinalização', TR: 'Traçado da via', TRI: 'Trincheiras, taludes ou plataforma', TU: 'Túneis', V: 'Estado da via', VMC: 'Trabalhos de modernização ou manutenção'};
function abaTvm(v) {
  const q = S.km; const def = gpsDef(); const corpo = el('div'); const pdf = el('div', {className: 'km-pdf'});
  const qual = el('select'), sent = el('select'), pend = el('input', {type: 'checkbox', checked: def.pendular}); qual.setAttribute('aria-label', 'Linha'); sent.setAttribute('aria-label', 'Sentido');
  const prov = el('section', {className: 'card km-t vp'}, el('h2', {textContent: 'Velocidades provisórias'}), el('p', {className: 'nota', textContent: 'A carregar…'}));
  v.append(prov, el('section', {className: 'card km-t'}, el('details', {className: 'km-pdfs'}, el('summary', {textContent: 'Abrir a TVM da IP em PDF'}), pdf)),
    el('section', {className: 'card km-t'}, el('h2', {textContent: 'TVM · velocidades máximas'}), qual, sent, el('label', {className: 'gps-l'}, el('span', {textContent: 'Velocidades de pendular'}), pend), corpo));
  let rede = null, rota = null;
  function desenha() {
    let linhas = []; const doCb = qual.value === 'comboio'; sent.hidden = doCb;
    const fila = (a, b, vel, mot, nota, est) => el('div', {className: 'km-r'}, el('span', {className: 'km-v', textContent: String(vel)}), el('span', {className: 'km-n'}, 'PK ' + txtPk(a) + ' a ' + txtPk(b), est.length ? el('small', {textContent: est.join(' · ')}) : ''), el('span', {className: 'km-d', textContent: mot + (nota ? ' ' + nota : '')}));
    const trocos = doCb ? rota.tro : [{id: qual.value, sobe: sent.value === 'a', k0: -1e9, k1: 1e9}];
    let nome = '';
    for (const t of trocos) {
      const g = rede.linhas[t.id]; const lo = Math.min(t.k0, t.k1), hi = Math.max(t.k0, t.k1);
      if (doCb && t.id + t.sobe !== nome) { nome = t.id + t.sobe; linhas.push({cab: g.n + (t.sobe ? ' · PK a subir' : ' · PK a descer')}); }
      for (const r of (t.sobe ? g.a : g.d) || []) {
        const i = Math.max(lo, Math.min(r[0], r[1])), f = Math.min(hi, Math.max(r[0], r[1])); if (f <= i) continue;
        const [a, b] = t.sobe ? [i, f] : [f, i]; const vel = pend.checked ? r[3] : r[2]; const u = linhas[linhas.length - 1];
        if (u && u.r === r) { u.b = b; continue; }   // o mesmo troço da tabela, partido pelas estações do percurso
        linhas.push({r, a, b, vel, g});
      }
    }
    const est = (x) => x.g.p.filter((p) => p[2] >= Math.min(x.a, x.b) && p[2] < Math.max(x.a, x.b) && !GPS_PONTO.test(p[1])).map((p) => p[1]);
    corpo.replaceChildren(...(linhas.some((x) => x.r) ? [el('div', {className: 'km-r km-cab'}, el('span', {textContent: 'km/h'}), el('span', {textContent: 'Troço'}), el('span', {textContent: 'Motivo'})),
      ...linhas.map((x) => (x.cab ? el('div', {className: 'km-sep', textContent: x.cab}) : fila(x.a, x.b, x.vel, x.r[4], x.r[5], x.a <= x.b ? est(x) : est(x).reverse())))] : [el('p', {className: 'nota', textContent: 'Sem velocidades nesta linha.'})]),
      el('details', {}, el('summary', {textContent: 'O que querem dizer as siglas'}), ...Object.entries(TVM_MOTIVOS).map(([k, t]) => el('div', {className: 'km-sig'}, el('b', {textContent: k}), ' ' + t)), el('p', {className: 'nota', textContent: 'As notas *, **, a) e b) estão explicadas no PDF da IP.'})),
      el('p', {className: 'nota', textContent: (rede.tvm ? rede.tvm + '. ' : '') + 'Mandam sempre os sinais, o CONVEL e as indicações mais restritivas.'}));
  }
  function sentidos() { const g = rede.linhas[qual.value]; if (g) { const a = g.p[0][1], b = g.p[g.p.length - 1][1]; const antes = sent.value; sent.replaceChildren(el('option', {value: 'a', textContent: a + ' → ' + b}), el('option', {value: 'd', textContent: b + ' → ' + a})); sent.value = antes || 'a'; } desenha(); }
  qual.addEventListener('change', sentidos); sent.addEventListener('change', desenha); pend.addEventListener('change', desenha);
  (async () => {
    corpo.replaceChildren(el('p', {className: 'nota', textContent: 'A carregar…'}));
    const [rd, h] = await Promise.all([carregarRede().catch(() => null), q && q.c ? horasKm(q.c, q.data) : null]); if (!corpo.isConnected) return;
    if (!rd) { prov.hidden = true; corpo.replaceChildren(el('p', {className: 'nota', textContent: 'Não consegui ir buscar a TVM. Vê se tens rede e tenta outra vez.'})); return; }
    rede = rd; if (h && h.ps.length > 1) { const r = montarRota(rd, h.ps); if (r.tro.length) rota = r; }
    vpCartao(prov, rd, rota, q && q.c);
    qual.replaceChildren(...(rota ? [el('option', {value: 'comboio', textContent: 'Percurso do comboio ' + q.c})] : []), ...Object.entries(rd.linhas).filter(([, g]) => (g.a || []).length || (g.d || []).length).map(([id, g]) => [id, g.n + ': ' + g.p[0][1] + ' a ' + g.p[g.p.length - 1][1]]).sort((a, b) => a[1].localeCompare(b[1], 'pt')).map(([id, n]) => el('option', {value: id, textContent: n})));
    sentidos();
  })();
  (async () => {
    pdf.replaceChildren(el('p', {className: 'nota', textContent: 'A carregar…'}));
    const r = window.DEMO ? {data: {ok: true, documentos: [{nome: 'Exemplo (demonstração)', url: null}]}} : await sb.functions.invoke('ferroviario', {body: {acao: 'tvm'}}).catch(() => null); if (!pdf.isConnected) return;
    const l = (r && r.data && r.data.ok && r.data.documentos) || [];
    pdf.replaceChildren(...(l.length ? l.map((x) => (x.url ? el('a', {className: 'btn', href: x.url, target: '_blank', rel: 'noopener', textContent: x.nome}) : el('p', {className: 'nota', textContent: x.nome}))) : [el('p', {className: 'nota', textContent: 'Não consegui ir buscar os PDF. Tenta daqui a pouco.'})]));
  })();
}
