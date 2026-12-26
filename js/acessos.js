// Quem está online e Histórico de acessos.
// ---------- quem está online (Supabase Realtime Presence) ----------
function ligarPresenca(perfil) {
  if (S.canal) return;
  S.canal = sb.channel('sgpc-online-' + ((perfil && perfil.categoria) || 'maq-coimbra'), {config: {presence: {key: perfil.id}}});
  const atualizar = () => {
    if (!perfil.admin) return;
    const estado = S.canal.presenceState();
    const nomes = Array.from(new Set(Object.values(estado).map((l) => (l[0] && limpo(l[0].nome, 40).trim()) || '?'))).sort((a, b) => a.localeCompare(b, 'pt'));
    const b = $('b-online'); b.hidden = false; b.textContent = '● ' + nomes.length + ' online';
    $('lista-online').replaceChildren(el('b', {textContent: 'Ligados agora:', style: 'font-size:.78rem;margin-right:4px'}), ...nomes.map((n) => el('span', {textContent: n})));
  };
  S.canal.on('presence', {event: 'sync'}, atualizar)
    .subscribe(async (estado) => { if (estado === 'SUBSCRIBED') await S.canal.track({nome: perfil.nome.split(' ')[0] + ' ' + perfil.nome.split(' ').slice(-1)[0], desde: new Date().toISOString()}); });
}
$('b-online').addEventListener('click', () => { $('lista-online').hidden = !$('lista-online').hidden; });

// ---------- histórico de acessos (visitas e tempo no site) ----------
const ACESSO = {id: null, t: null, escondido: 0, ouvir: false};
async function abrirAcesso() { const { data, error } = await sb.rpc('registar_acesso'); ACESSO.id = error ? null : data; }
async function sinalAcesso() {
  if (!S.perfil || document.visibilityState !== 'visible') return;
  if (!ACESSO.id) return abrirAcesso();
  const { data, error } = await sb.rpc('manter_acesso', {p_id: ACESSO.id});
  if (!error && data === false) await abrirAcesso();
}
function ligarAcesso() {
  if (ACESSO.t) return;
  abrirAcesso();
  ACESSO.t = setInterval(sinalAcesso, 60000);
  if (ACESSO.ouvir) return; ACESSO.ouvir = true;
  document.addEventListener('visibilitychange', () => {
    if (!ACESSO.t) return;
    if (document.visibilityState === 'hidden') { ACESSO.escondido = Date.now(); if (ACESSO.id) sb.rpc('manter_acesso', {p_id: ACESSO.id}); }
    else { if (ACESSO.escondido && Date.now() - ACESSO.escondido > 3 * 60000) ACESSO.id = null; ACESSO.escondido = 0; sinalAcesso(); }
  });
}
// contas autorizadas no servidor (tabela acessos_leitores) também veem o Histórico de acessos, sem serem admin
const HIST = {pode: false, sempre: true, de: '', ate: ''};
async function histVerAcesso() {
  if (window.DEMO) return;
  try {
    const r = await sb.rpc('pode_ver_acessos');
    const pode = !r.error && r.data === true;
    if (pode !== HIST.pode) { HIST.pode = pode; montarMenu(); if (!admin() && S.vistaAg === 'historico') desenhar(); }
  } catch (e) { /* sem acesso */ }
}
const veHistorico = () => geralAg() || HIST.pode;
async function pararAcesso() {
  if (ACESSO.t) clearInterval(ACESSO.t); ACESSO.t = null;
  if (ACESSO.id) { try { await sb.rpc('manter_acesso', {p_id: ACESSO.id}); } catch (e) { /* sem rede */ } }
  ACESSO.id = null;
}
const duracao = (s) => { s = Math.max(0, Math.round(num(s))); if (s < 60) return s ? '< 1 min' : '0 min'; const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
const quando = (iso) => iso ? new Date(iso).toLocaleString('pt-PT', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '';

// filtro do Histórico de acessos: "Desde sempre" (por omissão) ou um período escolhido (de um dia a outro)
function histFiltro() {
  if (!HIST.de) HIST.de = hojeIso();
  if (!HIST.ate) HIST.ate = hojeIso();
  const chk = el('input', {type: 'checkbox', checked: HIST.sempre}); chk.style.cssText = 'width:20px;height:20px;margin:0;accent-color:#22c55e';
  const de = el('input', {type: 'date', value: HIST.de, max: hojeIso()}); de.setAttribute('aria-label', 'Desde o dia');
  const ate = el('input', {type: 'date', value: HIST.ate, max: hojeIso()}); ate.setAttribute('aria-label', 'Até ao dia');
  const datas = el('div', {style: 'display:flex;flex-wrap:wrap;align-items:center;gap:8px'}, el('span', {style: 'display:flex;align-items:center;gap:8px'}, el('span', {textContent: 'De'}), de), el('span', {style: 'display:flex;align-items:center;gap:8px'}, el('span', {textContent: 'até'}), ate));
  datas.hidden = HIST.sempre;
  chk.addEventListener('change', () => { HIST.sempre = chk.checked; desenhar(); });
  const mudar = () => {
    if (!de.value || !ate.value) return;
    if (de.value > ate.value) { if (document.activeElement === ate) de.value = ate.value; else ate.value = de.value; }
    HIST.de = de.value; HIST.ate = ate.value; desenhar();
  };
  de.addEventListener('change', mudar); ate.addEventListener('change', mudar);
  return el('div', {style: 'display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;margin:6px 0 12px'},
    el('label', {style: 'display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600'}, chk, el('span', {textContent: 'Desde sempre'})), datas);
}
// todas as visitas de um período (página a página, até 20 000)
async function histVisitasPeriodo(de, ate) {
  const d0 = new Date(de + 'T00:00:00'); const d1 = new Date(ate + 'T00:00:00'); d1.setDate(d1.getDate() + 1);
  const tudo = [];
  for (let i = 0; i < 20; i++) {
    const r = await sb.from('acessos').select('id,matricula,nome,inicio,ultimo').gte('inicio', d0.toISOString()).lt('inicio', d1.toISOString()).order('inicio', {ascending: false}).range(i * 1000, i * 1000 + 999);
    if (r.error) return r;
    tudo.push(...(r.data || []));
    if (!r.data || r.data.length < 1000) break;
  }
  return {data: tudo, error: null};
}
async function vistaHistorico(v) {
  const caixa = el('section', {className: 'card'}, el('h2', {textContent: 'Histórico de acessos'}), histFiltro(), el('p', {className: 'lead', textContent: 'A carregar…'}));
  v.append(caixa);
  const periodo = !HIST.sempre;
  const [res, vis] = await Promise.all([
    sb.rpc('resumo_acessos'),
    periodo ? histVisitasPeriodo(HIST.de, HIST.ate) : sb.from('acessos').select('id,matricula,nome,inicio,ultimo').order('inicio', {ascending: false}).limit(500)
  ]);
  if ((admin() ? S.vista : S.vistaAg) !== 'historico' || !caixa.isConnected) return;
  if (!res.error && !vis.error && (!res.data || !vis.data)) { caixa.lastChild.textContent = 'Sem dados de acessos.'; return; }
  if (res.error || vis.error) { caixa.lastChild.textContent = 'Não foi possível ler o histórico. Confirma que correste o acessos.sql no Supabase. (' + ((res.error || vis.error).message || '') + ')'; return; }
  const q = $('busca').value.trim().toLowerCase();
  const ok = (r) => !q || String(r.nome || '').toLowerCase().includes(q) || String(r.matricula || '').includes(q);
  const seg = (x) => (new Date(x.ultimo) - new Date(x.inicio)) / 1000;
  let base = res.data;
  if (periodo) {   // totais por agente só com as visitas do período escolhido
    const ag = new Map();
    vis.data.forEach((x) => {
      const a = ag.get(x.matricula) || {visitas: 0, segundos: 0, primeiro: x.inicio, ultimo: x.ultimo};
      a.visitas++; a.segundos += seg(x);
      if (x.inicio < a.primeiro) a.primeiro = x.inicio;
      if (x.ultimo > a.ultimo) a.ultimo = x.ultimo;
      ag.set(x.matricula, a);
    });
    base = res.data.map((p) => ({matricula: p.matricula, nome: p.nome, visitas: 0, segundos: 0, primeiro: null, ultimo: null, ...(ag.get(p.matricula) || {})}));
  }
  const pessoas = base.filter(ok).sort((a, b) => num(b.segundos) - num(a.segundos) || String(a.nome).localeCompare(String(b.nome), 'pt'));
  const visitas = vis.data.filter(ok).slice(0, 500);
  const hoje = new Date().toLocaleDateString('pt-PT');
  const deHoje = periodo ? vis.data : vis.data.filter((x) => new Date(x.inicio).toLocaleDateString('pt-PT') === hoje);
  const total = base.reduce((a, p) => a + num(p.segundos), 0);
  const ja = base.filter((p) => num(p.visitas) > 0).length;
  const fData = (d) => d.split('-').reverse().join('/');
  const nomeP = HIST.de === HIST.ate ? 'em ' + fData(HIST.de) : 'de ' + fData(HIST.de) + ' a ' + fData(HIST.ate);
  caixa.replaceChildren(
    el('h2', {textContent: 'Histórico de acessos'}),
    histFiltro(),
    el('p', {className: 'nota', textContent: (periodo ? 'A mostrar só as visitas ' + nomeP + '. ' : '') + 'Conta o tempo com o site aberto no ecrã, de minuto a minuto. Se a pessoa sair do site mais de 3 minutos, a visita seguinte conta à parte. Só tu vês esta página.'}),
    periodo ? el('div', {className: 'tiles'},
      tile('Visitas', vis.data.length, '#338ced'),
      tile('Pessoas', ja, '#00a888'),
      tile('Tempo', duracao(total), '#e76624'),
      tile('Média por visita', vis.data.length ? duracao(total / vis.data.length) : '—', '#d28e05'),
      tile('Entraram', ja + ' de ' + base.length, '#9887ef'))
    : el('div', {className: 'tiles'},
      tile('Visitas hoje', deHoje.length, '#338ced'),
      tile('Pessoas hoje', new Set(deHoje.map((x) => x.matricula)).size, '#00a888'),
      tile('Tempo hoje', duracao(deHoje.reduce((a, x) => a + seg(x), 0)), '#e76624'),
      tile('Já entraram', ja + ' de ' + res.data.length, '#9887ef'),
      tile('Tempo total', duracao(total), '#d28e05')),
    el('h2', {textContent: 'Por agente (mais tempo primeiro)', style: 'margin-top:16px'}),
    el('div', {className: 'scroll'}, tabela(['Agente', 'Matrícula', 'Visitas', 'Tempo total', 'Média por visita', 'Primeira vez', 'Última vez'],
      pessoas.map((p) => linha([p.nome, p.matricula, num(p.visitas), num(p.visitas) ? duracao(p.segundos) : '—', num(p.visitas) ? duracao(num(p.segundos) / num(p.visitas)) : '—', quando(p.primeiro), {t: num(p.visitas) ? quando(p.ultimo) : (periodo ? 'Não entrou' : 'Nunca entrou'), c: num(p.visitas) ? '' : 't-Descanso'}])))),
    el('h2', {textContent: periodo ? 'Visitas ' + nomeP : 'Últimas visitas', style: 'margin-top:16px'}),
    el('p', {className: 'nota', textContent: periodo ? (vis.data.length > 500 ? 'As 500 mais recentes de ' + vis.data.length.toLocaleString('pt-PT') + '.' : vis.data.length + ' visitas.') : 'As 500 visitas mais recentes.'}),
    el('div', {className: 'scroll'}, tabela(['Entrou', 'Saiu (último sinal)', 'Agente', 'Matrícula', 'Tempo no site'],
      visitas.map((x) => linha([quando(x.inicio), quando(x.ultimo), x.nome, x.matricula, duracao(seg(x))])))));
}
