// Menus, barra de baixo, botão Voltar e escolha da página a mostrar.
const MENUS = [
  ['agentes', 'Agentes'], ['servico', 'Serviço'], ['entradas', 'Repousos'], ['atrasos', 'Atrasos'], ['dia', 'Serviços do dia'], ['grelha', 'Grelha'],
  ['relatorio', 'Relatório', true], ['conducao_h', 'Horas de condução', true], ['reserva_h', 'Tempo de reserva', true], ['horas_servico', 'Horas de serviço', true],
  ['dias_servico', 'Dias ao serviço'], ['descansos', 'Descansos'], ['pbs', 'PBS'], ['dormidas', 'Dormidas fora'],
  ['trocas', 'Trocas'], ['alterados', 'Alterados'], ['ausencias', 'Ausências'], ['ferias', 'Férias'], ['baixas', 'Baixas'], ['formacao', 'Formação'], ['compensacoes', 'Compensações'], ['feriados', 'Feriados'], ['calendario', 'A minha escala'], ['historico', 'Histórico de acessos', true], ['categorias', 'Categorias', true], ['sobre', 'Sobre']
];
const PARAM = {conducao_h: ['Horas de condução', ' h'], reserva_h: ['Tempo de reserva', ' h'], horas_servico: ['Horas de serviço', ' h'], dias_servico: ['Dias ao serviço', ''], descansos: ['Descansos (D)', ''], pbs: ['PBS (folgas trabalhadas)', ''], dormidas: ['Dormidas fora', ''], trocas: ['Trocas de rotação', ''], alterados: ['Serviços alterados', ''], ausencias: ['Ausências', ''], feriados: ['Feriados (A0033)', ''], ferias: ['Dias de férias', ''], baixas: ['Dias de baixa ou licença', ''], formacao: ['Dias de formação', ''], compensacoes: ['Compensações gozadas (A7023)', '']};

// Depósitos sem repousos fora (nenhum serviço acaba ou começa fora da sede): Rossio (maquinistas e revisores) e Barreiro
const SEM_REPOUSOS_CAT = (c) => /(lisboa-rossio|-barreiro)$/.test(c || '');

// página aberta: os menus de administração usam S.vista, os do agente S.vistaAg
const vistaAtual = () => admin() ? S.vista : (S.vistaAg || 'inicio');
const marcarMenu = (id) => $('menu').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x._vista === id)));
// botão de um menu; `classe` acrescenta à classe do botão ("adm": restrito; "so-menu": Aplicações e Paga um café)
function botaoMenu(id, nome, classe) {
  const b = el('button', {className: 'btn' + (classe ? ' ' + classe : ''), textContent: nome, type: 'button', _vista: id});
  b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === vistaAtual()));
  b.addEventListener('click', () => { if (admin()) S.vista = id; else { S.vistaAg = id; S.iniSel = null; } marcarMenu(id); sincBarra(); desenhar(); irTopo(); });
  return b;
}
function montarMenu() {
  const m = $('menu'); m.replaceChildren();
  if (window.ferBotao) m.append(window.ferBotao());
  if (!admin()) {
    m.hidden = false; S.vista = 'agentes'; S.pessoa = S.perfil.matricula; S.vistaAg = S.vistaAg || 'inicio';
    const semRep = SEM_REPOUSOS_CAT(minhaCat());   // depósitos sem repousos fora: sem o menu Repousos
    if (semRep && (S.vistaAg === 'entradas' || S.vistaAg === 'repousos')) S.vistaAg = 'inicio';
    const tirar = insp() ? ['repousos', 'descansos'] : gestor() ? ['entradas', 'repousos'] : [];   // conta de gestão: sem Repousos nem Os meus repousos   // inspetor: tem os Repousos do depósito (22/12); sem Os meus repousos e Descansos
    if (tirar.includes(S.vistaAg)) S.vistaAg = 'inicio';
    const menus = insp() ? MENUS_AG.slice(0, 1).concat([['relatorio', 'Relatório'], ['dia', 'Quem faz o quê'], ['grelha', 'Grelha']], MENUS_AG.slice(1)) : MENUS_AG;
    for (const [id, nome] of menus) {
      if (semRep && (id === 'entradas' || id === 'repousos')) continue;
      if (tirar.includes(id)) continue;
      m.append(botaoMenu(id, nome));
      if (id === 'inicio' && geralAg()) m.append(caixaDeposito());
    }
    if (S.vistaAg === 'historico' && !veHistorico()) S.vistaAg = 'inicio';
    if (veHistorico()) for (const [id, nome] of geralAg() ? [['historico', 'Histórico de acessos'], ['categorias', 'Categorias']] : [['historico', 'Histórico de acessos']]) {
      m.append(botaoMenu(id, nome, 'adm'));
    }
    if (AE.pode) m.append(aeBotao());   // aba "Escalas e AE" (só contas autorizadas no servidor)
    if (!naAppIphone()) m.insertBefore(botaoMenu(...CAFE, 'so-menu'), window.ferBotao ? m.children[1] || null : m.firstChild); m.append(botaoMenu(...APPS, 'so-menu')); sincBarra(true); return;
  }
  m.hidden = false;
  for (const [id, nome, soAdmin] of MENUS) {
    if (soAdmin && !admin()) continue;
    if (id === 'historico' && !S.perfil.admin) continue;
    const b = botaoMenu(id, nome, soAdmin ? 'adm' : ''); b.dataset.v = id; m.append(b);
  }
  if (AE.pode) m.append(aeBotao());   // aba "Escalas e AE" (só contas autorizadas no servidor)
  if (!naAppIphone()) m.insertBefore(botaoMenu(...CAFE, 'so-menu'), window.ferBotao ? m.children[1] || null : m.firstChild); m.append(botaoMenu(...APPS, 'so-menu'));
  if (!admin() && (MENUS.find((x) => x[0] === S.vista) || [])[2]) S.vista = 'agentes';
  if (S.vista === 'historico' && !S.perfil.admin) S.vista = 'agentes';
  sincBarra(true);
}

// admin geral: caixa para escolher o depósito (só depósitos CP); ao mudar, o servidor passa a dar os dados desse depósito
const DEPS_CP = () => Object.keys(CATS).filter((id) => /^(maq|rev)-/.test(id) && !Object.values(CATS).some((x) => x[1] === id));
function caixaDeposito() {
  const s = el('select', {id: 'dep-escolha', className: 'btn dep-sel', ariaLabel: 'Depósito'});
  for (const g of ['maq', 'rev']) s.append(el('optgroup', {label: CATS[g][0]}, ...DEPS_CP().filter((id) => id.startsWith(g + '-')).map((id) => new Option(caminhoCat(id).slice(1).join(' › ') + (id === S.perfil.casa ? ' (o meu)' : ''), id))));
  s.value = minhaCat();
  s.addEventListener('change', () => trocarDeposito(s.value, s));
  return el('label', {className: 'dep-esc'}, el('span', {textContent: 'Depósito'}), s);
}
async function trocarDeposito(cat, sel) {
  if (!geralAg() || cat === minhaCat()) return;
  const antes = minhaCat(); if (sel) sel.disabled = true;
  const r = await sb.rpc('admin_ver_deposito', {p_cat: cat});
  if (r.error) { if (sel) { sel.value = antes; sel.disabled = false; } alertaDep('Não foi possível mudar de depósito: ' + (r.error.message || r.error.code)); return; }
  S.perfil.categoria = r.data || cat; S.perfil.ver_cat = S.perfil.categoria === S.perfil.casa ? null : S.perfil.categoria;
  S.verCat = null; S.nPos = undefined; S.dados = []; S.pessoa = S.perfil.matricula; POS_CACHE.clear();
  if (window.ferAberta && window.ferAberta()) window.ferFechar();
  try { fecharDefs(); } catch (e) { /* nada */ }
  await carregarDados();
}
function alertaDep(t) { const v = $('vista'); if (v) v.prepend(el('div', {className: 'card'}, el('p', {className: 'erro', textContent: t}))); }

function sincBarra(refazer) {
  const m = $('menu'), bar = $('menu-barra'); if (!bar) return;
  const fonte = [...m.querySelectorAll('button:not(.so-menu)'), ...m.querySelectorAll('button.so-menu')];   // o Paga um café: em segundo nos tracinhos, em último na barra que corre
  if (refazer || bar.children.length !== fonte.length) {
    bar.replaceChildren();
    fonte.forEach((f) => {
      const b = el('button', {className: f.className, textContent: f.textContent, type: 'button'});
      b.addEventListener('click', () => f.click());
      bar.append(b);
    });
  }
  bar.style.scrollPaddingLeft = '';
  [...bar.children].forEach((b, i) => {
    const sel = fonte[i].getAttribute('aria-selected') === 'true';
    b.setAttribute('aria-selected', String(sel));
    if (sel) bar.scrollTo({left: Math.max(0, b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2), behavior: 'smooth'});   // o separador escolhido fica ao centro
  });
}
// Botão "← Voltar" sempre visível fora do Início: fecha a sub-página aberta (ex.: a pessoa no Serviço) ou volta à página anterior
const NAV = {pilha: [], ult: null, voltando: false, sub: null};
function botaoVoltar() {
  let b = $('b-voltar');
  if (!b) {
    b = el('button', {id: 'b-voltar', type: 'button', className: 'voltar-fab', textContent: '← Voltar'}); b.setAttribute('aria-label', 'Voltar atrás');
    b.addEventListener('click', () => { if (window.ferAberta && window.ferAberta()) { navVoltar(window.ferFechar); return; } navVoltar(voltarAtras); }); document.body.append(b);
  }
  // casinha por cima do Voltar: vai direto ao Início
  let c = $('b-casa-fab');
  if (!c) {
    c = el('button', {id: 'b-casa-fab', type: 'button', className: 'casa-fab'}); c.setAttribute('aria-label', 'Ir para o Início'); c.title = 'Início';
    c.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/></svg>';
    c.addEventListener('click', () => { try { fecharDefs(); } catch (e) { /* nada */ } if (window.ferAberta && window.ferAberta()) window.ferFechar(); NAV.sub = null; if (!admin()) S.vista = 'agentes'; irPara('inicio'); });
    document.body.append(c);
  }
  const k = vistaAtual();
  const fer = !!(window.ferAberta && window.ferAberta());
  b.hidden = !S.perfil || (!fer && !NAV.sub && (k === 'inicio' || (admin() && k === 'agentes')));
  c.hidden = b.hidden;
  montarDock();
}
// Barra de baixo (estilo dock): Ferroviário, Calendário, Serviços, Yard Alert, Atrasos, Ordenado
const DOCK = [
  ['fer', 'Ferroviário', '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><defs><linearGradient id="dg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b5e"/><stop offset="1" stop-color="#c81e1e"/></linearGradient></defs><rect width="60" height="60" rx="14" fill="url(#dg1)"/><rect x="17" y="11" width="26" height="31" rx="8" fill="#fff"/><rect x="21" y="16" width="18" height="11" rx="3" fill="#c81e1e" opacity=".85"/><circle cx="23.5" cy="35" r="2.6" fill="#facc15"/><circle cx="36.5" cy="35" r="2.6" fill="#facc15"/><path d="M22 42l-5 8M38 42l5 8M19 47h22" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>'],
  ['calendario', 'Calendário', null],
  ['servico', 'Serviços', '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><rect width="60" height="60" rx="14" fill="#fff"/><path d="M12 57c1-12 8-18 18-18s17 6 18 18z" fill="#2563eb"/><path d="M23 40v17M37 40v17" stroke="#1e40af" stroke-width="3"/><rect x="25" y="46" width="10" height="7" rx="1.5" fill="#1e40af"/><path d="M14 49h32" stroke="#facc15" stroke-width="2.6"/><rect x="26.5" y="33.5" width="7" height="6" fill="#f2c9a0"/><circle cx="30" cy="28" r="8.5" fill="#fcd9b6"/><circle cx="27" cy="29" r="1.2" fill="#422006"/><circle cx="33" cy="29" r="1.2" fill="#422006"/><path d="M27 32.4q3 2.2 6 0" stroke="#422006" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M21 23q0-9 9-9t9 9z" fill="#dc2626"/><path d="M20 23h17q6 0 7 2H20z" fill="#b91c1c"/><path d="M47 33v-5" stroke="#374151" stroke-width="1.6"/><rect x="43.5" y="33" width="7" height="9" rx="1.6" fill="#374151"/><rect x="45" y="34.5" width="4" height="5.5" rx="1" fill="#fde047"/><path d="M44 46q2-3 3-4" stroke="#fcd9b6" stroke-width="3" stroke-linecap="round"/></svg>'],
  ['km', 'Yard Alert', '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><rect width="60" height="60" rx="14" fill="#facc15"/><path d="M30 51S15 37.5 15 25.5a15 15 0 0 1 30 0C45 37.5 30 51 30 51z" fill="#111"/><circle cx="30" cy="25.5" r="6" fill="#facc15"/></svg>'],
  ['atrasos', 'Atrasos', '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><defs><linearGradient id="dg5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdba74"/><stop offset="1" stop-color="#ea580c"/></linearGradient></defs><rect width="60" height="60" rx="14" fill="url(#dg5)"/><circle cx="30" cy="31" r="17" fill="#fff"/><circle cx="30" cy="31" r="17" fill="none" stroke="#7c2d12" stroke-width="2.2"/><path d="M30 18v2.5M30 41.5V44M17 31h2.5M40.5 31H43" stroke="#7c2d12" stroke-width="2" stroke-linecap="round"/><path d="M30 31V22" stroke="#111" stroke-width="2.8" stroke-linecap="round"/><path d="M30 31l8 5" stroke="#dc2626" stroke-width="2.8" stroke-linecap="round"/><circle cx="30" cy="31" r="2.2" fill="#111"/><rect x="24" y="8" width="12" height="4" rx="2" fill="#7c2d12"/></svg>'],
  ['ordenado', 'Ordenado', '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><rect width="60" height="60" rx="14" fill="#fff"/><text x="30" y="43" text-anchor="middle" font-family="-apple-system,system-ui,sans-serif" font-size="36" font-weight="800" fill="#111">$</text></svg>']
];
function iconeCalendario() {
  const h = new Date(); const wd = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][h.getDay()];
  return '<svg viewBox="0 0 60 60" class="dock-i" aria-hidden="true"><rect width="60" height="60" rx="14" fill="#fff"/><path d="M0 14a14 14 0 0 1 14-14h32a14 14 0 0 1 14 14v5H0z" fill="#ef4444"/><text x="30" y="14.5" text-anchor="middle" font-family="-apple-system,system-ui,sans-serif" font-size="10" font-weight="700" fill="#fff">' + wd + '</text><text x="30" y="47" text-anchor="middle" font-family="-apple-system,system-ui,sans-serif" font-size="27" font-weight="300" fill="#111">' + h.getDate() + '</text></svg>';
}
function montarDock() {
  let d = $('dock');
  if (!d) {
    d = el('nav', {id: 'dock', className: 'dock'}); d.setAttribute('aria-label', 'Atalhos');
    for (const [id, nome, svg] of DOCK) {
      const b = el('button', {type: 'button', className: 'dock-b'}); b.dataset.id = id; b.setAttribute('aria-label', nome);
      const ic = el('span', {className: 'dock-ic'}); ic.innerHTML = svg || iconeCalendario();
      b.append(ic, el('span', {className: 'dock-l', textContent: nome}));
      b.addEventListener('click', () => { if (id === 'fer') { if (window.ferAbrir) window.ferAbrir(); return; } try { fecharDefs(); } catch (e) { /* nada */ } if (window.ferAberta && window.ferAberta()) window.ferFechar(); irPara(id); });
      d.append(b);
    }
    document.body.append(d);
  }
  const k = vistaAtual();
  d.hidden = !S.perfil; document.body.classList.toggle('com-dock', !!S.perfil);
  const kd = window.ferAberta && window.ferAberta() ? 'fer' : k;
  d.querySelectorAll('.dock-b').forEach((b) => b.classList.toggle('on', b.dataset.id === kd));
  const c = d.querySelector('[data-id="calendario"] .dock-ic'); if (c && c.dataset.dia !== String(new Date().getDate())) { c.innerHTML = iconeCalendario(); c.dataset.dia = String(new Date().getDate()); }
}
// ao deslizar para baixo a barra encolhe; ao deslizar para cima, ou no topo da página, volta ao tamanho normal
(() => {
  let y0 = 0;   // onde mudou de direção
  addEventListener('scroll', () => {
    const y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight, b = document.body.classList;
    if (y < 30) { b.remove('dock-min'); y0 = Math.max(0, y); return; }
    if (y > max) return;   // o ressalto do iPhone no fim da página não conta
    if (b.contains('dock-min')) { if (y > y0) y0 = y; else if (y0 - y > 24) { b.remove('dock-min'); y0 = y; } }
    else if (y < y0) y0 = y; else if (y - y0 > 24) { b.add('dock-min'); y0 = y; }
  }, {passive: true});
})();
// o ícone do calendário mostra sempre o dia de hoje (também com a app aberta de um dia para o outro)
setInterval(() => { if ($('dock')) montarDock(); }, 60000);
// teclado do telemóvel: enquanto se escreve, a barra de baixo, os tracinhos, o Voltar e a casinha saem da frente.
// (Não dá para os colar ao teclado: a página mexe-se primeiro e eles só vão atrás, por isso pareciam dançar.)
(() => {
  const vv = window.visualViewport; if (!vv) return;
  let raf = 0;
  // o iPhone e o Chrome encolhem só a área visível; outros Android encolhem a página toda. Nos dois casos a altura
  // à vista fica bem menor do que a maior já vista com esta largura (a largura muda ao rodar o telemóvel)
  const maior = {};
  const alturaVista = () => vv.height * (vv.scale || 1);   // sem contar com a ampliação com os dedos
  const aEscrever = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable) && !['button', 'checkbox', 'radio'].includes(a.type); };
  const ajustar = () => {
    raf = 0;
    const h = alturaVista(), w = window.innerWidth; maior[w] = Math.max(maior[w] || 0, h);
    const aberto = aEscrever() && maior[w] - h > 120;
    document.body.classList.toggle('teclado', aberto);
    document.documentElement.style.setProperty('--kb', (aberto ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0) + 'px');
  };
  const pedir = () => { if (!raf) raf = requestAnimationFrame(ajustar); };
  vv.addEventListener('resize', pedir); vv.addEventListener('scroll', pedir); addEventListener('resize', pedir);
  document.addEventListener('focusin', () => setTimeout(pedir, 50)); document.addEventListener('focusout', () => setTimeout(pedir, 150));
  pedir();   // guarda já a altura sem teclado
  // ao escrever, o campo fica ao centro da parte visível (entre a barra de cima e o teclado), com um só movimento:
  // centra logo ao tocar, já a contar com o teclado (altura da última vez), para o telemóvel não ter de mexer na página;
  // quando o teclado acaba de abrir corrige no máximo uma vez, e só se ficou mesmo fora do centro (a primeira vez, sem
  // altura guardada). Mais do que uma vez não: o telemóvel também mexe na página e os dois ficavam a puxar por ela sem parar
  let alvo = null, tCampo = 0, baseH = 0, acertado = false;
  const lerKb = () => { try { return +localStorage.getItem('kb-h') || 0; } catch (e) { return 0; } };
  const tecladoAberto = () => document.body.classList.contains('teclado') || (baseH && baseH - vv.height > 120);
  // pesquisa com lista de nomes (Serviço, Procurar colaborador, colegas, estações): o campo sobe para o topo, as barras
  // que flutuam saem da frente e a lista fica com a altura que sobra até ao teclado
  const LISTAS = '.psv-res,.pq-lista,.rs-colegas';
  const listaDe = (a) => { if (!a || a.type !== 'search') return null; const c = a.closest('.pq-sel,section,.card'); return c && c.closest('#vista') ? c.querySelector(LISTAS) : null; };
  let tFim = 0, listaAtual = null;
  const medirLista = () => {
    const l = listaAtual; if (!l || !l.isConnected || !document.body.classList.contains('a-procurar')) return;
    const kb = tecladoAberto() ? 0 : lerKb() || Math.round(vv.height * 0.42);
    const h = vv.offsetTop + vv.height - kb - l.getBoundingClientRect().top - ($('b-voltar') && !$('b-voltar').hidden ? 54 : 10);   // espaço para a seta e a casinha
    l.style.setProperty('--lista-h', Math.max(150, Math.round(h)) + 'px');
  };
  const fimProcura = () => { document.body.classList.remove('a-procurar'); if (listaAtual) listaAtual.style.removeProperty('--lista-h'); listaAtual = null; };
  document.addEventListener('input', (e) => { if (e.target === alvo) requestAnimationFrame(medirLista); });
  // espera um pouco antes de repor a página: o toque num nome tem de acertar no sítio onde ele estava
  document.addEventListener('focusout', () => { clearTimeout(tFim); if (listaAtual) tFim = setTimeout(() => { if (listaDe(document.activeElement) !== listaAtual) fimProcura(); }, 350); });
  const centrar = (prever, suave) => {
    const a = alvo; if (!a || document.activeElement !== a || !a.closest('#vista')) return;
    const kb = prever ? (lerKb() || Math.round(vv.height * 0.42)) : 0;
    const r = a.getBoundingClientRect(); const topo = vv.offsetTop + 60; const fundo = vv.offsetTop + vv.height - kb - 70;
    const alvoY = listaAtual ? vv.offsetTop + 14 : topo + Math.max(0, (fundo - topo - r.height) / 2);
    if (Math.abs(r.top - alvoY) <= (prever || listaAtual ? 8 : 60)) return;
    window.scrollBy({top: r.top - alvoY, behavior: suave ? 'smooth' : 'instant'});
  };
  const acertar = () => { if (!acertado && tecladoAberto()) { acertado = true; centrar(false, !listaAtual); } medirLista(); };
  document.addEventListener('touchmove', () => { acertado = true; }, {passive: true});   // quem desliza com o dedo é que manda
  document.addEventListener('focusin', (e) => {
    const a = e.target; if (!a || !(a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') || ['button', 'checkbox', 'radio', 'date', 'time'].includes(a.type)) return;
    if (!matchMedia('(pointer: coarse)').matches) return;   // só no telemóvel (com teclado no ecrã)
    clearTimeout(tCampo); const ja = tecladoAberto(); if (!ja) baseH = vv.height;
    alvo = a; acertado = false; clearTimeout(tFim); const l = listaDe(a); if (l !== listaAtual) { fimProcura(); listaAtual = l; } document.body.classList.toggle('a-procurar', !!l);
    centrar(!ja, ja && !l); medirLista();
    tCampo = setTimeout(acertar, 900);
  });
  document.addEventListener('focusout', () => { setTimeout(() => { if (!tecladoAberto()) baseH = 0; }, 400); });
  vv.addEventListener('resize', () => {
    if (!alvo || document.activeElement !== alvo) return;
    clearTimeout(tCampo);
    tCampo = setTimeout(() => {
      if (baseH && baseH - vv.height > 120) { try { localStorage.setItem('kb-h', String(Math.round(baseH - vv.height))); } catch (e) { /* nada */ } }
      acertar();
    }, 300);
  });
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('dock')) montarDock(); });
function subPagina(fn) { NAV.sub = fn; botaoVoltar(); navMarcar(); }
// Botão "voltar" do telemóvel (Android) e gesto de voltar (iPhone): cada página nova fica no histórico do navegador,
// e voltar atrás no telemóvel faz o mesmo que o botão "← Voltar" (em vez de sair da app)
function navMarcar() { if (NAV.voltando) return; try { history.pushState({h102: 1}, ''); } catch (e) { /* nada */ } }
function navVoltar(alternativa) { if (history.state && history.state.h102) history.back(); else alternativa(); }
window.addEventListener('popstate', () => {
  if (!S.perfil) return;
  if (window.ferAberta && window.ferAberta()) { window.ferFechar(); return; }
  try { fecharDefs(); } catch (e) { /* nada */ }
  const k = vistaAtual();
  if (NAV.sub || NAV.pilha.length || !(k === 'inicio' || (admin() && k === 'agentes'))) { NAV.voltando = true; try { voltarAtras(); } finally { NAV.voltando = false; } return; }
  if (history.state && history.state.h102) history.back();   // já no início: deixa o telemóvel sair da app
});
function voltarAtras() {
  if (NAV.sub) { const f = NAV.sub; NAV.sub = null; f(); botaoVoltar(); return; }
  const ant = NAV.pilha.pop();
  NAV.voltando = true; irPara(ant || 'inicio'); NAV.voltando = false;
}
// páginas iguais em todas as contas, e as que não precisam de condição nas contas de administração
const VISTAS_COMUNS = {sobre: (v) => vistaSobre(v), cafe: (v) => vistaCafe(v), aplicacoes: (v) => vistaAplicacoes(v), perfil: (v) => vistaPerfil(v), material: (v) => vistaMaterial(v), km: (v) => vistaKm(v)};
const VISTAS_ADMIN = {agentes: (v) => vistaAgentes(v), dia: (v) => vistaDia(v), grelha: (v) => vistaGrelha(v), calendario: (v) => vistaCalendario(v), entradas: (v) => vistaEntradas(v), servico: (v) => vistaServico(v), atrasos: (v) => vistaAtrasos(v), comboio: (v) => vistaAtrasos(v)};
function desenhar() {
  widgetDepois();
  const v = $('vista'); v.replaceChildren(); v.classList.remove('casa'); v.dataset.v = vistaAtual(); $('b-km').setAttribute('aria-pressed', String(v.dataset.v === 'km'));
  { const k = v.dataset.v; if (NAV.ult && NAV.ult !== k && !NAV.voltando) { NAV.pilha.push(NAV.ult); if (NAV.pilha.length > 20) NAV.pilha.shift(); navMarcar(); } if (k === 'inicio') NAV.pilha.length = 0; NAV.ult = k; NAV.sub = null; botaoVoltar(); }
  const hojeRows = S.dados.filter((r) => r.data === S.dia);
  const ao = hojeRows.filter((r) => trab(r.tipo)).length;
  $('frase').hidden = !admin();
  if (!admin()) {
    const ds = dias();
    $('frase').textContent = ds.length ? 'O teu painel: ' + ds.length + ' dias de mapas H102, de ' + fmtDia(ds[0]) + ' a ' + fmtDia(ds[ds.length - 1]) + '.' : 'Ainda não há mapas carregados para ti.';
  } else
  $('frase').textContent = S.dia ? fmtDia(S.dia) + ': ' + ao + ' agentes ao serviço e ' + (hojeRows.length - ao) + ' de descanso, ausentes ou de feriado, segundo o mapa H102.' : 'Ainda não há mapas carregados.';
  const vAtual = v.dataset.v;
  if (VISTAS_COMUNS[vAtual]) { VISTAS_COMUNS[vAtual](v); return; }
  if (vAtual === 'escalas_ae') { if (AE.pode) { vistaEscalasAE(v); return; } if (admin()) S.vista = 'agentes'; else S.vistaAg = 'inicio'; desenhar(); return; }
  if (veHistorico() && vAtual === 'historico') { vistaHistorico(v); return; }
  if (geralAg() && vAtual === 'categorias') { vistaCategorias(v); return; }
  if (!S.dados.length && !geralAg() && !['categorias', 'atrasos', 'comboio', 'historico'].includes(vAtual)) {
    v.append(el('div', {className: 'card'}, el('h2', {textContent: nomeCat(minhaCat()), style: 'margin-top:0'}),
      el('p', {textContent: 'Ainda não há mapas H102 carregados para esta categoria. Quando os mapas deste depósito forem carregados, a escala, as horas e o ordenado aparecem aqui.'}),
      el('p', {className: 'nota', textContent: 'Os Atrasos e o Ferroviário já funcionam.'})));
    return;
  }
  if (S.vista === 'categorias' && admin()) { vistaCategorias(v); return; }
  if (VISTAS_ADMIN[S.vista]) VISTAS_ADMIN[S.vista](v);
  else if (S.vista === 'relatorio' && admin()) vistaRelatorio(v);
  else if (S.vista === 'historico' && S.perfil.admin) vistaHistorico(v);
  else if (PARAM[S.vista]) vistaParam(v, S.vista);
}
function irPara(id, manterDia) {
  if (!manterDia) S.iniSel = null;   // ao mudar de menu, "Os meus dias" volta a abrir no dia de hoje
  if (admin()) { S.vista = id === 'inicio' ? 'agentes' : id; montarMenu(); desenhar(); irTopo(); return; }
  S.vistaAg = id;
  marcarMenu(id); sincBarra(); desenhar(); irTopo();
}

// ================= MENUS DO AGENTE (só os dados da própria pessoa) =================
const MENUS_AG = [['inicio', 'Início'], ['servico', 'Serviço'], ['entradas', 'Repousos'], ['calendario', 'Calendário'], ['atrasos', 'Atrasos'], ['ordenado', 'Ordenado'], ['reservas', 'Reservas'], ['horas', 'Horas'], ['repousos', 'Os meus repousos'], ['pbs', 'PBS'], ['descansos', 'Descansos'], ['ausencias', 'Ausências e férias'], ['comboios', 'Comboios'], ['sobre', 'Sobre']];
