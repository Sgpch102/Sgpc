// Páginas das contas de administração: Categorias, Agentes, Grelha, Relatório…
// ---------- cálculos ----------
function porAgente(rows) {
  const m = new Map();
  for (const r of rows || S.dados) {
    if (!m.has(r.matricula)) m.set(r.matricula, {matricula: r.matricula, nome: r.nome, escala: r.escala || '', servicos: 0, conducao_h: 0, reserva_h: 0, horas_servico: 0, dias_servico: 0, descansos: 0, pbs: 0, dormidas: 0, trocas: 0, alterados: 0, ausencias: 0, feriados: 0, ferias: 0, baixas: 0, formacao: 0, compensacoes: 0, incompletos: 0, sem_hora: 0, seguidos: 0, _cur: 0});
    const p = m.get(r.matricula); const t = r.tipo; const mo = r.motivo || '';
    if (mo === 'Férias') p.ferias += 1; else if (mo === 'Baixa' || mo === 'Licença') p.baixas += 1; else if (mo === 'Formação') p.formacao += 1; else if (mo === 'Compensação') p.compensacoes += 1;
    p.conducao_h += num(r.conducao_min) / 60; p.reserva_h += num(r.reserva_min) / 60; p.horas_servico += num(r.minutos) / 60;
    if (trab(t)) { p.dias_servico += 1; p._cur += 1; p.seguidos = Math.max(p.seguidos, p._cur); if (!num(r.minutos)) p.sem_hora += 1; if (r.conducao_ok !== undefined && (!num(r.conducao_ok) || !num(r.reserva_ok))) p.incompletos += 1; } else p._cur = 0;
    if (t === 'Descanso') p.descansos += 1; if (t === 'Ausência') p.ausencias += 1; if (String(t).startsWith('Feriado')) p.feriados += 1;
    if (t === 'Trocado') p.trocas += 1; if (t === 'Alterado' || String(t).startsWith('Fim')) p.alterados += 1;
    p.pbs += num(r.folga_trabalhada);
    if (!p._n) p._n = new Set(); if (num(r.dormida_fora)) p._n.add(r.data); if (num(r.inicio_fora)) p._n.add(diaAntes(r.data)); p.dormidas = p._n.size;
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  return Array.from(m.values()).map((p) => ({...p, conducao_h: r1(p.conducao_h), reserva_h: r1(p.reserva_h), horas_servico: r1(p.horas_servico)})).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

function alertas() {
  const out = []; const ds = dias();
  const dono = new Map(); for (const r of S.dados) dono.set(r.data + '|' + r.rot_escala, r);
  const pp = new Map(); for (const r of S.dados) { if (!pp.has(r.matricula)) pp.set(r.matricula, []); pp.get(r.matricula).push(r); }
  for (const [mat, lst] of pp) {
    lst.sort((a, b) => a.data < b.data ? -1 : 1); const nome = lst[0].nome;
    const rep = new Map();
    for (const r of lst) if (trab(r.tipo) && r.rot_efetiva && r.rot_efetiva !== r.rot_escala) { if (!rep.has(r.rot_efetiva)) rep.set(r.rot_efetiva, []); rep.get(r.rot_efetiva).push(r); }
    for (const [rot, rs] of rep) if (rs.length >= 2) {
      const aus = rs.map((r) => dono.get(r.data + '|' + rot)).filter((o) => o && o.matricula !== mat && !trab(o.tipo));
      const porque = aus.length ? 'Cobre ' + Array.from(new Set(aus.map((o) => o.nome))).join(', ') + ' (' + Array.from(new Set(aus.map((o) => o.tipo.toLowerCase()))).join('/') + ' nesses dias), que estava nessa rotação.' : 'A rotação não tinha titular a faltar: pode ser troca pedida ou falta de pessoal.';
      out.push({nivel: rs.length >= 3 ? 'Alto' : 'Médio', tipo: 'Mesmo serviço várias vezes', nome, mat, detalhe: 'Fez a ROT. ' + rot + ' ' + rs.length + ' vezes por troca (' + rs.map((r) => fd(r.data)).join(', ') + ').', porque});
    }
    const tc = new Map();
    for (const r of lst) for (const c of new Set(String(r.comboios || '').split(', ').filter(Boolean))) { if (!tc.has(c)) tc.set(c, []); tc.get(c).push(fd(r.data)); }
    for (const [c, d] of tc) if (d.length >= 3) out.push({nivel: 'Baixo', tipo: 'Mesmo comboio várias vezes', nome, mat, detalhe: 'Comboio ' + c + ' em ' + d.length + ' dias (' + d.join(', ') + ').', porque: 'Normal se for a mesma rotação em dias seguidos. Estranho se vier sempre por troca.'});
    let cur = 0, best = 0, ini = '', bI = '', bF = '';
    for (const r of lst) { if (trab(r.tipo)) { if (!cur) ini = r.data; cur += 1; if (cur > best) { best = cur; bI = ini; bF = r.data; } } else cur = 0; }
    const pbs = lst.filter((r) => num(r.folga_trabalhada));
    if (best >= 7) out.push({nivel: best >= 10 ? 'Alto' : 'Médio', tipo: 'Muitos dias seguidos', nome, mat, detalhe: best + ' dias seguidos ao serviço (' + fd(bI) + ' a ' + fd(bF) + ').', porque: pbs.length ? 'Trabalhou ' + pbs.length + ' folga(s) (PBS), por isso não gozou os descansos da escala.' : 'Não teve D na escala nesse intervalo.'});
    if (lst.length === ds.length && lst.every((r) => r.tipo === 'Ausência')) out.push({nivel: 'Info', tipo: 'Ausente o período todo', nome, mat, detalhe: 'Ausência em todos os ' + ds.length + ' dias.', porque: 'Baixa, férias ou outro afastamento prolongado.'});
    if (pbs.length >= 3) out.push({nivel: 'Médio', tipo: 'Muitas PBS', nome, mat, detalhe: pbs.length + ' folgas trabalhadas (' + pbs.map((r) => fd(r.data)).join(', ') + ').', porque: 'Está a acumular compensações por gozar.'});
  }
  const pes = {Alto: 0, 'Médio': 1, Baixo: 2, Info: 3};
  return out.sort((a, b) => pes[a.nivel] - pes[b.nivel] || a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome, 'pt'));
}

// ---------- vistas ----------
function abrir(mat) { if (insp()) { S.vistaAg = 'inicio'; montarMenu(); inspEscolher(porAgente().find((x) => x.matricula === mat) || null); return; } S.pessoa = mat; S.vista = 'agentes'; montarMenu(); desenhar(); if (mat) setTimeout(() => { const f = $('ficha'); if (f) f.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 0); }

// troca "45-60" / "D-14": seta amarela, rotações a verde, D a vermelho
function trocaTile(t) {
  const w = el('span', {className: 'psv-t'}, el('span', {className: 'psv-ts', textContent: '⇄ '}));
  String(t).split('-').forEach((p, i) => { if (i) w.append('-'); w.append(el('span', {className: p === 'D' ? 'psv-td' : 'psv-tn', textContent: p})); });
  return w;
}

// ---------- Categorias (Maquinistas / Revisores > depósitos) ----------
async function vistaCategorias(v) {
  const card = el('div', {className: 'card'}, el('h2', {textContent: 'Categorias e depósitos', style: 'margin-top:0'}), el('p', {className: 'nota', textContent: 'A carregar…'}));
  v.append(card);
  const geral = !!S.perfil.admin_geral;
  const [rr, ra] = await Promise.all([sb.rpc('categorias_resumo'), geral ? sb.rpc('agentes_por_categoria') : Promise.resolve({data: []})]);
  if ((admin() ? S.vista : S.vistaAg) !== 'categorias') return;
  const res = new Map(((rr && rr.data) || []).map((x) => [x.id, x]));
  const agentes = (ra && ra.data) || [];
  const folhas = Object.keys(CATS).filter((id) => !Object.values(CATS).some((x) => x[1] === id));
  const filhos = (pai) => Object.keys(CATS).filter((id) => CATS[id][1] === pai);
  const soma = (id, k) => folhas.filter((f) => f === id || caminhoCat(f).join('|').startsWith(caminhoCat(id).join('|') + '|')).reduce((a, f) => a + Number((res.get(f) || {})[k] || 0), 0);
  const ramo = (id, nivel) => {
    const n = soma(id, 'agentes'), d = Number((res.get(id) || {}).dias || 0);
    const minha = id === minhaCat();
    const linhaC = el('div', {style: 'display:flex;gap:8px;align-items:center;padding:6px 0 6px ' + (nivel * 18) + 'px;border-bottom:1px solid var(--line)' + (minha ? ';font-weight:700' : '')},
      el('span', {textContent: (nivel === 0 ? '🚆 ' : filhos(id).length ? '📁 ' : '📍 ') + CATS[id][0] + (minha ? ' (a tua)' : '')}),
      el('span', {className: 'nota', style: 'margin-left:auto', textContent: n + (n === 1 ? ' agente' : ' agentes') + (filhos(id).length ? '' : d ? ' · ' + d + ' dias de mapas' : ' · sem mapas')}));
    return [linhaC, ...filhos(id).flatMap((f) => ramo(f, nivel + 1))];
  };
  const arvore = el('div', {}, ...['maq', 'rev'].flatMap((g) => ramo(g, 0)));
  card.replaceChildren(el('h2', {textContent: 'Categorias e depósitos', style: 'margin-top:0'}),
    el('p', {className: 'nota', textContent: 'Cada pessoa só vê os dados da sua categoria. Os mapas carregados por um admin ficam na categoria desse admin.'}), arvore);
  if (rr && rr.error) card.append(el('p', {className: 'erro', textContent: 'Falta correr o categorias.sql no Supabase (' + (rr.error.message || rr.error.code) + ').'}));
  if (!geral) return;
  // admin geral: mudar pessoas de categoria
  const opcoes = () => folhas.map((f) => new Option(nomeCat(f), f));
  const msg = el('span', {className: 'nota'});
  const busca = el('input', {type: 'search', placeholder: 'Procurar nome ou matrícula'});
  const corpo = el('div');
  const desenharLista = () => {
    const q = busca.value.trim().toLowerCase();
    corpo.replaceChildren(tabela(['Agente', 'Matrícula', 'Categoria'], agentes.filter((a) => !q || a.nome.toLowerCase().includes(q) || String(a.matricula).includes(q)).map((a) => {
      const s = el('select', {}, ...opcoes()); s.value = a.categoria;
      s.addEventListener('change', async () => {
        msg.textContent = 'A mudar ' + a.nome + '…';
        const r = await sb.rpc('mudar_categoria', {p_utilizador: a.utilizador, p_categoria: s.value});
        if (r.error) { msg.textContent = 'Não foi possível: ' + (r.error.message || r.error.code); s.value = a.categoria; return; }
        a.categoria = s.value; msg.textContent = a.nome + ' passou para ' + nomeCat(s.value) + '.';
      });
      return linha([a.nome, a.matricula, s]);
    })));
  };
  busca.addEventListener('input', desenharLista);
  v.append(el('div', {className: 'card'}, el('h2', {textContent: 'Mudar agentes de categoria', style: 'margin-top:0'}),
    el('p', {className: 'nota', textContent: 'Só tu (admin geral) vês isto. A mudança vale a partir da próxima vez que a pessoa abrir o site.'}), busca, msg, el('div', {className: 'scroll'}, corpo)));
  desenharLista();
}

function vistaAgentes(v) {
  if (!admin()) { vistaAgente(v); return; }
  const pa = porAgente();
  if (S.pessoa) {
    const c = pa.find((x) => x.matricula === S.pessoa);
    if (c) {
      const tiles = el('div', {className: 'tiles'}, tile('Serviços feitos', c.dias_servico, 'var(--gr)'), tile('Descansos (D)', c.descansos, '#94a3b8'), tile('PBS', c.pbs, '#3b82f6'), tile('Dormidas fora', c.dormidas, 'var(--tl)'), tile('Ausências', c.ausencias, 'var(--rd)'), tile('Feriados', c.feriados, 'var(--vi)'));
      if (admin()) tiles.append(tile('Horas de condução', pt(c.conducao_h) + ' h', '#22d3ee'), tile('Tempo de reserva', pt(c.reserva_h) + ' h', 'var(--am)'), tile('Horas de serviço', pt(c.horas_servico) + ' h', 'var(--gr)'));
      const cab = ['Dia', 'Rot.', 'Código', 'Situação', 'Horário', 'De', 'Até', 'Dorme fora', 'Comboios'].concat(admin() ? ['Condução', 'Reserva'] : [], ['Serviço', 'Observações']);
      const linhas = S.dados.filter((r) => r.matricula === c.matricula).sort((a, b) => a.data < b.data ? -1 : 1).map((r) => {
        const ext = admin() ? [trab(r.tipo) ? (num(r.conducao_ok) ? hm(r.conducao_min) : {t: hm(r.conducao_min) + ' *', c: 't-Alterado', title: 'Há comboios sem horário: pode faltar tempo.'}) : '', trab(r.tipo) ? hm(r.reserva_min) : ''] : [];
        return linha([fmtDia(r.data), r.rot_escala, {t: r.codigo, c: cls(r.tipo)}, {t: r.tipo, c: cls(r.tipo)}, r.horario, r.ap_local, r.ret_local, num(r.dormida_fora) ? 'Sim' : '', {t: r.comboios, c: 'trens'}].concat(ext, [{t: r.servico, c: 'serv'}, r.observacoes]));
      });
      const fechar = el('button', {className: 'btn', textContent: 'Fechar', type: 'button', hidden: !admin()}); fechar.addEventListener('click', () => abrir(null));
      v.append(el('section', {className: 'card', id: 'ficha'}, el('div', {style: 'display:flex;justify-content:space-between;align-items:center'}, el('h2', {textContent: c.nome + ' (' + c.matricula + ')'}), fechar), tiles, el('div', {className: 'scroll'}, tabela(cab, linhas))));
    }
  }
  const hoje = new Map(S.dados.filter((r) => r.data === S.dia).map((r) => [r.matricula, r]));
  if (!admin()) return;
  const grid = el('div', {className: 'cards'});
  for (const c of filtra(pa)) {
    const h = hoje.get(c.matricula); const t = h ? h.tipo : '';
    const est = !t ? '' : t === 'Descanso' ? 'st-off' : t === 'Ausência' ? 'st-alert' : t.startsWith('Feriado') ? 'st-fer' : t === 'Trocado' ? 'st-troca' : (t === 'Alterado' || t.startsWith('Fim')) ? 'st-warn' : t.startsWith('Rotação') ? 'st-esp' : 'st-on';
    const st = el('div', {className: 'st'}); [['serv.', c.dias_servico], ['D', c.descansos], ['PBS', c.pbs], ['dorm.', c.dormidas]].forEach(([l, n]) => st.append(el('span', {}, el('b', {textContent: String(n)}), ' ' + l)));
    const b = el('button', {className: 'pc ' + est + (S.pessoa === c.matricula ? ' on' : ''), type: 'button'},
      el('div', {}, el('div', {className: 'nm', textContent: c.nome}), el('div', {className: 'mt', textContent: c.matricula + ' · ' + c.escala})),
      el('span', {className: 'hj ' + cls(t), textContent: h ? fmtDia(S.dia) + ': ' + (h.codigo || '') + (h.horario ? ' · ' + h.horario : '') : ''}), st);
    b.addEventListener('click', () => abrir(S.pessoa === c.matricula ? null : c.matricula));
    grid.append(b);
  }
  v.append(grid);
}

function vistaDia(v) {
  const rows = filtra(S.dados.filter((r) => r.data === S.dia)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'Quem faz o quê · ' + (S.dia ? fmtDia(S.dia) : '')}), el('div', {className: 'scroll'}, tabela(['Agente', 'Matrícula', 'Rot.', 'Código', 'Situação', 'Horário', 'Comboios', 'Serviço', 'Observações'],
    rows.map((r) => linha([r.nome, r.matricula, r.rot_escala, {t: r.codigo, c: cls(r.tipo)}, {t: r.tipo, c: cls(r.tipo)}, r.horario, {t: r.comboios, c: 'trens'}, {t: r.servico, c: 'serv'}, r.observacoes], () => abrir(r.matricula)))))));
}

function vistaGrelha(v) {
  const ds = dias(); const by = new Map();
  for (const r of filtra(S.dados)) { if (!by.has(r.matricula)) by.set(r.matricula, {nome: r.nome, mat: r.matricula, d: {}}); by.get(r.matricula).d[r.data] = r; }
  const t = el('table', {className: 'grid'}); const h = t.createTHead().insertRow();
  h.append(el('th', {className: 'n', textContent: 'Agente'})); ds.forEach((d) => h.append(el('th', {textContent: fmtDia(d)})));
  const b = t.createTBody();
  for (const p of Array.from(by.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))) {
    const tr = b.insertRow(); const n = tr.insertCell(); n.className = 'n'; n.textContent = p.nome; n.style.cursor = 'pointer'; n.addEventListener('click', () => abrir(p.mat));
    for (const d of ds) { const r = p.d[d]; const td = tr.insertCell(); td.className = 'c ' + (r ? cls(r.tipo) : ''); td.textContent = r ? r.codigo || '' : ''; if (r) td.title = r.tipo + (r.horario ? ' · ' + r.horario : '') + (r.servico ? '\n' + r.servico : '') + (r.observacoes ? '\nObs.: ' + r.observacoes : ''); }
  }
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'Grelha de serviços (agentes × dias)'}), el('p', {className: 'nota', textContent: 'Passa o rato (ou toca) numa célula para ver o serviço. Carrega no nome para abrir a ficha.'}), el('div', {className: 'scroll'}, t)));
}

function vistaRelatorio(v) {
  const q = $('busca').value.trim().toLowerCase();
  const al = alertas().filter((a) => !FORA_REL.includes(a.mat)).filter((a) => !q || a.nome.toLowerCase().includes(q) || a.mat.includes(q));
  const cn = (n) => n === 'Alto' ? 't-Ausencia' : n === 'Médio' ? 't-Alterado' : n === 'Baixo' ? 't-Trocado' : 't-Descanso';
  const pa = filtra(porAgente()).filter((p) => !FORA_REL.includes(p.matricula)).sort((a, b) => a.horas_servico - b.horas_servico);
  v.append(el('section', {className: 'card'},
    el('h2', {textContent: 'Relatório automático: o que parece estranho'}),
    el('p', {className: 'lead', textContent: al.length + ' alertas nos mapas carregados.'}),
    el('p', {className: 'nota', textContent: 'O Fernando Oliveira e o Acácio Tarrafa não entram no relatório: têm restrições e fazem sempre o mesmo serviço.'}),
    el('div', {className: 'scroll'}, tabela(['Nível', 'Alerta', 'Agente', 'O que se passa', 'Porquê (provável)'], al.map((a) => linha([{t: a.nivel, c: cn(a.nivel)}, a.tipo, a.nome, a.detalhe, {t: a.porque, c: 'serv'}], () => abrir(a.mat))))),
    el('h2', {textContent: 'Horas no período (de menos para mais)', style: 'margin-top:20px'}),
    el('p', {className: 'nota', textContent: 'Horas de serviço: da apresentação à retirada. Condução: tempo ao comando de cada comboio pelos horários CP (s/s não conta). Reserva: da apresentação ao 1.º comboio (−40 min se PR, −50 min se TR) e do último comboio à retirada (−50 min se TR, −30 min se RG resguardo). Os dias de SUPRA (serviço a indicar) não somam horas. Mercadorias e marchas não se consideram.'}),
    el('div', {className: 'scroll'}, tabela(['Agente', 'Horas de serviço', 'Dias ao serviço', 'Dias sem hora', 'Máx. dias seguidos', 'Condução', 'Reserva', 'Dias com comboios sem horário'],
      pa.map((p) => linha([p.nome, pt(p.horas_servico) + ' h', p.dias_servico, p.sem_hora, {t: p.seguidos, c: p.seguidos >= 10 ? 't-Ausencia' : p.seguidos >= 7 ? 't-Alterado' : ''}, pt(p.conducao_h) + ' h', pt(p.reserva_h) + ' h', p.incompletos], () => abrir(p.matricula)))))));
}

function vistaParam(v, k) {
  if (PARAM[k] && MENUS.find((x) => x[0] === k)[2] && !admin()) return;
  const [lbl, un] = PARAM[k]; const todos = porAgente().filter((x) => !(['conducao_h', 'reserva_h'].includes(k) && FORA_REL.includes(x.matricula))).sort((a, b) => b[k] - a[k] || a.nome.localeCompare(b.nome, 'pt'));
  const tot = todos.reduce((s, x) => s + x[k], 0); const max = Math.max(1, ...todos.map((x) => x[k]));
  const nos = new Map(); let pos = 0, prev = null; todos.forEach((x, i) => { if (x[k] !== prev) { pos = i + 1; prev = x[k]; } nos.set(x.matricula, pos); });
  v.append(el('section', {className: 'card'},
    el('h2', {textContent: lbl + ' por agente'}),
    el('p', {className: 'lead', textContent: 'Total de ' + pt(tot) + un + ' em ' + todos.length + ' agentes, média de ' + pt(tot / Math.max(1, todos.length)) + un + '. Carrega num agente para abrir a ficha.'}),
    el('div', {className: 'scroll'}, tabela(['Nº', 'Agente', 'Matrícula', lbl, ''], filtra(todos).map((x) => linha([nos.get(x.matricula) + 'º', x.nome, x.matricula, pt(x[k]) + un, el('div', {className: 'barra', style: 'width:' + Math.round(x[k] / max * 100) + '%'})], () => abrir(x.matricula)))))));
}
