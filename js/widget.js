// Dados para o widget do ecrã inicial (apps Android e iPhone).
// ===== Widget do ecrã inicial (app SGPC, Android e iPhone) =====
// Na app, o site envia ao telemóvel o serviço dos próximos dias de quem tem sessão iniciada;
// os widgets mostram-no mesmo com a app fechada. No browser normal não faz nada.
function widgetNativo(metodo, opcoes) {
  const C = window.Capacitor;
  if (!C || !(C.isNativePlatform ? C.isNativePlatform() : C.nativePromise)) return Promise.resolve(null);
  try {
    const pl = C.Plugins && C.Plugins.SgpcWidget;
    const r = pl && typeof pl[metodo] === 'function' ? pl[metodo](opcoes || {}) : C.nativePromise ? C.nativePromise('SgpcWidget', metodo, opcoes || {}) : null;
    return Promise.resolve(r).catch(() => null);   // app antiga sem widget: ignora
  } catch (e) { return Promise.resolve(null); }
}
// parte o serviço em linhas curtas (cabem no widget), sem cortar a meio de um comboio
function widgetPartir(txt) {
  const out = []; let l = '';
  for (const t of String(txt || '').split('-').map((x) => x.trim()).filter(Boolean)) {
    if (l && (l + ' - ' + t).length > 30) { out.push(l); l = t; } else l = l ? l + ' - ' + t : t;
  }
  if (l) out.push(l);
  return out;
}
function widgetDia(iso, y, usaEscala) {
  const base = {d: iso, t: 'vazio', titulo: '—', fer: H102.dtype(iso) === 'F'};
  if (!y) return base;
  // rotação de origem fixa (D/SUPRA/número) + último serviço; ex.: D-2 numa troca feita em dia de folga
  const orig = y.origem != null && y.origem !== '' ? String(y.origem) : (y.prevista != null ? String(y.prevista) : '');
  const rot = orig && y.efetiva != null && orig !== String(y.efetiva) ? orig + '-' + y.efetiva : '';
  if (y.estado) {
    if (/supra/i.test(y.estado)) return {...base, t: 'supra', titulo: 'SUPRA'};
    if (y.estado === 'Descanso') return {...base, t: 'folga', titulo: 'Folga'};
    if (y.estado === 'Ausência') return {...base, t: 'ausencia', titulo: 'Ausência'};
    if (SIT_TRAB.includes(y.estado)) return {...base, t: 'servico', titulo: y.estado, rot};
    return {...base, t: 'folga', titulo: y.estado};
  }
  const juntos = [y.horario, y.servico].join(' ');
  if (/SUPRA/i.test(juntos) && !/\d{1,2}:\d{2}/.test(String(y.horario || ''))) return {...base, t: 'supra', titulo: 'SUPRA'};
  let ent = '', sai = '', de = '', para = '', linhas = [], rep = '';
  if ((y.fonte === 'H102' && y.horario) || (y.efetiva && !usaEscala)) {
    const hs = String(y.horario || '').match(/\d{1,2}:\d{2}/g) || [];
    if (!hs.length) return {...base, t: 'servico', titulo: String(y.efetiva || '—'), rot};
    de = y.ap_local || ''; para = y.ret_local || ''; ent = hs[0]; sai = hs.length > 1 ? hs[hs.length - 1] : '';
    const txt = servicoLimpo(y.servico);
    linhas = txt ? H102.anotar(txt, y.ap_local || 'COB').split(/\s*;\s*/).filter(Boolean).flatMap(widgetPartir) : [];
    if (num(y.dormida_fora)) rep = String(y.ret_local || '').trim().toUpperCase();
  } else if (y.efetiva) {
    const ps = H102.service(String(y.efetiva), iso).filter((z) => z.servico);
    if (ps.some((z) => z.servico === 'Descanso')) return {...base, t: 'folga', titulo: 'Folga', rot};
    if (ps.some((z) => z.servico === 'SUPRA')) return {...base, t: 'supra', titulo: 'SUPRA', rot};
    const a = ps.find((z) => z.ap_hora); const f = H102.saida(y.efetiva, iso);
    const lp = ps.flatMap((z) => [z.ap_hora ? (z.ap_local || 'COB') + ' ' + z.ap_hora + ' entrada' : 'continua da véspera'].concat(widgetPartir(H102.anotar(z.servico, z.ap_local || 'COB')), z.ret_hora ? [(z.ret_local || '') + ' ' + z.ret_hora + ' saída'] : []));
    if (f && f.passou) lp.push((f.loc + ' ' + f.hora + ' saída').trim());
    if (!a) return {...base, t: 'servico', titulo: String(y.efetiva), rot, horas: f ? 'até ' + f.hora : '', sai: f ? (f.loc + ' ' + f.hora).trim() : '', linhas: lp};
    de = a.ap_local || 'COB'; ent = a.ap_hora; para = f ? f.loc : ''; sai = f ? f.hora : '';
    if (ps.some((z) => z.rep_f)) rep = String(para).toUpperCase();
    linhas = lp;
  } else return base;
  const mi = minHora(ent), mf = minHora(sai);
  const durMin = mi != null && mf != null ? (mf - mi + 1440) % 1440 : null;
  const passa = mi != null && mf != null && mf < mi;
  const fim = sai ? (passa ? somaDias(iso, 1) : iso) + 'T' + sai.padStart(5, '0') : '';
  const ln = usaEscala && !(y.fonte === 'H102' && y.horario) ? linhas : [(de ? de + ' ' : '') + ent + ' entrada'].concat(linhas, sai ? [(para ? para + ' ' : '') + sai + ' saída'] : []);
  return {...base, t: passa || (mi != null && mi >= 20 * 60) ? 'noite' : 'servico', titulo: String(y.efetiva || (String(y.codigo || '').match(/\d+/) || ['Serviço'])[0]), rot,
    horas: ent + (sai ? ' – ' + sai : ''), ent: (de + ' ' + ent).trim(), sai: (para + ' ' + sai).trim(), trajeto: de && para ? de + ' → ' + para : (de || para),
    dur: durMin ? Math.floor(durMin / 60) + 'h' + String(durMin % 60).padStart(2, '0') : '', fim, rep, linhas: ln};
}
var WIDGET_T = null, WIDGET_ULT = 0;
async function enviarWidget() {
  if (!S.perfil || !window.Capacitor) return;
  const hoje = hojeIso(), ini = somaDias(hoje, -1), fim = somaDias(hoje, 35);
  try {
    const r = await sb.rpc('escala_pessoa', {p_matricula: S.perfil.matricula, p_ini: ini, p_fim: fim});
    if (r.error) return;
    const m = new Map((r.data || []).map((y) => [String(y.data).slice(0, 10), y]));
    const usaEscala = minhaCat() === 'maq-coimbra';
    const dias = [];
    for (let d = ini; d <= fim; d = somaDias(d, 1)) dias.push(widgetDia(d, m.get(d), usaEscala));
    await widgetNativo('guardar', {dados: JSON.stringify({v: 1, nome: S.perfil.nome, atualizado: new Date().toISOString(), dias})});
    WIDGET_ULT = Date.now();
  } catch (e) { /* o widget fica com os dados anteriores */ }
}
// pede um envio daqui a uns segundos (junta vários pedidos seguidos); no máximo um por minuto, salvo se for já
function widgetDepois(ja) {
  if (!window.Capacitor || !S.perfil || insp()) return;
  clearTimeout(WIDGET_T);
  WIDGET_T = setTimeout(enviarWidget, ja ? 500 : Math.max(4000, 60000 - (Date.now() - WIDGET_ULT)));
}
// toque no widget: abre o Início com esse dia escolhido
window.sgpcAbrirDia = (d) => {
  if (!S.perfil || !/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return;
  S.iniSel = d === hojeIso() ? null : d;
  if (admin() && dias().includes(d)) { S.dia = d; $('dia').value = d; }
  irPara('inicio', true);
};
async function widgetAbrirPedido() {
  const r = await widgetNativo('diaPedido');
  if (r && r.data) window.sgpcAbrirDia(r.data);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.perfil) { widgetDepois(Date.now() - WIDGET_ULT > 30 * 60000); widgetAbrirPedido(); } });
