// Ordenado: estimativa pelos mapas H102, atrasos e tabelas de IRS.
// ---------- Ordenado: estimativa a partir dos mapas H102 e das tarifas dos recibos ----------
// Tarifas tiradas dos recibos de jul/ago/set 2026 (Maquinista Técnico). Valor-hora R = (base + diuturnidades + subsídio de escala) × 12 / 2080.
// Regras do AE 2026 (SMAQ): noturno 20h–7h +25% (cl. 25), descanso trabalhado compensado RH+50% mín. 8 h, não compensado RH+75%, horas além do período normal RH+75% (cl. 48),
// prémio de condução diário (1,90 + (km + min. condução)/520) × RH (cl. 42), deslocação 8,30 € (cl. 29), repouso fora 28,50 € (6–18 h) ou 32 € (>18 h) (tabela SMAQ/CP 2026) + ½ ou 1 refeição (cl. 30), transporte 4,91 € (cl. 33).
// Tabela de vencimentos SMAQ/CP 2026 (Maquinista / Maquinista Técnico / Assistente de Tração): retribuição base por índice; diuturnidade 25 €; subsídio de escala 18,5% da base.
const ORD_INDICES = {11: 1381.98, 12: 1411.03, 21: 1440.09, 22: 1474.95, 23: 1515.63, 24: 1555.18, 25: 1595.94, 26: 1637.19};
// Revisores (SFRCI, tabela indiciária 09/2026): base por índice; diuturnidade 25 €; subsídio de escala 18,5%; hora extra a partir das 9 h/dia RH+25%;
// deslocação 8,30 €; repouso fora <18 h 30 €, >18 h 32 €; refeição 10,45 €; transporte 4,91 €; prémio de produtividade revisão 6,20 € / bilheteira 7,50 € por dia.
const ORD_INDICES_REV = {128: 1116.50, 131: 1133.26, 134: 1150.03, 137: 1166.78, 140: 1183.54, 144: 1205.88, 148: 1228.24, 152: 1250.59, 156: 1272.93, 161: 1300.88, 166: 1328.83, 171: 1356.76, 176: 1384.70, 182: 1418.22, 189: 1457.34, 196: 1495.37, 203: 1534.56, 210: 1574.22, 217: 1613.87, 224: 1653.00, 231: 1693.46, 238: 1733.92, 245: 1774.39, 252: 1814.86, 259: 1855.31, 266: 1895.78, 273: 1936.24, 280: 1976.70, 288: 2025.30, 296: 2073.88};
const ORD_PADRAO_REV = {indice: 176, ndiut: 1, deslocacao: 8.30, ajuda18: 30, ajuda30: 32, premioProd: 6.20, transp: 4.91, refeicao: 6.15, refeicaoIRS: 4.30, sindicato: 2, ss: 11, estado: 'solteiro', dep: 0, turno: 0};
const ORD_PADRAO = {indice: 22, ndiut: 1, deslocacao: 8.30, ajuda18: 28.50, ajuda30: 32, kmPorMin: 1.35, transp: 4.91, refeicao: 6.15, refeicaoIRS: 4.30, sindicato: 2, ss: 11, estado: 'solteiro', dep: 0, turno: 0};
// Tabelas de retenção na fonte de IRS 2026, Continente, trabalho dependente (Despacho 233-A/2026)
const IRS_T = {
  I: [[920, 0, 0], [1042, 0.125, (R) => 0.125 * 2.6 * (1273.85 - R)], [1108, 0.157, (R) => 0.157 * 1.35 * (1554.83 - R)], [1154, 0.157, 94.71], [1212, 0.212, 158.18], [1819, 0.241, 193.33], [2119, 0.311, 320.66], [2499, 0.349, 401.19], [3305, 0.3836, 487.66], [5547, 0.3969, 531.62], [20221, 0.4495, 823.40], [Infinity, 0.4717, 1272.31]],
  III: [[991, 0, 0], [1042, 0.125, (R) => 0.125 * 2.6 * (1372.15 - R)], [1108, 0.125, (R) => 0.125 * 1.35 * (1677.85 - R)], [1119, 0.125, 96.17], [1432, 0.1272, 98.64], [1962, 0.157, 141.32], [2240, 0.1938, 213.53], [2773, 0.2277, 289.47], [3389, 0.257, 370.72], [5965, 0.2881, 476.12], [20265, 0.3843, 1049.96], [Infinity, 0.4717, 2821.13]]
};
// Mapa de férias da Tracção: 10 turnos, que rodam de ano para ano
const FER_TURNOS = {1: ['06-01', '06-15'], 2: ['06-16', '06-30'], 3: ['07-01', '07-15'], 4: ['07-16', '07-31'], 5: ['08-01', '08-15'], 6: ['08-16', '08-31'], 7: ['09-01', '09-15'], 8: ['09-16', '09-30'], 9: ['05-15', '05-31'], 10: ['10-01', '10-15']};
const FER_ROTA = [5, 1, 8, 4, 9, 6, 2, 7, 3, 10];
const turnoDoAno = (t2026, ano) => { if (!t2026) return 0; const i = FER_ROTA.indexOf(t2026); return FER_ROTA[(((i + ano - 2026) % 10) + 10) % 10]; };
const fdm = (x) => +x.slice(3) + ' ' + MES[+x.slice(0, 2) - 1];
function irsRetido(R, P, pagoEm) {
  const tab = P.estado === 'casado1' ? 'III' : (P.estado === 'solteiro' && P.dep > 0 ? 'II' : 'I');
  const linhas = IRS_T[tab === 'II' ? 'I' : tab];
  const ad = tab === 'III' ? 42.86 : tab === 'II' ? 34.29 : 21.43;
  const e = linhas.find((x) => R <= x[0]);
  let taxa = e[1]; if (taxa > 0 && P.dep >= 3) taxa -= 0.01;
  const parcela = typeof e[2] === 'function' ? e[2](R) : e[2];
  let v = Math.max(0, R * taxa - parcela - (taxa > 0 ? ad * P.dep : 0));
  const metade = pagoEm === '2026-11';   // em novembro de 2026 a retenção foi reduzida a metade
  if (metade) v /= 2;
  return {v, tab, taxa, parcela, metade};
}
// ---------- Atrasos dos comboios no Ordenado ----------
// A função "guardar-atrasos" (Supabase) lê a página da IP de 10 em 10 minutos e guarda os atrasos na tabela atrasos_comboios.
// A IP não guarda histórico: só há atrasos a partir do dia em que se começou a guardar.
const ATR_INICIO = '2026-12-18';
const ATR = new Map();          // 'AAAA-MM-DD|comboio' -> paragens [[estação, prevista, real, passou], ...]
const ATR_PEDIDOS = new Set();  // chaves já pedidas (com ou sem dados)
const normAtr = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// vai buscar os atrasos guardados: por dia, só dos comboios que a pessoa fez nesse dia (Map dia -> Set de comboios) e que ainda não foram pedidos.
// Devolve true se chegou algo novo
async function carregarAtrasos(porDia) {
  if (typeof sb === 'undefined' || !sb) return false;
  const falta = [...porDia].filter(([d]) => d >= ATR_INICIO && d <= hojeIso()).map(([d, cs]) => [d, [...cs].filter((c) => /^\d{2,6}$/.test(c) && !ATR_PEDIDOS.has(d + '|' + c))]).filter((x) => x[1].length);
  const lotes = []; for (let i = 0; i < falta.length; i += 20) lotes.push(falta.slice(i, i + 20));   // pedidos pequenos: a base de dados só devolve 1000 linhas de cada vez
  let novo = false;
  await Promise.all(lotes.map(async (lote) => {
    const r = await sb.from('atrasos_comboios').select('data,comboio,paragens').not('paragens', 'is', null).or(lote.map(([d, cs]) => 'and(data.eq.' + d + ',comboio.in.(' + cs.join(',') + '))').join(','));
    if (!r || r.error) return;
    for (const x of r.data || []) { if (Array.isArray(x.paragens) && x.paragens.length) { ATR.set(x.data + '|' + x.comboio, x.paragens); ATR_REF.set(x.comboio, x.paragens); novo = true; } }
    // hoje ainda pode mudar: só fica marcado como pedido até ontem
    for (const [d, cs] of lote) if (d < hojeIso()) cs.forEach((c) => ATR_PEDIDOS.add(d + '|' + c));
  }));
  return novo;
}
const ORD_NOMES = {solteiro: 'Não casado', casado2: 'Casado, 2 titulares', casado1: 'Casado, 1 titular'};
function vistaOrdenado(v, meus) {
  const mat = S.perfil.matricula; const chave = 'ordenado-' + mat;
  const REV = minhaCat().startsWith('rev'); const TAB = REV ? ORD_INDICES_REV : ORD_INDICES; const PADRAO = REV ? ORD_PADRAO_REV : ORD_PADRAO;
  const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
  const noite = (a, b) => { let n = 0; if (b <= a) b += 1440; for (let t = a; t < b; t++) { const x = t % 1440; if (x >= 1200 || x < 420) n++; } return n / 60; };
  const ym = (y, m) => y + '-' + String(m).padStart(2, '0');
  const mesMais = (k, n) => { const [y, m] = k.split('-').map(Number); const t = y * 12 + m - 1 + n; return ym(Math.floor(t / 12), t % 12 + 1); };
  const nomeMes = (k) => MESES[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
  const durComb = durComboio;
  // médias do próprio H102 (para dias sem pormenor)
  const trabH = meus.filter((r) => trab(r.tipo) && num(r.conducao_min) > 0);
  const mediaCond = trabH.length ? trabH.reduce((s, r) => s + num(r.conducao_min), 0) / trabH.length : 200;
  const porData = new Map(); meus.forEach((r) => { if (!porData.has(r.data)) porData.set(r.data, r); });
  const base = baseEscala(mat);
  // baixa (marcada no calendário ou no H102): em que dia da baixa vai. Os 3 primeiros dias não se recebem (decisão do Gustavo, 23/12/2026).
  // Os descansos pelo meio contam como dias da mesma baixa, para ela não recomeçar do 1.º dia
  const ehBaixa = (d) => { const t = mat === S.perfil.matricula && S.troca && S.troca.get(d); if (t) return t.sit === 'Baixa'; const r = porData.get(d); return !!r && r.tipo === 'Ausência' && r.motivo === 'Baixa'; };
  const diaDaBaixa = (d) => {
    let n = 1, folgas = 0;
    for (let i = 1; n <= 3 && folgas < 7; i++) {
      const a = somaDias(d, -i);
      if (ehBaixa(a)) { n += folgas + 1; folgas = 0; continue; }
      const x = diaOrd(a); if (!x || x.txt !== 'Descanso') break;
      folgas += 1;
    }
    return n;
  };
  // folga trabalhada num dia alterado à mão: era descanso na escala e a pessoa passou a trabalhar. Conta como o descanso trabalhado do H102.
  // Formação e exames não contam: no H102 também não são folga trabalhada
  const SIT_PBS = ['Supra', 'Serviço especial', 'Reserva', 'Manobra'];
  // fora de Coimbra p.real é o serviço da rotação escolhida, visto noutra pessoa: a folga trabalhada dela não conta
  const folgaAlterada = (p) => (p.alterado && !p.sit || SIT_PBS.includes(p.sit)) && !ehDescanso(p) && eraFolga({...p, real: null});
  // um dia de trabalho, sempre no mesmo formato. O H102 manda, menos nos dias alterados à mão; sem H102 vale o que está no calendário (alterado ou previsto)
  // serviço de um dia (o do H102 ou o do calendário), para contar a condução
  const doCalendario = (p) => { const ps = (p.partes || []).filter((x) => x.ap_hora); return ps.length ? {servico: ps.map((x) => x.servico || '').join(' ; '), horario: ps.map((x) => x.ap_hora + '–' + fimParte(x)).join(' + '), ap_local: ps[0].ap_local || 'COB'} : null; };
  const fimParte = (x) => { if (x.ret_hora) return x.ret_hora; const f = (toMin(x.ap_hora) + (x.pnt ? toMin(x.pnt) : 480)) % 1440; return String(Math.floor(f / 60)).padStart(2, '0') + ':' + String(f % 60).padStart(2, '0'); };
  const linhaDe = (d) => {
    if (ehBaixa(d) || (mat === S.perfil.matricula && S.troca && (S.troca.get(d) || {}).sit === 'Greve')) return null;
    let r = porData.get(d), p = null;
    if (mat === S.perfil.matricula && S.troca && S.troca.has(d)) { p = base && diaPrevisto(mat, d, base); r = p && !p.sit && p.real && p.real !== p.h102 ? p.real : null; }
    if (r) return trab(r.tipo) ? r : null;
    p = p || (base && diaPrevisto(mat, d, base)); return p && !p.sit && p.tipo !== 'SUPRA' ? doCalendario(p) : null;
  };
  // minutos a conduzir de um dia: {cond, mais, n, falta}. O que passa da meia-noite só conta uma vez, na véspera ou no próprio dia
  const conducaoDe = (d, l, guardado) => {
    if (REV || d < CDU_INICIO || !l) return {cond: guardado, mais: 0, n: null, falta: []};
    const cedo = [...String(l.horario || '').matchAll(/(\d{1,2}):\d{2}[–-]/g)].some((x) => +x[1] < 6);
    const c = conducaoDia(d, l, cedo ? linhaDe(somaDias(d, -1)) : null); if (c.falta.length) c.cond = Math.max(c.cond, guardado); return c;
  };
  const diaOrd = (d) => {
    // dia de greve (marcado no calendário): não se trabalha nem se recebe o dia, vale mais do que o H102
    const tg = mat === S.perfil.matricula && S.troca && S.troca.get(d);
    if (tg && tg.sit === 'Greve') return {data: d, fonte: 'Alterado', trab: false, greve: true, txt: 'Greve'};
    if (ehBaixa(d)) { const n = diaDaBaixa(d); return {data: d, fonte: tg ? 'Alterado' : 'H102', trab: false, baixa: n <= 3, txt: 'Baixa' + (n <= 3 ? ' · ' + n + '.º dia, não pago' : '')}; }
    let r = porData.get(d), pbsAlt = false;
    // dia alterado à mão: vale o que a pessoa pôs, nunca o H102 por cima (regra do Gustavo)
    if (mat === S.perfil.matricula && S.troca && S.troca.has(d)) { const p = base && diaPrevisto(mat, d, base); r = p && !p.sit && p.real && p.real !== p.h102 ? p.real : null; pbsAlt = !!p && folgaAlterada(p); }
    if (r) {
      // o H102 às vezes repete o mesmo troço no horário (ex.: "00:00–00:12 + 12:56–20:34 + 00:00–00:12 + 12:56–20:34"): conta cada troço uma vez
      const vistos = new Set();
      const pares = [...String(r.horario || '').matchAll(/(\d{1,2}:\d{2})[–-](\d{1,2}:\d{2})/g)].filter((x) => !vistos.has(x[0]) && vistos.add(x[0]));
      if (!pares.length || !trab(r.tipo)) return {data: d, fonte: 'H102', trab: false, txt: r.tipo === 'Descanso' ? 'Descanso' : (r.tipo === 'Ausência' ? 'Ausência' : r.tipo || '—')};
      let min = 0, nt = 0;
      for (const [, a, b] of pares) { const ia = toMin(a), ib = b === '24:00' ? 1440 : toMin(b); min += ((ib - ia) + 1440) % 1440 || 0; nt += noite(ia, ib); }
      // serviço que passa a meia-noite: o troço 00:00–… é o fim do serviço da véspera, não é outro dia de trabalho;
      // se for só isso e até 2 h, também não é PB (AE cl. 46.ª n.º 8)
      const ant = porData.get(somaDias(d, -1));
      const continua = pares[0][1] === '00:00' && !!ant && /[–-](24:00|00:00)\s*$/.test(String(ant.horario || ''));
      const conta = !(continua && pares.length === 1) && !(r.tipo === 'Fim do serviço da véspera' && pares.length === 1 && toMin(pares[0][2]) - toMin(pares[0][1]) < 60);
      const ult = pares[pares.length - 1][2];
      // atrasos dos comboios (desde ATR_INICIO): o fim de cada parte passa para mais tarde; o noturno conta nesse tempo a mais
      let atr = null;
      if (d >= ATR_INICIO && d <= hojeIso()) {
        const e = efeitoAtrasos(d, r.servico, r.horario, r.ap_local);
        if (e.lidos) {
          const fimDe = (b) => b === '24:00' || b === '00:00' ? 1440 : toMin(b);
          const fins = e.partes.length === pares.length ? pares.map((x) => fimDe(x[2])) : [fimDe(ult)];
          const extras = e.partes.length === pares.length ? e.partes : [e.partes.reduce((a, b) => a + b, 0)];
          let mAtr = 0, nAtr = 0; extras.forEach((x, i) => { if (x > 0) { mAtr += x; nAtr += noite(fins[i] % 1440, (fins[i] + x) % 1440); } });
          atr = {min: mAtr, nt: nAtr, cond: 0, det: e.det};
        }
      }
      const cd = conducaoDe(d, r, num(r.conducao_min)); if (cd.mais) atr = {min: 0, nt: 0, det: [], ...atr, cond: cd.mais};
      return {data: d, fonte: 'H102', trab: true, conta, min: min, minBruto: min, cond: cd.cond, cd, nt, pbs: (mat === S.perfil.matricula && S.troca && S.troca.has(d) ? pbsAlt : !!num(r.folga_trabalhada)) && !(continua && pares.length === 1 && min <= 120), fora: !!num(r.dormida_fora), ini: toMin(pares[0][1]), fim: ult === '24:00' || ult === '00:00' ? 1440 : toMin(ult), txt: r.horario, atr};
    }
    if (!base) return null;
    const p = diaPrevisto(mat, d, base); if (!p) return null;
    const tf = turnoDoAno(turnoBase, +d.slice(0, 4)); const fr = tf && FER_TURNOS[tf];
    if (fr && !p.alterado && !p.sit && d.slice(5) >= fr[0] && d.slice(5) <= fr[1]) return {data: d, fonte: 'Previsto', trab: false, txt: 'Férias (' + tf + '.º turno)'};
    const fonte = p.alterado || p.sit ? 'Alterado' : 'Previsto';
    if (p.sit) return SIT_TRAB.includes(p.sit) ? {data: d, fonte, trab: true, conta: true, min: 480, minBruto: 480, cond: p.sit === 'Supra' ? mediaCond : 0, nt: 0, pbs: pbsAlt, fora: false, ini: null, fim: null, txt: p.sit} : {data: d, fonte, trab: false, txt: 'Ausência'};
    if (p.tipo === 'SUPRA') return {data: d, fonte, trab: true, conta: true, min: 480, minBruto: 480, cond: mediaCond, nt: 0, pbs: pbsAlt, fora: false, ini: null, fim: null, txt: 'SUPRA'};
    const ps = p.partes.filter((x) => x.ap_hora);
    if (!ps.length) return {data: d, fonte, trab: false, txt: p.tipo === 'Descanso' ? 'Descanso' : '—'};
    let min = 0, nt = 0, cond = 0;
    for (const x of ps) {
      const a = toMin(x.ap_hora); const dur = x.pnt ? toMin(x.pnt) : x.ret_hora ? (toMin(x.ret_hora) - a + 1440) % 1440 : 480;
      min += dur; nt += noite(a, a + dur);
      for (const t of String(x.servico || '').split('-')) { const m = /^\s*(\d{3,5})(?: [A-Z]{3})?\s*$/.exec(t); if (m) cond += durComb(m[1]); }
    }
    const lc = doCalendario(p), cd = conducaoDe(d, lc, Math.min(cond, min)); cond = cd.cond;
    const ult = [...ps].reverse().find((x) => x.ret_hora);
    // atrasos dos comboios também nos dias sem H102 (pelo serviço da escala), cada parte acaba à hora prevista
    let atr = null;
    if (d >= ATR_INICIO && d <= hojeIso()) {
      const e = efeitoAtrasos(d, lc.servico, lc.horario, lc.ap_local);
      if (e.lidos) {
        let mAtr = 0, nAtr = 0;
        e.partes.forEach((x, i) => { const q = ps[i]; if (!(x > 0) || !q) return; const a = toMin(q.ap_hora); const f = (a + (q.pnt ? toMin(q.pnt) : q.ret_hora ? (toMin(q.ret_hora) - a + 1440) % 1440 : 480)) % 1440; mAtr += x; nAtr += noite(f, (f + x) % 1440); });
        atr = {min: mAtr, nt: nAtr, cond: 0, det: e.det};
      }
    }
    if (cd.mais) atr = {min: 0, nt: 0, det: [], ...atr, cond: cd.mais};
    return {data: d, fonte, trab: true, conta: true, min, minBruto: min, cond, cd, nt, pbs: pbsAlt, fora: !!p.rep, ini: toMin(ps[0].ap_hora), fim: ult ? toMin(ult.ret_hora) : null, txt: resumoDia(p), pos: p.pos, atr};
  };
  // meses: do primeiro H102 (até 12 para trás) até 2 meses à frente
  const hoje = hojeIso(); const mHoje = hoje.slice(0, 7);
  const prim = meus.length ? meus[0].data.slice(0, 7) : mHoje;
  let kIni = prim < mesMais(mHoje, -12) ? mesMais(mHoje, -12) : prim; const kFim = mesMais(mHoje, 2);
  const diasDoMes = (k) => { const [y, m] = k.split('-').map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate(); return Array.from({length: n}, (_, i) => k + '-' + String(i + 1).padStart(2, '0')); };
  const cache = new Map(); let turnoBase = 0;
  const diasCalc = (k) => { if (!cache.has(k)) cache.set(k, diasDoMes(k).map(diaOrd)); return cache.get(k); };
  const calcMes = (P, kPago, semSub) => {
    const base0 = TAB[P.indice] || TAB[PADRAO.indice]; const fixo = base0 + 25 * P.ndiut + Math.round(base0 * 18.5) / 100;
    const R = fixo * 12 / 2080;
    const kT = mesMais(kPago, -1);   // as variáveis pagam-se no mês seguinte
    const ds = diasCalc(kT); const prox = diasCalc(mesMais(kT, 1));
    const tudo = [...ds, ...prox];
    let D = 0, pbs = 0, pbsFer = 0, pbsExtra = 0, nN = 0, nDD = 0, rep = 0, rep18 = 0, refExtra = 0, minServ = 0, minCond = 0, premio = 0, hExtra = 0;
    let atrMin = 0, atrNt = 0, atrCond = 0, atrDias = 0, atrLidos = 0;   // atrasos dos comboios (IP)
    const diasGreve = [];   // dias de greve: o dia não se recebe
    const diasBaixa = [];   // os 3 primeiros dias de cada baixa: não se recebem
    const fontes = {H102: 0, Alterado: 0, Previsto: 0};
    ds.forEach((x, i) => {
      if (!x) return; fontes[x.fonte] += 1;
      if (x.greve) diasGreve.push(x.data);
      if (x.baixa) diasBaixa.push(x.data);
      if (!x.trab) return;
      if (x.conta) D += 1;
      minServ += x.min; minCond += x.cond;
      const pb = x.pbs || (x.conta && ehFeriado(x.data, minhaCat()));   // feriado trabalhado = regime do descanso trabalhado (AE cl. 50.ª)
      if (pb && !x.pbs) pbsFer += 1;
      if (x.atr) { atrLidos += 1; atrMin += x.atr.min; atrNt += x.atr.nt; atrCond += x.atr.cond; if (x.atr.min || x.atr.cond) atrDias += 1; }
      if (REV) { if (x.conta) premio += P.premioProd; if (!pb) hExtra += Math.max(0, (x.minBruto + (x.atr ? x.atr.min : 0)) / 60 - 9); } else premio += ((x.conta ? 1.90 : 0) + x.cond * (1 + P.kmPorMin) / 520) * R;
      if (pb) { pbs += 1; pbsExtra += Math.max(0, x.minBruto / 60 - 8); nDD += x.nt; } else nN += x.nt;
      if (x.fora) {
        rep += 1; const nx = tudo[i + 1];
        const dur = nx && nx.trab && nx.ini != null && x.fim != null ? (nx.ini + 1440 - x.fim) / 60 : 12.5;
        if (dur > 18) { rep18 += 1; refExtra += 1; } else if (dur > 12) refExtra += 0.5;
      }
    });
    const taxaPbs = 1.5;   // descanso trabalhado: sempre RH+50%
    const itens = [
      ['Vencimento base (índice ' + P.indice + ')', base0, true],
      [P.ndiut + ' diuturnidade' + (P.ndiut === 1 ? '' : 's'), 25 * P.ndiut, true],
      ['Subsídio de escala (18,5%)', Math.round(base0 * 18.5) / 100, true],
      // greve: perde-se a retribuição do dia (8 h × valor-hora), descontada no mês seguinte, como as variáveis
      diasGreve.length ? ['Greve (' + diasGreve.length + ' × 8 h × ' + eur(R) + ')', -diasGreve.length * 8 * R, true, false, false, false, 'greve'] : null,
      diasBaixa.length ? ['Baixa (' + diasBaixa.length + ' × 8 h × ' + eur(R) + ')', -diasBaixa.length * 8 * R, true, false, false, false, 'baixa'] : null,
      ['Deslocação/itinerância (' + D + ' dias × ' + eur(P.deslocacao) + ')', D * P.deslocacao, true, false, true],
      REV ? ['Prémio de produtividade (' + D + ' dias × ' + eur(P.premioProd) + ')', premio, true, false, true] : ['Prémio de condução (' + D + ' dias, ' + pt(minCond / 60) + ' h a conduzir)', premio, true, false, true],
      ['Horas além das 9 h por dia (' + pt(hExtra) + ' h × ' + eur(R * 1.25) + ')', hExtra * R * 1.25, true, true, true],
      ['Abono transporte/disponibilidade (' + D + ' × ' + eur(P.transp) + ')', D * P.transp, true, false, true],
      ['Subsídio de refeição (' + pt(D + refExtra) + ' dias)', (D + refExtra) * P.refeicao, false],
      ['Subsídio de refeição sujeito a IRS', (D + refExtra) * P.refeicaoIRS, true],
      ['Trabalho noturno 20h–7h (' + pt(nN) + ' h × ' + eur(R * 0.25) + ')', nN * R * 0.25, true, false, true],
      ['Descansos e feriados trabalhados (' + pbs + (pbsFer ? ', dos quais ' + pbsFer + ' feriado' + (pbsFer > 1 ? 's' : '') : '') + ' × 8 h)', pbs * 8 * R * taxaPbs, true, true, true],
      ['Horas além das 8 h em descanso (' + pt(pbsExtra) + ' h)', pbsExtra * R * 1.75, true, true, true],
      ['Noturno em descanso (' + pt(nDD) + ' h)', nDD * R * 0.375, true, false, true],
      ['Repousos fora (' + (rep - rep18) + ' × ' + eur(P.ajuda18) + (rep18 ? ' + ' + rep18 + ' × ' + eur(P.ajuda30) : '') + ')', (rep - rep18) * P.ajuda18 + rep18 * P.ajuda30, false],
      // atrasos dos comboios (estimativa): o tempo depois da hora de fim é trabalho suplementar (RH+75%, cl. 48.ª); revisores: entra nas horas além das 9 h
      REV ? null : ['Atrasos: tempo além do horário (' + pt(atrMin / 60) + ' h × ' + eur(R * 1.75) + ')', atrMin / 60 * R * 1.75, true, true, true],
      ['Atrasos: noturno a mais (' + pt(atrNt) + ' h × ' + eur(R * 0.25) + ')', atrNt * R * 0.25, true, false, true],
      REV ? null : ['Prémio de condução: minutos a mais medidos (+' + Math.round(atrCond) + ' min a conduzir)', atrCond * (1 + P.kmPorMin) / 520 * R, true, false, true]
    ].filter(Boolean);
    const variaveis = itens.filter((x) => x[4]).reduce((s, x) => s + x[1], 0);
    if (semSub) return {variaveis};
    // subsídios: IRS à parte (retenção autónoma), Segurança Social normal
    const subs = [];
    const mP = +kPago.slice(5), aP = +kPago.slice(0, 4);
    if (mP === 11) subs.push(['Subsídio de Natal (cl. 44.ª)', fixo]);
    const tAno = turnoDoAno(P.turno, aP);
    if (tAno) {
      const mFer = +FER_TURNOS[tAno][0].slice(0, 2); const mPag = mFer - 1;   // subsídio pago no mês anterior ao início das férias (cl. 57.ª n.º 5)
      const anoRef = aP - 1;   // médias do ano civil anterior
      const media = () => { let soma = 0; for (let m = 1; m <= 12; m++) soma += calcMes(P, mesMais(ym(anoRef, m), 1), true).variaveis; return soma / 12; };
      if (mP === mPag) {
        subs.push(['Subsídio de férias (' + tAno + '.º turno, ' + fdm(FER_TURNOS[tAno][0]) + ' a ' + fdm(FER_TURNOS[tAno][1]) + '): ordenado', fixo]);
        subs.push(['Subsídio de férias: médias de ' + anoRef + ' (prémio, noturno, deslocação, transporte, descansos)', media()]);
      }
      // a retribuição das férias também leva as médias (cl. 57.ª n.º 1): no recibo é a linha "Ret. Férias (Média Var.)", no mês em que começam as férias; IRS com o mês, como no recibo
      if (mP === mFer) itens.push(['Retribuição de férias: médias de ' + anoRef + ' (prémio, noturno, deslocação, transporte, descansos)', media(), true]);
    }
    if (mP === 12) subs.push(['Subsídio de férias suplementar (3 dias, cl. 58.ª)', fixo / 30 * 3]);
    subs.forEach((x) => itens.push([x[0], x[1], true, false, false, true]));
    if (mP === 2) {   // prémio anual em fevereiro, pelos dias trabalhados no ano anterior
      let dt = 0; for (let m = 1; m <= 12; m++) dt += diasCalc(ym(aP - 1, m)).filter((d) => d && d.trab && d.conta).length;
      const v = dt > 220 ? 630 : dt >= 200 ? 560 : 0;   // AE cl. 42.ª n.º 7
      itens.push(['Prémio anual (' + dt + ' dias trabalhados em ' + (aP - 1) + (v ? '' : ', menos de 200') + ')', v, true]);
      subs.premio = dt;
    }
    const totSub = subs.reduce((s, x) => s + x[1], 0);
    const bruto = itens.reduce((s, x) => s + x[1], 0);
    const sujeito = itens.filter((x) => x[2]).reduce((s, x) => s + x[1], 0);
    const ts = itens.filter((x) => x[3]).reduce((s, x) => s + x[1], 0);   // trabalho suplementar: IRS à parte, à mesma taxa
    const ss = sujeito * P.ss / 100; const irs = irsRetido(sujeito - ts - totSub, P, kPago);
    irs.base = sujeito - ts - totSub; irs.ts = ts; irs.ef = irs.base ? irs.v / irs.base : 0; irs.vTS = ts * irs.ef * 0.5; irs.v += irs.vTS;   // trabalho suplementar: metade da taxa efetiva do mês (art. 99.º-C n.º 8 CIRS)
    irs.vSub = totSub ? irsRetido(totSub, P, kPago).v : 0; irs.sub = totSub; irs.v += irs.vSub;
    const quota = fixo * P.sindicato / 100;
    const liquido = bruto - ss - irs.v - quota;
    const previsto = fontes.Previsto + fontes.Alterado > 0;
    return {kPago, kT, D, hExtra, pbs, rep, nN, nDD, minServ, minCond, itens, subs, bruto, sujeito, ss, irs, quota, liquido, fontes, previsto, ds, greve: {dias: diasGreve, dia: 8 * R}, baixa: {dias: diasBaixa, dia: 8 * R}, atr: {min: atrMin, nt: atrNt, cond: atrCond, dias: atrDias, lidos: atrLidos}};
  };
  // ---------- desenho ----------
  const pagos = []; for (let k = mesMais(kIni, 1); k <= mesMais(kFim, 1); k = mesMais(k, 1)) pagos.push(k);
  if (S.ordSel && !pagos.includes(S.ordSel)) S.ordSel = null;
  const tira = el('div', {className: 'pom-tira'});
  const grande = el('section', {className: 'card pom-g'});
  const meusDados = el('section', {className: 'card pord-meus'});
  const form = el('div', {className: 'pord-form', hidden: true});
  const bDef = el('button', {type: 'button', className: 'pnotas', textContent: 'AJUSTAR VALORES'});
  bDef.addEventListener('click', () => { form.hidden = !form.hidden; });
  v.append(el('section', {className: 'card'}, el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Ordenado (estimativa)', style: 'margin:0'}), el('span', {className: 'pfonte-w'}, bDef)),
    el('p', {className: 'nota', textContent: 'Cada caixa é o mês em que recebes. O fixo é desse mês; as horas, prémios e repousos são do mês anterior. Conta pelo H102 quando existe, menos nos dias que alteraste à mão; sem H102 conta pelo teu calendário (com as tuas alterações). Desliza para ver meses anteriores e seguintes, sem fim.'}), form),
  tira, grande, meusDados);
  // de onde vieram os minutos a conduzir de um dia
  const FONTES = {ip: 'IP', gps: 'GPS', horario: 'horário'};
  const txtConducao = (d) => {
    if (!d.cd || !d.cd.n || !(d.cond > 0 || d.cd.falta.length)) return '';
    const f = Object.keys(FONTES).filter((k) => d.cd.n[k]).map((k) => (Object.keys(FONTES).filter((y) => d.cd.n[y]).length > 1 ? d.cd.n[k] + ' ' : '') + FONTES[k]).join(', ');
    return ' · a conduzir ' + hm(Math.round(d.cond + d.cd.mais)) + (f ? ' (' + f + ')' : '') + (d.cd.falta.length ? ' · sem horário: ' + [...new Set(d.cd.falta)].join(', ') : '');
  };
  const linhaV = (a, b, c) => el('div', {className: 'pord-l' + (c ? ' ' + c : '')}, el('span', {textContent: a}), el('b', {textContent: b}));
  let memoP = null, curP = null; const memo = new Map();
  const calc = (P, k) => { const ch = JSON.stringify(P); if (ch !== memoP) { memo.clear(); memoP = ch; } if (!memo.has(k)) memo.set(k, calcMes(P, k)); return memo.get(k); };
  let ocupado = true, antes = false, diasAbertos = false;   // a lista dos dias fica aberta quando chegam horas novas
  tira.addEventListener('scroll', () => {
    if (ocupado || !curP) return; const w = tira.clientWidth;
    if (tira.scrollLeft + w > tira.scrollWidth - w) { ocupado = true; for (let i = 0; i < 6; i++) pagos.push(mesMais(pagos[pagos.length - 1], 1)); mostra(curP); requestAnimationFrame(() => { ocupado = false; }); }
    else if (tira.scrollLeft < 120) { ocupado = true; for (let i = 0; i < 6; i++) pagos.unshift(mesMais(pagos[0], -1)); antes = true; mostra(curP); requestAnimationFrame(() => { ocupado = false; }); }
  }, {passive: true});
  const mostra = (P) => {
    if ((P.turno || 0) !== turnoBase) { turnoBase = P.turno || 0; cache.clear(); }
    curP = P; const sl = tira.scrollLeft, sw = tira.scrollWidth;
    const cont = pagos.map((k) => calc(P, k));
    const sel = S.ordSel || (pagos.includes(mHoje) ? mHoje : pagos[pagos.length - 1]);
    tira.replaceChildren(...cont.map((x) => {
      const b = el('button', {type: 'button', className: 'pom-m' + (x.kPago === sel ? ' on' : '') + (x.previsto ? ' prev' : '')},
        el('span', {className: 'pom-mn', textContent: MES[+x.kPago.slice(5) - 1] + ' ' + x.kPago.slice(2, 4)}),
        el('span', {className: 'pom-ml', textContent: eur(x.liquido).replace(',00', '')}),
        el('span', {className: 'pom-mt', textContent: (x.subs.length || x.subs.premio ? '🎁 ' : '') + (x.fontes.Previsto + x.fontes.Alterado === 0 ? 'H102' : x.fontes.H102 === 0 ? 'previsto' : 'misto')}));
      b.addEventListener('click', () => { S.ordSel = x.kPago; mostra(P); });
      return b;
    }));
    tira.scrollLeft = sl + (antes ? tira.scrollWidth - sw : 0); antes = false;
    const x = cont.find((c) => c.kPago === sel);
    const dias = el('div', {className: 'pom-dias', hidden: !diasAbertos},
      ...x.ds.filter(Boolean).map((d) => el('div', {className: 'pom-d' + (d.trab ? '' : ' fol')},
        el('span', {className: 'pom-dd', textContent: fmtDia(d.data)}),
        el('span', {className: 'pom-dt', textContent: String(d.txt || '').replace(/\s+/g, ' ') + (d.atr && (d.atr.min || d.atr.cond) ? ' · atraso: ' + (d.atr.min ? '+' + d.atr.min + ' min no fim' : '') + (d.atr.min && d.atr.cond ? ', ' : '') + (d.atr.cond && !REV ? '+' + d.atr.cond + ' min a conduzir' : '') + (d.atr.det.length ? ' (' + d.atr.det.join(', ') + ')' : '') : '') + txtConducao(d)}),
        el('span', {className: 'pfonte ' + (d.fonte === 'H102' ? 'h102' : d.fonte === 'Alterado' ? 'alt' : 'prev'), textContent: d.fonte}))));
    const bDias = el('button', {type: 'button', className: 'pnotas', textContent: 'VER OS DIAS DE ' + MESES[+x.kT.slice(5) - 1].toUpperCase()});
    bDias.addEventListener('click', () => { diasAbertos = dias.hidden; dias.hidden = !diasAbertos; });
    const ir = x.irs;
    grande.replaceChildren(
      el('div', {className: 'pom-cab'}, el('div', {}, el('div', {className: 'nota', textContent: 'Recebes em'}), el('h2', {textContent: nomeMes(x.kPago), style: 'margin:0'})),
        el('span', {className: 'pfonte ' + (x.previsto ? 'prev' : 'h102'), textContent: x.previsto ? 'Estimativa' : 'Pelo H102'})),
      el('div', {className: 'pom-liq', textContent: eur(x.liquido)}),
      el('div', {className: 'nota', textContent: 'líquido · bruto ' + eur(x.bruto) + ' · trabalho de ' + nomeMes(x.kT)}),
      el('div', {className: 'pom-fon'}, el('span', {textContent: x.fontes.H102 + ' dias do H102'}), el('span', {textContent: x.fontes.Alterado + ' alterados por ti'}), el('span', {textContent: x.fontes.Previsto + ' previstos pela escala'})),
      el('div', {className: 'pom-st'},
        ...[[x.D, 'dias'], [pt(x.minServ / 60), 'h serviço'], REV ? [pt(x.hExtra), 'h além 9 h'] : [pt(x.minCond / 60), 'h condução'], [pt(x.nN + x.nDD), 'h noturnas'], [x.pbs, 'PBS'], [x.rep, 'repousos']]
          .map(([n, l]) => el('div', {}, el('b', {textContent: String(n)}), el('span', {textContent: l})))),
      el('div', {className: 'pom-bl'}, el('div', {className: 'pom-bt', textContent: 'Abonos'}),
        ...x.itens.filter((i) => i[6] !== 'greve' && i[6] !== 'baixa' && Math.abs(i[1]) > 0.004).map((i) => linhaV(i[0], eur(i[1]))),
        linhaV(x.greve.dias.length || x.baixa.dias.length ? 'Total dos abonos' : 'Bruto', eur(x.bruto + (x.greve.dias.length + x.baixa.dias.length) * x.greve.dia), 'pord-sep')),
      // aba Greve: cada dia de greve de mês do trabalho não se recebe (8 h × valor-hora), sai do bruto
      x.greve.dias.length ? el('div', {className: 'pom-bl'}, el('div', {className: 'pom-bt', textContent: 'Greve'}),
        ...x.greve.dias.map((d) => linhaV(fmtDia(d) + ' · dia não pago (8 h × ' + eur(x.greve.dia / 8) + ')', '−' + eur(x.greve.dia))),
        linhaV('Descontado por greve (' + x.greve.dias.length + ' dia' + (x.greve.dias.length > 1 ? 's' : '') + ')', '−' + eur(x.greve.dias.length * x.greve.dia), 'pord-sep'),
        x.baixa.dias.length ? '' : linhaV('Bruto', eur(x.bruto), 'pord-sep')) : '',
      // baixa: os 3 primeiros dias de cada uma saem do bruto, como a greve
      x.baixa.dias.length ? el('div', {className: 'pom-bl'}, el('div', {className: 'pom-bt', textContent: 'Baixa'}),
        ...x.baixa.dias.map((d) => linhaV(fmtDia(d) + ' · dia não pago (8 h × ' + eur(x.baixa.dia / 8) + ')', '−' + eur(x.baixa.dia))),
        linhaV('Descontado por baixa (' + x.baixa.dias.length + ' dia' + (x.baixa.dias.length > 1 ? 's' : '') + ')', '−' + eur(x.baixa.dias.length * x.baixa.dia), 'pord-sep'),
        linhaV('Bruto', eur(x.bruto), 'pord-sep')) : '',
      el('div', {className: 'pom-bl'}, el('div', {className: 'pom-bt', textContent: 'Descontos'}),
        linhaV('Segurança Social (' + pt(P.ss) + '% de ' + eur(x.sujeito) + ')', '−' + eur(x.ss)),
        linhaV('IRS, Tabela ' + ir.tab + ' sobre ' + eur(ir.base) + ' (' + (ir.taxa * 100).toLocaleString('pt-PT', {maximumFractionDigits: 2}) + '% − ' + eur(ir.parcela) + (P.dep ? ' − dependentes' : '') + ')' + (ir.metade ? ', a metade em novembro' : ''), '−' + eur(ir.v - ir.vTS - ir.vSub)),
        ir.ts ? linhaV('IRS do trabalho suplementar (' + eur(ir.ts) + ' a metade da taxa: ' + pt(ir.ef * 50) + '%)', '−' + eur(ir.vTS)) : '',
        ir.sub ? linhaV('IRS dos subsídios (' + eur(ir.sub) + ', à parte)', '−' + eur(ir.vSub)) : '',
        linhaV('Taxa efetiva de IRS', pt(ir.ef * 100) + '%'),
        P.sindicato ? linhaV('Quota sindical (' + pt(P.sindicato) + '%)', '−' + eur(x.quota)) : '',
        linhaV('Líquido', eur(x.liquido), 'pord-sep pom-fim')),
      bDias, dias,
      x.kT >= ATR_INICIO.slice(0, 7) ? el('p', {className: 'nota', textContent: 'Atrasos dos comboios (IP): ' + (x.atr.lidos ? x.atr.lidos + ' dias com atrasos lidos' + (x.atr.dias ? ', ' + x.atr.dias + ' com tempo a mais' : ', nenhum com tempo a mais') : 'ainda sem atrasos lidos neste mês') + '. A IP não guarda histórico: só contam os dias desde ' + fmtDia(ATR_INICIO) + '. Conta o atraso do último comboio de cada parte do serviço como tempo além do horário (trabalho suplementar, +75%), o noturno nesse tempo e os minutos a mais a conduzir no prémio. É uma estimativa: o que vale é o registo da empresa.'}) : '',
      !REV && x.kT >= CDU_INICIO.slice(0, 7) ? el('p', {className: 'nota', textContent: 'Minutos a conduzir: contam os da IP. Quando a IP não os dá, conta o GPS do Yard Alert neste telemóvel e, sem GPS, o horário do comboio. Cada minuto só conta uma vez.'}) : '',
      el('p', {className: 'nota', textContent: 'Dias de greve (marcados no calendário) contam 0: não há prémio, deslocação, transporte nem refeição e desconta-se o dia (8 h × valor-hora), no recibo do mês seguinte, como as variáveis. Baixa: os 3 primeiros dias de cada baixa descontam-se da mesma forma; do 4.º dia em diante mantém-se o vencimento fixo e só não há prémios e abonos desses dias. Não entram: acertos, outras faltas. As folgas trabalhadas contam como descanso trabalhado, também nos dias que alteraste à mão. Subsídio de Natal em novembro; de férias no mês antes do teu turno e as médias outra vez no mês das férias (o turno roda 5>1>8>4>9>6>2>7>3>10 de ano para ano); suplementar em dezembro; prémio anual em fevereiro (menos de 200 dias: 0 €; 200 a 220: 560 €; mais de 220: 630 €). IRS pelas tabelas de retenção de 2026 (Continente, Despacho 233-A/2026): descansos trabalhados e horas a mais retêm a metade da taxa efetiva do mês; subsídios retêm à parte, pela tabela sobre o próprio valor; em novembro de 2026 a retenção é metade. Segurança Social 11%.'}));
  };
  // campos das definições (iguais para todos)
  const campos = REV ? [['deslocacao', 'Deslocação por dia'], ['ajuda18', 'Repouso fora até 18 h'], ['ajuda30', 'Repouso fora mais de 18 h'], ['premioProd', 'Prémio de produtividade por dia (revisão 6,20 · bilheteira 7,50)']]
    : [['deslocacao', 'Deslocação por dia'], ['ajuda18', 'Repouso fora até 18 h'], ['ajuda30', 'Repouso fora de 18 a 30 h'], ['kmPorMin', 'Km por minuto a conduzir (prémio)']];
  IDB.get(chave).then((g) => {
    const P = lerGuardado(PADRAO, g); P.ndiut = Math.round(entre(P.ndiut, 0, 9)); P.dep = Math.round(entre(P.dep, 0, 9)); P.turno = Math.round(entre(P.turno, 0, 10)); P.sindicato = entre(P.sindicato, 0, 100); P.ss = entre(P.ss, 0, 100);
    if (!TAB[P.indice]) P.indice = PADRAO.indice;
    if (!REV) { if (P.deslocacao === 7.30) P.deslocacao = 8.30; if (P.ajuda18 === 27.50) P.ajuda18 = 28.50; if (P.ajuda30 === 30) P.ajuda30 = 32; }   // valores antigos guardados passam aos da tabela SMAQ 2026
    if (!ORD_NOMES[P.estado]) P.estado = 'solteiro';
    const ins = {};
    form.replaceChildren(...campos.map(([k, nome]) => { const i = el('input', {type: 'number', min: 0, max: 1000, step: '0.01', inputMode: 'decimal', value: String(P[k])}); ins[k] = i; return el('label', {className: 'pord-c'}, el('span', {textContent: nome}), i); }));
    const IND = Object.keys(TAB).map(Number);
    const grava = () => { IDB.set(chave, JSON.stringify(P)); mostra(P); pinta(); };
    const bG = el('button', {type: 'button', className: 'btn pri', textContent: 'Guardar'});
    bG.addEventListener('click', () => { for (const [k] of campos) { const n = parseFloat(String(ins[k].value).replace(',', '.')); if (!isNaN(n)) P[k] = entre(n, 0, 1000); ins[k].value = String(P[k]); } form.hidden = true; grava(); });
    form.append(bG);
    const passo = (titulo, ver, menos, mais, largo) => {
      const val = el('div', {className: 'pmd-v'}); const sub = el('div', {className: 'pmd-s'});
      const bm = el('button', {type: 'button', className: 'pmd-b', textContent: '−', 'aria-label': 'Menos'});
      const bp = el('button', {type: 'button', className: 'pmd-b', textContent: '+', 'aria-label': 'Mais'});
      bm.addEventListener('click', () => { menos(); grava(); }); bp.addEventListener('click', () => { mais(); grava(); });
      return {caixa: el('div', {className: 'pmd' + (largo ? ' largo' : '')}, el('div', {className: 'pmd-t', textContent: titulo}), el('div', {className: 'pmd-r'}, bm, val, bp), sub), pinta: () => { const [a, b] = ver(); val.textContent = a; sub.textContent = b || ''; }};
    };
    const opcoes = (titulo, ops, ler, por, largo) => {
      const bs = ops.map(([txt, valor]) => { const x = el('button', {type: 'button', className: 'pmd-o', textContent: txt}); x.addEventListener('click', () => { por(valor); grava(); }); return [x, valor]; });
      return {caixa: el('div', {className: 'pmd' + (largo ? ' largo' : '')}, el('div', {className: 'pmd-t', textContent: titulo}), el('div', {className: 'pmd-os'}, ...bs.map((y) => y[0]))), pinta: () => bs.forEach(([y, valor]) => y.classList.toggle('on', ler() === valor))};
    };
    const caixas = [
      passo('O teu índice', () => [String(P.indice), eur(TAB[P.indice]) + ' base'],
        () => { const i = IND.indexOf(P.indice); P.indice = IND[Math.max(0, i - 1)]; }, () => { const i = IND.indexOf(P.indice); P.indice = IND[Math.min(IND.length - 1, i + 1)]; }),
      passo('Diuturnidades', () => [String(P.ndiut), eur(25 * P.ndiut) + ' por mês'], () => { P.ndiut = Math.max(0, P.ndiut - 1); }, () => { P.ndiut = Math.min(9, P.ndiut + 1); }),
      opcoes('IRS · És casado?', [['Não casado', 'solteiro'], ['Casado, os dois trabalham', 'casado2'], ['Casado, só eu trabalho', 'casado1']], () => P.estado, (y) => { P.estado = y; }, true),
      passo('IRS · Dependentes', () => [String(P.dep), P.dep ? 'filhos a cargo' : 'sem filhos a cargo'], () => { P.dep = Math.max(0, P.dep - 1); }, () => { P.dep = Math.min(9, P.dep + 1); }),
      opcoes('Sócio do sindicato', [['Sim · 2%', 2], ['Não', 0]], () => (P.sindicato > 0 ? 2 : 0), (y) => { P.sindicato = y; }),
      passo('O teu turno de férias em 2026', () => {
        if (!P.turno) return ['—', 'carrega + para escolher (1 a 10)'];
        const a = +hojeIso().slice(0, 4); const ts = [a, a + 1, a + 2].map((y) => { const t = turnoDoAno(P.turno, y); return y + ': ' + t + '.º (' + fdm(FER_TURNOS[t][0]) + '–' + fdm(FER_TURNOS[t][1]) + ')'; });
        return [P.turno + '.º turno', ts.join(' · ')];
      }, () => { P.turno = Math.max(0, (P.turno || 0) - 1); }, () => { P.turno = Math.min(10, (P.turno || 0) + 1); }, true)
    ];
    const pinta = () => caixas.forEach((c) => c.pinta());
    meusDados.replaceChildren(el('h2', {textContent: 'Os teus dados', style: 'margin:0 0 4px'}),
      el('p', {className: 'nota', textContent: 'Responde ao que for diferente para ti. A taxa de IRS sai das tabelas legais com estas respostas. Fica guardado só neste telemóvel.'}),
      el('div', {className: 'pmd-g'}, ...caixas.map((c) => c.caixa)));
    pinta(); mostra(P);
    // atrasos guardados dos comboios dos meus serviços (desde ATR_INICIO), horas do GPS e horários em falta: quando chegam, volta a contar
    const hj = hojeIso(); const porDia = new Map(); const mais = (d, n) => { if (!porDia.has(d)) porDia.set(d, new Set()); porDia.get(d).add(n); };
    // o que passa da meia-noite lê-se no dia em que o comboio partiu: pede-se também a véspera
    (mat === S.perfil.matricula ? meusCompletos() : meus).forEach((r) => { if (r.data < ATR_INICIO || r.data > hj) return; partesConducao(r.servico, r.horario, r.ap_local).forEach((x) => x.segs.forEach((g) => { mais(r.data, g.n); if (x.ini != null && x.ini < 360) mais(somaDias(r.data, -1), g.n); })); });
    const refaz = () => { if (curP && v.isConnected) { cache.clear(); memo.clear(); memoP = null; mostra(curP); } };
    (async () => {
      const novo = await Promise.all([carregarAtrasos(porDia).catch(() => false), lerGpsTempos()]); if (novo.some(Boolean)) refaz();
      if (await carregarHorarios().catch(() => false)) refaz();
    })();
    requestAnimationFrame(() => { const on = tira.querySelector('.on'); if (on) tira.scrollLeft = on.offsetLeft - tira.offsetLeft - tira.clientWidth / 2 + on.clientWidth / 2; requestAnimationFrame(() => { ocupado = false; }); });
  });
}
