// Entrar, escolher password, Definições e sair.
// ---------- entrada ----------
// travão no telemóvel: depois de 5 falhas, espera 30 s, depois 60 s, 120 s... (o limite a sério é o do Supabase Auth)
const TENT = {
  ler() { try { const o = JSON.parse(sessionStorage.getItem('sgpc-tent') || 'null') || {}; return {n: num(o.n), ate: num(o.ate)}; } catch (e) { return {n: 0, ate: 0}; } },
  gravar(o) { try { sessionStorage.setItem('sgpc-tent', JSON.stringify(o)); } catch (e) { /* nada */ } },
  falhou() { const o = this.ler(); o.n += 1; if (o.n >= 5) o.ate = Date.now() + 30000 * Math.pow(2, Math.min(o.n - 5, 5)); this.gravar(o); },
  espera() { const o = this.ler(); return Math.max(0, Math.ceil((o.ate - Date.now()) / 1000)); },
  limpar() { try { sessionStorage.removeItem('sgpc-tent'); } catch (e) { /* nada */ } }
};
$('ecra-login').addEventListener('submit', async (ev) => {
  ev.preventDefault(); $('l-erro').textContent = '';
  const u = $('l-user').value.trim().toLowerCase().replace(/\s+/g, '');
  try { if ($('l-lembrar').checked) sessionStorage.removeItem('sgpc-temp'); else sessionStorage.setItem('sgpc-temp', '1'); } catch (e) { /* nada */ }
  const bloq = TENT.espera();
  if (bloq > 0) { $('l-erro').textContent = 'Demasiadas tentativas. Espera ' + bloq + ' s.'; return; }
  if (u === 'demo' && $('l-pass').value === 'demo' && !window.DEMO) { let ja = false; try { ja = localStorage.getItem('modo-demo') === '1'; } catch (e) { /* nada */ } if (ja) { try { localStorage.removeItem('modo-demo'); } catch (e) { /* nada */ } $('l-erro').textContent = 'Falta o ficheiro demo-dados.js no site.'; return; } try { localStorage.setItem('modo-demo', '1'); } catch (e) { /* nada */ } location.reload(); return; }
  if (!/^[a-z0-9._-]{2,60}$/.test(u)) { $('l-erro').textContent = 'O utilizador só tem letras, números, pontos e traços (ex.: nomeapelidocp).'; return; }
  const { error } = await sb.auth.signInWithPassword({email: u + '@' + DOMINIO, password: $('l-pass').value});
  if (error) {
    const st = error.status || 0;
    if (st === 429) { $('l-erro').textContent = 'Demasiadas tentativas. Tenta daqui a uns minutos.'; return; }
    TENT.falhou(); const w = TENT.espera();
    $('l-erro').textContent = 'Utilizador ou password errados.' + (w > 0 ? ' Espera ' + w + ' s antes de tentar outra vez.' : ''); return;
  }
  TENT.limpar();
  // Para o iPhone (Porta-chaves) oferecer guardar a password: simula uma mudança de página depois de entrar
  try { history.pushState({entrou: 1}, '', location.pathname + '#inicio'); } catch (e) { /* nada */ }
  setTimeout(() => { $('l-pass').value = ''; }, 300); arrancar();
});
$('ecra-pass').addEventListener('submit', async (ev) => {
  ev.preventDefault(); $('p-erro').textContent = '';
  const a = $('p-1').value, b = $('p-2').value;
  if (a.length < 8) { $('p-erro').textContent = 'Tem de ter pelo menos 8 caracteres.'; return; }
  if (new TextEncoder().encode(a).length > 72) { $('p-erro').textContent = 'A password é demasiado comprida (máximo 72 caracteres).'; return; }
  if (a !== b) { $('p-erro').textContent = 'As duas passwords não são iguais.'; return; }
  if (S.perfil && a === S.perfil.matricula) { $('p-erro').textContent = 'Não pode ser o número de colaborador.'; return; }
  if (!$('p-termos').checked) { $('p-erro').textContent = 'Para continuar, marca a caixa a aceitar os Termos de Utilização.'; $('p-termos').focus(); return; }
  const tel = $('p-tel').value.replace(/[^0-9+]/g, '');
  if (tel && !/^(\+351)?9\d{8}$|^\+?\d{9,15}$/.test(tel)) { $('p-erro').textContent = 'O número de telemóvel tem de ter 9 algarismos (ou deixa em branco).'; return; }
  const rt = await sb.rpc('guardar_telefone', {p_tel: tel});
  if (rt.error) { $('p-erro').textContent = 'Não foi possível guardar o telemóvel (' + (rt.error.message || rt.error.code) + ').'; return; }
  if (S.perfil) S.perfil.telefone = tel || null;
  const { error } = await sb.auth.updateUser({password: a});
  if (error) { $('p-erro').textContent = 'Não foi possível mudar: ' + error.message; return; }
  await sb.rpc('password_mudada');
  $('p-1').value = $('p-2').value = ''; arrancar();
});
const fecharDefs = () => { $('defs-menu').hidden = true; $('b-defs').setAttribute('aria-expanded', 'false'); $('menu').classList.remove('aberto'); $('b-menu').setAttribute('aria-expanded', 'false'); };
$('b-menu').addEventListener('click', (e) => { e.stopPropagation(); const ab = !$('menu').classList.contains('aberto'); fecharDefs(); $('menu').classList.toggle('aberto', ab); $('b-menu').setAttribute('aria-expanded', String(ab)); });
$('menu').addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(fecharDefs, 0); });
$('b-tel').addEventListener('click', async () => { const m = $('d-tel-msg'); m.textContent = 'A guardar…'; const r = await sb.rpc('guardar_telefone', {p_tel: $('d-tel').value}); if (r.error) { m.textContent = 'Não foi possível guardar (' + (r.error.message || r.error.code) + ').'; return; } S.perfil.telefone = $('d-tel').value.replace(/[^0-9+]/g, '') || null; m.textContent = 'Guardado.'; });
$('b-casa').addEventListener('click', (e) => { e.stopPropagation(); fecharDefs(); if (!S.perfil) return; if (!admin()) S.vista = 'agentes'; irPara('inicio'); });
$('b-defs').addEventListener('click', (e) => { e.stopPropagation(); const m = $('defs-menu'); const ab = m.hidden; fecharDefs(); m.hidden = !ab; if (!m.hidden) { $('d-tel').value = (S.perfil && S.perfil.telefone) || ''; $('d-tel-msg').textContent = ''; } $('b-defs').setAttribute('aria-expanded', String(!m.hidden)); });
document.addEventListener('click', (e) => { if (!e.target.closest('.defs') && !e.target.closest('.menu-w')) fecharDefs(); });
// modo dia / modo noite (não fica guardado: a app abre sempre em modo dia)
(() => { const t = $('d-tema'); if (!t) return; t.checked = document.documentElement.classList.contains('claro');
  t.addEventListener('change', () => { document.documentElement.classList.toggle('claro', t.checked); }); })();
$('b-pass').addEventListener('click', () => { fecharDefs(); $('p-tel').value = (S.perfil && S.perfil.telefone) || ''; $('p-cancelar').hidden = false; $('p-termos').checked = false; $('p-motivo').textContent = 'Escolhe uma nova password.'; $('p-user').value = $('l-user').value || ''; ecra('ecra-pass'); });
$('p-cancelar').addEventListener('click', () => ecra('ecra-app'));
$('b-sair').addEventListener('click', async () => { fecharDefs(); await notifTirar(); await pararAcesso(); HIST.pode = false; if (S.canal) { await sb.removeChannel(S.canal); S.canal = null; } $('b-online').hidden = true; $('lista-online').hidden = true; await sb.auth.signOut(); S.perfil = null; S.dados = []; if (typeof AE !== 'undefined') { AE.pode = false; AE.rel = null; AE.info = undefined; if (S.vistaAg === 'escalas_ae') S.vistaAg = 'inicio'; if (S.vista === 'escalas_ae') S.vista = 'agentes'; } widgetNativo('limpar'); await OFF.apagar(); ecra('ecra-login'); });
