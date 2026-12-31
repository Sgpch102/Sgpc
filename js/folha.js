// Afrouxamentos do modelo 99-003 no Yard Alert: tira-se uma foto à folha (ou escolhe-se da galeria), a função "ferroviario" lê-a,
// a pessoa compara com o papel e só depois entram nos avisos. Ficam só neste telemóvel e só para aquele comboio naquele dia.
const FOLHA_CHAVE = 'gps-folhas';
const folhaBoa = (x) => !!x && typeof x.linha === 'string' && [x.i, x.f, x.v].every(Number.isFinite) && x.i < x.f && x.v >= 5 && x.v <= 220;
function folhasTodas() { try { const x = JSON.parse(localStorage.getItem(FOLHA_CHAVE) || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch (e) { return {}; } }
const folhaLer = (c, data) => { const g = folhasTodas()[c + '|' + data]; return (g && Array.isArray(g.l) ? g.l : []).filter(folhaBoa).slice(0, 80).map((x) => ({linha: limpo(x.linha, 20), s: 'x', i: x.i, f: x.f, v: x.v, at: !!x.at, hora: limpo(x.hora, 80), obs: limpo(x.obs, 200), via: limpo(x.via, 20)})); };
function folhaGravar(c, data, l) {
  const t = folhasTodas(); for (const k of Object.keys(t)) if (!(t[k] && Date.now() - t[k].t < 3 * 864e5)) delete t[k];   // as dos dias passados saem
  delete t[c + '|' + data]; if (l.length) t[c + '|' + data] = {t: Date.now(), l};
  try { localStorage.setItem(FOLHA_CHAVE, JSON.stringify(t)); return true; } catch (e) { return false; }
}
// que linha da rede é a que está escrita na folha? Pelo nome e, se não chegar, pelos quilómetros do percurso
const folhaNome = (t) => gpsNorm(t).replace(/\b(LINHA|LIN|L|RAMAL|CONCORDANCIA|CONC|VARIANTE|DE|DO|DA|DAS|DOS)\b/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
function folhaLinha(rede, rota, txt, i, f) {
  const lo = Math.min(i, f), hi = Math.max(i, f), n = folhaNome(txt); const metros = new Map();
  for (const t of rota.tro) { const x = Math.min(hi, Math.max(t.k0, t.k1)) - Math.max(lo, Math.min(t.k0, t.k1)); if (x > 0) metros.set(t.id, (metros.get(t.id) || 0) + x); }
  const nome = n ? Object.entries(rede.linhas).filter(([, g]) => folhaNome(g.n) === n).map(([id]) => id) : [];
  const cand = [...metros.keys()].filter((id) => !nome.length || nome.includes(id)).sort((a, b) => metros.get(b) - metros.get(a));
  if (cand.length) return {id: cand[0], certo: !!nome.length || cand.length === 1 && !n};
  const cabe = nome.find((id) => { const p = rede.linhas[id].p; return hi > p[0][2] && lo < p[p.length - 1][2]; });
  return cabe ? {id: cabe, certo: true, fora: true} : {id: '', certo: false};
}
const folhaNaRota = (rota, x) => rota.tro.some((t) => vpNoTroco(x, t));
// onde começa no percurso (metros desde a origem), e os quilómetros no sentido em que o comboio anda
const folhaTroco = (rota, x) => rota.tro.find((y) => vpNoTroco(x, y));
const folhaOrdem = (rota, x) => { const t = folhaTroco(rota, x); if (!t) return Infinity; const a = Math.min(t.k0, t.k1), b = Math.max(t.k0, t.k1), k = t.k1 > t.k0 ? Math.max(x.i, a) : Math.min(x.f, b); return t.d0 + Math.abs(k - t.k0) / (b - a) * (t.d1 - t.d0); };
const folhaPks = (rota, x) => { const t = folhaTroco(rota, x), d = !!t && t.k1 < t.k0; return 'PK ' + txtPk(d ? x.f : x.i) + ' a ' + txtPk(d ? x.i : x.f); };
const FOLHA_OUVEM = new Set();   // a aba Marcha volta a desenhar-se quando a lista muda
const folhaPk = (t) => { t = String(t).trim().replace(/\s*\+\s*/, '+'); const m = /^(\d{1,3})\+(\d{3})$/.exec(t); return m ? Number(m[1]) + Number(m[2]) / 1000 : /^\d{1,3}([.,]\d{1,3})?$/.test(t) ? Number(t.replace(',', '.')) : NaN; };

// a caixa que fica no ecrã do GPS. mudou(lista) é chamado quando a lista aplicada muda
function folhaCaixa(q, rede, rota, def, mudou, mudouDef) {
  const caixa = el('section', {className: 'fol'}), corpo = el('div'), msg = el('p', {className: 'nota fol-msg'}); msg.setAttribute('role', 'status');
  let lista = folhaLer(q.c, q.data), aLer = false;
  const bt = (t, faz, cls = '') => { const b = el('button', {type: 'button', className: 'btn ' + cls, textContent: t}); b.addEventListener('click', faz); return b; };
  // duas entradas: a câmara abre logo; a galeria deixa escolher uma foto já tirada
  const entrada = (camara) => { const i = el('input', {type: 'file', accept: 'image/*', hidden: true}); if (camara) i.setAttribute('capture', 'environment'); i.addEventListener('change', () => { const f = i.files && i.files[0]; i.value = ''; if (f) ler(f); }); return i; };
  const iC = entrada(true), iG = entrada(false);
  const bC = bt('📷 Tirar foto', () => iC.click(), 'fol-foto'), bG = bt('🖼️ Escolher da galeria', () => iG.click(), 'fol-foto'); const bts = el('div', {className: 'fol-bts'}, bC, bG);
  const liga = el('input', {type: 'checkbox', checked: def().afr}); liga.setAttribute('role', 'switch');
  const ligaTx = el('small'); const verLiga = () => { ligaTx.textContent = liga.checked ? 'Ligados: voz, som e pop-up' : 'Desligados: só ficam escritos no ecrã'; }; verLiga();
  liga.addEventListener('change', () => { verLiga(); mudouDef(liga.checked); });

  const nova = (x = {}) => ({on: true, linha: '', i: '', f: '', v: '', at: false, hora: '', obs: '', via: '', txt: '', duvida: false, abre: false, ...x});
  const valor = (x) => { const a = folhaPk(x.i), b = folhaPk(x.f), v = /^\d{1,3}$/.test(String(x.v).trim()) ? Number(x.v) : NaN; return {linha: x.linha, s: 'x', i: Math.min(a, b), f: Math.max(a, b), v, at: x.at, hora: x.hora, obs: x.obs, via: x.via}; };
  const falta = (x) => { const y = valor(x); return !x.linha ? 'Falta escolher a linha.' : !Number.isFinite(y.i) || !Number.isFinite(y.f) ? 'Falta o PK de início ou de fim.' : y.i === y.f ? 'O início e o fim são iguais.' : !(y.v >= 5 && y.v <= 220) ? 'Falta a velocidade.' : ''; };
  const igual = (a, b) => a.linha === b.linha && a.i === b.i && a.f === b.f && a.v === b.v && a.at === b.at;

  async function ler(f) {
    if (aLer) return; aLer = true; bC.disabled = bG.disabled = true; msg.textContent = 'A ler a folha… pode demorar um minuto.'; let r = null, erro = '';
    try {
      const jpg = await rsReduzir(f, 2400);
      const b64 = await new Promise((ok, ko) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1] || ''); l.onerror = () => ko(new Error('Não consegui abrir a foto.')); l.readAsDataURL(jpg); });
      const x = await sb.functions.invoke('ferroviario', {body: {acao: 'folha', imagem: b64}}).catch(() => null); r = x && !x.error ? x.data : null;
      if (!r || !r.ok || !Array.isArray(r.limitacoes)) erro = (r && r.erro && limpo(r.erro, 200)) || 'Não consegui ler a folha. Vê se tens rede e tenta outra vez, ou escreve à mão.';
    } catch (e) { erro = limpo(e && e.message, 200) || 'Não consegui abrir a foto.'; }
    aLer = false; bC.disabled = bG.disabled = false; if (!caixa.isConnected && S.km !== q) return;
    if (erro) { msg.textContent = erro; return; }
    msg.textContent = ''; juntar(r); caixa.scrollIntoView({block: 'start'});
  }
  function juntar(r) {
    const ras = abrirRascunho(); const pv = (k) => (Number.isFinite(k) ? txtPk(k) : '');
    for (const y of r.limitacoes.slice(0, 60)) {
      const i = Number.isFinite(y.ini) ? y.ini : NaN, fi = Number.isFinite(y.fim) ? y.fim : NaN; const li = Number.isFinite(i) && Number.isFinite(fi) ? folhaLinha(rede, rota, limpo(y.linha, 60), i, fi) : {id: '', certo: false};
      const x = nova({linha: li.id, i: pv(i), f: pv(fi), v: Number.isFinite(y.vel) ? String(y.vel) : '', at: y.atencao === true, hora: limpo(y.hora, 80), obs: limpo(y.obs, 200), via: limpo(y.via, 20), txt: limpo(y.linha, 60), on: !li.fora});
      x.duvida = y.duvida !== false || !li.certo || !!falta(x) || Math.abs(fi - i) > 30; x.abre = x.on && x.duvida;
      if (!falta(x) && ras.l.some((z) => !falta(z) && igual(valor(z), valor(x)))) continue;   // a mesma folha fotografada duas vezes
      ras.l.push(x);
    }
    const c = limpo(r.comboio, 8); const av = [];
    if (c && c !== String(q.c)) av.push('Esta folha é do comboio ' + c + ' e aqui tens o ' + q.c + '.');
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.data || '') && r.data !== q.data) av.push('A folha é do dia ' + fd(r.data) + ' e aqui tens o dia ' + fd(q.data) + '.');
    const m = /^(\d+)\s*(?:\/|de)\s*(\d+)$/.exec(limpo(r.folha, 10)); if (m) { ras.fl.add(Number(m[1])); ras.de = Math.min(20, Number(m[2])); }
    if (!r.limitacoes.length) av.push('Não encontrei nenhuma limitação nesta folha. Confirma no papel.');
    if (r.reserva) av.push('A leitura foi feita pela IA de reserva, que falha mais. Compara cada número.');
    if (r.notas) av.push('Escrito na folha: ' + limpo(r.notas, 500));
    for (const a of av) if (!ras.av.includes(a)) ras.av.push(a);
    desenha();
  }
  function abrirRascunho() { if (!q.rasc) q.rasc = {l: lista.map((x) => nova({linha: x.linha, i: txtPk(x.i), f: txtPk(x.f), v: String(x.v), at: x.at, hora: x.hora, obs: x.obs, via: x.via})), av: [], fl: new Set(), de: 0}; return q.rasc; }
  const nomeL = (id) => (rede.linhas[id] ? rede.linhas[id].n : '');
  const selo = () => el('small', {className: 'fol-at', textContent: '⚠ Sem sinais na via nem Convel'});
  const fila = (x, ...mais) => el('div', {className: 'fol-r' + (x.at ? ' at' : '')}, el('span', {className: 'km-v', textContent: Number.isFinite(x.v) ? String(x.v) : '?'}), el('span', {className: 'km-n'}, Number.isFinite(x.i) && Number.isFinite(x.f) ? folhaPks(rota, x) : 'PK por preencher', x.at ? selo() : '',
    el('small', {textContent: [nomeL(x.linha), x.via && 'via ' + x.via].filter(Boolean).join(', ')}), x.hora ? el('small', {textContent: 'Hora: ' + x.hora}) : '', x.obs ? el('small', {textContent: x.obs}) : ''), ...mais);

  const linhasRota = [...new Set(rota.tro.map((t) => t.id))];
  function ficha(x, ras) {
    const f = el('div', {className: 'fol-x' + (x.on ? '' : ' nao')}); const y = valor(x); const fora = !falta(x) && !folhaNaRota(rota, y);
    const usa = el('input', {type: 'checkbox', checked: x.on}); usa.setAttribute('aria-label', 'Usar esta limitação'); usa.addEventListener('change', () => { x.on = usa.checked; desenha(); });
    f.append(fila(y, el('label', {className: 'fol-usa'}, usa, 'Usar')));
    if (fora) f.append(el('p', {className: 'fol-av', textContent: 'Fica fora do percurso deste comboio: não dá aviso.'}));
    if (x.on && x.duvida) f.append(el('p', {className: 'fol-av', textContent: (falta(x) || 'Não tenho a certeza desta.') + (x.txt && !x.linha ? ' Li "' + x.txt + '".' : '') + ' Compara com o papel.'}));
    if (x.abre) {
      const campo = (rot, k, modo, max) => { const i = el('input', {type: 'text', value: x[k], maxLength: max}); if (modo) i.inputMode = modo; i.addEventListener('input', () => { x[k] = i.value; }); return el('label', {className: 'vp-c'}, el('span', {textContent: rot}), i); };
      const ids = x.linha && !linhasRota.includes(x.linha) ? [...linhasRota, x.linha] : linhasRota; const sL = el('select', {}, el('option', {value: '', textContent: 'Escolhe a linha'}), ...ids.map((id) => el('option', {value: id, textContent: nomeL(id) + ' (' + rede.linhas[id].p[0][1] + ' a ' + rede.linhas[id].p[rede.linhas[id].p.length - 1][1] + ')'}))); sL.value = x.linha; sL.addEventListener('change', () => { x.linha = sL.value; });
      const at = el('input', {type: 'checkbox', checked: x.at}); at.addEventListener('change', () => { x.at = at.checked; });
      f.append(el('div', {className: 'fol-f'}, el('label', {className: 'vp-c largo'}, el('span', {textContent: 'Linha'}), sL), campo('PK início', 'i', '', 8), campo('PK fim', 'f', '', 8), campo('km/h', 'v', 'numeric', 3), campo('Hora', 'hora', '', 80)),
        el('label', {className: 'gps-l'}, el('span', {textContent: 'A cinzento: sem sinais na via nem Convel'}), at),
        bt('Está certo', () => { const t = falta(x); if (t) { msg.textContent = t; return; } msg.textContent = ''; x.duvida = false; x.abre = false; if (!folhaNaRota(rota, valor(x))) msg.textContent = 'Esses quilómetros ficam fora do percurso deste comboio.'; desenha(); }, 'pri'));
    } else f.append(bt('Corrigir', () => { x.abre = true; desenha(); }, 'fol-c'));
    return f;
  }
  function desenha() {
    const ras = q.rasc; caixa.classList.toggle('rever', !!ras);
    if (ras) {
      const uso = ras.l.filter((x) => x.on); const porVer = uso.filter((x) => x.duvida || x.abre);
      const faltam = []; for (let n = 1; n <= ras.de; n++) if (!ras.fl.has(n)) faltam.push(n);
      const ok = bt('Comparei com o papel: aplicar ' + uso.length + ' ao comboio ' + q.c, () => {
        const pend = uso.find((x) => x.duvida || x.abre || falta(x)); if (pend) { pend.duvida = pend.abre = true; desenha(); msg.textContent = 'Ainda há limitações por confirmar: corrige e carrega em Está certo.'; const y = corpo.querySelector('.fol-f'); if (y) y.scrollIntoView({block: 'center'}); return; }
        aplicar(uso.map(valor));
      }, 'pri fol-ok');
      corpo.replaceChildren(el('h3', {textContent: 'Compara com o papel antes de aplicar'}),
        ...(faltam.length ? [el('p', {className: 'fol-av', textContent: 'O modelo tem ' + ras.de + ' folhas. Falta a foto da ' + faltam.join(', ') + '.'})] : []), ...ras.av.map((t) => el('p', {className: 'fol-av', textContent: t})),
        ...ras.l.map((x) => ficha(x, ras)), el('div', {className: 'fol-bts'}, bt('Juntar uma à mão', () => { ras.l.push(nova({duvida: true, abre: true, linha: linhasRota.length === 1 ? linhasRota[0] : ''})); desenha(); }), bt('Cancelar', () => { q.rasc = null; msg.textContent = ''; desenha(); })),
        ...(porVer.length ? [el('p', {className: 'nota', textContent: porVer.length === 1 ? 'Falta confirmar 1.' : 'Falta confirmar ' + porVer.length + '.'})] : []), ...(uso.length || lista.length ? [ok] : []));
      if (!uso.length) ok.textContent = 'Tirar todas do comboio ' + q.c;
      bC.textContent = '📷 Foto de outra folha'; return;
    }
    bC.textContent = '📷 Tirar foto'; const l = [...lista].sort((a, b) => folhaOrdem(rota, a) - folhaOrdem(rota, b)); const at = l.filter((x) => x.at).length;
    corpo.replaceChildren(...(l.length ? [el('details', {open: true}, el('summary', {textContent: l.length + (l.length === 1 ? ' afrouxamento' : ' afrouxamentos') + ' neste comboio' + (at ? ', ' + at + ' sem sinais nem Convel' : '')}), ...l.map((x) => fila(x)), bt('Corrigir ou tirar', () => { abrirRascunho(); desenha(); }, 'fol-c'))]
      : [el('p', {className: 'nota', textContent: 'Fotografa a folha das limitações (modelo 99-003) e eu ponho-as neste comboio, com aviso antes de cada uma.'}), bt('Escrever à mão', () => { abrirRascunho().l.push(nova({duvida: true, abre: true, linha: linhasRota.length === 1 ? linhasRota[0] : ''})); desenha(); }, 'fol-c')]));
  }
  function aplicar(l) {
    const guardou = folhaGravar(q.c, q.data, l); lista = l; q.rasc = null; mudou(lista); desenha(); for (const f of [...FOLHA_OUVEM]) f();
    msg.textContent = !l.length ? 'Tiradas.' : (l.length === 1 ? 'Aplicada' : 'Aplicadas') + (def().afr ? '. Aviso-te antes de cada uma.' : '. Os avisos estão desligados.') + (guardou ? '' : ' Não consegui guardar neste telemóvel: se saíres da página, perdem-se.');
  }
  caixa.append(el('h3', {textContent: 'Afrouxamentos da folha'}), el('label', {className: 'gps-l fol-l'}, el('span', {}, 'Avisos dos afrouxamentos', ligaTx), liga), corpo, bts, msg, iC, iG); desenha();
  return caixa;
}
