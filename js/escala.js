// O dia de uma pessoa: escala prevista, mapa H102, trocas, situações e o cartão de detalhe.
// ================= PAINEL PESSOAL (agentes normais) =================
const CAT = [
  ['Serviço', '#338ced'], ['PBS', '#e76624'], ['Férias', '#00a888'], ['Formação', '#9887ef'], ['Ausência', '#d28e05'],
  ['Descanso', '#475569'], ['Feriado', '#94a3b8']
];
const COR = Object.fromEntries(CAT);
function categoria(r) {
  if (num(r.folga_trabalhada)) return 'PBS';
  if (r.tipo === 'Descanso') return 'Descanso';
  if (String(r.tipo).startsWith('Feriado')) return 'Feriado';
  if (r.tipo === 'Ausência') return r.motivo === 'Férias' ? 'Férias' : r.motivo === 'Formação' ? 'Formação' : 'Ausência';
  return 'Serviço';
}

// ---------- escala prevista (posição na COBM20 + horários CP) ----------
const NPOS = () => (!escCoimbra() && S.nPos) || N_POS_COIMBRA;   // fora de Coimbra: o número de rotações do depósito
// fora de Coimbra: o serviço de uma rotação num dia vem do servidor (guardado para não pedir duas vezes)
const POS_CACHE = new Map();
async function servicoDaPos(n, d, cat) {   // cat: outra categoria (ex.: um maquinista a ver os revisores)
  const k = (cat ? cat + '|' : '') + d + '|' + n; if (POS_CACHE.has(k)) return POS_CACHE.get(k);
  let v = null; try { const r = await (cat ? sb.rpc('servico_da_posicao_cat', {p_data: d, p_pos: +n, p_cat: cat}) : sb.rpc('servico_da_posicao', {p_data: d, p_pos: +n})); v = (!r.error && r.data && r.data[0]) || null; } catch (e) { v = null; }
  POS_CACHE.set(k, v); return v;
}
const resumoPos = (v) => { if (!v) return 'sem horas conhecidas'; const t = String(v.horario || '').match(/\d{1,2}:\d{2}/g); return t ? (v.ap_local || '') + ' ' + t[0] + (t[1] ? ' → ' + (v.ret_local || '') + ' ' + t[t.length - 1] : '') : (/supra/i.test(String(v.servico || v.horario || '')) ? 'SUPRA' : /descanso/i.test(String(v.tipo || v.servico || '')) ? 'Descanso' : (v.servico || '—')); };
function baseEscala(mat) {
  const l = S.dados.filter((r) => r.matricula === mat && /^\d+$/.test(String(r.rot_escala || ''))).sort((a, b) => a.data < b.data ? -1 : 1);
  return l.length ? {data: l[l.length - 1].data, pos: +l[l.length - 1].rot_escala} : null;
}
function diaPrevisto(mat, d, base) {
  base = base || baseEscala(mat); if (!base) return null;
  const n = NPOS(); let posPrev = (((base.pos - 1 + difDias(d, base.data)) % n) + n) % n + 1;
  const tq = mat === S.perfil.matricula && S.troca && S.troca.has(d) ? S.troca.get(d) : null; const troca = tq ? tq.pos : null;
  const h102 = S.dados.find((r) => r.matricula === mat && r.data === d) || null;
  if (h102 && /^\d+$/.test(String(h102.rot_escala || ''))) posPrev = +h102.rot_escala;
  if (tq && tq.sit) return {data: d, mat, pos: null, posPrev, h102, com: null, alterado: true, sit: tq.sit, tipo: tq.sit, partes: [], ini: null, fim: null, rep: false, real: null, dt: H102.dtype(d)};
  // uma alteração feita à mão (troca com um colega) vale mais do que o H102
  const real = troca ? (escCoimbra() ? null : (() => { const c = POS_CACHE.get(d + '|' + troca); return c ? Object.assign({}, c, {data: d, matricula: mat, observacoes: '', rot_efetiva: String(troca), rot_escala: h102 ? h102.rot_escala : '', tipo: 'Troca'}) : null; })()) : h102;
  const pos = troca || posPrev;
  const partes = escCoimbra() ? H102.service(String(pos), d).filter((x) => x.servico) : [];
  const sv = partes.map((x) => x.servico);
  const tipo = sv.includes('Descanso') ? 'Descanso' : sv.includes('SUPRA') ? 'SUPRA' : partes.length ? 'Serviço' : '—';
  const tr = partes.filter((x) => x.servico !== 'Descanso' && x.servico !== 'SUPRA');
  const ini = tr.find((x) => x.ap_hora) || null;
  const fim = tr.length ? H102.saida(pos, d) : null;
  const rep = tr.some((x) => x.rep_f);
  return {data: d, mat, pos, posPrev, h102, com: tq ? tq.com : null, alterado: !!troca, tipo, partes: tr, ini, fim, rep, real, dt: H102.dtype(d)};
}
// dia de folga: descanso agora, ou era descanso na escala (mesmo que tenha passado a ter uma rotação)
const ehDescanso = (p) => p.sit === 'Descanso' || (p.real ? p.real.tipo === 'Descanso' : p.tipo === 'Descanso');
const eraFolga = (p) => ehDescanso(p) || !!(p.real && num(p.real.folga_trabalhada)) || (p.posPrev != null && escCoimbra() && H102.service(String(p.posPrev), p.data).some((x) => x.servico === 'Descanso')) || !!(p.h102 && (String(p.h102.rot_escala) === 'D' || /^descanso$/i.test(String(p.h102.tipo || ''))));
// rotação da escala e a que ficou (ex.: D-58); os D vão a vermelho
// dia que não é rotação (baixa, formação, serviço especial…): a primeira letra da situação. Quando duas começam pela mesma letra,
// a mais comum fica só com a letra e as outras levam uma segunda, minúscula. D é sempre descanso e S é sempre supra.
const SIGLAS_SIT = {'Descanso': 'D', 'Supra': 'S', 'SUPRA': 'S', 'Ausência': 'A', 'Atestado': 'At', 'A.Família': 'Af', 'Baixa': 'B', 'Cláusula': 'C', 'C.Trabalhadores': 'Ct', 'Compensações': 'Co', 'Compensação': 'Co',
  'D.Sangue': 'Ds', 'Dispensa eleitoral': 'De', 'Exames médicos': 'E', 'Feriado': 'F', 'Férias': 'Fé', 'Formação': 'Fo', 'Funções de formador': 'Ff', 'Greve': 'G', 'Licença': 'L', 'Licença do ano anterior': 'La',
  'Licença parental': 'Lp', 'Licença de casamento': 'Lc', 'Manobra': 'M', 'Óbito de familiar': 'O', 'Outras ausências': 'Oa', 'Processo disciplinar': 'P', 'Reserva': 'R', 'Sindicato': 'Si', 'Seguro - Acidente de trabalho': 'Sg',
  'Serviço especial': 'Se', 'Serviço dispensado': 'Sd', 'TE - Exames': 'Te', 'TE - Sem retribuição': 'Ts', 'Tolerancia de ponto': 'T'};
function siglaSit(nome) {
  const t = String(nome || '').trim(); if (SIGLAS_SIT[t]) return SIGLAS_SIT[t];
  const k = t.toLowerCase(); const igual = Object.keys(SIGLAS_SIT).find((x) => x.toLowerCase() === k); if (igual) return SIGLAS_SIT[igual];
  // motivo do H102 que não está na lista: iniciais das duas primeiras palavras (ou as duas primeiras letras)
  const ps = t.split(/[^A-Za-zÀ-ÿ]+/).filter((x) => x.length > 2);
  return ps.length ? ps[0][0].toUpperCase() + (ps[1] ? ps[1][0] : ps[0][1]).toLowerCase() : 'A';
}
// a situação do dia, por extenso, quando não é rotação, descanso nem supra ('' nos outros dias)
function situacaoDia(p) {
  if (p.sit) return /^(Descanso|Supra)$/.test(p.sit) ? '' : p.sit;
  if (!p.real) return '';
  const t = String(p.real.tipo || '');
  return t === 'Ausência' ? p.real.motivo || 'Ausência' : t.startsWith('Feriado') ? 'Feriado' : '';
}
function rotTroca(p) {
  // o que estava previsto (antes) e o que a pessoa faz (depois): número da rotação, D (descanso) ou S (supra)
  const svPrev = p.posPrev != null && escCoimbra() ? H102.service(String(p.posPrev), p.data) : [];
  const rr = p.real ? [p.real.rot_escala, p.real.codigo, p.real.tipo, p.real.horario].join(' ') : '';
  const realD = p.real && (String(p.real.rot_escala) === 'D' || /^descanso$/i.test(String(p.real.tipo || '')));
  const realS = p.real && (/SUPRA/i.test(String(p.real.rot_escala || '') + ' ' + String(p.real.tipo || '')) || (/SUPRA/i.test(String(p.real.horario || '') + ' ' + String(p.real.servico || '')) && !/\d{1,2}:\d{2}/.test(String(p.real.horario || '') + ' ' + String(p.real.servico || ''))));
  const mudado = p.alterado || (p.real && /troc|alter/i.test(String(p.real.tipo || '')));
  // rotação de ORIGEM (fica fixa): vem do dia na escala/H102 (D, SUPRA ou número), nunca da posição extrapolada.
  // Fora de Coimbra os dias de Descanso/SUPRA já guardam 'D'/'SUPRA' em rot_escala; usa-se o H102 do próprio dia.
  const h = p.h102 || null;
  const hD = h && (String(h.rot_escala) === 'D' || /^descanso$/i.test(String(h.tipo || '')));
  const hS = h && (String(h.rot_escala) === 'SUPRA' || /supra/i.test(String(h.tipo || '')));
  let antes = (p.real && String(p.real.rot_escala) === 'D') || hD || svPrev.some((x) => x.servico === 'Descanso') ? 'D'
    : (p.real && /SUPRA/i.test(String(p.real.rot_escala || ''))) || hS || svPrev.some((x) => x.servico === 'SUPRA') ? 'S'
    : p.posPrev != null ? String(p.posPrev) : '';
  const sit = situacaoDia(p);
  if (sit) return {antes, depois: '', mudou: false, sit, sigla: siglaSit(sit)};
  let depois;
  if (p.sit) depois = siglaSit(p.sit);
  // rotações com letra do H102 (E1, L3, C6): o código inteiro, não só o número
  else if (p.real && /^Rotação [A-Z]/.test(String(p.real.tipo || ''))) depois = String(p.real.codigo || p.real.rot_efetiva || '').replace(/\^/g, '');
  else if (p.real) depois = realD && !/troc|alter/i.test(String(p.real.tipo || '')) ? 'D' : realS || (!/\d/.test(String(p.real.codigo || '')) && /SUPRA/i.test(rr)) ? 'S'
    : ((String(p.real.rot_efetiva || '').match(/^\d+$/) || String(p.real.codigo || '').match(/\d+/) || [''])[0]);
  else depois = p.tipo === 'Descanso' ? 'D' : p.tipo === 'SUPRA' ? 'S' : p.pos != null ? String(p.pos) : '';
  // descanso ou supra sem ninguém ter mudado: fica só o D ou o S
  if (!mudado && (depois === 'D' || depois === 'S')) antes = depois;
  return {antes, depois, mudou: !!antes && !!depois && antes !== depois};
}
// D a vermelho, S a azul, número a vermelho; o serviço recebido num dia de D ou S fica a cinzento
const rotSpan = (t, recebido) => el('span', {className: t === 'D' ? 'rot-d' : t === 'S' ? 'rot-s' : recebido ? 'rot-g' : 'rot-n', textContent: t});
function rotNos(p) {
  const r = rotTroca(p); const f = document.createDocumentFragment();
  const deFolga = r.antes === 'D' || r.antes === 'S';
  // não trabalhou na rotação: a letra da situação; se o dia era descanso, D, traço e a letra (ex.: D-B)
  if (r.sit) { if (r.antes === 'D') f.append(rotSpan('D'), '-'); f.append(el('span', {className: 'rot-a' + (SIT_TRAB.includes(r.sit) ? ' trab' : ''), textContent: r.sigla, title: r.sit})); return f; }
  if (r.mudou) f.append(rotSpan(r.antes), '-', rotSpan(r.depois, deFolga)); else if (r.depois || r.antes) f.append(rotSpan(r.depois || r.antes));
  // feriado: os números das rotações ficam a vermelho, como no PB, e oscilam
  if (p.data && !ehDescanso(p) && ehFeriado(p.data, minhaCat())) f.querySelectorAll('.rot-n,.rot-g').forEach((x) => { x.className = 'rot-fer'; });
  return f;
}
// número da rotação no calendário: o maior que couber no quadrado (rg1 = até 2 letras, rg2 = 3, rg3 = trocas compridas, em duas linhas, ex.: 29-102)
function rotCal(nos) {
  const s = el('span', {className: 'sv cod'}, nos); const n = s.textContent.length;
  s.classList.add(n <= 2 ? 'rg1' : n === 3 ? 'rg2' : 'rg3');
  return s;
}
const semAzul = (c) => ['var(--cy)', '#22d3ee', '#338ced', 'var(--bl)', '#3b82f6'].includes(c) ? '#D1D5DB' : c === '#475569' ? '#6b6b6b' : c;
const corDia = (p) => p.sit ? (SIT_TRAB.includes(p.sit) ? '#a78bfa' : '#22c55e') : p.real ? (COR[categoria(p.real)] || 'var(--cy)') : p.tipo === 'Descanso' ? '#475569' : p.tipo === 'SUPRA' ? '#eab308' : 'var(--cy)';
function resumoDia(p) {
  if (p.sit) return p.sit;
  if (p.real) { const c = categoria(p.real); const hz = String(p.real.horario || ''); if (!/\d{1,2}:\d{2}/.test(hz) && /SUPRA/i.test(hz + ' ' + String(p.real.servico || ''))) return 'SUPRA'; return c === 'Serviço' || c === 'PBS' ? (p.real.horario || p.real.codigo) : (p.real.motivo || p.real.tipo); }
  if (p.tipo !== 'Serviço') return p.tipo === 'SUPRA' ? 'SUPRA (a indicar)' : p.tipo;
  return (p.ini ? p.ini.ap_local + ' ' + p.ini.ap_hora : '') + ' → ' + (p.fim ? (p.fim.loc + ' ' + p.fim.hora).trim() : '');
}
// último comboio de um texto de serviço e a hora a que acaba. Vale a hora escrita ao lado ("16830 FFO [23:03–00:02]", "16830 FFO às 23:00");
// sem hora, a do horário. PR, RB, ET e RG não são viagem.
function ultimoComboio(txt) {
  let loc = 'COB', u = null; const H = '(\\d{1,2}[:h]\\d{2})';
  for (const m of String(txt || '').matchAll(new RegExp('\\b(PR|RB|ET|RG)?(\\d{3,6})(?![\\d:])(?:\\s?s/s)?(?:\\s+([A-Z]{3})\\b)?(?:\\s*(?:às|as)?\\s*\\[?' + H + '(?:\\s*[–-]\\s*' + H + ')?\\]?)?', 'g'))) {
    if (m[1]) continue;
    let h = m[5] || m[4];
    if (!h && COMBOIOS[m[2]]) { const j = m[3] ? /–(\d\d:\d\d)/.exec(H102.anotar(m[2] + ' ' + m[3], loc)) : null; const f = j || m[3] ? null : janelaComboio(m[2]); h = j ? j[1] : f ? horaMin(f.fim) : null; }
    if (m[3]) loc = m[3];
    if (h) u = {loc: m[3] || '', hora: h.replace('h', ':').padStart(5, '0'), resto: String(txt).slice(m.index + m[0].length)};
  }
  return u;
}
const horaMin = (n) => String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
// saída escrita no fim do serviço ("… · COB 21:34"), que é também como a escala a mostra
const RE_SAIDA = /·\s*(?:sa[ií]da\s*)?([A-Z]{3})?\s*(\d{1,2}[:h]\d{2})\s*$/;
// tempos do AE (cl. 23.ª) e da IGT 3, que o concretiza: 15 min de retirada; resguardo 15 e preparação 30 min por unidade
// (UTE 2240, a de Coimbra; UTD 600, UDD 450 e 9630 são iguais). A escala soma-os à retirada: a RG de Coimbra acaba 30 min depois de chegar.
const MARGEM_SAIDA = 15, MIN_RESGUARDO = 15, MIN_PREPARA = 30, MIN_REFEICAO = 50;
// o que falta fazer depois do último comboio: resguardo (RG), preparação (PR) e refeição (TR); "Mult" ou "Dupla" são 2 unidades, "Tripla" 3
function trabalhoFinal(resto) {
  let min = 0; const cod = [];
  for (const m of String(resto || '').matchAll(/\b(?:(RG|PR)\s?\d{3,6}|(resguardo)|(prepara(?:ção|r)?)(?![a-zà-ÿ]))(?:\s+(Mult|Dupla|Tripla))?|\((TR)\)/gi)) {
    const um = /tripla/i.test(m[4] || '') ? 3 : m[4] ? 2 : 1, rg = m[2] || /rg/i.test(m[1] || '');
    min += m[5] ? MIN_REFEICAO : (rg ? MIN_RESGUARDO : MIN_PREPARA) * um; cod.push(m[5] ? 'TR' : (rg ? 'RG' : 'PR') + um);
  }
  return {min, cod: cod.join('-')};
}
// serviço reescrito com o lápis: a saída que passou a ter, ou null se continua a ser a do mapa ou da escala.
// Vale a saída que a pessoa escreveu; se só mudou o último comboio ou o que faz depois dele, é a chegada mais os tempos do AE
// (com reserva no fim, fica a que estava)
function saidaEscrita(p, meu) {
  const orig = servicoTexto(p), a = RE_SAIDA.exec(meu.texto), b = RE_SAIDA.exec(orig);
  if (a && (!b || a[2] !== b[2] || (a[1] || '') !== (b[1] || ''))) return {loc: a[1] || '', hora: a[2].replace('h', ':').padStart(5, '0')};
  const u = ultimoComboio(meu.texto), v = ultimoComboio(orig); if (!u) return null;
  const f = trabalhoFinal(u.resto);
  if ((v && u.hora === v.hora && u.loc === v.loc && f.cod === trabalhoFinal(v.resto).cod) || /Resv|Reserva/i.test(u.resto)) return null;
  return {loc: u.loc, hora: horaMin(minHora(u.hora) + MARGEM_SAIDA + f.min), contas: true};
}
// o dia do H102 partido como a escala: o fim da véspera (cont) e o serviço do dia, cada um com local e hora de entrada e de saída.
// O mapa só traz "00:00–02:04 + 13:36–20:36" e repete a rotação base ("; ROT. 42: …") quando o serviço foi alterado: conta cada parte uma vez.
function partesReais(p) {
  const r = p.real, pares = [...String(r.horario || '').matchAll(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g)].map((m) => ({ini: m[1].padStart(5, '0'), fim: m[2].padStart(5, '0')}));
  if (!pares.length) return [];
  const [pt, ...rot] = String(r.servico || '').split(/\s*;\s*ROT\. \w+:\s*/), temPT = /PT \d+\[/.test(pt);
  const limpo = (t) => t.replace(/^[\s;^]+|[\s;^]+$/g, '');
  const txts = (temPT ? pt.split(/PT \d+\[[^\]]*\]\s*=\s*/).slice(1) : pt.split(/\s+;\s+/)).concat(rot.flatMap((t) => t.split(/\s+;\s+/))).map(limpo);
  const certo = txts.length === pares.length && txts.every(Boolean);
  const fimM = (x) => minHora(x.fim) <= minHora(x.ini) ? minHora(x.fim) + 1440 : minHora(x.fim);
  const l = [];
  pares.forEach((x, i) => { if (!l.some((y) => minHora(x.ini) < fimM(y) && minHora(y.ini) < fimM(x))) l.push({...x, txt: certo ? txts[i] : ''}); });
  l.sort((x, y) => minHora(x.ini) - minHora(y.ini));
  const ontem = S.dados.find((y) => y.matricula === p.mat && y.data === somaDias(p.data, -1));
  const cont = l[0].ini === '00:00' && (l.length > 1 || !r.ap_local || /^Fim/.test(String(r.tipo || '')) || /[–-]\s*(24:00|00:00)\s*$/.test(String((ontem && ontem.horario) || '')));
  const rotN = /^\d+$/.test(String(r.rot_efetiva || '')) ? String(r.rot_efetiva) : '';
  const ultLoc = (t) => (t.match(/\b[A-Z]{3}\b/g) || []).filter((x) => x !== 'ROT').pop() || (/RG[13]6830\b/.test(t) ? 'FFO' : '');   // 16830 e 36830 acabam na Figueira da Foz
  l.forEach((x, i) => {
    x.cont = cont && !i; x.ap = x.cont ? '' : i ? l[i - 1].ret : r.ap_local || '';
    // depois do fim da véspera começa onde dormiu; se acabou em casa (ou perto), começa em Coimbra. Nos outros depósitos vale o local do mapa
    if (cont && i === 1) x.ap = !x.ap || !escCoimbra() ? r.ap_local || x.ap : SEM_REPOUSO.has(x.ap) ? 'COB' : x.ap;
    const t = x.cont && rotN && H102.service(rotN, p.data).find((y) => !y.ap_hora && y.ret_hora);
    x.ret = i === l.length - 1 ? r.ret_local || ultLoc(x.txt) : ultLoc(x.txt) || (t ? t.ret_local : '');
  });
  // de onde vinha o comboio da véspera, para as horas dele: o mapa às vezes traz esse local como o de início do dia
  if (cont && r.ap_local && r.ap_local !== l[0].ret) l[0].de = r.ap_local;
  const u = l[l.length - 1];
  if (u.fim === '24:00' || (u.fim === '00:00' && u.ini !== '00:00')) {   // o mapa corta às 24:00: o fim está no mapa do dia seguinte ou na escala
    const am = S.dados.find((y) => y.matricula === p.mat && y.data === somaDias(p.data, 1)), q = am ? partesReais({real: am, data: am.data, mat: p.mat})[0] : null;
    const s = rotN ? H102.saida(rotN, p.data) : null;
    if (q && q.cont) { u.passou = true; u.fim = q.fim; u.ret = q.ret || (s && s.loc) || u.ret; } else if (s && s.passou) { u.passou = true; u.fim = s.hora; u.ret = s.loc; }
  }
  return l;
}
// uma parte do serviço por extenso: entrada, comboios com horas e saída (a que passa a meia-noite diz isso, como na escala)
const partesTexto = (p) => p.real ? partesReais(p).map((x) => ({ent: x.cont ? 'Continua da véspera' : (x.ap + ' ' + x.ini).trim(), txt: x.txt && H102.anotar(x.txt, x.ap || x.de || 'COB'), sai: x.passou ? 'passa da meia-noite' : (x.ret + ' ' + x.fim).trim()}))
  : (p.partes || []).map((x) => ({ent: x.ap_hora ? (x.ap_local || 'COB') + ' ' + x.ap_hora : 'Continua da véspera', txt: H102.anotar(x.servico, x.ap_local || 'COB'), sai: x.ret_hora ? (x.ret_local || '') + ' ' + x.ret_hora : 'passa da meia-noite'}));
const quadroParte = (x) => el('div', {className: 'pserv'}, el('b', {}, comHoras(x.ent + ' · ')), comHoras(x.txt), el('b', {}, comHoras(' · ' + x.sai)));
// horas do dia no cartão, sempre "COB 13:36 → COB 20:36": a entrada do serviço do dia (o fim da véspera vem por baixo) e a saída certa,
// também quando passa a meia-noite ou foi reescrito. Com dois serviços no mesmo dia (a 59) aparecem os dois
function horasDoCartao(p, nova) {
  let t = resumoDia(p); const de = (loc, h) => ((loc || '') + ' ' + h).trim();
  if (p.real && /^\d{1,2}:\d{2}/.test(t)) {
    const l = partesReais(p), hoje = l.filter((x) => !x.cont); if (!l.length) return t;
    t = hoje.length ? hoje.map((x) => de(x.ap, x.ini) + ' → ' + de(x.ret, x.fim)).join(' + ') : '→ ' + de(l[0].ret, l[0].fim);
  } else if (!p.real && !p.sit) {
    const hoje = (p.partes || []).filter((x) => x.ap_hora);
    if (hoje.length > 1 && p.fim) t = hoje.map((x, i) => de(x.ap_local, x.ap_hora) + ' → ' + (i === hoje.length - 1 ? de(p.fim.loc, p.fim.hora) : de(x.ret_local, x.ret_hora))).join(' + ');
  }
  return nova && t.includes('→') ? t.replace(/→[^→]*$/, '→ ' + de(nova.loc, nova.hora)) : t;
}
// detalhe completo do dia (entrada, serviço com horas dos comboios, saída)
// o mesmo dia há um ano (limite do servidor: current_date - 1 year)
const haUmAno = () => { const h = hojeIso(); return (+h.slice(0, 4) - 1) + h.slice(4); };
// serviço do dia tal como vem do mapa ou da escala, sem as horas dos comboios (serve para saber se mudou)
function servicoBase(p) {
  if (p.real) return servicoLimpo(p.real.servico);
  return (p.partes || []).map((x) => x.servico || '').join('\n');
}
// o mesmo serviço como aparece no ecrã, para a pessoa editar
function servicoTexto(p) {
  const l = partesTexto(p);
  if (p.real && !(l.length && l.every((x) => x.txt))) { const t = servicoBase(p); return t ? H102.anotar(t, p.real.ap_local || 'COB') : ''; }
  return l.map((x) => x.ent + ' · ' + x.txt + ' · ' + x.sai).join('\n');
}
// o texto escrito vale para a rotação em que foi escrito: se a pessoa trocar ou alterar o dia, aparece o serviço novo
const rotChave = (p) => p.sit ? 'sit:' + p.sit : p.alterado ? 'rot:' + p.pos : '';
const servicoMeu = (p) => { const m = S.srv && S.srv.get(p.data); return m && m.rot === rotChave(p) ? m : null; };
// o que a pessoa escreveu nesse dia, em poucas palavras, para a quadrícula do calendário: a nota ou, sem nota, o que acrescentou ao serviço
function escritoCurto(p) {
  const nota = S.notas && S.notas.get(p.data); if (nota) return nota.replace(/\s+/g, ' ');
  const m = servicoMeu(p); if (!m) return '';
  const pal = (t) => t.split(/[\s;·]+|-(?=\S)/).filter(Boolean);
  const tinha = new Set(pal(H102.anotar(m.de, (p.real && p.real.ap_local) || 'COB') + ' ' + m.de + ' ' + servicoTexto(p)));
  return pal(m.texto).filter((x) => !tinha.has(x)).join(' ') || 'editado';
}
function detalheDia(p, grande) {
  const box = el('div', {className: 'pdet'});
  const podeMudar = p.mat === S.perfil.matricula && p.data >= haUmAno() && !insp();   // pedido do Gustavo, 19/12: dias anteriores até 1 ano também se podem alterar
  const lista = el('div', {className: 'plista', hidden: true});
  // TROCA: troca com o colega que tem essa rotação. ALTERAR: dada pela chefia, só muda a minha (sem troca).
  // De supra ou de descanso nunca há troca, por isso aí só aparece ALTERAR.
  const bAlt = podeMudar ? el('button', {type: 'button', className: 'plink', textContent: 'ALTERAR'}) : '';
  const bTro = podeMudar ? el('button', {type: 'button', className: 'plink ptroca-b', textContent: 'TROCA'}) : '';
  let modoLista = null;
  const abrirLista = (modo) => {
    if (!lista.hidden && modoLista === modo) { lista.hidden = true; modoLista = null; }
    else { lista.replaceChildren(); encherLista(lista, p, modo); lista.hidden = false; modoLista = modo; }
    if (bAlt) bAlt.textContent = modoLista === 'alterar' ? 'FECHAR' : 'ALTERAR';
    if (bTro) bTro.textContent = modoLista === 'troca' ? 'FECHAR' : 'TROCA';
    soltar();
  };
  if (bAlt) bAlt.addEventListener('click', () => abrirLista('alterar'));
  if (bTro) bTro.addEventListener('click', () => abrirLista('troca'));
  const minha = p.mat === S.perfil.matricula && !insp();
  const notaTxt = minha && S.notas ? S.notas.get(p.data) : null;
  const meu = minha ? servicoMeu(p) : null;   // serviço reescrito pela própria pessoa (lápis)
  const ed = el('div', {className: 'pnota-ed', hidden: true});
  // na caixa do Início o tamanho é fixo; só cresce quando se abre ALTERAR ou o lápis
  const soltar = () => { const c = box.closest('.pdet-caixa'); if (c) c.classList.toggle('livre', !lista.hidden || !ed.hidden); };
  // lápis, ao lado do serviço: a pessoa corrige o texto do serviço e escreve o que quiser. Só ela vê, e não mexe nas horas nem no H102.
  const bLap = minha ? el('button', {type: 'button', className: 'plapis', title: 'Editar o serviço'}) : '';
  const corpo = [];   // o que dá lugar ao editor enquanto se escreve
  if (bLap) {
    bLap.setAttribute('aria-label', 'Editar o serviço e escrever'); bLap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5"/></svg>';
    const mostrarEd = (on) => { ed.hidden = !on; corpo.forEach((x) => { x.hidden = on; }); soltar(); };
    bLap.addEventListener('click', () => {
      if (!ed.childNodes.length) {
        const orig = servicoTexto(p);
        const campo = (rotulo, valor, dica, max) => { const t = el('textarea', {maxLength: max, placeholder: dica, value: valor}); const cresce = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; t.addEventListener('input', cresce); t.cresce = cresce; ed.append(el('label', {}, el('span', {textContent: rotulo}), t)); return t; };
        const tS = campo('Serviço', meu ? meu.texto : orig, 'Escreve aqui o serviço…', 4000);
        const tN = campo('Nota (aparece no calendário)', notaTxt || '', 'Escreve aqui o que quiseres sobre este dia…', 2000);
        const msg = el('span', {className: 'nota'});
        const bG = el('button', {type: 'button', className: 'btn pri', textContent: 'Guardar'});
        const bC = el('button', {type: 'button', className: 'btn', textContent: 'Cancelar'});
        const bO = el('button', {type: 'button', className: 'btn', textContent: 'Repor o original'});
        bO.addEventListener('click', () => { tS.value = orig; tS.cresce(); });
        bC.addEventListener('click', () => { mostrarEd(false); ed.replaceChildren(); });
        bG.addEventListener('click', async () => {
          const sv = limpo(tS.value, 4000).trim(), nota = limpo(tN.value, 2000).trim();
          const mudou = sv && sv !== orig.trim();
          const guardado = S.srv && S.srv.get(p.data);
          // texto escrito para outra rotação (antes de uma troca): não se perde por se escrever só uma nota
          const outro = !mudou && !meu && guardado ? guardado : null;
          const novo = mudou ? {texto: sv, de: meu && sv === meu.texto ? meu.de : servicoBase(p), rot: rotChave(p)} : outro;
          bG.disabled = bC.disabled = bO.disabled = true; msg.textContent = 'A guardar…';
          const deMim = {matricula: S.perfil.matricula, data: p.data};
          let r;
          try {
            r = nota || novo ? await sb.from('notas_dia').upsert({...deMim, texto: nota || null, servico: novo ? novo.texto : null, servico_de: novo ? novo.de : null, servico_rot: novo ? novo.rot : null, atualizado_em: new Date().toISOString()})
              : await sb.from('notas_dia').delete().eq('matricula', deMim.matricula).eq('data', p.data);
          } catch (e) { r = {error: e}; }
          if (r.error) { bG.disabled = bC.disabled = bO.disabled = false; msg.textContent = 'Não foi possível guardar. O que escreveste continua aqui, tenta outra vez.'; return; }
          if (nota) S.notas.set(p.data, nota); else S.notas.delete(p.data);
          if (novo) S.srv.set(p.data, novo); else S.srv.delete(p.data);
          S.calSel = p.data; S.iniSel = p.data; desenhar();
        });
        ed.append(el('div', {className: 'pnota-b'}, bG, bC, orig ? bO : '', msg), el('div', {className: 'nota', textContent: 'Só tu vês o que escreves aqui. Se mudares o último comboio, a saída passa a ser a chegada dele mais 15 min, e mais o tempo do AE se houver resguardo ou prepara. O ordenado não muda.'}));
      }
      mostrarEd(true); ed.querySelectorAll('textarea').forEach((t) => t.cresce());
    });
  }
  box.append(el('div', {className: 'pdet-top'}, el('b', {textContent: fmtDia(p.data) + (p.dt === 'F' ? ' · feriado' : '')}),
    el('span', {className: 'nota'}, ...(situacaoDia(p) ? [rotNos(p), rotTroca(p).antes && rotTroca(p).antes !== 'D' ? ' · era ' + (rotTroca(p).antes === 'S' ? 'supra' : 'rotação ' + rotTroca(p).antes) : ''] : ['rotação ', rotNos(p)]), p.com ? ' · trocado com ' + p.com : ''),
    el('span', {className: 'pfonte-w'}, el('span', {className: 'pbtns'}, bTro, bAlt))));
  box.append(lista);
  if (notaTxt) box.append(el('div', {className: 'pnota-txt', textContent: '📝 ' + notaTxt}));
  if (minha && p.alterado && !p.com && !p.sit && /^\d+$/.test(String(p.pos))) {
    const era = el('div', {className: 'nota pera'}); box.append(era);
    quemTemRotacao(+p.pos, p.data).then((t) => { era.textContent = t ? 'Serviço ' + p.pos + ' era de ' + t + '.' : ''; });
  }
  if (p.alterado && p.h102) box.append(el('div', {className: 'nota', textContent: 'No H102 aparece: ' + (horasDoCartao({data: p.data, mat: p.mat, real: p.h102}) || p.h102.codigo || '—') + '. Fica a tua alteração.'}));
  if (S.avisoTroca && S.avisoTroca.data === p.data) { box.append(el('div', {className: 'paviso', textContent: S.avisoTroca.txt})); }
  const nova = meu ? saidaEscrita(p, meu) : null;
  box.append(el('div', {className: grande ? 'pdet-h' : 'pdet-hs'}, comHoras(horasDoCartao(p, nova))), ed);
  if (meu) {
    // saída recalculada: o fim antigo que ficou no texto dá lugar ao novo
    const txt = nova && nova.contas ? meu.texto.replace(/·\s*(passa da meia-noite|[A-Z]{3}\s+\d{1,2}:\d{2})\s*$/, '· ' + (nova.loc + ' ' + nova.hora).trim()) : meu.texto;
    corpo.push(el('div', {className: 'pserv pserv-meu'}, comHoras(txt)), el('div', {className: 'nota', textContent: 'Serviço escrito por ti.'}));
    if (meu.de !== servicoBase(p)) corpo.push(el('div', {className: 'nota', textContent: 'O serviço mudou no mapa: ' + (servicoTexto(p) || 'sem serviço') + '. Fica o que escreveste.'}));
    box.append(...corpo, blocoMaterial(meu.texto, p.data));
    if (p.real ? num(p.real.dormida_fora) : p.rep) box.append(el('div', {className: 'prep', textContent: p.real ? 'Repouso fora' : 'REPOUSO F/S'}));
  } else if (p.real) {
    const txt = servicoBase(p);
    const l = txt ? partesTexto(p) : [];
    if (l.length && l.every((x) => x.txt)) box.append(...l.map(quadroParte));
    else if (txt) box.append(el('div', {className: 'pserv'}, comHoras(H102.anotar(txt, p.real.ap_local || 'COB'))));
    if (txt || p.real.comboios) box.append(blocoMaterial(txt + ' ' + (p.real.comboios || ''), p.data));
    if (p.real.observacoes) box.append(el('div', {className: 'nota', textContent: p.real.observacoes}));
    if (num(p.real.dormida_fora)) box.append(el('div', {className: 'prep', textContent: 'Repouso fora'}));
  } else {
    box.append(...partesTexto(p).map(quadroParte));
    box.append(blocoMaterial((p.partes || []).map((x) => x.servico || '').join(' - '), p.data));
    if (p.rep) box.append(el('div', {className: 'prep', textContent: 'REPOUSO F/S'}));
  }
  if (bLap) {
    // o lápis fica no canto do quadro do serviço; sem serviço (descanso, baixa…), ao lado do que o dia diz
    if (!corpo.length) corpo.push(...box.querySelectorAll('.pserv'));
    const alvo = corpo[0] || box.querySelector('.pdet-h,.pdet-hs');
    alvo.classList.add('com-lapis'); alvo.prepend(bLap);
    if (!corpo.length) corpo.push(bLap);
  }
  const cbs = comboiosDoDia(p);
  if (cbs.length && Math.abs(difDias(p.data, hojeIso())) <= 1) box.append(blocoAtrasos(cbs, p.data));
  return box;
}
// comboios que o maquinista conduz nesse dia (do H102 ou do serviço da escala)
function comboiosDoDia(p) {
  const out = new Set();
  if (p.real) { for (const m of String(p.real.comboios || '').matchAll(/\b(\d{3,6})\b/g)) out.add(m[1]); }
  else for (const x of p.partes || []) for (const t of String(x.servico || '').split('-')) { const m = /^\s*(\d{3,6})(?: [A-Z]{3})?\s*$/.exec(t); if (m) out.add(m[1]); }
  return [...out];
}
// sigla da estação onde dorme fora nesse dia (CRA, VFO, GUA, AVO…), ou '' se dorme em casa
function siglaRepouso(p) {
  if (!p || p.sit) return '';
  if (p.real) return num(p.real.dormida_fora) ? String(p.real.ret_local || '').trim().toUpperCase() : '';
  if (!p.rep) return '';
  const pr = [...(p.partes || [])].reverse(); const f = pr.find((x) => x.rep_f && x.ret_local) || pr.find((x) => x.ret_local);
  return f ? String(f.ret_local).trim().toUpperCase() : '';
}
function cartaoDia(p, aoClicar) {
  const c = el('button', {type: 'button', className: 'pdia' + (p.data === hojeIso() ? ' hoje' : '') + (ehDescanso(p) ? ' desc' : eraFolga(p) || ehFeriado(p.data, minhaCat()) ? ' folga' : ''), style: '--c:' + semAzul(corDia(p))});
  c.append(el('div', {className: 'pdia-d', textContent: diaCurto(p.data)}),
    el('div', {className: 'pdia-r'}, rotNos(p)));
  const rp = siglaRepouso(p); if (rp) c.append(el('div', {className: 'prep-s', textContent: rp}));
  if (aoClicar) c.addEventListener('click', () => aoClicar(p));
  return c;
}
// lista dos serviços da escala para escolher (aparece ao tocar em "(alterar)")
// a base de dados só aceita estas situações: ao mudar uma, mudar também situacao_valida (sgpc-sql, sql/seguranca/16_validar_entradas.sql)
const SIT_AUS = ['Descanso', 'Licença', 'Licença do ano anterior', 'Feriado', 'Cláusula', 'Greve', 'Processo disciplinar', 'Sindicato', 'C.Trabalhadores', 'D.Sangue', 'Baixa', 'Atestado', 'A.Família', 'Seguro - Acidente de trabalho', 'Licença parental', 'Óbito de familiar', 'Licença de casamento', 'Dispensa eleitoral', 'TE - Exames', 'TE - Sem retribuição', 'Tolerancia de ponto', 'Outras ausências', 'Compensações'];
const SIT_TRAB = ['Supra', 'Serviço especial', 'Reserva', 'Manobra', 'Formação', 'Funções de formador', 'Exames médicos'];
// quem tem uma rotação nesse dia (sem contar comigo): só para informação
async function quemTemRotacao(pos, data) {
  try {
    const r = await sb.rpc('quem_faz', {p_data: data, p_posicoes: [pos], p_comboio: ''});
    const eu = S.perfil || {};
    const l = ((r && r.data) || []).filter((x) => (x.matricula ? x.matricula !== eu.matricula : x.nome !== eu.nome));
    return l.map((x) => x.nome).filter(Boolean).join(', ');
  } catch (e) { return ''; }
}
function encherLista(lista, p, modo) {
  modo = modo || 'alterar';
  const resumo = (i) => { const sv = H102.service(String(i), p.data).map((x) => x.servico); return sv.includes('Descanso') ? 'Descanso' : sv.includes('SUPRA') ? 'SUPRA' : horasPosicao(i, p.data) || '—'; };
  const msg = el('div', {className: 'nota prot-msg'});   // fica por baixo do Nº, com espaço próprio, para não empurrar o campo
  const supra = modo !== 'troca';   // TROCA troca sempre com o colega (também em dias de D ou S); ALTERAR nunca troca   // sem troca: alteração da chefia, supra ou descanso
  const guardar = async (args, txt) => {
    lista.querySelectorAll('button').forEach((x) => { x.disabled = true; }); msg.textContent = 'A guardar…';
    const r = await sb.rpc('mudar_servico', Object.assign({p_data: p.data, p_pos: null, p_situacao: null, p_sem_troca: !!supra}, args));
    if (r.error) { lista.querySelectorAll('button').forEach((x) => { x.disabled = false; }); msg.textContent = 'Não foi possível mudar (' + (r.error.message || r.error.code) + '). Confirma que o trocas.sql foi corrido no Supabase.'; return; }
    S.avisoTroca = {data: p.data, txt: txt(r.data || {})};
    await lerTrocas(); S.calSel = p.data; S.iniSel = p.data; desenhar();
  };
  const fimSit = document.createDocumentFragment();
  fimSit.append(el('div', {className: 'plista-t', textContent: 'Situações (o teu serviço fica solto)'}));
  for (const sit of [...SIT_TRAB, ...SIT_AUS]) {
    const b = el('button', {type: 'button', className: 'popc' + (p.sit === sit ? ' on' : '') + (SIT_TRAB.includes(sit) ? '' : ' aus')}, el('b', {textContent: sit}));
    b.addEventListener('click', () => { if (p.sit === sit) { lista.hidden = true; return; } guardar({p_situacao: sit}, () => 'Marcado: ' + sit + '. ' + (p.com ? p.com + ' mantém o serviço que recebeu na troca; o teu fica solto.' : 'O teu serviço fica solto, não trocou com ninguém.')); });
    fimSit.append(b);
  }
  lista.append(el('div', {className: 'plista-t', textContent: modo === 'troca' ? 'Trocar com o colega que tem o serviço' : 'Alterar (dado pela chefia, não troca com ninguém)'}));
  // escreve o número da rotação e aparece esse serviço (em vez da lista toda)
  const botao = (i) => {
    const b = el('button', {type: 'button', className: 'popc' + (i === p.pos ? ' on' : '')});
    b.append(el('b', {textContent: 'Serviço ' + i + (i === p.posPrev ? (p.h102 ? ' (o do H102)' : ' (o previsto)') : '')}), el('span', {}, comHoras(resumo(i))));
    b.addEventListener('click', async () => {
      if (i === p.pos && !p.sit) { lista.hidden = true; return; }
      guardar({p_pos: i}, (d) => 'Mudado para o serviço ' + i + '. ' + (d.com ? 'Trocaste com ' + d.com + ', que fica com o serviço ' + p.pos + '.' : p.sit || supra ? 'Sem troca: a rotação do colega não mudou.' : 'Serviço vago, não trocou com ninguém.'));
    });
    return b;
  };
  const q = el('input', {type: 'text', inputMode: 'numeric', className: 'prot-q', placeholder: 'Nº', maxLength: 3, 'aria-label': 'Número da rotação'});
  const res = el('div', {className: 'prot-res'});
  const pintar = () => {
    const n = +q.value.replace(/\D/g, '');
    if (n >= 1 && n <= NPOS()) {
      // botão verde ✔ para confirmar (tocar no serviço também confirma)
      const b = botao(n);
      if (!escCoimbra()) { const sp = b.querySelector('span'); if (sp) sp.textContent = 'a procurar…'; servicoDaPos(n, p.data).then((v) => { if (sp && sp.isConnected) sp.replaceChildren(comHoras(resumoPos(v))); }); }
      const ok = el('button', {type: 'button', className: 'prot-ok', 'aria-label': 'Confirmar o serviço ' + n, textContent: '✔'});
      ok.addEventListener('click', () => b.click());
      res.replaceChildren(el('div', {className: 'prot-ok-l'}, b, ok));
    }
    else res.replaceChildren(el('div', {className: 'nota', style: 'padding:6px', textContent: q.value ? 'Rotação de 1 a ' + NPOS() + '.' : 'Escreve o número da rotação (1 a ' + NPOS() + ').'}));
  };
  q.addEventListener('input', pintar); pintar();
  lista.append(el('div', {className: 'prot-l'}, q, res), msg);
  {
    // outras opções: primeiro anular a troca ou alteração desse dia (só se houver uma); depois as situações (baixa, serviço especial, formação…), no ALTERAR e na TROCA
    const caixa = el('div', {className: 'prot-caixa'});
    if (S.troca && S.troca.has(p.data)) {
      const bA = el('button', {type: 'button', className: 'popc anular'}, el('b', {textContent: 'Cancelar troca'}));
      bA.addEventListener('click', async () => {
        lista.querySelectorAll('button').forEach((x) => { x.disabled = true; }); msg.textContent = 'A anular…';
        const r = await sb.rpc('anular_mudanca', {p_data: p.data});
        if (r.error) { lista.querySelectorAll('button').forEach((x) => { x.disabled = false; }); msg.textContent = 'Não foi possível anular (' + (r.error.message || r.error.code) + ').'; return; }
        S.avisoTroca = {data: p.data, txt: 'Troca ou alteração anulada. O dia voltou ao previsto.'};
        await lerTrocas(); S.calSel = p.data; S.iniSel = p.data; desenhar();
      });
      caixa.append(bA);
    }
    caixa.append(fimSit);   // também na TROCA: serviço especial, baixa, etc. não são rotação, o dia passa a ser isso e não troca com ninguém
    if (caixa.childNodes.length) lista.append(el('details', {className: 'prot-mais'}, el('summary', {className: 'prot-mais-t', textContent: 'Outras opções'}), caixa));   // fechada: só abre quando se toca
  }
}
// os meus dias: o H102 quando existe; nos outros dias, a escala (com as minhas alterações), contada como se fosse H102
// início e fim de um comboio pelo horário (as horas podem vir fora de ordem e passar a meia-noite)
function janelaComboio(n) {
  const c = COMBOIOS[n]; if (!c || !c.length) return null;
  const ts = [...new Set(c.map((x) => { const [h, mi] = String(x[1]).split(':').map(Number); return h * 60 + mi; }))].sort((a, b) => a - b);
  if (ts.length === 1) return {ini: ts[0], fim: ts[0], dur: 0};
  let gap = -1, k = 0; for (let i = 0; i < ts.length; i++) { const g = ((ts[(i + 1) % ts.length] - ts[i]) + 1440) % 1440; if (g > gap) { gap = g; k = i; } }
  const ini = ts[(k + 1) % ts.length], fim = ts[k];
  return {ini, fim, dur: ((fim - ini) + 1440) % 1440};
}
const durComboio = (n) => { const j = janelaComboio(n); return j ? j.dur : 0; };
function linhaPrevista(p) {
  const base = {data: p.data, matricula: S.perfil.matricula, nome: S.perfil.nome, escala: '', tipo: '', motivo: '', codigo: '', horario: '', ap_local: '', ret_local: '', comboios: '', servico: '', minutos: 0, conducao_min: 0, reserva_min: 0, folga_trabalhada: 0, dormida_fora: 0, inicio_fora: 0, rot_escala: p.posPrev != null ? String(p.posPrev) : '', rot_efetiva: p.pos != null ? String(p.pos) : '', previsto: true};
  if (ehDescanso(p)) return {...base, tipo: 'Descanso', codigo: 'D'};
  if (p.sit) return SIT_TRAB.includes(p.sit) ? {...base, tipo: 'Escalado', motivo: p.sit, codigo: p.sit, minutos: 480} : {...base, tipo: 'Ausência', motivo: /Licen/.test(p.sit) ? 'Licença' : p.sit, codigo: p.sit};
  if (p.tipo === 'SUPRA') return {...base, tipo: 'Escalado', codigo: 'SUPRA', minutos: 480, folga_trabalhada: eraFolga(p) ? 1 : 0};
  const ps = (p.partes || []).filter((x) => x.ap_hora); if (!ps.length) return null;
  const m = (t) => { const [h, mi] = String(t).split(':').map(Number); return h * 60 + mi; };
  let min = 0, cond = 0; const cbs = []; const hs = [];
  for (const x of ps) {
    const dur = x.pnt ? m(x.pnt) : x.ret_hora ? (m(x.ret_hora) - m(x.ap_hora) + 1440) % 1440 : 480; min += dur;
    const fimM = (m(x.ap_hora) + dur) % 1440; hs.push(x.ap_hora + '–' + (x.ret_hora || String(Math.floor(fimM / 60)).padStart(2, '0') + ':' + String(fimM % 60).padStart(2, '0')));
    for (const t of String(x.servico || '').split('-')) { const q = /^\s*(\d{3,6})(?: [A-Z]{3})?\s*$/.exec(t); if (q) { cbs.push(q[1]); cond += durComboio(q[1]); } }
  }
  const ult = [...ps].reverse().find((x) => x.ret_local) || ps[ps.length - 1];
  return {...base, tipo: p.alterado ? 'Trocado' : 'Escalado', codigo: String(p.pos), horario: hs.join(' + '), ap_local: ps[0].ap_local || 'COB', ret_local: ult.ret_local || '',
    comboios: cbs.join(', '), servico: ps.map((x) => x.servico).join(' ; '), minutos: min, conducao_min: Math.min(cond, min), dormida_fora: p.rep ? 1 : 0, folga_trabalhada: eraFolga(p) ? 1 : 0};
}
function meusCompletos() {
  const reais = S.dados.filter((r) => r.matricula === S.perfil.matricula);
  if (!reais.length) return [];
  const base = baseEscala(S.perfil.matricula);
  // dia alterado à mão (ALTERAR/TROCA/situação): vale o que a pessoa pôs, nunca o H102 por cima (regra do Gustavo)
  const alt = (d) => { const p = base && diaPrevisto(S.perfil.matricula, d, base); return p ? (!p.sit && p.real && p.real !== p.h102 ? p.real : linhaPrevista(p)) : null; };
  const out = reais.map((r) => S.troca && S.troca.has(r.data) ? alt(r.data) : r).filter(Boolean);
  const tem = new Set(reais.map((r) => r.data)); const ini = reais.reduce((a, r) => r.data < a ? r.data : a, reais[0].data).slice(0, 7) + '-01'; const fim = hojeIso();
  if (base) for (let d = ini; d <= fim; d = somaDias(d, 1)) { if (tem.has(d)) continue; const p = diaPrevisto(S.perfil.matricula, d, base); const l = p && linhaPrevista(p); if (l) out.push(l); }
  return out.sort((a, b) => a.data < b.data ? -1 : 1);
}
// Feriados (AE cl. 49.ª): nacionais, Carnaval e o feriado municipal do concelho da sede
const FER_MUN = {coimbra: '07-04', lisboa: '06-13', porto: '06-24', aveiro: '05-12', algarve: '09-07'};
const FER_ANO = new Map();
function ehFeriado(d, cat) {
  const y = +d.slice(0, 4);
  if (!FER_ANO.has(y)) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const pa = Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
    const st = new Set(['01-01', '04-25', '05-01', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25']);
    [-47, -2, 0, 60].forEach((n) => st.add(new Date(pa + n * 864e5).toISOString().slice(5, 10)));   // Carnaval, Sexta-feira Santa, Páscoa, Corpo de Deus
    FER_ANO.set(y, st);
  }
  const dep = String(cat || '').split('-')[1];
  return FER_ANO.get(y).has(d.slice(5)) || FER_MUN[dep] === d.slice(5);
}
