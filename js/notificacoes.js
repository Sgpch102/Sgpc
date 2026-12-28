// Notificações: pedido de autorização na primeira entrada, interruptor em ⚙︎ Definições e registo deste telemóvel no servidor.
// Browser e iPhone no ecrã principal: Web Push (o sw.js mostra o aviso). App Android: desde a 1.5 pede a autorização do
// telemóvel, mas ainda não recebe (falta o Firebase, ver LEIA-ME do sgpc-app).
const NOTIF_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const notifApp = () => { const C = window.Capacitor; return !!(C && (C.isNativePlatform ? C.isNativePlatform() : C.nativePromise)); };
const notifWeb = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
const NOTIF_K = 'notif-pedido', NOTIF_OFF = 'notif-desligadas', NOTIF_VISTO = 'notif-registo';   // neste telemóvel, seja quem for que entre

// 'sim', 'nao' (recusada), 'perguntar' ou null (aqui não dá: iPhone fora do ecrã principal, app antiga…)
async function notifEstado() {
  if (notifApp()) { const r = await Promise.race([widgetNativo('notificacoesEstado'), new Promise((ok) => setTimeout(ok, 3000))]); return (r && r.estado) || null; }
  if (!notifWeb()) return null;
  return {granted: 'sim', denied: 'nao'}[Notification.permission] || 'perguntar';
}
async function notifPedir() {
  if (notifApp()) { const r = await widgetNativo('notificacoesPedir'); return (r && r.estado) || null; }
  try { await Notification.requestPermission(); } catch (e) { /* fica como estava */ }
  return notifEstado();
}
const notifFuncao = async (acao) => { let r; try { r = await sb.functions.invoke('notificacoes', {body: {acao}}); } catch (e) { r = {error: e}; } return (r && !r.error && r.data) || {ok: false, erro: 'Sem ligação ao servidor. Tenta mais tarde.'}; };
const notifInscricao = async () => { const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; };

// regista este telemóvel para a pessoa com sessão aberta; devolve false se não conseguiu
async function notifRegistar() {
  if (notifApp() || window.DEMO) return true;
  try {
    let s = await notifInscricao();
    if (!s) {
      const k = await notifFuncao('chave'); if (!k.ok) return false;
      const reg = await navigator.serviceWorker.ready;
      const chave = Uint8Array.from(atob(k.chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      s = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: chave});
    }
    const j = s.toJSON(), sem = (x) => String(x || '').replace(/=+$/, '');
    const r = await sb.rpc('notificacoes_guardar', {p_endpoint: s.endpoint, p_p256dh: sem(j.keys.p256dh), p_auth: sem(j.keys.auth)});
    if (r.error) return false;
    licLS(NOTIF_VISTO, S.perfil.matricula + '|' + hojeIso()); return true;
  } catch (e) { return false; }
}
// tira este telemóvel do servidor (desligar em Definições, sair da conta): quem entrar a seguir não recebe avisos da pessoa anterior
async function notifTirar() {
  if (notifApp() || !notifWeb() || window.DEMO) return;
  try {
    localStorage.removeItem(NOTIF_VISTO);
    const s = await notifInscricao(); if (!s) return;
    await Promise.race([Promise.allSettled([sb.rpc('notificacoes_apagar', {p_endpoint: s.endpoint}), s.unsubscribe()]), new Promise((ok) => setTimeout(ok, 3000))]);
  } catch (e) { /* sem ligação: o servidor apaga-o quando o aviso já não for entregue */ }
}

// Primeira entrada: explica para que serve e só depois mostra o pedido do telemóvel. Só pergunta uma vez; muda-se em ⚙︎ Definições.
async function pedirNotificacoes() {
  if (!S.perfil) return;
  const est = await notifEstado(), eu = S.perfil && S.perfil.matricula;
  if (est === 'sim' && licLS(NOTIF_OFF) !== '1' && (notifApp() || licLS(NOTIF_K) === '1')) { if (licLS(NOTIF_VISTO) !== eu + '|' + hojeIso()) notifRegistar(); return; }   // já aceitou: confirma o registo uma vez por dia
  if (est === null || est === 'nao' || licLS(NOTIF_K) === '1' || !S.perfil) return;
  await new Promise((fim) => {
    const ov = el('div', {className: 'aniv-ov notif-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Notificações');
    const nao = el('button', {type: 'button', className: 'btn', textContent: 'Agora não'}), sim = el('button', {type: 'button', className: 'btn pri', textContent: 'Ativar'});
    const fechar = () => { ov.remove(); if (!document.querySelector('.lic-ov,.grv-ov')) document.body.classList.remove('cf-preso'); fim(); };
    nao.addEventListener('click', () => { licLS(NOTIF_K, '1'); licLS(NOTIF_OFF, '1'); fechar(); });
    sim.addEventListener('click', async () => {
      nao.disabled = sim.disabled = true;
      const r = await notifPedir(); licLS(NOTIF_K, '1');
      if (r === 'sim') { licLS(NOTIF_OFF, '0'); notifRegistar(); }
      fechar();
    });
    ov.append(el('div', {className: 'aniv-cx'}, el('div', {className: 'aniv-bolo', textContent: '🔔'}), el('h2', {textContent: 'Queres receber notificações?'}),
      el('p', {textContent: 'Autoriza os avisos do SGPC neste telemóvel. A seguir aparece o pedido do telemóvel: carrega em Permitir.'}),
      el('p', {className: 'nota', textContent: 'Podes mudar sempre em ⚙︎ Definições.'}), el('div', {className: 'lic-bts'}, nao, sim)));
    document.body.appendChild(ov); document.body.classList.add('cf-preso'); sim.focus();
  });
}

// ---------- interruptor em ⚙︎ Definições ----------
async function notifDefs() {
  const t = $('d-notif'), m = $('d-notif-msg'), b = $('b-notif-teste');
  const est = await notifEstado(), on = est === 'sim' && licLS(NOTIF_OFF) !== '1' && (notifApp() || window.DEMO || !!(await notifInscricao().catch(() => null)));
  t.checked = on; t.disabled = est === null; b.hidden = !on || notifApp() || !!window.DEMO;
  m.textContent = est === null ? (notifApp() ? 'Atualiza a app para a versão 1.5 para poderes ativar.' : NOTIF_IOS ? 'No iPhone, põe primeiro o SGPC no ecrã principal (Partilhar › Adicionar ao ecrã principal) e abre-o por lá.' : 'Este browser não recebe notificações.')
    : on && notifApp() ? 'Autorizadas. Os avisos dentro da app Android chegam numa próxima versão.' : '';
}
(() => {
  const t = $('d-notif'), m = $('d-notif-msg'), b = $('b-notif-teste');
  $('b-defs').addEventListener('click', notifDefs);
  t.addEventListener('change', async () => {
    const quer = t.checked; t.disabled = true; m.textContent = 'A guardar…'; licLS(NOTIF_K, '1');
    let txt = '';
    if (!quer) { licLS(NOTIF_OFF, '1'); await notifTirar(); txt = 'Notificações desligadas neste telemóvel.'; }
    else {
      const r = await notifPedir();
      if (r !== 'sim') { txt = 'O telemóvel está a bloquear as notificações do SGPC. Autoriza-as nas definições ' + (notifApp() ? 'da app' : NOTIF_IOS ? 'do iPhone, em Notificações › SGPC' : 'do site, no símbolo ao lado do endereço') + ' e tenta outra vez.'; if (notifApp()) widgetNativo('abrirDefinicoes'); }
      else { licLS(NOTIF_OFF, '0'); txt = await notifRegistar() ? 'Notificações ligadas neste telemóvel.' : 'Não foi possível ligar. Tenta outra vez quando tiveres internet.'; }
    }
    await notifDefs(); if (!(t.checked && notifApp())) m.textContent = txt;
  });
  b.addEventListener('click', async () => { b.disabled = true; m.textContent = 'A enviar…'; const r = await notifFuncao('teste'); m.textContent = r.ok ? 'Enviada. Deve aparecer dentro de segundos.' : r.erro; b.disabled = false; });
})();
