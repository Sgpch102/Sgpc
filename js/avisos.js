// Aniversários, autorizações, vídeo Como funciona, licença e greves.
// pesquisa: quem faz um serviço ou um comboio num dia
// ===== Aniversários: quadro para dizer o dia dos anos (só aparece até a pessoa o enviar) e aviso de parabéns no dia =====
const ANIV_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const anivNome = (n) => { const p = String(n || '').trim().split(/\s+/).filter(Boolean); return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : (p[0] || ''); };
// Pop-up ao entrar a pedir o dia dos anos (até a pessoa o enviar; "Mais tarde" volta a perguntar no dia seguinte).
// Autorizações: pop-up na primeira entrada e interruptores em ⚙︎ Definições.
// Guardadas no perfil (servidor) e também no telemóvel, para funcionar enquanto o servidor não tiver as colunas.
function autLer() {
  const p = S.perfil || {}; let l = null; try { l = JSON.parse(localStorage.getItem('aut-' + (p.matricula || 'x')) || 'null'); } catch (e) { l = null; }
  const part = p.aut_partilhar != null ? p.aut_partilhar : l && l.part != null ? l.part : null;
  const ver = p.aut_ver_outros != null ? p.aut_ver_outros : l && l.ver != null ? l.ver : null;
  return {part, ver};
}
async function autGuardar(part, ver) {
  const p = S.perfil; if (!p) return {error: null};
  try { localStorage.setItem('aut-' + (p.matricula || 'x'), JSON.stringify({part, ver})); } catch (e) { /* sem espaço */ }
  let r; try { r = await sb.rpc('guardar_autorizacoes', {p_partilhar: part, p_ver_outros: ver}); } catch (e) { r = {error: e}; }
  if (!r || !r.error) { p.aut_partilhar = part; p.aut_ver_outros = ver; }
  autDefs();
  return r || {error: null};
}
function autDefs() {
  const a = autLer(), tp = $('d-aut-part'), tv = $('d-aut-ver'); if (!tp || !tv) return;
  tp.checked = !!a.part; tv.checked = !!a.ver;
  const t = $('d-tema'); if (t) t.checked = document.documentElement.classList.contains('claro');
}
(() => {
  const muda = async (ev) => { const v = ev.target.checked; $('d-aut-part').checked = v; $('d-aut-ver').checked = v;   // as duas andam juntas
    const m = $('d-aut-msg'); m.textContent = 'A guardar…'; const r = await autGuardar(v, v); m.textContent = r.error ? 'Guardado neste telemóvel.' : 'Guardado.'; setTimeout(() => { if (m.textContent !== 'A guardar…') m.textContent = ''; }, 2500); };
  ['d-aut-part', 'd-aut-ver'].forEach((id) => { const x = $(id); if (x) x.addEventListener('change', muda); });
  const b = $('b-defs'); if (b) b.addEventListener('click', autDefs);
})();
function pedirAutorizacoes(tent) {
  if (!S.perfil) return;
  const a0 = autLer(); if (a0.part != null && a0.ver != null) return;
  if (document.querySelector('.lic-ov,.grv-ov,.cf-ov,.aniv-ov') || document.body.classList.contains('cf-preso')) { if ((tent || 0) < 60) setTimeout(() => pedirAutorizacoes((tent || 0) + 1), 2000); return; }
  const esc = {part: a0.part, ver: a0.ver, tema: document.documentElement.classList.contains('claro') ? 'dia' : 'noite'};
  const guardar = el('button', {type: 'button', className: 'btn pri', textContent: 'Guardar'});
  const msg = el('p', {className: 'nota', role: 'status'});
  const pintas = [];   // autorização e ver os outros andam juntas: quem não deixa ver também não vê
  const par = (chave, ops) => {
    const bs = ops.map(([v, txt]) => { const b = el('button', {type: 'button', className: 'btn', textContent: txt}); b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { esc[chave] = v; if (chave !== 'tema') { esc.part = v; esc.ver = v; } pintas.forEach((f) => f()); if (chave === 'tema') document.documentElement.classList.toggle('claro', v === 'dia'); }); return [v, b]; });
    const pinta = () => { bs.forEach(([v, b]) => { const on = esc[chave] === v; b.classList.toggle('pri', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); guardar.disabled = esc.part == null || esc.ver == null; };
    pintas.push(pinta); pinta(); const d = el('div', {className: 'aut-op'}, ...bs.map((x) => x[1])); d.pinta = pinta; return d;
  };
  const ov = el('div', {className: 'aniv-ov aut-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Autorizações');
  const fechar = () => { ov.remove(); if (!document.querySelector('.lic-ov,.grv-ov')) document.body.classList.remove('cf-preso'); autDefs(); };
  const cx = el('div', {className: 'aniv-cx aut-cx'}, el('div', {className: 'aniv-bolo', textContent: '🔐'}), el('h2', {textContent: 'As tuas autorizações'}),
    el('p', {className: 'nota', textContent: 'Escolhe como queres usar a app. Podes mudar sempre em ⚙︎ Definições.'}),
    el('p', {className: 'aut-q', textContent: 'Dás autorização para os colegas verem as alterações ao teu serviço?'}), par('part', [[true, 'Dou autorização'], [false, 'Não']]),
    el('p', {className: 'aut-q', textContent: 'Queres o modo noite ou dia?'}), par('tema', [['noite', '🌙 Noite'], ['dia', '☀️ Dia']]),
    el('p', {className: 'aut-q', textContent: 'Queres ver as alterações dos outros? (só se também deixares ver as tuas)'}), par('ver', [[true, 'Sim'], [false, 'Não']]),
    msg, el('div', {className: 'lic-bts'}, guardar));
  guardar.addEventListener('click', async () => {
    guardar.disabled = true; msg.textContent = 'A guardar…';
    await autGuardar(esc.part, esc.ver);
    fechar();
  });
  ov.append(cx); document.body.appendChild(ov); document.body.classList.add('cf-preso');
}
function pedirAniversario(tent) {
  if (!S.perfil || S.perfil.aniv_dia != null || S.perfil.inspetor) return Promise.resolve();
  if (document.querySelector('.lic-ov,.grv-ov,.cf-ov,.aniv-ov') || document.body.classList.contains('cf-preso')) { if ((tent || 0) < 30) setTimeout(() => pedirAniversario((tent || 0) + 1), 2000); return Promise.resolve(); }
  const hoje = hojeIso(); const k = 'aniv-pedir-' + (S.perfil.matricula || 'x');
  if (licLS(k) === hoje) return Promise.resolve();
  const num = (ph, max, lbl) => { const i = el('input', {type: 'text', inputMode: 'numeric', maxLength: 2, placeholder: ph, autocomplete: 'off'}); i.setAttribute('aria-label', lbl); i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 2); }); return i; };
  const dia = num('Dia', 31, 'Dia do aniversário'), mes = num('Mês', 12, 'Mês do aniversário');
  dia.addEventListener('input', () => { if (dia.value.length === 2) mes.focus(); });
  const msg = el('p', {className: 'nota', role: 'status'});
  const env = el('button', {type: 'button', className: 'btn pri', textContent: 'Enviar'});
  const depois = el('button', {type: 'button', className: 'btn', textContent: 'Mais tarde'});
  const ov = el('div', {className: 'aniv-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'O teu aniversário');
  const fechar = () => { ov.remove(); if (!document.querySelector('.lic-ov,.grv-ov')) document.body.classList.remove('cf-preso'); };
  const cx = el('div', {className: 'aniv-cx'}, el('div', {className: 'aniv-bolo', textContent: '🎂'}), el('h2', {textContent: 'Coloca aqui o teu aniversário'}),
    el('p', {className: 'nota', textContent: 'No teu dia, os colegas recebem um aviso para te darem os parabéns. Só o dia e o mês.'}),
    el('div', {className: 'aniv-l'}, dia, el('span', {textContent: '/'}), mes), msg, el('div', {className: 'lic-bts'}, depois, env));
  depois.addEventListener('click', () => { licLS(k, hoje); fechar(); });
  const enviar = async () => {
    const d = +dia.value, m = +mes.value;
    if (!d || !m || m > 12) { msg.textContent = 'Escreve o dia e o mês (ex.: 25 / 4).'; return; }
    if (d > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) { msg.textContent = 'Esse dia não existe em ' + ANIV_MESES[m - 1] + '.'; return; }
    env.disabled = true; msg.textContent = 'A enviar…';
    let r; try { r = await sb.rpc('guardar_aniversario', {p_dia: d, p_mes: m}); } catch (e) { r = {error: e}; }
    if (r && r.error) { env.disabled = false; msg.textContent = 'Não foi possível enviar (' + (r.error.message || r.error.code || 'sem ligação') + ').'; return; }
    S.perfil.aniv_dia = d; S.perfil.aniv_mes = m;
    const ok = el('button', {type: 'button', className: 'btn pri', textContent: 'OK'}); ok.addEventListener('click', fechar);
    cx.replaceChildren(el('div', {className: 'aniv-bolo', textContent: '🎂'}), el('h2', {textContent: 'Obrigado!'}), el('p', {textContent: 'Ficou guardado: ' + d + ' de ' + ANIV_MESES[m - 1] + '.'}), ok); ok.focus();
  };
  env.addEventListener('click', enviar); mes.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
  ov.append(cx); document.body.appendChild(ov); document.body.classList.add('cf-preso'); dia.focus();
  return Promise.resolve();
}
// No dia em que alguém da mesma categoria faz anos: aviso pequeno ao abrir a app, uma vez por dia.
async function avisoAniversario(tent) {
  if (!S.perfil) return;
  if (document.querySelector('.lic-ov,.grv-ov,.cf-ov,.aniv-ov') || document.body.classList.contains('cf-preso')) { if ((tent || 0) < 30) setTimeout(() => avisoAniversario((tent || 0) + 1), 2000); return; }
  const hoje = hojeIso(); const k = 'aniv-' + (S.perfil.matricula || 'x');
  if (licLS(k) === hoje) return;
  let r; try { r = await sb.rpc('aniversarios_hoje'); } catch (e) { return; }
  const lst = (r && !r.error && r.data) || []; if (!lst.length || licLS(k) === hoje) return;
  if (document.querySelector('.aniv-ov,.lic-ov,.grv-ov,.cf-ov')) { if ((tent || 0) < 30) setTimeout(() => avisoAniversario((tent || 0) + 1), 2000); return; }
  licLS(k, hoje);
  const eu = lst.find((x) => x.eu), outros = lst.filter((x) => !x.eu).map((x) => anivNome(x.nome));
  const junta = (l) => l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0];
  const linhas = [];
  let titulo;
  if (eu) {
    titulo = 'Parabéns, ' + anivNome(eu.nome).split(' ')[0] + '! 🎉';
    linhas.push(el('p', {textContent: 'Hoje é o teu dia. Toda a equipa te deseja um feliz aniversário! 🎂'}));
    if (outros.length) linhas.push(el('p', {className: 'nota', textContent: 'Também faz' + (outros.length > 1 ? 'em' : '') + ' anos hoje: ' + junta(outros) + '.'}));
  } else {
    titulo = 'Parabéns, ' + junta(outros) + '!';
    linhas.push(el('p', {textContent: 'Hoje é dia de aniversário ' + (outros.length > 1 ? 'destes colegas' : 'deste colega') + '. Que tenha' + (outros.length > 1 ? 'm' : '') + ' um dia muito feliz! 🎉'}));
    linhas.push(el('p', {className: 'nota', textContent: 'Não te esqueças de dar os parabéns.'}));
  }
  const ov = el('div', {className: 'aniv-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Aniversário');
  const ok = el('button', {type: 'button', className: 'btn pri', textContent: 'OK'});
  const fechar = () => { ov.remove(); if (!document.querySelector('.lic-ov,.grv-ov')) document.body.classList.remove('cf-preso'); };
  ok.addEventListener('click', fechar); ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
  ov.append(el('div', {className: 'aniv-cx'}, el('div', {className: 'aniv-bolo', textContent: '🎂'}), el('h2', {textContent: titulo}), ...linhas, ok));
  document.body.appendChild(ov); document.body.classList.add('cf-preso'); ok.focus();
}

// um vídeo de explicação por cima do ecrã; a cruz fecha. visto: chamado quando acaba ou se fecha; fechou: depois de fechar
function abrirVideo({nome, versao, rotulo, titulo, visto, fechou}) {
  if (document.querySelector('.cf-ov')) return false;
  const marcar = () => { if (visto) visto(); };
  const v = el('video', {className: 'cf-v', src: 'imagens/' + nome + '.mp4?v=' + versao, poster: 'imagens/' + nome + '.jpg?v=' + versao, controls: true, playsInline: true, preload: 'auto'});
  v.setAttribute('playsinline', '');
  const som = el('button', {type: 'button', className: 'cf-som', textContent: '🔊 Tocar para ouvir', hidden: true});
  const x = el('button', {type: 'button', className: 'cf-x', textContent: '✕'}); x.setAttribute('aria-label', 'Fechar o vídeo');
  const ov = el('div', {className: 'cf-ov'}, el('div', {className: 'cf-cx'}, el('div', {className: 'cf-t', textContent: titulo}), v, som), x);
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', rotulo);
  const fechar = () => { marcar(); try { v.pause(); } catch (e) { /* nada */ } ov.remove(); document.body.classList.remove('cf-preso'); if (fechou) fechou(); };
  x.addEventListener('click', fechar); v.addEventListener('ended', marcar);
  som.addEventListener('click', () => { v.muted = false; v.play().catch(() => {}); som.hidden = true; });
  document.body.appendChild(ov); document.body.classList.add('cf-preso');
  v.play().catch(() => { v.muted = true; v.play().then(() => { som.hidden = false; }).catch(() => {}); });
  return true;
}
// "Como funciona": abre sozinho na primeira entrada de cada pessoa
function comoFunciona(primeira) {
  const k = 'cf-visto2-' + ((S.perfil && S.perfil.matricula) || 'x');
  if (primeira) { try { if (localStorage.getItem(k) === '1') return false; } catch (e) { return false; } }
  return abrirVideo({nome: 'como-funciona', versao: 4, rotulo: 'Como funciona', titulo: primeira ? 'Bem-vindo! Vê como funciona a app' : 'Como funciona',
    visto: () => { try { localStorage.setItem(k, '1'); } catch (e) { /* nada */ } }, fechou: () => { if (primeira) licDepoisVideo(); }});
}

// ---------- Licença de 1 ano (começa na primeira entrada; o servidor guarda a data) ----------
const LIC = {fim: null, dias: null, pronto: null, mostrado: false, renovar: false};
function licCarregar() {
  LIC.fim = null; LIC.dias = null; LIC.mostrado = false;
  LIC.pronto = sb.rpc('minha_licenca').then(({data, error}) => { const l = !error && data && data[0]; if (l) { LIC.fim = l.fim; LIC.dias = l.dias; } }).catch(() => { /* sem rede: fica para a próxima */ });
}
const licData = (iso) => new Intl.DateTimeFormat('pt-PT', {timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric'}).format(new Date(iso)).replace(/\//g, '-');
const licLS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };
// ===== Greves: aviso a vermelho a quem tem comboios nos serviços mínimos (hoje ou amanhã) =====
// A lista vem do servidor (servicos_minimos_proximos); uma greve nova fica primeiro só para as contas de teste.
// O aviso aparece uma vez por dia (e por greve) ao abrir a app.
async function greveAviso() {
  if (window.DEMO || !S.perfil || document.querySelector('.grv-ov')) return;
  let r; try { r = await sb.rpc('servicos_minimos_proximos'); } catch (e) { return; }
  const lst = (r && !r.error && r.data) || []; if (!lst.length) return;
  const hoje = hojeIso(); const mat = S.perfil.matricula;
  const dd = (x) => String(x.data).slice(0, 10);
  const datas = [...new Set(lst.map(dd))].sort();
  const teste = lst.some((x) => x.teste);
  const fd = (d) => (d === hoje ? 'Hoje' : 'Amanhã') + ' (' + d.slice(8, 10) + '-' + d.slice(5, 7) + ')';
  // estado de cada comboio: SM (serviços mínimos), GREVE, CONDICIONAL, MISTO, REALIZA; SUP = não está nos SM num dia de greve total
  const EST = {
    SM: ['', '✅ está nos serviços mínimos: vai realizar-se.'],
    REALIZA: ['', '✅ sem greve: realiza-se.'],
    GREVE: ['nao', '❌ em greve: pode ser suprimido.'],
    SUP: ['nao', '❌ não está nos serviços mínimos: está suprimido.'],
    CONDICIONAL: ['cond', '⚠️ em greve se a CP não garantir por escrito o transporte (retoma fora da sede).'],
    MISTO: ['cond', '⚠️ parte das OS em greve: confirma a tua.'],
  };
  const ORD = ['SUP', 'GREVE', 'CONDICIONAL', 'MISTO', 'SM', 'REALIZA'];
  const dias = [];
  for (const d of datas) {
    const doDia = lst.filter((x) => dd(x) === d);
    const mapa = new Map(doDia.map((x) => [String(x.comboio), x]));
    const total = doDia.some((x) => x.total !== false);
    let cbs = []; try { const p = diaPrevisto(mat, d); cbs = p && !p.sit ? comboiosDoDia(p) : []; } catch (e) { cbs = []; }
    const meus = [];
    for (const c of cbs) { const x = mapa.get(c); if (x) meus.push({c, x, e: x.estado || 'SM'}); else if (total) meus.push({c, x: null, e: 'SUP'}); }
    if (meus.length) dias.push({d, meus: meus.sort((a, b) => ORD.indexOf(a.e) - ORD.indexOf(b.e))});
  }
  // comboios sem horas na lista (ex.: Rossio): origem, destino e horas pela IP
  await Promise.all(dias.flatMap((g) => g.meus.filter((m) => !(m.x && m.x.partida)).map(async (m) => {
    const v = await horasCb(m.c, g.d); if (!v || !v.ps.length) return;
    m.x = Object.assign({}, m.x || {}, {origem: v.o, destino: v.d, partida: v.ps[0][1], chegada: v.ps[v.ps.length - 1][1]});
  })));
  if (document.querySelector('.grv-ov')) return;
  const k = 'greve-aviso-' + mat + '-' + datas.join(',');
  if (!teste && licLS(k) === hoje) return;
  if (!dias.length && !teste) return;   // sem comboios nesse dia (descanso, férias…) ou comboios fora da greve: não há aviso
  const linhas = [];
  for (const g of dias) {
    const desc = (lst.find((x) => dd(x) === g.d && x.descricao) || {}).descricao;
    linhas.push(el('p', {textContent: fd(g.d) + ' há greve.'}));
    if (desc) linhas.push(el('p', {className: 'grv-t', textContent: desc}));
    for (const m of g.meus) {
      const x = m.x || {}; const [cl, txt] = EST[m.e] || EST.GREVE;
      const hor = [x.origem, x.destino].filter(Boolean).join(' → ') + (x.partida ? ' · ' + x.partida + (x.chegada ? '–' + x.chegada : '') : '');
      linhas.push(el('div', {className: 'grv-cb' + (cl ? ' ' + cl : '')},
        el('p', {textContent: 'O teu comboio'}), el('b', {textContent: m.c}), hor ? el('p', {textContent: hor}) : '',
        el('p', {textContent: txt}), x.nota ? el('p', {className: 'grv-t', textContent: 'Pré-aviso: ponto ' + x.nota}) : ''));
    }
  }
  if (!dias.length) linhas.push(el('p', {textContent: 'Não tens comboios afetados em ' + datas.map((d) => fd(d).toLowerCase()).join(' e ') + ' (' + lst.length + ' comboios na lista).'}));
  linhas.push(el('p', {className: 'grv-t', textContent: 'Informação não oficial: confirma sempre com a escala e o Posto de Comando.'}));
  if (teste) linhas.push(el('p', {className: 'grv-t', textContent: 'TESTE: este aviso ainda só aparece na tua conta.'}));
  licLS(k, hoje);
  const ov = el('div', {className: 'grv-ov'}); ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Greve: serviços mínimos');
  const ok = el('button', {type: 'button', className: 'btn', textContent: 'Entendido'});
  ok.addEventListener('click', () => { ov.remove(); if (!document.querySelector('.lic-ov')) document.body.classList.remove('cf-preso'); });
  ov.append(el('div', {className: 'grv-cx'}, el('h2', {textContent: '⚠️ Greve · Serviços mínimos'}), ...linhas, ok));
  document.body.appendChild(ov); document.body.classList.add('cf-preso'); ok.focus();
}
function licPopup(titulo, linhas, botoes) {
  if (document.querySelector('.lic-ov')) return;
  const ov = el('div', {className: 'lic-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', titulo);
  const fechar = () => { ov.remove(); document.body.classList.remove('cf-preso'); };
  const bts = el('div', {className: 'lic-bts'}, ...botoes.map(([txt, pri, fn]) => { const b = el('button', {type: 'button', className: 'btn' + (pri ? ' pri' : ''), textContent: txt}); b.addEventListener('click', () => { fechar(); if (fn) fn(); }); return b; }));
  ov.append(el('div', {className: 'lic-cx'}, el('h2', {textContent: titulo}), ...linhas, bts));
  document.body.appendChild(ov); document.body.classList.add('cf-preso');
  const b1 = bts.querySelector('.pri') || bts.querySelector('button'); if (b1) b1.focus();
}
function licIrRenovar() { LIC.renovar = true; irPara(CAFE[0]); }
// envia o pedido de renovação (email ao Ferroviário); devolve {ok, msg}
async function licPedir() {
  let r; try { r = await sb.functions.invoke('renovar-licenca', {body: {}}); } catch (e) { r = {error: e}; }
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) return {ok: true, msg: 'Obrigado! O Ferroviário recebeu a tua mensagem e vai falar contigo para renovar a licença.'};
  return {ok: false, msg: (d && d.erro) || (OFF.st.semRede ? 'Sem ligação. Tenta quando houver internet.' : 'Não foi possível enviar a mensagem. Tenta mais tarde.')};
}
// Avisos: a 1 mês, 15 dias e 1 semana do fim (uma vez cada, só com o botão para o Paga um café);
// a 1 dia do fim (e depois de acabar, uma vez por dia): pagar um café ou enviar mensagem ao Ferroviário. Nenhum tem cruz.
async function licDepoisVideo() {
  if (LIC.mostrado) return; LIC.mostrado = true;
  await LIC.pronto; if (!LIC.fim || !S.perfil) return;
  const mat = S.perfil.matricula || 'x'; const ate = licData(LIC.fim); const dias = LIC.dias;
  const k = (x) => 'lic-' + x + '-' + mat + '-' + String(LIC.fim).slice(0, 10);   // muda quando a licença é renovada
  const hoje = new Date().toISOString().slice(0, 10);
  const falta = dias < 0 ? 'A tua licença terminou a' : 'A tua licença é válida até';
  if (naAppIphone() && dias <= 30) {   // na app do iPhone: só a data, sem botões para pagar ou pedir a renovação
    const marcoI = dias <= 1 ? 'dia' : [7, 15, 30].find((m) => dias <= m);
    if (licLS(k(marcoI)) === (marcoI === 'dia' ? hoje : '1')) return; licLS(k(marcoI), marcoI === 'dia' ? hoje : '1'); licLS('lic-vista-' + mat, '1');
    licPopup(dias < 0 ? 'A tua licença terminou' : 'A tua licença está a acabar', [el('p', {textContent: falta}), el('p', {className: 'lic-d', textContent: ate})], [['OK', true, null]]);
    return;
  }
  if (dias <= 1) {
    if (licLS(k('dia')) === hoje) return; licLS(k('dia'), hoje); licLS('lic-vista-' + mat, '1');
    const enviar = async () => { const r = await licPedir(); licPopup(r.ok ? 'Mensagem enviada ✓' : 'Não foi enviada', [el('p', {textContent: r.msg})], r.ok ? [['OK', true, null]] : [['☕ Pagar um café', false, licIrRenovar], ['✉️ Tentar outra vez', true, enviar]]); };
    licPopup('☕ Paga-me um café', [el('p', {textContent: falta}), el('p', {className: 'lic-d', textContent: ate}),
      el('p', {textContent: dias < 0 ? 'Para renovar, paga um café ou envia-me uma mensagem.' : (dias === 1 ? 'Falta 1 dia. ' : 'Acaba hoje. ') + 'Para renovar, paga um café ou envia-me uma mensagem.'})],
      [['✉️ Enviar mensagem', false, enviar], ['☕ Pagar um café', true, licIrRenovar]]);
    return;
  }
  const marco = [7, 15, 30].find((m) => dias <= m);
  if (marco) {
    if (licLS(k(marco)) === '1') return;
    [7, 15, 30].filter((m) => m >= marco).forEach((m) => licLS(k(m), '1')); licLS('lic-vista-' + mat, '1');
    licPopup('A tua licença está a acabar', [el('p', {textContent: falta}), el('p', {className: 'lic-d', textContent: ate}),
      el('p', {textContent: 'Faltam ' + dias + ' dias. Para renovar, vai ao Paga um café.'})],
      [['☕ Ir para o Paga um café', true, licIrRenovar]]);
    return;
  }
  if (licLS('lic-vista-' + mat) === '1') return;   // o "válida até" aparece só uma vez
  licLS('lic-vista-' + mat, '1');
  licPopup('🎉 Bem-vindo à app', [el('p', {textContent: 'Tens 1 ano de utilização.'}), el('p', {textContent: 'Licença válida até'}), el('p', {className: 'lic-d', textContent: ate})], [['OK', true, null]]);
}
// caixa "Quero renovar" no cimo do Paga um café (quando falta 1 mês ou menos, ou quando se vem do pop-up)
function licCaixaRenovar() {
  if (naAppIphone()) return '';
  if (!LIC.renovar && !(LIC.fim && LIC.dias <= 30)) return '';
  const msg = el('p', {className: 'nota', role: 'status'});
  const b = el('button', {type: 'button', className: 'btn pri', textContent: '🔄 Quero renovar'});
  b.addEventListener('click', async () => {
    b.disabled = true; msg.textContent = 'A enviar o pedido…';
    const r = await licPedir(); msg.textContent = r.msg;
    if (r.ok) b.textContent = 'Pedido enviado ✓'; else b.disabled = false;
  });
  return el('section', {className: 'card lic-ren'}, el('h2', {textContent: '🔄 Renovar a licença'}),
    el('p', {textContent: LIC.fim ? (LIC.dias < 0 ? 'A tua licença terminou a ' : 'A tua licença é válida até ') + licData(LIC.fim) + '.' : 'Pede para renovar a tua licença.'}),
    el('p', {className: 'nota', textContent: 'Carrega no botão e o Ferroviário recebe um email com o teu pedido.'}), b, msg);
}
