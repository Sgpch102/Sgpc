// Minutos de condução de cada dia para o Ordenado: IP primeiro, depois GPS do Yard Alert, depois o horário.
// Cada troço de comboio usa uma só fonte e os troços juntam-se numa linha do tempo: um minuto nunca conta duas vezes,
// nem com duas fontes, nem quando o serviço passa a meia-noite e aparece no mapa dos dois dias.
const CDU_INICIO = '2026-12-01';   // os dias de trabalho antes deste já foram pagos: ficam com os minutos que tinham
// códigos das estações como a IP as escreve (os que faltam procuram-se pelo nome em H102.ST). PCA é Porto-Campanhã
const CDU_EST = {PCA: ['PORTO-CAMPANHÃ', 'Porto Campanhã'], PSB: ['PORTO-SÃO BENTO', 'Porto São Bento'], ORI: ['LISBOA-ORIENTE', 'Lisboa Oriente'], LSA: ['LISBOA-APOLÓNIA', 'Lisboa Santa Apolónia'],
  LRO: ['LISBOA-ROSSIO', 'Lisboa Rossio'], ALF: ['ALFARELOS', 'Granja do Ulmeiro'], AVV: ['AVEIRO-VOUGA', 'AVEIRO'], ESV: ['ESPINHO-VOUGA', 'Espinho - Vouga', 'ESPINHO'], SVO: ['SERNADA VOUGA', 'Sernada do Vouga'],
  OAZ: ['OLIV. AZEMÉIS', 'Oliveira de Azeméis'], SJM: ['S.J. DA MADEIRA', 'São João da Madeira'], MCS: ['MARCO CANAVESES', 'Marco de Canaveses'], GAI: ['GAIA-DEVESAS', 'Vila Nova de Gaia'], VCA: ['VIANA CASTELO', 'Viana do Castelo'],
  SIA: ['SINTRA'], MEL: ['MELEÇAS'], AZA: ['AZAMBUJA'], CRI: ['CASTANH.RIBATEJO', 'Castanheira do Ribatejo'], ATE: ['ALCÂNTARA-TERRA'], ACA: ['ALVERCA'], TOM: ['TOMAR'], ABR: ['ABRANTES'], CBO: ['CASTELO BRANCO'], COA: ['COVILHÃ'],
  FAR: ['FARO'], VAL: ['VALENÇA'], EVO: ['ÉVORA'], BEJ: ['BEJA'], VGO: ['VALONGO'], GIF: ['GUIFÕES'], BAO: ['BARREIRO'], PSD: ['PRAIAS-SADO-A'], SAL: ['SETÚBAL'], VSA: ['V.R.STO.ANTÓNIO'], LAG: ['LAGOS'], PMA: ['ALGUEIRÃO-P'], CAE: ['CAMPOLIDE'], CDA: ['CAMPOLIDE-A'], CBR: ['CASA BRANCA'],
  BAD: ['ELVAS-FR'], REG: ['RÉGUA'], POC: ['POCINHO'], CAI: ['CAÍDE'], AMM: ['AMADORA']};
const cduMin = (h) => { const m = /(\d{1,2}):(\d{2})/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : null; };
// serviço de um dia em partes: [{ini, fim, folga, segs: [{n, de, ate, ss, ref}]}]; folga = há reserva, refeição ou manobra depois do último comboio; ref = refeição (TR) a meio do mesmo comboio; ini/fim em minutos do dia (o fim passa de 1440 depois da meia-noite)
function partesConducao(servico, horario, ap) {
  const vistos = new Set();
  const pares = [...String(horario || '').matchAll(/(\d{1,2}:\d{2})[–-](\d{1,2}:\d{2})/g)].filter((x) => !vistos.has(x[0]) && vistos.add(x[0]));
  const txt = String(servico || '').split(/\s;\s|\s\|\s|\^?\s*PT\s*\d+\s*\[[^\]]*\]\s*=/).map((x) => x.replace(/\^/g, '').trim()).filter(Boolean);
  let loc = ap || null;
  return txt.map((parte, i) => {
    let ini = null, fim = null, t0 = parte.replace(/\(acaba depois da meia-noite\)/, '').trim(), m;
    while ((m = /^(?:OS\s*\w+|ROT\.?\s*\w+|Serviço [^:]*|Vem da véspera):\s*/i.exec(t0))) { if (/^Vem/i.test(m[0])) ini = 0; t0 = t0.slice(m[0].length); }
    if ((m = /^([A-Z]{3}) (\d{1,2}:\d{2}):\s*/.exec(t0))) { loc = m[1]; ini = cduMin(m[2]); t0 = t0.slice(m[0].length); }
    if ((m = /→\s*[A-Z]{3}\s+(\d{1,2}:\d{2})\s*$/.exec(t0))) { fim = cduMin(m[1]); t0 = t0.slice(0, m.index); }
    if (pares.length === txt.length) { ini = cduMin(pares[i][1]); fim = cduMin(pares[i][2]); }
    else if (ini == null && pares.length === 1) { ini = cduMin(pares[0][1]); if (fim == null) fim = cduMin(pares[0][2]); }
    else if (ini != null && fim == null) { const p = pares.find((x) => cduMin(x[1]) === ini); if (p) fim = cduMin(p[2]); }
    if (ini != null && fim != null && fim <= ini) fim += 1440;
    const segs = []; let ref = false, folga = false;
    for (const u0 of t0.split('-')) {
      const u = u0.trim(); if (/^(\(TR\)|Resv|Reserva|Man)/.test(u)) folga = true; if (u === '(TR)') { ref = true; continue; }
      m = /^(?:t[aá]xi|auto|autocarro) s\/s ([A-Z]{3})/i.exec(u) || /^Segue a ([A-Z]{3})/.exec(u); if (m) { loc = m[1]; continue; }
      m = /^D?(\d{3,5})(s\/s)?(?:\s*([A-Z]{3}))?$/.exec(u); if (!m) continue;
      segs.push({n: m[1], de: loc, ate: m[3] || null, ss: !!m[2], ref: ref && segs.length > 0 && segs[segs.length - 1].n === m[1]}); loc = m[3] || null; ref = false; folga = false;
    }
    return {ini, fim, segs, folga};
  });
}
// paragens de um comboio com as horas seguidas: [{nome, t, d}], d = minutos de atraso medidos pela IP (null se não se sabe)
function lerParagens(l, ip, guardado) {
  const vistas = new Set(); let ant = null;
  let ps = (l || []).filter((x) => cduMin(x[1]) != null && !vistas.has(x[0]) && vistas.add(x[0])).map((x) => ({nome: normAtr(x[0]), t: cduMin(x[1]), d: ip && x[3] && x[2] ? difMin(cduMin(x[2]), cduMin(x[1])) : null}));
  if (guardado) {   // o horário guardado pode vir fora de ordem: ordena a partir do maior intervalo sem paragens
    ps.sort((a, b) => a.t - b.t); let k = 0, maior = -1; ps.forEach((p, i) => { const g = (ps[(i + 1) % ps.length].t - p.t + 1440) % 1440; if (g > maior) { maior = g; k = (i + 1) % ps.length; } }); ps = [...ps.slice(k), ...ps.slice(0, k)];
  }
  for (const p of ps) { while (ant != null && p.t < ant) p.t += 1440; ant = p.t; }
  return ps;
}
// onde se pode ir buscar o horário de um comboio, por ordem: a IP nesse dia, a IP noutro dia, o horário guardado no site
const ATR_REF = new Map();         // comboio -> paragens [[estação, hora], ...] do dia mais recente que se leu da IP
const CDU_SEM = new Set(), CDU_PEDIDOS = new Set();   // comboios sem horário nenhum aqui: pedem-se à base de dados, uma vez
function horariosDe(dia, n) {
  const g = typeof COMBOIOS !== 'undefined' ? COMBOIOS[n] : null; const outro = [ATR_REF.get(n), false, false], guard = [g, false, true];
  const l = [[ATR.get(dia + '|' + n), true, false], ...(dia < ATR_INICIO ? [guard, outro] : [outro, guard])].map((x) => lerParagens(...x)).filter((ps) => ps.length > 1);
  if (!l.length && !CDU_PEDIDOS.has(n)) CDU_SEM.add(n);
  return l;
}
const difMin = (a, b) => { if (a == null || b == null) return null; let d = a - b; if (d < -720) d += 1440; if (d > 720) d -= 1440; return d; };
function acharEstacao(ps, cod) {
  if (!cod) return -1; const nomes = (CDU_EST[cod] || [H102.ST[cod]]).filter(Boolean).map(normAtr);
  for (const n of nomes) { const i = ps.findIndex((p) => p.nome === n); if (i >= 0) return i; }
  return CDU_EST[cod] ? -1 : ps.findIndex((p) => nomes.some((n) => p.nome.startsWith(n) || n.startsWith(p.nome)));
}
// um troço posto dentro do horário do serviço: {a, b, i, j, ps, cortaA, cortaB}, ou null se este horário não serve
function porTroco(ps, g, ini, fim, ult) {
  let i = acharEstacao(ps, g.de); const j = g.ate ? acharEstacao(ps, g.ate) : ps.length - 1; if (j < 1) return null;
  if (i < 0 || i >= j) { i = ult == null ? 0 : ps.findIndex((p) => ((p.t - ult + 5) % 1440 + 1440) % 1440 < 720); if (i < 0 || i >= j) i = 0; }   // não se sabe onde o apanhou: a primeira paragem depois do que fez antes
  // com a refeição a meio do comboio só se sabe a chegada à estação: a partida fica 5 min antes da paragem seguinte
  let a = g.ref && ps[i + 1].t - ps[i].t > 30 ? ps[i + 1].t - 5 : ps[i].t, b = ps[j].t; const S = ini ?? -Infinity, E = fim ?? Infinity;
  let passou = false;
  if (ini != null && fim != null) {   // o comboio pode ser da véspera, do dia ou de depois da meia-noite
    const cabe = (k) => Math.min(b + k, E) - Math.max(a + k, S); const k = [0, 1440, -1440].reduce((x, y) => (cabe(y) > cabe(x) ? y : x)); if (cabe(k) <= 0) return null; a += k; b += k; passou = k < 0;
  }
  return {i, j, ps, a: Math.max(a, S), b: Math.min(b, E), cortaA: a < S, cortaB: b > E, fimReal: b, vespera: passou};
}
// um troço com o horário que serve. O comboio que partiu na véspera lê-se no dia em que partiu: {...porTroco, dia, tem}
function resolver(dia, g, ini, fim, ult) {
  const tenta = (d) => { const hs = horariosDe(d, g.n); for (const ps of hs) { const t = porTroco(ps, g, ini, fim, ult); if (t) return {...t, dia: d, tem: true}; } return {tem: hs.length > 0}; };
  const t = tenta(dia); if (!t.vespera) return t; const v = tenta(somaDias(dia, -1)); return v.vespera ? v : t;
}
// troços conduzidos num dia: [{n, a, b, ra, rb, fonte}]; a–b pelo horário, ra–rb pelo que se mediu (igual ao horário se não houver medida)
function trocosConducao(dia, servico, horario, ap) {
  const out = []; out.falta = [];
  for (const {ini, fim, segs} of partesConducao(servico, horario, ap)) {
    let ult = ini;
    for (const g of segs) {
      const t = resolver(dia, g, ini, fim, ult);
      if (!t.ps) { if (!g.ss && (t.tem || !/^[23]\d{4}$/.test(g.n))) out.falta.push(g.n); continue; }
      ult = t.fimReal % 1440; if (g.ss) continue;
      const x = {n: g.n, a: t.a, b: t.b, ra: t.a, rb: t.b, fonte: 'horario'}; const de = t.ps[t.i], ate = t.ps[t.j];
      const serve = (p, c) => (t.cortaA || p != null) && (t.cortaB || c != null) && !(t.cortaA && t.cortaB);   // a ponta que caiu no outro dia não precisa de medida
      const usa = (fonte, p, c) => { x.fonte = fonte; if (!t.cortaA) x.ra += p; if (!t.cortaB) x.rb += c; };
      if (serve(de.d, ate.d)) usa('ip', Math.max(0, de.d), ate.d);
      else {
        const gp = gpsTempos(t.dia, g.n); const em = (est, cod) => { if (!gp) return null; let k = gp.findIndex((q) => q.nome === est.nome); if (k < 0) k = acharEstacao(gp, cod); return k < 0 ? null : gp[k]; };
        const ga = em(de, g.de), gb = em(ate, g.ate); const perto = (m, h) => { const d = difMin(m, ((h % 1440) + 1440) % 1440); return d != null && Math.abs(d) <= 180 ? d : null; };
        const p = ga && perto(ga.partida, t.a), c = gb && perto(gb.chegada, t.b); if (serve(p, c)) usa('gps', p, c);
      }
      if (x.rb < x.ra) { x.ra = x.a; x.rb = x.b; x.fonte = 'horario'; }
      out.push(x);
    }
  }
  return out;
}
// minutos cobertos pelos intervalos, sem contar nenhum duas vezes; "menos" são os que já contaram na véspera
function minutosUnicos(l, menos = []) {
  const soma = (z) => { let s = 0, f = -Infinity; for (const [a, b] of [...z].sort((x, y) => x[0] - y[0])) { if (b > f) { s += b - Math.max(a, f); f = b; } } return s; };
  return soma([...l, ...menos]) - soma(menos);
}
// condução de um dia: cond = pelo horário, mais = minutos a mais medidos (IP ou GPS), nunca somados duas vezes
function conducaoDia(dia, l, vespera) {
  const t = trocosConducao(dia, l.servico, l.horario, l.ap_local); const v = vespera ? trocosConducao(somaDias(dia, -1), vespera.servico, vespera.horario, vespera.ap_local) : [];
  const passa = (x, y) => [x - 1440, y - 1440]; const dep = (z) => z.filter(([, b]) => b > 0);
  const cond = minutosUnicos(t.map((x) => [x.a, x.b]), dep(v.map((x) => passa(x.a, x.b))));
  const real = minutosUnicos(t.map((x) => [x.ra, x.rb]), dep(v.map((x) => passa(x.ra, x.rb))));
  const n = {ip: 0, gps: 0, horario: 0}; t.forEach((x) => { n[x.fonte] += 1; });
  return {cond: Math.round(cond), mais: Math.max(0, Math.round(real - cond)), n, trocos: t.length, falta: t.falta};
}
// atrasos medidos pela IP no fim de cada parte do serviço: minutos além da hora de saída (trabalho suplementar)
function efeitoAtrasos(d, servico, horario, ap) {
  const out = {partes: [], lidos: 0, det: []}; if (d < ATR_INICIO) return out;
  for (const {ini, fim, segs, folga} of partesConducao(servico, horario, ap)) {
    let ult = ini, extra = 0;
    segs.forEach((g, i) => {
      extra = 0; const t = resolver(d, g, ini, fim, ult); if (!t.ps) return; ult = t.fimReal % 1440;
      const b = t.ps[t.j].d; if (b == null || t.cortaB) return;   // passa da meia-noite: conta no dia em que chega
      out.lidos += 1; if (b > 0) out.det.push(g.n + ' +' + b + ' min');
      // com reserva, refeição ou manobra a seguir, o atraso gasta primeiro esse tempo
      if (i === segs.length - 1 && b > 0) extra = folga ? (fim == null ? 0 : Math.max(0, t.b + b - fim)) : b;
    });
    out.partes.push(extra);
  }
  return out;
}
// ---------- horas medidas pelo GPS do Yard Alert ----------
// Guarda só neste telemóvel a hora de chegada e de partida de cada paragem. Nem a hora nem a posição são enviadas.
let GPS_T = {dono: null, m: new Map(), lido: null};   // 'AAAA-MM-DD|comboio' -> [{nome, chegada, partida}], em minutos do dia
const gpsTempos = (dia, n) => (S.perfil && GPS_T.dono === S.perfil.matricula && GPS_T.m.get(dia + '|' + n)) || null;
// junta uma paragem: fica a primeira chegada e a última partida, por isso repetir não duplica
function gpsJuntar(k, nome, chegada, partida) {
  if (!GPS_T.m.has(k)) GPS_T.m.set(k, []); const l = GPS_T.m.get(k); let x = l.find((y) => y.nome === nome); if (!x) l.push(x = {nome, chegada: null, partida: null});
  const ok = (m) => (Number.isInteger(m) && m >= 0 && m < 1440 ? m : null); x.chegada = x.chegada ?? ok(chegada); x.partida = ok(partida) ?? x.partida;
}
function lerGpsTempos() {
  const dono = S.perfil && S.perfil.matricula; if (!dono) return Promise.resolve(false); if (GPS_T.dono === dono) return GPS_T.lido;
  GPS_T = {dono, m: new Map(), lido: null}; const meu = GPS_T;
  return (meu.lido = IDB.get('conducao-gps-' + dono).then((t) => { const l = JSON.parse(t || '[]'); if (GPS_T !== meu || !Array.isArray(l)) return false; l.forEach((x) => { if (Array.isArray(x)) gpsJuntar(String(x[0]), String(x[1]), x[2], x[3]); }); return l.length > 0; }).catch(() => false));
}
// chamada pelo Yard Alert: parou numa paragem ("c") ou saiu dela ("p")
async function gpsRegista(q, estacao, tipo) {
  if (!estacao || !S.perfil) return; const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  await lerGpsTempos(); gpsJuntar(q.data + '|' + q.c, normAtr(estacao), tipo === 'c' ? m : null, tipo === 'p' ? m : null);
  const desde = somaDias(hojeIso(), -400); const l = [...GPS_T.m].filter(([k]) => k.slice(0, 10) >= desde).flatMap(([k, ps]) => ps.map((x) => [k, x.nome, x.chegada, x.partida]));
  IDB.set('conducao-gps-' + GPS_T.dono, JSON.stringify(l)).catch(() => {});
}
// horários dos comboios que não estão no site nem foram lidos: devolve true se chegou algum
async function carregarHorarios() {
  const l = [...CDU_SEM].slice(0, 300); if (!l.length || typeof sb === 'undefined' || !sb) return false; l.forEach((n) => { CDU_SEM.delete(n); CDU_PEDIDOS.add(n); });
  const r = await sb.rpc('horarios_comboios', {p_comboios: l}); if (!r || r.error) { l.forEach((n) => CDU_PEDIDOS.delete(n)); return false; }
  const bons = (Array.isArray(r.data) ? r.data : []).filter((x) => x && Array.isArray(x.paragens)); bons.forEach((x) => ATR_REF.set(String(x.comboio), x.paragens)); return bons.length > 0;
}
