// Menus do agente com os números dele: reservas, horas, repousos, PBS, descansos, ausências, comboios.
const diaAntes = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
const NOMES_EST = {AVO: 'Aveiro', AVV: 'Aveiro', GUA: 'Guarda', FFO: 'Figueira da Foz', CRA: 'Caldas da Rainha', VFO: 'Vilar Formoso', OAZ: 'Oliveira de Azeméis', ENT: 'Entroncamento', PCA: 'Porto Campanhã', SVO: 'Sernada do Vouga', LSA: 'Lisboa Sta. Apolónia', ORI: 'Lisboa Oriente', PSB: 'Porto S. Bento', CPA: 'Porto Campanhã', OVA: 'Ovar', ESP: 'Espinho', ALF: 'Alfarelos', TVE: 'Torres Vedras', COV: 'Covilhã', BLA: 'Braga'};
// noites fora: acabou fora nesse dia, ou começou fora no dia seguinte
function noitesFora(rows) {
  const m = new Map(); const por = new Map(rows.map((r) => [r.data, r]));
  for (const r of rows) {
    if (num(r.dormida_fora)) m.set(r.data, {noite: r.data, local: r.ret_local, antes: r, depois: por.get(new Date(Date.parse(r.data + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10))});
    if (num(r.inicio_fora)) { const n = diaAntes(r.data); if (!m.has(n)) m.set(n, {noite: n, local: r.ap_local, antes: por.get(n), depois: r}); }
  }
  return Array.from(m.values()).sort((a, b) => a.noite < b.noite ? -1 : 1);
}
// linhas horizontais com o valor à esquerda; e a zona de toque com o nome do mês por baixo da coluna i
function eixoGrafico(g, {W, H, L, B, T}, ticks, max) {
  for (const t of ticks) { const y = H - B - (H - B - T) * t / max; g.append(sv('line', {x1: L, x2: W - 4, y1: y, y2: y, class: 'pgrid'})); const tx = sv('text', {x: L - 6, y: y + 4, class: 'pax', 'text-anchor': 'end'}); tx.textContent = t; g.append(tx); }
}
function colunaMes(g, grp, {H, L, B, T}, i, bw, x, mes) {
  grp.append(sv('rect', {x: L + i * bw, y: T, width: bw, height: H - B - T, fill: 'transparent'}));
  const tx = sv('text', {x, y: H - 6, class: 'pax', 'text-anchor': 'middle'}); tx.textContent = MES[+mes.slice(5) - 1]; g.append(tx);
}
const ticksAte = (max, passo) => Array.from({length: Math.floor(max / passo) + 1}, (_, i) => i * passo);
function barrasMes(valores, cor, un) {
  // valores: [[ 'AAAA-MM', número ], ...]
  const W = 640, H = 180, L = 30, B = 22, T = 8; const bw = (W - L - 8) / Math.max(1, valores.length);
  const mx = Math.max(1, ...valores.map((x) => x[1]));
  const g = sv('svg', {viewBox: `0 0 ${W} ${H}`, class: 'pchart', role: 'img'});
  const passo = mx > 200 ? (() => { const e = Math.pow(10, Math.floor(Math.log10(mx / 5))); return [1, 2, 5, 10].map((f) => f * e).find((x) => mx / x <= 6); })() : mx > 60 ? 20 : mx > 20 ? 10 : mx > 8 ? 2 : 1;   // valores grandes (ex.: horas do depósito): ~5 linhas
  eixoGrafico(g, {W, H, L, B, T}, ticksAte(mx, passo), mx);
  valores.forEach(([k, val], i) => {
    const h = (H - B - T) * val / mx; const x = L + i * bw + bw * 0.2, w = bw * 0.6; const grp = sv('g', {class: 'pbar'});
    grp.append(sv('rect', {x, y: H - B - h, width: w, height: Math.max(0, h), rx: 3, fill: cor}));
    colunaMes(g, grp, {H, L, B, T}, i, bw, x + w / 2, k);
    dica(grp, () => [MES[+k.slice(5) - 1] + ' ' + k.slice(0, 4), pt(val) + un]); g.append(grp);
  });
  return g;
}
const mesesDe = (rows) => Array.from(new Set(rows.map((r) => r.data.slice(0, 7)))).sort();
const porMesSoma = (todos, f) => mesesDe(todos).map((k) => [k, todos.filter((r) => r.data.startsWith(k)).reduce((s, r) => s + f(r), 0)]);
function pagina(v, titulo, frase, tiles, grafico, cab, linhas) {
  v.append(el('section', {className: 'card'}, el('h2', {textContent: titulo}),
    tiles ? el('div', {className: 'tiles'}, ...tiles.map(([l, val, c]) => el('div', {className: 'tile', style: '--acc:' + c}, el('div', {className: 'lbl', textContent: l}), el('div', {className: 'num', textContent: String(val)})))) : '',
    grafico || ''));
  v.append(el('section', {className: 'card'}, el('div', {className: 'scroll'}, linhas.length ? tabela(cab, linhas) : el('p', {className: 'nota', textContent: 'Nada a mostrar no período.'}))));
}
// revisores: minutos da entrada à saída de cada parte do serviço, e minutos em cima dos comboios que faz
const minES = (r) => { let m = 0; for (const x of [...String(r.horario || '').matchAll(/(\d{1,2}):(\d{2})[–-](\d{1,2}):(\d{2})/g)]) m += (((+x[3]) * 60 + (+x[4])) - ((+x[1]) * 60 + (+x[2])) + 1440) % 1440; return m; };
const efetivoMin = (r) => { if (r._ef === undefined) r._ef = H102.emComboio(r.servico, r.ap_local); return r._ef.min; };

function vistaAgente(v) {
  const meusH = S.dados.filter((r) => r.matricula === S.perfil.matricula).sort((a, b) => a.data < b.data ? -1 : 1);
  const meus = meusCompletos();
  const k = S.vistaAg || 'inicio';
  if (insp() && ['relatorio', 'dia', 'grelha'].includes(k)) { vistaControlo(v, k); return; }
  if (insp() && k === 'ordenado') { vistaOrdenadoInsp(v); return; }   // inspetor: o Ordenado é sempre o dele, mesmo com um maquinista escolhido
  if (insp() && !['servico', 'entradas', 'comboio', 'atrasos', 'material'].includes(k)) {
    const caixaInsp = blocoInspetor(k);
    if (k === 'inicio' && !inspPessoa()) {   // inspetor: o Início começa como o dos maquinistas, com a escala dele; logo a seguir, a caixa para procurar o colaborador
      inspInicio(v); const dias = v.querySelector('.pdet-carr'); const sec = dias && dias.closest('section');
      if (sec) sec.after(caixaInsp); else v.append(caixaInsp);
    } else v.append(caixaInsp);
    if (!inspPessoa()) { if (k === 'inicio') vistaEquipa(v); else if (k === 'calendario') vistaEscalaInsp(v); else if (k === 'ordenado') vistaOrdenadoInsp(v); else v.append(el('section', {className: 'card'}, el('p', {className: 'lead', textContent: 'Escolhe um nome na lista acima para veres este menu com os dados dessa pessoa.'}))); return; }
  }
  if (k === 'calendario') { vistaCalendario(v); return; }
  if (k === 'entradas') { vistaEntradas(v); return; }
  if (k === 'servico') { vistaServico(v); return; }
  if (k === 'ordenado') { vistaOrdenado(v, meusH); return; }
  if (k === 'comboio' || k === 'atrasos') { vistaAtrasos(v); return; }
  if (k === 'material') { vistaMaterial(v); return; }
  if (k === 'inicio' && gestor()) { blocoGestor(v); return; }   // conta de gestão: o Início é só a caixa para procurar um colaborador
  if (k === 'inicio' || !meus.length) { vistaPessoal(v); return; }
  const trabR = meus.filter((r) => trab(r.tipo));
  if (k === 'reservas') {
    const rs = trabR.filter((r) => num(r.reserva_min) > 0 || num(r.supra));
    const tot = rs.reduce((s, r) => s + num(r.reserva_min), 0);
    pagina(v, 'As minhas reservas', 'Reserva no início e no fim do turno (−40 min se PR, −50 min se TR, −30 min se RG). Os dias de SUPRA (serviço a indicar) não somam horas. Toca num mês do gráfico para ver o valor.',
      [['Horas de reserva', pt(tot / 60) + ' h', COR['Ausência']], ['Dias com reserva', rs.length, '#22d3ee'], ['Dias de SUPRA', rs.filter((r) => num(r.supra)).length, '#eab308']],
      barrasMes(porMesSoma(meus, (r) => trab(r.tipo) ? num(r.reserva_min) / 60 : 0), COR['Ausência'], ' h'),
      ['Dia', 'Código', 'Horário', 'Reserva', 'Serviço'], rs.slice().reverse().map((r) => linha([fmtDia(r.data), r.codigo, r.horario, num(r.supra) ? 'SUPRA (a indicar)' : hm(r.reserva_min), {t: r.servico, c: 'serv'}])));
  } else if (k === 'horas' && minhaCat().startsWith('rev')) {
    // revisores: só horas de trabalho, da entrada à saída de cada parte do serviço (até hoje)
    const hj = hojeIso();
    const rs0 = trabR.filter((r) => r.data <= hj && minES(r) > 0);
    const ms = Array.from(new Set(rs0.map((r) => r.data.slice(0, 7)))).sort().map((m) => { const rs = rs0.filter((r) => r.data.startsWith(m)); return [m, rs.length, rs.reduce((a, r) => a + minES(r), 0) / 60, rs.reduce((a, r) => a + efetivoMin(r), 0) / 60]; });
    const t = (i) => ms.reduce((a, x) => a + x[i], 0);
    pagina(v, 'As minhas horas', 'Trabalho efetivo: horas em cima dos comboios que fazes, da partida à chegada de cada comboio, pelos horários CP (não conta comboios s/s nem táxis). Horas de trabalho: da entrada à saída de cada serviço. Mês a mês, até hoje. Os dias de SUPRA (serviço a indicar) não somam horas.',
      [['Trabalho efetivo', pt(t(3)) + ' h', '#22d3ee'], ['Horas de trabalho', pt(t(2)) + ' h', 'var(--gr)'], ['Dias ao serviço', t(1), '#94a3b8'], ['Média por dia', pt(t(2) / Math.max(1, t(1))) + ' h', '#94a3b8']],
      barrasMes(ms.map((x) => [x[0], x[3]]), '#338ced', ' h de trabalho efetivo'),
      ['Mês', 'Dias ao serviço', 'Trabalho efetivo', 'Horas de trabalho', 'Média por dia'], ms.slice().reverse().map((x) => linha([MES[+x[0].slice(5) - 1] + ' ' + x[0].slice(0, 4), x[1], pt(x[3]) + ' h', pt(x[2]) + ' h', pt(x[2] / Math.max(1, x[1])) + ' h'])));
  } else if (k === 'horas') {
    const ms = mesesDe(meus).map((m) => { const rs = trabR.filter((r) => r.data.startsWith(m)); const s = (f) => rs.reduce((a, r) => a + num(r[f]), 0) / 60; return [m, rs.length, s('minutos'), s('conducao_min'), s('reserva_min')]; });
    const t = (i) => ms.reduce((a, x) => a + x[i], 0);
    pagina(v, 'As minhas horas', 'Horas de serviço (apresentação à retirada), de condução (ao comando dos comboios) e de reserva, mês a mês.',
      [['Horas de serviço', pt(t(2)) + ' h', 'var(--gr)'], ['Condução', pt(t(3)) + ' h', '#22d3ee'], ['Reserva', pt(t(4)) + ' h', COR['Ausência']], ['Média por dia', pt(t(2) / Math.max(1, t(1))) + ' h', '#94a3b8']],
      barrasMes(ms.map((x) => [x[0], x[3]]), '#338ced', ' h de condução'),
      ['Mês', 'Dias ao serviço', 'Horas de serviço', 'Condução', 'Reserva', 'Média por dia'], ms.slice().reverse().map((x) => linha([MES[+x[0].slice(5) - 1] + ' ' + x[0].slice(0, 4), x[1], pt(x[2]) + ' h', pt(x[3]) + ' h', pt(x[4]) + ' h', pt(x[2] / Math.max(1, x[1])) + ' h'])));
  } else if (k === 'repousos') {
    const ns = noitesFora(meus); const locais = new Map(); ns.forEach((n) => { const l = NOMES_EST[n.local] || n.local || '?'; locais.set(l, (locais.get(l) || 0) + 1); });
    const top = Array.from(locais).sort((a, b) => b[1] - a[1]);
    pagina(v, 'Os meus repousos fora', 'Conta uma noite fora quando o serviço acaba fora de Coimbra, ou quando o serviço do dia seguinte começa fora (por exemplo depois de um dia sem mapa).',
      [['Noites fora', ns.length, 'var(--tl)'], ...top.slice(0, 3).map(([l, c]) => [l, c, '#14b8a6'])],
      barrasMes(mesesDe(meus).map((m) => [m, ns.filter((n) => n.noite.startsWith(m)).length]), '#14b8a6', ' noites'),
      ['Noite de', 'Local', 'Serviço desse dia', 'Serviço do dia seguinte'], ns.slice().reverse().map((n) => linha([fmtDia(n.noite), NOMES_EST[n.local] || n.local, {t: n.antes ? (n.antes.horario || n.antes.codigo) + ' · ' + (n.antes.comboios || '') : 'sem mapa', c: 'serv'}, {t: n.depois ? (n.depois.horario || n.depois.codigo) + ' · ' + (n.depois.comboios || '') : 'sem mapa', c: 'serv'}])));
  } else if (k === 'pbs') {
    const rs = meus.filter((r) => num(r.folga_trabalhada));
    pagina(v, 'As minhas PBS', 'Descansos (D) em que trabalhaste. Cada PBS dá direito a um dia de compensação (código A7023 quando é gozada).',
      [['PBS', rs.length, COR.PBS], ['Compensações gozadas', meus.filter((r) => r.motivo === 'Compensação').length, '#00a888']],
      barrasMes(mesesDe(meus).map((m) => [m, rs.filter((r) => r.data.startsWith(m)).length]), COR.PBS, ' PBS'),
      ['Dia', 'Fez', 'Horário', 'Comboios', 'Serviço'], rs.slice().reverse().map((r) => linha([fmtDia(r.data), r.codigo, r.horario, {t: r.comboios, c: 'trens'}, {t: r.servico, c: 'serv'}])));
  } else if (k === 'descansos') {
    const rs = meus.filter((r) => r.tipo === 'Descanso'); let cur = 0, best = 0;
    meus.forEach((r) => { if (trab(r.tipo)) { cur += 1; best = Math.max(best, cur); } else cur = 0; });
    pagina(v, 'Os meus descansos', 'Dias de descanso (D) gozados, mês a mês.',
      [['Descansos gozados', rs.length, '#94a3b8'], ['PBS (D trabalhado)', meus.filter((r) => num(r.folga_trabalhada)).length, COR.PBS], ['Máx. dias seguidos a trabalhar', best, 'var(--am)']],
      barrasMes(mesesDe(meus).map((m) => [m, rs.filter((r) => r.data.startsWith(m)).length]), '#94a3b8', ' descansos'),
      ['Dia', 'Situação'], rs.slice().reverse().map((r) => linha([fmtDia(r.data), r.codigo === 'D' ? 'Descanso' : r.codigo])));
  } else if (k === 'ausencias') {
    const rs = meus.filter((r) => r.tipo === 'Ausência' || String(r.tipo).startsWith('Feriado')); const mot = new Map();
    rs.forEach((r) => { const m = String(r.tipo).startsWith('Feriado') ? 'Feriado' : r.motivo || 'Ausência'; mot.set(m, (mot.get(m) || 0) + 1); });
    pagina(v, 'As minhas ausências e férias', 'Férias, baixas, formação, compensações, feriados e outras ausências, pelo código do mapa.',
      Array.from(mot).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m, c], i) => [m, c, ['#00a888', '#d28e05', '#9887ef', '#338ced', '#94a3b8'][i]]),
      barrasMes(mesesDe(meus).map((m) => [m, rs.filter((r) => r.data.startsWith(m)).length]), '#00a888', ' dias'),
      ['Dia', 'Motivo', 'Código', 'Observações'], rs.slice().reverse().map((r) => linha([fmtDia(r.data), String(r.tipo).startsWith('Feriado') ? 'Feriado' : r.motivo || 'Ausência', r.codigo, r.observacoes])));
  } else if (k === 'comboios') {
    const m = new Map(); trabR.forEach((r) => String(r.comboios || '').split(', ').filter(Boolean).forEach((c) => { if (!m.has(c)) m.set(c, []); m.get(c).push(r.data); }));
    const lst = Array.from(m).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    pagina(v, 'Os meus comboios', 'Todos os comboios que aparecem nos teus serviços (conduzidos ou em viagem s/s).',
      [['Comboios diferentes', lst.length, '#338ced'], ['Mais frequente', lst.length ? lst[0][0] : '—', '#22d3ee']], null,
      ['Comboio', 'Dias', 'Primeira vez', 'Última vez'], lst.map(([c, ds]) => linha([{t: c, c: 'trens'}, ds.length, fmtDia(ds[0]), fmtDia(ds[ds.length - 1])])));
  }
}
