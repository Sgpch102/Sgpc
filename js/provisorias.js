// Velocidades provisórias do Yard Alert: quem recebe o modelo 99-003 escreve-as aqui e ficam para todos, só entre o início e o fim.
// A lista vem do Supabase (vp_lista) e fica guardada no telemóvel, para os avisos continuarem sem rede.
const VP = {lista: [], lida: null, semRede: false, ouvem: new Set()};
const vpNum = (v) => (v == null || v === '' ? NaN : Number(v));
function vpLimpa(l) {
  return (Array.isArray(l) ? l : []).map((x) => ({id: vpNum(x.id), linha: limpo(x.linha, 20), i: vpNum(x.pk_ini), f: vpNum(x.pk_fim), s: x.sentido, v: vpNum(x.velocidade), de: Date.parse(x.inicio), ate: Date.parse(x.fim),
    semFim: !!x.sem_fim, obs: limpo(x.obs, 120), autor: limpo(x.autor, 120), tira: !!x.pode_retirar}))
    .filter((x) => [x.id, x.i, x.f, x.v, x.de, x.ate].every(Number.isFinite) && x.i < x.f && x.v >= 5 && x.v <= 220 && ['a', 'd', 'x'].includes(x.s));
}
async function vpLer() {
  const r = await sb.rpc('vp_lista').catch((e) => ({error: e}));
  if (!r.error && Array.isArray(r.data)) { VP.lista = vpLimpa(r.data); VP.lida = Date.now(); VP.semRede = false; IDB.set('vp-lista', JSON.stringify({t: VP.lida, l: r.data})).catch(() => {}); }
  else {
    VP.semRede = true;
    if (VP.lida == null) { const g = await IDB.get('vp-lista').then((t) => t && JSON.parse(t)).catch(() => null); if (g && Number.isFinite(g.t)) { VP.lista = vpLimpa(g.l); VP.lida = g.t; } }
  }
  for (const f of [...VP.ouvem]) f();
}
const vpAtivas = () => { const n = Date.now(); return VP.lista.filter((x) => x.de <= n && x.ate > n); };
// muda quando entra, sai, começa ou acaba uma
const vpChave = () => vpAtivas().map((x) => x.id).join(',');
// serve para este troço do percurso?
const vpNoTroco = (x, t) => x.linha === t.id && (x.s === 'x' || (x.s === 'a') === t.sobe) && Math.min(x.f, Math.max(t.k0, t.k1)) > Math.max(x.i, Math.min(t.k0, t.k1));
const vpNaRota = (rota, l) => l.filter((x) => rota.tro.some((t) => vpNoTroco(x, t)));
function vpHora(ms) {
  const d = new Date(ms), n = new Date(); const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); const dif = Math.round((dia(d) - dia(n)) / 864e5); const dd = (x) => String(x).padStart(2, '0');
  return (dif === 0 ? 'hoje' : dif === 1 ? 'amanhã' : dif === -1 ? 'ontem' : dd(d.getDate()) + '/' + dd(d.getMonth() + 1) + (d.getFullYear() === n.getFullYear() ? '' : '/' + d.getFullYear())) + ' às ' + dd(d.getHours()) + ':' + dd(d.getMinutes());
}
const vpIdade = () => (VP.semRede ? (VP.lida == null ? 'Sem rede: não consegui ler as velocidades partilhadas.' : 'Sem rede: esta lista é de ' + vpHora(VP.lida) + '.') : '');
const vpErro = (e) => { const m = String((e && e.message) || ''); return e && e.code === 'P0001' ? limpo(m, 160) : /só de consulta/.test(m) ? 'Esta conta é só de consulta.' : 'Não consegui gravar. Vê se tens rede e tenta outra vez.'; };

// o cartão da aba TVM: lista e formulário
function vpCartao(caixa, rede, rota, comboio) {
  const lista = el('div'), idade = el('p', {className: 'nota'}), msg = el('p', {className: 'nota vp-msg'}); msg.setAttribute('role', 'status');
  const nomeLinha = (id) => { const g = rede.linhas[id]; return g ? g.n + ': ' + g.p[0][1] + ' a ' + g.p[g.p.length - 1][1] : ''; };
  const sentido = (x) => { const g = rede.linhas[x.linha]; const a = g.p[0][1], b = g.p[g.p.length - 1][1]; return x.s === 'x' ? 'nos dois sentidos' : 'para ' + (x.s === 'a' ? b : a); };
  const fazer = async (b, nome, args) => { b.disabled = true; const r = await sb.rpc(nome, args).catch((e) => ({error: e})); if (r.error) { b.disabled = false; msg.textContent = vpErro(r.error); return false; } await vpLer(); return true; };
  let armado = null;
  function fila(x) {
    const futura = x.de > Date.now(); const bs = [];
    if (x.semFim && !futura) { const b = el('button', {type: 'button', className: 'btn', textContent: 'Ainda está'}); b.addEventListener('click', async () => { if (await fazer(b, 'vp_confirmar', {p_id: x.id})) msg.textContent = 'Confirmada por mais 24 horas.'; }); bs.push(b); }
    if (x.tira) { const b = el('button', {type: 'button', className: 'btn', textContent: armado === x.id ? 'Retirar para todos?' : 'Retirar'}); b.addEventListener('click', async () => { if (armado !== x.id) { armado = x.id; desenha(); return; } armado = null; if (await fazer(b, 'vp_retirar', {p_id: x.id})) msg.textContent = 'Retirada.'; }); bs.push(b); }
    return el('div', {className: 'vp-r' + (futura ? ' futura' : '')}, el('span', {className: 'km-v', textContent: String(x.v)}),
      el('span', {className: 'km-n'}, 'PK ' + txtPk(x.s === 'd' ? x.f : x.i) + ' a ' + txtPk(x.s === 'd' ? x.i : x.f), el('small', {textContent: rede.linhas[x.linha].n + ', ' + sentido(x)}),
        el('small', {className: 'vp-h', textContent: (futura ? 'Começa ' + vpHora(x.de) + ', acaba ' : 'Acaba ') + vpHora(x.ate) + (x.semFim ? ' se ninguém confirmar' : '')}),
        x.obs ? el('small', {textContent: x.obs}) : '', el('small', {textContent: 'Posta por ' + (x.autor || 'um colega')})),
      bs.length ? el('span', {className: 'vp-b'}, ...bs) : '');
  }
  function desenha() {
    const vazia = () => el('p', {className: 'nota', textContent: VP.lida != null ? 'Nenhuma partilhada.' : VP.semRede ? 'Não sei se há alguma.' : 'A ver…'});
    if (!caixa.isConnected) { VP.ouvem.delete(desenha); clearInterval(relogio); return; }
    const todas = VP.lista.filter((x) => x.ate > Date.now() && rede.linhas[x.linha]); const minhas = rota ? vpNaRota(rota, todas) : []; const outras = todas.filter((x) => !minhas.includes(x));
    lista.replaceChildren(...(rota ? [el('h3', {textContent: 'No percurso do comboio ' + comboio}), ...(minhas.length ? minhas.map(fila) : [vazia()])] : []),
      ...(outras.length ? [el('h3', {textContent: rota ? 'Noutras linhas' : 'Em todas as linhas'}), ...outras.map(fila)] : rota ? [] : [vazia()]));
    idade.textContent = vpIdade(); idade.hidden = !idade.textContent;
  }
  const campo = (rot, i) => el('label', {className: 'vp-c'}, el('span', {textContent: rot}), i);
  const txt = (modo, ph, max) => { const i = el('input', {type: 'text', placeholder: ph || '', maxLength: max}); if (modo) i.inputMode = modo; return i; };
  const doCb = rota ? [...new Set(rota.tro.map((t) => t.id))] : []; const resto = Object.keys(rede.linhas).filter((id) => !doCb.includes(id)).sort((a, b) => nomeLinha(a).localeCompare(nomeLinha(b), 'pt'));
  const sL = el('select', {}, ...[...doCb, ...resto].map((id) => el('option', {value: id, textContent: nomeLinha(id)}))), sS = el('select');
  const iI = txt('decimal', '301,244', 8), iF = txt('decimal', '302,100', 8), iV = txt('numeric', '30', 3), iO = txt('', 'Opcional', 120);
  const local = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const dI = el('input', {type: 'datetime-local', value: local(Date.now())}), dF = el('input', {type: 'datetime-local'}), sem = el('input', {type: 'checkbox'});
  const sentidos = () => { const g = rede.linhas[sL.value]; const a = g.p[0][1], b = g.p[g.p.length - 1][1]; sS.replaceChildren(el('option', {value: '', textContent: 'Escolhe o sentido'}), el('option', {value: 'a', textContent: 'Para ' + b + ' (PK a subir)'}), el('option', {value: 'd', textContent: 'Para ' + a + ' (PK a descer)'}), el('option', {value: 'x', textContent: 'Nos dois sentidos'})); };
  sL.addEventListener('change', sentidos); sentidos(); sem.addEventListener('change', () => { dF.disabled = sem.checked; if (sem.checked) dF.value = ''; });
  const b = el('button', {type: 'button', className: 'btn pri', textContent: 'Partilhar com todos'});
  b.addEventListener('click', async () => {
    const pk = (i) => (/^\d{1,3}([.,]\d{1,3})?$/.test(i.value.trim()) ? Number(i.value.trim().replace(',', '.')) : NaN); const a = pk(iI), f = pk(iF), v = /^\d{1,3}$/.test(iV.value.trim()) ? Number(iV.value) : NaN;
    const de = dI.value ? new Date(dI.value).getTime() : NaN, ate = dF.value ? new Date(dF.value).getTime() : NaN;
    const falta = !sS.value ? 'Escolhe o sentido.' : !Number.isFinite(a) || !Number.isFinite(f) || a === f ? 'Escreve o PK de início e de fim, por exemplo 301,244.' : !(v >= 5 && v <= 220) ? 'A velocidade tem de ficar entre 5 e 220.'
      : !Number.isFinite(de) ? 'Falta o início.' : !sem.checked && !Number.isFinite(ate) ? 'Falta o fim. Se o modelo não o diz, marca a caixa.' : !sem.checked && (ate <= de || ate <= Date.now()) ? 'O fim já passou ou é antes do início.' : '';
    if (falta) { msg.textContent = falta; return; }
    msg.textContent = 'A gravar…';
    if (await fazer(b, 'vp_juntar', {p_linha: sL.value, p_pk_ini: a, p_pk_fim: f, p_sentido: sS.value, p_velocidade: v, p_inicio: new Date(de).toISOString(), p_fim: sem.checked ? null : new Date(ate).toISOString(), p_obs: iO.value.trim()})) {
      b.disabled = false; iI.value = iF.value = iV.value = iO.value = ''; msg.textContent = 'Partilhada. Já entra nos avisos do GPS dentro das horas.';
    }
  });
  caixa.replaceChildren(el('h2', {textContent: 'Velocidades provisórias'}), idade, lista,
    el('details', {className: 'vp-novo'}, el('summary', {textContent: 'Juntar uma do modelo 99-003'}), el('div', {className: 'vp-f'}, campo('Linha', sL), campo('Sentido', sS), campo('PK início', iI), campo('PK fim', iF), campo('Velocidade (km/h)', iV), campo('Motivo', iO), campo('Começa', dI), campo('Acaba', dF)),
      el('label', {className: 'gps-l'}, el('span', {textContent: 'O modelo não diz quando acaba (fica 24 horas)'}), sem), b),
    msg,
    el('p', {className: 'nota', textContent: 'São postas pelos colegas, não pela IP. Pode faltar alguma: manda sempre o teu modelo 99-003 e a sinalização.'}));
  const relogio = setInterval(desenha, 30000); VP.ouvem.add(desenha); desenha(); vpLer();
}
