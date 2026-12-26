// Contas de gestão e de inspetor: procurar colaborador, equipa, escala e ordenado do inspetor.
const irmaNome = (c) => c && c.startsWith('rev-') ? 'Revisor · ' : c ? 'Maquinista · ' : '';
function blocoGestor(v) {
  const d = hojeIso();
  const q = el('input', {type: 'search', placeholder: 'Nome do colaborador…', autocomplete: 'off', value: S.gesQ || ''}); q.setAttribute('aria-label', 'Nome do colaborador');
  const res = el('div', {className: 'psv-res'}); const det = el('div');
  let todos = null, erro = false;
  const funcao = (x) => irmaNome(x.cat);
  const estado = (x) => funcao(x) + (x.ent ? 'Serviço ' + (x.pos || '') + ' · ' + x.ent + (x.sai ? '–' + x.sai : '') : (x.estado || ''));
  // dias do colega num carrossel, como "Os meus dias": quadro grande do dia e a faixa dos dias por baixo (desliza para o lado)
  const infoDia = (y) => {
    if (!y) return {cod: '', txt: '—'};
    if (y.estado) return {cod: y.estado === 'Descanso' ? 'D' : /supra/i.test(y.estado) ? 'S' : y.estado === 'Ausência' ? 'AUS' : y.estado === 'Feriado' ? 'FER' : y.estado.slice(0, 4), txt: y.estado};
    if (/SUPRA/i.test([y.horario, y.servico].join(' ')) && !/\d{1,2}:\d{2}/.test(String(y.horario || ''))) return {cod: 'S', txt: 'SUPRA'};
    return {cod: y.efetiva ? String(y.efetiva) : '—', txt: ''};
  };
  const quadro = (x, y) => {
    const k = infoDia(y);
    const t = String(y.horario || '').match(/\d{1,2}:\d{2}/g);
    const txt = servicoLimpo(y.servico);
    return el('div', {className: 'pdet ges-q', style: 'margin-top:0;font-size:1rem;color:var(--fg);min-height:170px'},
      el('div', {style: 'display:flex;align-items:baseline;gap:10px'}, el('b', {textContent: diaCurto(y.data), style: 'font-size:1.1rem'}),
        k.cod ? el('span', {className: 'nota'}, 'rotação ', /^(D|S|\d+)$/.test(k.cod) ? rotSpan(k.cod) : k.cod) : ''),
      k.txt ? el('div', {className: 'pdet-h', textContent: k.txt}) : t ? el('div', {className: 'pdet-h'}, comHoras((y.ap_local || '') + ' ' + t[0] + (t[1] ? ' → ' + (y.ret_local || '') + ' ' + t[t.length - 1] : ''))) : el('div', {className: 'pdet-h', textContent: 'Sem horas conhecidas'}),
      !k.txt && txt ? el('div', {className: 'pserv'}, comHoras(H102.anotar(txt, y.ap_local || 'COB'))) : '',
      num(y.dormida_fora) ? el('div', {className: 'prep', textContent: 'Repousa fora' + (y.ret_local ? ' · ' + y.ret_local : '')}) : '');
  };
  const mostrar = async (x) => {
    S.gesMat = x.mat; res.replaceChildren(); q.value = x.nome; S.gesQ = x.nome; q.blur();
    const topo = el('div', {className: 'ges-det', style: 'margin-top:14px;padding-top:12px;border-top:1px solid var(--line)'}, el('b', {textContent: x.nome, style: 'font-size:1.05rem'}),
      el('div', {className: 'nota', textContent: nomeCat(x.cat || minhaCat())}), x.tel ? ligarTel(x.tel) : '');
    const caixaD = el('div', {style: 'margin-top:10px'}, el('p', {className: 'nota', textContent: 'A carregar os dias…'}));
    topo.append(caixaD); det.replaceChildren(topo);
    const ini = somaDias(d, -14), fim = somaDias(d, 30);
    let r;
    try { r = x.cat && x.cat !== minhaCat() ? await sb.rpc('escala_pessoa_cat', {p_matricula: x.mat, p_ini: ini, p_fim: fim, p_cat: x.cat}) : await sb.rpc('escala_pessoa', {p_matricula: x.mat, p_ini: ini, p_fim: fim}); } catch (e) { r = {error: e}; }
    if (S.gesMat !== x.mat) return;
    const ds = (r && !r.error && r.data || []).map((y) => Object.assign({}, y, {data: String(y.data).slice(0, 10)}));
    if (!ds.length) { caixaD.replaceChildren(el('p', {className: 'nota', textContent: 'Não foi possível carregar os dias deste colaborador.'})); return; }
    // o mesmo carrossel de "Os meus dias": os dias do colega entram em S.dados (só para desenhar) e usa-se o blocoEscala
    S.dados = S.dados.filter((r) => !r._ges);
    // Maquinistas de Coimbra: os dias só previstos vêm do modelo da escala; basta uma linha de base (a véspera do primeiro previsto)
    const soModelo = (y) => escCoimbra() && y.fonte === 'previsto' && !y.horario && !y.estado && y.prevista;
    { const y0 = ds.find(soModelo); if (y0) { const n = NPOS(); S.dados.push({_ges: true, data: somaDias(y0.data, -1), matricula: x.mat, nome: x.nome, categoria: minhaCat(), rot_escala: String((((y0.prevista - 2) % n) + n) % n + 1), rot_efetiva: '', codigo: '', tipo: 'Escalado', horario: '', servico: '', observacoes: '', dormida_fora: 0, inicio_fora: 0, folga_trabalhada: 0, _base: true}); } }
    for (const y of ds) {
      if (soModelo(y)) continue;
      const k = infoDia(y); const desc = y.estado === 'Descanso'; const sup = k.cod === 'S';
      S.dados.push({_ges: true, data: y.data, matricula: x.mat, nome: x.nome, categoria: x.cat || minhaCat(), escala: '', ordem: 0,
        rot_escala: desc ? 'D' : sup ? 'SUPRA' : y.prevista ? String(y.prevista) : '', rot_efetiva: y.efetiva ? String(y.efetiva) : '', codigo: desc ? 'D' : sup ? 'SUPRA' : y.efetiva ? String(y.efetiva) : '',
        tipo: desc ? 'Descanso' : y.estado === 'Ausência' ? 'Ausência' : y.estado === 'Feriado' ? 'Feriado' : y.estado ? y.estado : y.fonte === 'alterado' ? 'Alterado' : 'Escalado', motivo: '',
        horario: y.horario || (sup ? 'SUPRA' : ''), ap_local: y.ap_local || '', ret_local: y.ret_local || '', comboios: '', servico: y.servico || (sup ? 'SUPRA' : ''),
        observacoes: y.fonte === 'previsto' ? 'Previsto pela escala' : '', dormida_fora: num(y.dormida_fora), inicio_fora: 0, folga_trabalhada: 0});
    }
    const igual = el('div', {className: 'cafe'});
    try { S.iniSel = null; blocoEscala(igual, x.mat, true); } catch (e) { igual.replaceChildren(); }
    if (igual.childNodes.length) { caixaD.replaceChildren(igual); return; }
    const big = el('div'); const faixa = el('div', {className: 'psemana', style: 'margin-top:10px'});
    let i0 = Math.max(0, ds.findIndex((y) => y.data === d));
    const cards = ds.map((y, i) => {
      const k = infoDia(y);
      const c = el('button', {type: 'button', className: 'pdia' + (y.data === d ? ' hoje' : '') + (k.cod === 'D' ? ' desc' : ''), style: '--c:' + (k.cod === 'D' ? '#ef4444' : k.cod === 'S' ? '#3b82f6' : /^\d+$/.test(k.cod) ? '#22c55e' : '#9ca3af')},
        el('div', {className: 'pdia-d', textContent: diaCurto(y.data)}),
        el('div', {className: 'pdia-r'}, /^(D|S|\d+)$/.test(k.cod) ? rotSpan(k.cod) : k.cod));
      c.addEventListener('click', () => escolher(i)); return c;
    });
    const escolher = (i) => {
      i0 = i; cards.forEach((c, j) => c.classList.toggle('on', j === i)); big.replaceChildren(quadro(x, ds[i]));
      const c = cards[i]; faixa.scrollTo({left: c.offsetLeft - faixa.clientWidth / 2 + c.clientWidth / 2, behavior: 'smooth'});
    };
    faixa.append(...cards);
    // deslizar o quadro grande: para a esquerda o dia seguinte, para a direita o anterior
    let x0 = null;
    big.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, {passive: true});
    big.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) { const j = i0 + (dx < 0 ? 1 : -1); if (j >= 0 && j < ds.length) escolher(j); } }, {passive: true});
    caixaD.replaceChildren(big, faixa);
    escolher(i0);
  };
  const filtrar = () => {
    const t = semAc(q.value.trim()); S.gesQ = q.value;
    if (!t) { res.replaceChildren(); det.replaceChildren(); S.gesMat = null; return; }
    if (!todos) { res.replaceChildren(el('p', {className: 'nota', textContent: erro ? 'Não foi possível carregar os colaboradores. Tenta outra vez daqui a pouco.' : 'A carregar…'})); return; }
    const ws = t.split(/\s+/); const l = todos.filter((x) => { const n = semAc(x.nome); return ws.every((w) => n.includes(w)); }).slice(0, 15);
    res.replaceChildren(...(l.length ? l.map((x) => { const b = el('button', {type: 'button', className: 'popc'}, el('b', {textContent: x.nome}), el('span', {textContent: estado(x)})); b.addEventListener('click', () => mostrar(x)); return b; })
      : [el('p', {className: 'nota', textContent: t.length < 2 ? 'Escreve mais uma letra…' : 'Ninguém com esse nome.'})]));
  };
  q.addEventListener('input', () => { S.gesMat = null; det.replaceChildren(); filtrar(); });
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'Procurar colaborador'}), el('div', {className: 'pqf'}, q), res, det));
  (async () => {
    try {
      // o seu depósito nas duas funções (ex.: Rossio, maquinistas e revisores)
      const irma = catIrma();
      const [r, r2] = await Promise.all([sb.rpc('escala_do_dia', {p_data: d}), irma ? sb.rpc('escala_do_dia_cat', {p_data: d, p_cat: irma}) : Promise.resolve({data: []})]);
      if (r.error) throw r.error;
      const juntar = (dados, cat) => { const ls = linhasDoDia(dados, d); const pm = new Map(ls.map((x) => [x.mat || x.nome, x]));
        return (dados || []).filter((y) => y.matricula !== S.perfil.matricula).map((y) => Object.assign(pm.get(y.matricula || y.nome) || {nome: y.nome, mat: y.matricula, pos: y.posicao, tel: y.telefone,
          estado: y.estado || (/SUPRA/i.test([y.codigo, y.horario, y.servico].join(' ')) ? 'SUPRA' : 'Sem serviço')}, {cat})); };
      todos = juntar(r.data, minhaCat()).concat(r2.error ? [] : juntar(r2.data, irma)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    } catch (e) { todos = null; erro = true; }
    const x = S.gesMat && todos && todos.find((y) => y.mat === S.gesMat);
    if (x) mostrar(x); else filtrar();
  })();
}

// ===== Conta de inspetor: caixa para escolher o colaborador e estatísticas de todos =====
function inspEscolher(p) {
  S.perfil.matricula = p ? p.matricula : S.perfil.matInsp; S.perfil.nome = p ? p.nome : S.perfil.nomeInsp;
  S.mesSel = null;
  desenhar(); window.scrollTo({top: 0});
}
function blocoInspetor(k) {
  const pa = porAgente().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  // lista corrida: "Todos" vem escolhido por defeito; ao escolher um nome passa a mostrar os dados dessa pessoa
  const sel = el('select', {className: 'insp-sel', ariaLabel: 'Colaborador'}, new Option('Todos os colaboradores (' + pa.length + ')', ''), ...pa.map((p) => new Option(p.nome + ' · ' + p.matricula, p.matricula)));
  sel.value = inspPessoa() ? S.perfil.matricula : '';
  sel.addEventListener('change', () => inspEscolher(pa.find((p) => p.matricula === sel.value) || null));
  return el('section', {className: 'card pqfaz cafe ponde insp-box'}, el('h2', {textContent: 'Maquinista'}), el('div', {className: 'pqf'}, sel));
}
function vistaEquipa(v) {
  const pa = porAgente().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const ds = dias(); const hj = hojeIso();
  const soma = (f) => pa.reduce((a, p) => a + num(p[f]), 0);
  const card = (tit, nota, ...f) => el('section', {className: 'card'}, el('h2', {textContent: tit}), nota ? el('p', {className: 'nota', textContent: nota}) : '', ...f);
  const motivo = (r) => String(r.tipo).startsWith('Feriado') ? 'Feriado' : r.motivo || 'Ausência';
  // --- hoje no depósito (último dia com mapa, se ainda não houver o de hoje)
  const dHoje = ds.includes(hj) ? hj : ds.filter((d) => d <= hj).pop() || ds[ds.length - 1];
  const hoje = S.dados.filter((r) => r.data === dHoje);
  const aus = hoje.filter((r) => r.tipo === 'Ausência').sort((a, b) => motivo(a).localeCompare(motivo(b), 'pt') || a.nome.localeCompare(b.nome, 'pt'));
  const ao = hoje.filter((r) => trab(r.tipo));
  v.append(card('Hoje no depósito' + (dHoje ? ' · ' + fmtDia(dHoje) : ''), dHoje === hj ? '' : 'Ainda não há mapa de hoje: mostra o último dia carregado.',
    el('div', {className: 'tiles'}, tileNota('Ao serviço', ao.length, COR['Serviço']), tileNota('Ausentes', aus.length, 'var(--rd)', 'férias, baixa, formação…'),
      tileNota('Feriado', hoje.filter((r) => String(r.tipo).startsWith('Feriado')).length, 'var(--vi)'), tileNota('Trocados ou alterados', hoje.filter((r) => r.tipo === 'Trocado' || r.tipo === 'Alterado' || String(r.tipo).startsWith('Fim')).length, 'var(--am)'),
      tileNota('PBS hoje', hoje.filter((r) => num(r.folga_trabalhada)).length, COR.PBS, 'a trabalhar no descanso')),
    aus.length ? el('div', {className: 'scroll'}, tabela(['Ausente', 'Motivo', 'Código', 'Observações'], aus.map((r) => linha([r.nome, motivo(r), r.codigo, r.observacoes], () => abrir(r.matricula))))) : ''));
  // --- totais do período
  v.append(card('Totais do período', ds.length ? pa.length + ' colaboradores, mapas de ' + fmtDia(ds[0]) + ' a ' + fmtDia(ds[ds.length - 1]) + '.' : '',
    el('div', {className: 'tiles'}, tileNota('Dias ao serviço', soma('dias_servico'), COR['Serviço'], 'média ' + pt(soma('dias_servico') / Math.max(1, pa.length)) + ' por pessoa'),
      tileNota('Horas de serviço', pt(soma('horas_servico')) + ' h', 'var(--gr)', 'média ' + pt(soma('horas_servico') / Math.max(1, pa.length)) + ' h por pessoa'),
      tileNota('Condução', pt(soma('conducao_h')) + ' h', '#22d3ee'), tileNota('Reserva', pt(soma('reserva_h')) + ' h', COR['Ausência']),
      tileNota('PBS', soma('pbs'), COR.PBS, 'descansos trabalhados'), tileNota('Trocas', soma('trocas'), 'var(--am)'), tileNota('Alterados', soma('alterados'), 'var(--am)'),
      tileNota('Férias', soma('ferias'), COR['Férias'], 'dias'), tileNota('Baixas', soma('baixas'), 'var(--rd)', 'dias (baixa ou licença)'), tileNota('Formação', soma('formacao'), '#9887ef', 'dias'), tileNota('Compensações', soma('compensacoes'), '#00a888', 'dias'))));
  // --- mês a mês
  const meses = Array.from(new Set(S.dados.map((r) => r.data.slice(0, 7)))).sort().filter((m) => m <= hj.slice(0, 7));
  const porMes = (f) => meses.map((m) => [m, S.dados.reduce((a, r) => a + (r.data.startsWith(m) ? f(r) : 0), 0)]);
  v.append(card('Horas de serviço por mês', 'Soma de todos os colaboradores. Toca num mês para ver o valor.', barrasMes(porMes((r) => trab(r.tipo) ? num(r.minutos) / 60 : 0), '#338ced', ' h')));
  v.append(card('Dias de ausência por mês', 'Férias, baixas, formação, compensações e outras ausências, somadas.', barrasMes(porMes((r) => r.tipo === 'Ausência' ? 1 : 0), '#ef4444', ' dias')));
  v.append(card('PBS por mês', 'Descansos trabalhados por todos os colaboradores.', barrasMes(porMes((r) => num(r.folga_trabalhada)), COR.PBS, ' PBS')));
  // --- quem mais (top 5)
  const top = (tit, f, fmt, cor) => { const l = pa.filter((p) => num(p[f]) > 0).sort((a, b) => b[f] - a[f]).slice(0, 5); const mx = Math.max(1, ...l.map((p) => p[f]));
    return el('div', {className: 'insp-top'}, el('b', {textContent: tit}), l.length ? el('div', {}, ...l.map((p) => { const r = el('button', {type: 'button', className: 'insp-lin'}, el('span', {className: 'insp-nm', textContent: p.nome}), el('span', {className: 'insp-br', style: 'width:' + Math.max(4, Math.round(p[f] / mx * 70)) + 'px;background:' + cor}), el('b', {textContent: String(fmt(p[f]))})); r.addEventListener('click', () => abrir(p.matricula)); return r; })) : el('p', {className: 'nota', textContent: 'Ninguém.'})); };
  v.append(card('Quem mais', 'Os 5 com mais em cada ponto. Toca num nome para veres essa pessoa.', el('div', {className: 'insp-tops'},
    top('Horas de serviço', 'horas_servico', (x) => pt(x) + ' h', '#338ced'), top('Dias seguidos ao serviço (máx.)', 'seguidos', (x) => x + ' dias', '#f59e0b'), top('PBS', 'pbs', (x) => x, COR.PBS),
    top('Baixas', 'baixas', (x) => x + ' dias', '#ef4444'), top('Trocas', 'trocas', (x) => x, '#eab308'), top('Alterados', 'alterados', (x) => x, '#a855f7'))));
  // --- alertas (do relatório automático)
  try { const al = alertas().filter((a) => !FORA_REL.includes(a.mat)); const n = (x) => al.filter((a) => a.nivel === x).length;
    const ir = el('button', {className: 'btn', type: 'button', textContent: 'Ver o relatório completo'}); ir.addEventListener('click', () => irPara('relatorio'));
    v.append(card('Alertas', 'Coisas que parecem estranhas nos mapas (muitos dias seguidos, muitas PBS, o mesmo serviço várias vezes…).',
      el('div', {className: 'tiles'}, tileNota('Alto', n('Alto'), 'var(--rd)'), tileNota('Médio', n('Médio'), 'var(--am)'), tileNota('Baixo', n('Baixo'), '#94a3b8')), ir));
  } catch (e) { /* sem alertas */ }
  // --- tabela de todos
  const cab = ['Colaborador', 'Matrícula', 'Dias ao serviço', 'Horas de serviço', 'Condução', 'Reserva', 'PBS', 'Máx. dias seguidos', 'Trocas', 'Alterados', 'Férias', 'Baixas', 'Formação', 'Ausências'];
  v.append(card('Estatísticas de todos os colaboradores', 'Escolhe um nome na lista acima (ou toca num nome da tabela) para veres as estatísticas dessa pessoa.',
    el('div', {className: 'scroll'}, tabela(cab, pa.map((p) => linha([p.nome, p.matricula, p.dias_servico, pt(p.horas_servico) + ' h', pt(p.conducao_h) + ' h', pt(p.reserva_h) + ' h', p.pbs, {t: p.seguidos, c: p.seguidos >= 10 ? 't-Ausencia' : p.seguidos >= 7 ? 't-Alterado' : ''}, p.trocas, p.alterados, p.ferias, p.baixas, p.formacao, p.ausencias], () => inspEscolher(p)))))));
}
// inspetor: Relatório, Quem faz o quê (com dia) e Grelha, os ecrãs de controlo do depósito
function vistaControlo(v, k) {
  if (k === 'relatorio') { vistaRelatorio(v); return; }
  if (k === 'grelha') { vistaGrelha(v); return; }
  const ds = dias(); const d = el('input', {type: 'date', value: S.dia || '', min: ds[0] || '', max: ds[ds.length - 1] || ''}); d.setAttribute('aria-label', 'Dia');
  d.addEventListener('change', () => { if (ds.includes(d.value)) { S.dia = d.value; desenhar(); } });
  v.append(el('section', {className: 'card pqfaz cafe ponde'}, el('h2', {textContent: 'Dia'}), el('div', {className: 'pqf'}, d)));
  vistaDia(v);
}

// ===== Escala dos inspetores (pedido do Gustavo, 20/12/2026) =====
// Quadro principal: todos de SUPRA de segunda a sexta, descanso ao sábado e domingo (o Gustavo muda isto depois).
// Em cada dia só há ALTERAR (sem TROCA), com estes 4 serviços; a escolha fica no servidor (tabela inspetores_turnos) para o ordenado.
const INSP_TURNOS = [
  {c: 'MANHA', n: 'Manhã', h: '07:00–15:00', s: 'M'},
  {c: 'TARDE', n: 'Tarde', h: '15:00–23:00', s: 'T'},
  {c: 'GESTAO', n: 'Gestão', h: '', s: 'G'},
  {c: 'ACOMP', n: 'Acompanhamento', h: '', s: 'A'}
];
const inspTurno = (c) => INSP_TURNOS.find((t) => t.c === c) || null;
const inspPrev = (iso) => { const w = new Date(iso + 'T00:00:00Z').getUTCDay(); return w === 0 || w === 6 ? 'D' : 'SUPRA'; };
// o dia do inspetor: previsto (SUPRA/D) e o turno que escolheu (se escolheu)
const inspDia = (iso) => { const prev = inspPrev(iso); const t = S.inspT ? inspTurno(S.inspT.get(iso)) : null; return {data: iso, prev, turno: t}; };
async function inspLerTurnos() {
  if (!insp()) return;
  const h = hojeIso();
  try {
    const r = await sb.rpc('insp_turnos', {p_ini: somaDias(h, -400), p_fim: somaDias(h, 800)});
    if (!r.error) S.inspT = new Map((r.data || []).map((x) => [String(x.data).slice(0, 10), x.turno]));
    else if (!S.inspT) S.inspT = new Map();
  } catch (e) { if (!S.inspT) S.inspT = new Map(); }
}
const inspResumo = (d) => d.turno ? d.turno.n + (d.turno.h ? ' ' + d.turno.h : '') : d.prev === 'D' ? 'Descanso' : 'SUPRA (a indicar)';
function inspSpan(d) {
  const f = document.createDocumentFragment(); const a = d.prev === 'D' ? 'D' : 'S';
  if (d.turno) f.append(rotSpan(a), '-', el('span', {className: 'rot-n', textContent: d.turno.s})); else f.append(rotSpan(a));
  return f;
}
function inspDetalhe(iso, aoMudar) {
  const d = inspDia(iso); const box = el('div', {className: 'pdet'});
  const podeMudar = !inspPessoa() && iso >= haUmAno();
  const lista = el('div', {className: 'plista', hidden: true});
  const bAlt = podeMudar ? el('button', {type: 'button', className: 'plink', textContent: 'ALTERAR'}) : '';
  const msg = el('div', {className: 'nota'});
  const guardar = async (c) => {
    lista.querySelectorAll('button').forEach((x) => { x.disabled = true; }); msg.textContent = 'A guardar…';
    let r; try { r = await sb.rpc('insp_turno_gravar', {p_data: iso, p_turno: c}); } catch (e) { r = {error: e}; }
    if (r.error) { lista.querySelectorAll('button').forEach((x) => { x.disabled = false; }); msg.textContent = 'Não foi possível guardar (' + (r.error.message || r.error.code || 'sem ligação') + ').'; return; }
    if (!S.inspT) S.inspT = new Map();
    if (c) S.inspT.set(iso, c); else S.inspT.delete(iso);
    S.calSel = iso; aoMudar();
  };
  // no quadro do Início o tamanho é fixo; só cresce quando se abre ALTERAR
  const soltar = () => { const c = box.closest('.pdet-caixa'); if (c) c.classList.toggle('livre', !lista.hidden); };
  if (bAlt) bAlt.addEventListener('click', () => {
    if (!lista.hidden) { lista.hidden = true; bAlt.textContent = 'ALTERAR'; soltar(); return; }
    lista.replaceChildren(msg, el('div', {className: 'plista-t', textContent: 'Alterar (escolhe o teu serviço deste dia)'}));
    for (const t of INSP_TURNOS) {
      const b = el('button', {type: 'button', className: 'popc' + (d.turno && d.turno.c === t.c ? ' on' : '')}, el('b', {textContent: t.n}), el('span', {}, t.h ? comHoras(t.h) : ''));
      b.addEventListener('click', () => { if (d.turno && d.turno.c === t.c) { lista.hidden = true; bAlt.textContent = 'ALTERAR'; soltar(); return; } guardar(t.c); });
      lista.append(b);
    }
    if (d.turno) { const b = el('button', {type: 'button', className: 'popc anular'}, el('b', {textContent: 'Voltar ao previsto (' + (d.prev === 'D' ? 'Descanso' : 'SUPRA') + ')'})); b.addEventListener('click', () => guardar(null)); lista.append(b); }
    lista.hidden = false; bAlt.textContent = 'FECHAR'; soltar();
  });
  const fonte = el('span', {className: 'pfonte ' + (d.turno ? 'alt' : 'prev'), textContent: d.turno ? 'Alterado' : 'Previsto'});
  box.append(el('div', {className: 'pdet-top'}, el('b', {textContent: fmtDia(iso)}), el('span', {className: 'nota'}, 'rotação ', inspSpan(d)),
    el('span', {className: 'pfonte-w'}, el('span', {className: 'pbtns'}, bAlt), fonte)));
  box.append(lista);
  box.append(el('div', {className: 'pdet-h'}, comHoras(inspResumo(d))));
  if (d.turno && d.prev === 'D') box.append(el('div', {className: 'nota', textContent: 'Era dia de descanso.'}));
  return box;
}
// Início do inspetor (com "Todos"): os meus dias no mesmo carrossel dos maquinistas (quadro do dia e faixa dos dias), com a escala dos inspetores
function inspCartao(p, aoClicar) {
  const c = el('button', {type: 'button', className: 'pdia' + (p.data === hojeIso() ? ' hoje' : '') + (p.prev === 'D' ? (p.turno ? ' folga' : ' desc') : ''), style: '--c:' + (p.turno ? '#22c55e' : p.prev === 'D' ? '#6b6b6b' : '#eab308')});
  c.append(el('div', {className: 'pdia-d', textContent: diaCurto(p.data)}), el('div', {className: 'pdia-r'}, inspSpan(p)));
  if (aoClicar) c.addEventListener('click', () => aoClicar(p));
  return c;
}
function inspInicio(v) {
  blocoEscala(v, S.perfil.matInsp, false, {dia: inspDia, cartao: inspCartao, detalhe: (p) => inspDetalhe(p.data, () => { S.iniSel = p.data === hojeIso() ? null : p.data; desenhar(); })});
}
// Calendário do inspetor: o dos maquinistas, com a escala dos inspetores; abre no mês do dia escolhido
function vistaEscalaInsp(v) {
  const det = el('div', {className: 'pcal-det'});
  const novoMes = () => {
    const nT = {}; let nSup = 0, nD = 0;
    return {
      celula(td, iso, fora) {
        const d = inspDia(iso);
        td.style.setProperty('--c', d.turno ? '#22c55e' : d.prev === 'D' ? '#475569' : '#eab308');
        td.className += d.turno ? 'alt' : ''; if (d.prev === 'D') td.classList.add(d.turno ? 'folga' : 'desc');
        td.append(rotCal(inspSpan(d)));
        if (!fora) { if (d.turno) nT[d.turno.n] = (nT[d.turno.n] || 0) + 1; else if (d.prev === 'D') nD++; else nSup++; }
        return iso;
      },
      rodape: () => el('p', {className: 'nota', textContent: INSP_TURNOS.map((x) => x.n + ' ' + (nT[x.n] || 0)).join(' · ') + ' · SUPRA ' + nSup + ' · Descanso ' + nD})
    };
  };
  calendarioMeses(v, {det, novoMes, abrirNoEscolhido: true, escolher: (iso) => { S.calSel = iso; det.replaceChildren(inspDetalhe(iso, () => desenhar())); }});
}
// ===== Ordenado do inspetor (tabela de valores Inspetor Chefe / Inspetor de Tração, AE SMAQ/CP 2026) =====
// Valores tirados da tabela que o Gustavo enviou (18/12/2026). Ainda sem a escala dos inspetores: os dias e as horas do mês escrevem-se à mão.
// Prémio de condução PC = (PCF + (km + min. condução)/520) × RH, com PCF 2,1 para inspetor e inspetor chefe; refeição 10,45 €, deslocação 8,30 €,
// ajudas de custo 28,50 € (até 18 h) e 32 € (18 a 30 h), prémio de disponibilidade 4,91 €, diuturnidade 25 €.
const ORD_INSP = [   // [índice, diut., base, diuturnidades, subs. escala, mensal, RD, RH, RH noturna, RH extra, PB/PE comp. 8 h, RH not. extra, RH PB/PE n/comp., PB/PE n/comp. 8 h, RH not. PB/PE n/c, prémio condução fixo]
  [47, 5, 2209.34, 125, 408.73, 2743.07, 91.44, 15.83, 3.96, 23.74, 189.9, 5.93, 27.69, 221.56, 6.92, 33.23],
  [47, 4, 2209.34, 100, 408.73, 2718.07, 90.6, 15.68, 3.92, 23.52, 188.17, 5.88, 27.44, 219.54, 6.86, 32.93],
  [46, 5, 2156.84, 125, 399.02, 2680.86, 89.36, 15.47, 3.87, 23.2, 185.6, 5.8, 27.07, 216.53, 6.77, 32.48],
  [46, 4, 2156.84, 100, 399.02, 2655.86, 88.53, 15.32, 3.83, 22.98, 183.87, 5.75, 26.81, 214.51, 6.7, 32.18],
  [45, 5, 2106.31, 125, 389.67, 2620.98, 87.37, 15.12, 3.78, 22.68, 181.45, 5.67, 26.46, 211.69, 6.62, 31.75],
  [45, 4, 2106.31, 100, 389.67, 2595.98, 86.53, 14.98, 3.74, 22.47, 179.72, 5.62, 26.21, 209.68, 6.55, 31.45],
  [45, 3, 2106.31, 75, 389.67, 2570.98, 85.7, 14.83, 3.71, 22.25, 177.99, 5.56, 25.96, 207.66, 6.49, 31.15],
  [44, 5, 2055.77, 125, 380.32, 2561.09, 85.37, 14.78, 3.69, 22.16, 177.31, 5.54, 25.86, 206.86, 6.46, 31.03],
  [44, 4, 2055.77, 100, 380.32, 2536.09, 84.54, 14.63, 3.66, 21.95, 175.58, 5.49, 25.6, 204.84, 6.4, 30.73],
  [44, 3, 2055.77, 75, 380.32, 2511.09, 83.7, 14.49, 3.62, 21.73, 173.84, 5.43, 25.35, 202.82, 6.34, 30.42],
  [43, 5, 2013.69, 125, 372.53, 2511.22, 83.71, 14.49, 3.62, 21.73, 173.85, 5.43, 25.35, 202.83, 6.34, 30.42],
  [43, 4, 2013.69, 100, 372.53, 2486.22, 82.87, 14.34, 3.59, 21.52, 172.12, 5.38, 25.1, 200.81, 6.28, 30.12],
  [43, 3, 2013.69, 75, 372.53, 2461.22, 82.04, 14.2, 3.55, 21.3, 170.39, 5.32, 24.85, 198.79, 6.21, 29.82],
  [43, 2, 2013.69, 50, 372.53, 2436.22, 81.21, 14.06, 3.51, 21.08, 168.66, 5.27, 24.6, 196.77, 6.15, 29.52],
  [37, 5, 1929.52, 125, 356.96, 2411.48, 80.38, 13.91, 3.48, 20.87, 166.95, 5.22, 24.35, 194.77, 6.09, 29.22],
  [37, 4, 1929.52, 100, 356.96, 2386.48, 79.55, 13.77, 3.44, 20.65, 165.22, 5.16, 24.09, 192.75, 6.02, 28.91],
  [36, 5, 1887.45, 125, 349.18, 2361.63, 78.72, 13.62, 3.41, 20.44, 163.5, 5.11, 23.84, 190.75, 5.96, 28.61],
  [36, 4, 1887.45, 100, 349.18, 2336.63, 77.89, 13.48, 3.37, 20.22, 161.77, 5.06, 23.59, 188.73, 5.9, 28.31],
  [36, 3, 1887.45, 75, 349.18, 2311.63, 77.05, 13.34, 3.33, 20, 160.04, 5, 23.34, 186.71, 5.83, 28.01],
  [35, 5, 1845.37, 125, 341.39, 2311.76, 77.06, 13.34, 3.33, 20.01, 160.05, 5, 23.34, 186.72, 5.83, 28.01],
  [35, 4, 1845.37, 100, 341.39, 2286.76, 76.23, 13.19, 3.3, 19.79, 158.31, 4.95, 23.09, 184.7, 5.77, 27.71],
  [35, 3, 1845.37, 75, 341.39, 2261.76, 75.39, 13.05, 3.26, 19.57, 156.58, 4.89, 22.84, 182.68, 5.71, 27.4],
  [35, 2, 1845.37, 50, 341.39, 2236.76, 74.56, 12.9, 3.23, 19.36, 154.85, 4.84, 22.58, 180.66, 5.65, 27.1],
  [34, 5, 1803.28, 125, 333.61, 2261.89, 75.4, 13.05, 3.26, 19.57, 156.59, 4.89, 22.84, 182.69, 5.71, 27.4],
  [34, 4, 1803.28, 100, 333.61, 2236.89, 74.56, 12.91, 3.23, 19.36, 154.86, 4.84, 22.58, 180.67, 5.65, 27.1],
  [34, 3, 1803.28, 75, 333.61, 2211.89, 73.73, 12.76, 3.19, 19.14, 153.13, 4.79, 22.33, 178.65, 5.58, 26.8],
  [34, 2, 1803.28, 50, 333.61, 2186.89, 72.9, 12.62, 3.15, 18.92, 151.4, 4.73, 22.08, 176.63, 5.52, 26.49],
  [34, 1, 1803.28, 25, 333.61, 2161.89, 72.06, 12.47, 3.12, 18.71, 149.67, 4.68, 21.83, 174.61, 5.46, 26.19],
  [33, 5, 1761.2, 125, 325.82, 2212.02, 73.73, 12.76, 3.19, 19.14, 153.14, 4.79, 22.33, 178.66, 5.58, 26.8],
  [33, 4, 1761.2, 100, 325.82, 2187.02, 72.9, 12.62, 3.15, 18.93, 151.41, 4.73, 22.08, 176.64, 5.52, 26.5],
  [33, 3, 1761.2, 75, 325.82, 2162.02, 72.07, 12.47, 3.12, 18.71, 149.68, 4.68, 21.83, 174.62, 5.46, 26.19],
  [33, 2, 1761.2, 50, 325.82, 2137.02, 71.23, 12.33, 3.08, 18.49, 147.95, 4.62, 21.58, 172.61, 5.39, 25.89],
  [33, 1, 1761.2, 25, 325.82, 2112.02, 70.4, 12.18, 3.05, 18.28, 146.22, 4.57, 21.32, 170.59, 5.33, 25.59]
];
const ORD_INSP_PADRAO = {linha: '35-3', dias: 22, desl: 22, nt: 0, ext: 0, pbc: 0, pbn: 0, kmMin: 0, aj18: 0, aj30: 0, estado: 'solteiro', dep: 0, ss: 11, sindicato: 0};
function vistaOrdenadoInsp(v) {
  const chave = 'ordenado-insp-' + (S.perfil.matInsp || 'x');
  // o máximo de cada campo: um mês tem 31 dias; o resto é folga larga para não estorvar
  const TETO = {dias: 31, desl: 31, nt: 300, ext: 300, pbc: 31, pbn: 31, kmMin: 50000, aj18: 31, aj30: 31, dep: 9, sindicato: 100, ss: 100};
  let g = null; try { g = localStorage.getItem(chave); } catch (e) { /* padrão */ }
  const P = lerGuardado(ORD_INSP_PADRAO, g); for (const k in TETO) P[k] = entre(P[k], 0, TETO[k]);
  if (!ORD_NOMES[P.estado]) P.estado = 'solteiro';
  const guardar = () => { try { localStorage.setItem(chave, JSON.stringify(P)); } catch (e) { /* nada */ } };
  const linhaDe = (k) => ORD_INSP.find((r) => r[0] + '-' + r[1] === k) || ORD_INSP.find((r) => r[0] === 35 && r[1] === 3);
  const caixa = el('div');
  const desenharC = () => {
    const T = linhaDe(P.linha); const [idx, nd, base, vdiut, subsE, mensal, RD, RH, RHN, RHX, PBC8, RHNX, RHPBN, PBN8, RHNPBN, PCF] = T;
    const chefe = idx >= 43;
    const D = num(P.dias);
    const itens = [   // [descrição, valor, sujeito a IRS e SS, trabalho suplementar]
      ['Vencimento base (índice ' + idx + ')', base, true], [nd + ' diuturnidade' + (nd === 1 ? '' : 's'), vdiut, true], ['Subsídio de escala', subsE, true],
      ['Prémio de condução (' + D + ' dias × ' + eur(PCF) + (num(P.kmMin) ? ' + ' + num(P.kmMin) + ' km+min' : '') + ')', D * PCF + num(P.kmMin) / 520 * RH, true],
      ['Prémio de disponibilidade (' + D + ' × 4,91 €)', D * 4.91, true],
      ['Deslocação/itinerância (' + num(P.desl) + ' × 8,30 €)', num(P.desl) * 8.30, true],
      ['Trabalho noturno (' + pt(num(P.nt)) + ' h × ' + eur(RHN) + ')', num(P.nt) * RHN, true],
      ['Trabalho suplementar (' + pt(num(P.ext)) + ' h × ' + eur(RHX) + ')', num(P.ext) * RHX, true, true],
      ['PB/PE compensado (' + num(P.pbc) + ' × 8 h, ' + eur(PBC8) + ')', num(P.pbc) * PBC8, true, true],
      ['PB/PE não compensado (' + num(P.pbn) + ' × 8 h, ' + eur(PBN8) + ')', num(P.pbn) * PBN8, true, true],
      ['Subsídio de refeição (' + D + ' × 10,45 €, isento até 6,15 €)', D * 6.15, false], ['Subsídio de refeição sujeito a IRS', D * 4.30, true],
      ['Ajudas de custo (' + num(P.aj18) + ' × 28,50 €' + (num(P.aj30) ? ' + ' + num(P.aj30) + ' × 32 €' : '') + ')', num(P.aj18) * 28.5 + num(P.aj30) * 32, false]
    ].filter((x, i) => i < 4 || x[1]);
    const bruto = itens.reduce((a, x) => a + x[1], 0);
    const sujeito = itens.filter((x) => x[2]).reduce((a, x) => a + x[1], 0);
    const ts = itens.filter((x) => x[3]).reduce((a, x) => a + x[1], 0);
    const ss = sujeito * num(P.ss) / 100;
    const irs = irsRetido(sujeito - ts, P, ''); const ef = sujeito - ts ? irs.v / (sujeito - ts) : 0; const irsT = irs.v + ts * ef * 0.5;
    const quota = mensal * num(P.sindicato) / 100;
    const liq = bruto - ss - irsT - quota;
    caixa.replaceChildren(
      el('div', {className: 'tiles'}, tileNota('Bruto', eur(bruto), 'var(--gr)'), tileNota('Descontos', eur(ss + irsT + quota), 'var(--rd)', 'SS ' + eur(ss) + ' · IRS ' + eur(irsT) + (quota ? ' · quota ' + eur(quota) : '')), tileNota('Líquido estimado', eur(liq), '#22d3ee')),
      el('section', {className: 'card oi-t'}, el('h2', {textContent: 'O que entra no mês'}), el('div', {className: 'scroll'}, tabela(['', 'Valor'], itens.map((x) => linha([x[0], eur(x[1])])).concat([linha([{t: 'Segurança Social (' + num(P.ss) + '%)'}, '−' + eur(ss)]), linha(['IRS retido (tabela ' + irs.tab + ', ' + pt(irs.taxa * 100) + '%' + (ts ? '; suplementar a metade da taxa' : '') + ')', '−' + eur(irsT)])].concat(quota ? [linha(['Quota sindical (' + num(P.sindicato) + '%)', '−' + eur(quota)])] : []))))),
      el('section', {className: 'card oi-t'}, el('h2', {textContent: 'Valores da tabela · ' + (chefe ? 'Inspetor chefe' : 'Inspetor de tração') + ' · índice ' + idx + ', ' + nd + ' diut.'}),
        el('div', {className: 'scroll'}, tabela(['', 'Valor'], [['Retribuição mensal (índice + escala + diuturnidades)', mensal], ['Retribuição diária (RD)', RD], ['Retribuição hora (RH)', RH], ['Hora noturna (RHN)', RHN], ['Hora extra', RHX], ['Hora noturna extra', RHNX], ['PB/PE compensado (8 horas)', PBC8], ['Hora PB/PE não compensado', RHPBN], ['PB/PE não compensado (8 horas)', PBN8], ['Hora noturna PB/PE não compensado', RHNPBN], ['Prémio de condução fixo (0 min / 0 km, PCF 2,1)', PCF]].map((x) => linha([x[0], eur(x[1])])))),
        el('p', {className: 'nota', textContent: 'Tabela de valores SMAQ/CP 2026 (Inspetor chefe / Inspetor de tração). Ainda sem a escala dos inspetores: os dias e as horas do mês escrevem-se em cima. É uma estimativa: o recibo da CP manda.'})));
  };
  // --- escolhas
  const campo = (lbl, k, extra) => { const i = el('input', {type: 'number', min: 0, max: TETO[k], step: k === 'nt' || k === 'ext' ? 0.5 : 1, value: P[k], inputMode: 'decimal'}); i.addEventListener('input', () => { P[k] = entre(i.value, 0, TETO[k]); if (k === 'dep') P[k] = Math.round(P[k]); if (i.value !== '' && +i.value !== P[k]) i.value = P[k]; guardar(); desenharC(); }); return el('label', {className: 'oi-c'}, el('span', {textContent: lbl}), i, extra ? el('small', {className: 'nota', textContent: extra}) : ''); };
  const sel = el('select', {}, el('optgroup', {label: 'Inspetor chefe'}, ...ORD_INSP.filter((r) => r[0] >= 43).map((r) => new Option('Índice ' + r[0] + ' · ' + r[1] + ' diut. · ' + eur(r[5]), r[0] + '-' + r[1]))),
    el('optgroup', {label: 'Inspetor de tração'}, ...ORD_INSP.filter((r) => r[0] < 43).map((r) => new Option('Índice ' + r[0] + ' · ' + r[1] + ' diut. · ' + eur(r[5]), r[0] + '-' + r[1]))));
  sel.value = linhaDe(P.linha)[0] + '-' + linhaDe(P.linha)[1]; sel.addEventListener('change', () => { P.linha = sel.value; guardar(); desenharC(); });
  const est = el('select', {}, ...Object.entries(ORD_NOMES).map(([k, n]) => new Option(n, k))); est.value = P.estado; est.addEventListener('change', () => { P.estado = est.value; guardar(); desenharC(); });
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'O meu ordenado · inspetor'}),
    el('p', {className: 'nota', textContent: 'Escolhe o teu índice e as diuturnidades. Enquanto a escala dos inspetores não estiver no site, escreve os dias e as horas do mês. Fica guardado neste telemóvel.'}),
    el('label', {className: 'oi-c oi-l'}, el('span', {textContent: 'Índice e diuturnidades'}), sel),
    el('div', {className: 'oi-grid'}, campo('Dias de trabalho', 'dias'), campo('Dias com deslocação', 'desl'), campo('Horas noturnas', 'nt', '20h–7h'), campo('Horas extra', 'ext'),
      campo('PB/PE compensados', 'pbc', 'dias de 8 h'), campo('PB/PE não compensados', 'pbn', 'dias de 8 h'), campo('Km + min. de condução', 'kmMin', 'no mês, para o prémio'), campo('Ajudas até 18 h', 'aj18'), campo('Ajudas 18 a 30 h', 'aj30'),
      el('label', {className: 'oi-c'}, el('span', {textContent: 'Estado civil'}), est), campo('Dependentes', 'dep'), campo('Quota sindical (%)', 'sindicato'))));
  v.append(caixa); desenharC();
}
