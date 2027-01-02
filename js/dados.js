// Ler os dados do servidor ao abrir a app.
// só carrega ~13 meses para trás e ~13 para a frente (o calendário vai buscar o resto ao servidor quando é preciso)
const JANELA = (() => { const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); return {de: d(-400), ate: d(400)}; })();
// enquanto a app carrega: um comboio a andar no centro do ecrã
function mostrarCarga(on) {
  let c = $('carga');
  if (!on) { if (c) { c.classList.add('sai'); setTimeout(() => c.remove(), 300); } return; }
  if (c) return;
  c = el('div', {id: 'carga', className: 'carga', role: 'status'});
  c.setAttribute('aria-label', 'A carregar');
  // vídeo do Gustavo (comboio a passar, virado para andar para a direita), em loop e sem som
  c.innerHTML = '<video class="carga-vid" src="imagens/carga.mp4" autoplay muted loop playsinline preload="auto" aria-hidden="true"></video><p class="carga-t">A preparar a tua escala…</p>';
  document.body.append(c);
}
async function lerTudo(tabela, rotulo) {
  const passo = 1000;
  // quem só vê as suas próprias linhas pede só as suas: o mesmo resultado, muito mais rápido (antes dava "statement timeout")
  const base = (sel, op) => { let q = sb.from(tabela).select(sel, op).eq('categoria', minhaCat()); if (S.soEu && S.perfil) q = q.eq('matricula', S.perfil.matricula); return q.gte('data', JANELA.de).lte('data', JANELA.ate); };
  const { count, error: e0 } = await base('data', {count: 'exact', head: true});
  if (e0) {   // a contagem falhou (por ex. servidor ocupado): lê página a página até acabar
    const tudo = [];
    for (let i = 0; ; i++) {
      let r = null;
      for (let t = 0; t < 4; t++) { r = await base('*').order('data').order('matricula').range(i * passo, i * passo + passo - 1); if (!r.error) break; await new Promise((ok) => setTimeout(ok, 1500 * (t + 1))); }
      if (r.error) throw new Error(r.error.message || r.error.code || 'servidor ocupado');
      tudo.push(...r.data); $('frase').textContent = 'A carregar ' + rotulo + '… ' + tudo.length.toLocaleString('pt-PT');
      if (r.data.length < passo) return tudo;
    }
  }
  const total = count || 0; const paginas = Math.ceil(total / passo); const partes = new Array(paginas); let feitas = 0;
  $('frase').textContent = 'A carregar ' + rotulo + '… 0 de ' + total.toLocaleString('pt-PT');
  let prox = 0;
  const trabalhador = async () => {
    while (prox < paginas) {
      const i = prox++;
      let tent = 0;
      for (;;) {
        const { data, error } = await base('*').order('data').order('matricula').range(i * passo, i * passo + passo - 1);
        if (!error) { partes[i] = data; break; }
        if (++tent >= 3) throw error;
        await new Promise((r) => setTimeout(r, 800 * tent));
      }
      feitas += 1;
      $('frase').textContent = 'A carregar ' + rotulo + '… ' + Math.min(total, feitas * passo).toLocaleString('pt-PT') + ' de ' + total.toLocaleString('pt-PT');
    }
  };
  await Promise.all(Array.from({length: Math.min(6, paginas)}, trabalhador));
  return partes.flat();
}

async function arrancar() {
  // sem rede, renovar a sessão pode demorar ~30 s ou falhar: ao fim de 6 s abre com a sessão guardada e a cópia dos dados
  const rs = await Promise.race([sb.auth.getSession().catch((e) => ({data: {session: null}, error: e})), new Promise((ok) => setTimeout(() => ok(null), 6000))]);
  let session = rs && rs.data && rs.data.session;
  if (!session && (!rs || (rs.error && /retryable|fetch|network|load failed/i.test((rs.error.name || '') + ' ' + (rs.error.message || ''))))) {
    session = await OFF.sessaoGuardada();
    if (session) OFF.entrarSemRede();
  }
  if (!session) { await OFF.apagar(); ecra('ecra-login'); return; }
  if (!OFF.st.semAuth) await OFF.dono(session.user.id);
  const { data: perfil, error } = await sb.from('perfis').select('*').eq('id', session.user.id).single();
  if (error && !perfil && (!error.code || /fetch|network|load failed/i.test(error.message || ''))) {   // falha de rede: não apaga a sessão, tenta outra vez
    ecra('ecra-login'); $('l-erro').textContent = 'Sem ligação ao servidor. A tentar outra vez…'; setTimeout(arrancar, 4000); return;
  }
  if (!perfil) { await sb.auth.signOut(); ecra('ecra-login'); $('l-erro').textContent = 'Esta conta não tem perfil de agente.'; return; }
  $('l-erro').textContent = '';
  S.perfil = perfil;
  if (perfil.inspetor) { perfil.matInsp = perfil.matricula; perfil.nomeInsp = perfil.nome; }
  if (perfil.mudar_password) { $('p-tel').value = perfil.telefone || ''; $('p-cancelar').hidden = true; $('p-termos').checked = false; $('p-motivo').textContent = 'Por segurança, escolhe uma password tua. Não pode ser o número de colaborador.'; $('p-user').value = $('l-user').value || ''; ecra('ecra-pass'); return; }
  ecra('ecra-app');
  licCarregar();
  setTimeout(async () => { await pedirNotificacoes(); if (!comoFunciona(true)) licDepoisVideo(); }, 800);   // primeira entrada: autorização das notificações, depois o vídeo e a licença
  $('b-carregar').hidden = !perfil.admin;
  $('b-escala').hidden = !podeCarregarEscala(perfil);
  $('b-material').hidden = !(perfil.admin || perfil.supervisor) || !veMaterial();
  ligarPresenca(perfil);
  ligarAcesso();
  if (geralAg()) {   // depósito que o admin geral estava a ver da última vez (guardado no servidor)
    perfil.casa = perfil.categoria;
    if (perfil.ver_cat && CATS[perfil.ver_cat] && CATS[perfil.ver_cat][1] && perfil.ver_cat.slice(0, 3) !== 'mwm') perfil.categoria = perfil.ver_cat;
  }
  document.querySelector('.bar').hidden = !admin();
  await carregarDados();
  greveAviso();
  setTimeout(() => pedirAutorizacoes(0), 1500);
  setTimeout(() => { avisoAniversario(0); setTimeout(() => pedirAniversario(0), 1500); }, 2500);
}
async function carregarDados() {
  const perfil = S.perfil;
  $('quem').textContent = (perfil.nomeInsp || perfil.nome) + ' · ' + (perfil.matInsp || perfil.matricula) + ' · ' + nomeCat(minhaCat()) + (perfil.admin ? ' · admin' : perfil.inspetor ? ' · inspetor' : perfil.supervisor ? ' · supervisor' : '');
  { const cp = caminhoCat(minhaCat()); const sc = $('sub-cat'); if (sc && cp.length) sc.textContent = 'CP · ' + (cp[0] === 'Revisores' ? 'REVISÃO' : 'TRACÇÃO') + ({Porto: ' DO ', Barreiro: ' DO ', Entroncamento: ' DO ', 'Régua': ' DA '}[cp[1]] || ' DE ') + cp.slice(1).join(' · ').toUpperCase() + ' · SGPC'; }
  mostrarCarga(true);
  try {
    // serviços e horas pedidos ao mesmo tempo (antes era um depois do outro)
    try { const np = await sb.rpc('n_posicoes', {p_cat: minhaCat()}); if (!np.error && +np.data > 0) S.nPos = +np.data; } catch (e) { /* fica 104 */ }
    try { const vh = await sb.rpc('ve_horas'); S.soEu = !vh.error && vh.data === false; } catch (e) { S.soEu = false; }
    if (geralAg()) S.soEu = true;   // admin geral com menus de agente: só precisa das suas linhas (o resto do depósito vem pelas funções do servidor)
    const [serv, horas] = await Promise.all([lerTudo('servicos', 'serviços'), lerTudo('servicos_horas', 'horas').catch(() => []), lerEscalasCoimbra()]);
    {
      const h = new Map(horas.map((x) => [x.data + '|' + x.matricula, x]));
      serv.forEach((r) => Object.assign(r, h.get(r.data + '|' + r.matricula) || {}));
    }
    serv.forEach((r) => { r.nome = r.nome || r.matricula; r.tipo = r.tipo || ''; });
    S.dados = serv;
    S.troca = new Map();
    await lerTrocas();
    await inspLerTurnos();   // inspetor: os serviços que escolheu na escala dele
  } catch (e) {
    mostrarCarga(false); const t = 'Não foi possível carregar os dados: ' + (e.message || e.code || e.details || 'servidor ocupado') + '. Tenta recarregar a página.'; $('frase').textContent = t;
    if (geralAg()) { S.dados = []; montarMenu(); desenhar(); alertaDep(t); }
    return;
  }
  const ds = dias(); const hoje = new Date().toISOString().slice(0, 10);
  S.dia = ds.includes(hoje) ? hoje : ds[ds.length - 1];
  $('dia').replaceChildren(...ds.map((d) => new Option(fmtDia(d), d))); $('dia').value = S.dia || '';
  try { montarMenu(); desenhar(); } catch (e) { mostrarCarga(false); window.repararSite(e && e.message); throw e; }   // ecrã que não se consegue mostrar: quase sempre é um ficheiro que veio estragado
  mostrarCarga(false);
  aeVerAcesso();
  histVerAcesso();
  widgetDepois(true); widgetAbrirPedido();
  setTimeout(() => OFF.aquecer(), 5000);   // cópia para usar sem ligação
}
$('dia').addEventListener('change', () => { S.dia = $('dia').value; desenhar(); });
$('busca').addEventListener('input', () => desenhar());
async function lerTrocas() {
  S.troca = new Map(); S.notas = new Map(); S.srv = new Map();
  try { const {data: nt, error: en} = await sb.from('notas_dia').select('data,texto,servico,servico_de,servico_rot'); if (!en && nt) nt.forEach((x) => { if (x.texto) S.notas.set(x.data, x.texto); if (x.servico) S.srv.set(x.data, {texto: x.servico, de: x.servico_de || '', rot: x.servico_rot || ''}); }); } catch (e) { /* sem notas */ }
  try { const {data: tp, error: et} = await sb.from('escala_alteracoes').select('data,posicao,com_nome,situacao'); if (!et && tp) tp.forEach((x) => S.troca.set(x.data, {pos: x.posicao == null ? null : +x.posicao, com: x.com_nome || null, sit: x.situacao || null})); } catch (e) { /* tabela ainda não criada */ }
  if (!escCoimbra()) { const lim = haUmAno(); await Promise.all([...S.troca.entries()].filter(([d, t]) => t.pos != null && d >= lim).map(([d, t]) => servicoDaPos(t.pos, d))); }
}
