// Atrasos, Onde está o comboio?, partidas e chegadas, ligações e horas dos comboios pela IP.
// a função dos atrasos existe no Supabase com o nome "Atrasos" (ou "atrasos"): guarda o nome que respondeu,
// para não fazer dois pedidos de cada vez (fica muito mais rápido)
let FN_ATR = (() => { try { return localStorage.getItem('fn-atrasos') === 'atrasos' ? 'atrasos' : 'Atrasos'; } catch (e) { return 'Atrasos'; } })();
async function invocarAtrasos(body, ms) {
  const comTempo = (nome) => Promise.race([sb.functions.invoke(nome, {body}), new Promise((ok) => setTimeout(() => ok({error: {message: 'a IP não respondeu a tempo'}}), ms || 20000))]);
  let r = await comTempo(FN_ATR);
  if (r.error && !/a tempo/.test(r.error.message || '')) {
    const outro = FN_ATR === 'Atrasos' ? 'atrasos' : 'Atrasos'; const r2 = await comTempo(outro);
    if (!r2.error) { FN_ATR = outro; try { localStorage.setItem('fn-atrasos', outro); } catch (e) { /* nada */ } }
    r = r2.error ? r : r2;
  }
  return r;
}
async function chamarIP(body) {
  try {
    const r = await invocarAtrasos(body);
    return r.error ? {ok: false, erro: 'A função "atrasos" não respondeu (' + (r.error.message || r.error) + ').'} : r.data;
  } catch (e) { return {ok: false, erro: String(e.message || e)}; }
}
async function atrasoDe(c, data) {
  try {
    const r = await invocarAtrasos({comboio: c, data});
    return r.error ? {ok: false, comboio: c, erro: 'A função "atrasos" não respondeu (' + (r.error.message || r.error) + ').'} : r.data;
  }
  catch (e) { return {ok: false, comboio: c, erro: String(e.message || e)}; }
}
// auto: o dia não foi escolhido; de madrugada, se o comboio de ontem ainda vai a andar (ex.: o 529 que parte às 22:30), mostra esse
const verComboio = (c, data, auto) => { S.comboioVer = {c: String(c), data: data || hojeIso(), auto: !!auto}; irPara('atrasos'); };
// caixa "Onde está o comboio?", por baixo do "Quem faz?"
function blocoOndeEsta() {
  const txt = el('input', {type: 'search', placeholder: 'Nº do comboio', value: (S.comboioVer && S.comboioVer.c) || ''}); txt.inputMode = 'numeric'; txt.setAttribute('aria-label', 'Número do comboio');
  const dia = el('input', {type: 'date', value: (S.comboioVer && !S.comboioVer.auto && S.comboioVer.data) || hojeIso()}); dia.setAttribute('aria-label', 'Mudar o dia');
  // dia de hoje por defeito; o calendário pequeno só serve para quem quiser mudar
  const dTxt = el('span', {className: 'pdia-t'});
  const dCal = el('label', {className: 'pdia-cal', title: 'Mudar o dia'}, el('span', {className: 'pdia-ic', innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'}), dTxt, dia);
  const mostraDia = () => { const v = dia.value || hojeIso(); if (!dia.value) dia.value = v; dTxt.textContent = v.slice(8, 10) + '/' + v.slice(5, 7); dCal.classList.toggle('outro', v !== hojeIso()); };
  dia.addEventListener('change', mostraDia); dia.addEventListener('input', mostraDia); mostraDia();
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Ver atraso'});
  const msg = el('p', {className: 'nota'});
  const ir = () => { const c = txt.value.trim(); if (!/^\d{2,6}$/.test(c)) { msg.textContent = 'Escreve o número do comboio.'; return; } verComboio(c, dia.value, dia.value === hojeIso()); };
  b.addEventListener('click', ir); txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
  return el('section', {className: 'card pqfaz cafe ponde'}, el('h2', {textContent: 'Onde está o comboio?'}), el('div', {className: 'pqf'}, txt, dCal, b), msg);
}
// coordenadas das estações: primeiro a tabela fixa (estações de comboio do OpenStreetMap, conferidas);
// se faltar, procura no OpenStreetMap só estações/apeadeiros de comboio com o mesmo nome (antes aceitava
// qualquer lugar: a Mealhada ia parar a uma lavandaria em Loures e o comboio aparecia no sítio errado)
const GEO_EST = /*GEO_EST*/{"Abrantes":[39.44019,-8.19432],"Agualva - Cacém":[38.76652,-9.29847],"Albergaria dos Doze":[39.79359,-8.58932],"Albufeira":[37.12868,-8.23282],"Albufeira - Ferreiras":[37.12869,-8.23302],"Alcains":[39.91893,-7.43634],"Alcantarilha":[37.16991,-8.34867],"Alfarelos":[40.16492,-8.63468],"Alferrarede":[39.47367,-8.18685],"Algoz":[37.1679,-8.30323],"Alhandra":[38.92393,-9.01141],"Aveiro":[40.64347,-8.64051],"Barcelos":[41.53708,-8.60923],"Braga":[41.54816,-8.43445],"Cascais":[38.70089,-9.41775],"Castelo Branco":[39.81787,-7.49174],"Coimbra":[40.21056,-8.43407],"Coimbra-B":[40.22473,-8.44034],"Covilhã":[40.27708,-7.49605],"Elvas":[38.89545,-7.1421],"Entroncamento":[39.46167,-8.47389],"Espinho":[41.00617,-8.6445],"Estoril":[38.70325,-9.39843],"Figueira da Foz":[40.14834,-8.84834],"Fátima":[39.65357,-8.49356],"Guarda":[40.55241,-7.23983],"Leiria":[39.75658,-8.82784],"Lisboa Oriente":[38.7678,-9.099],"Lisboa Santa Apolónia":[38.71387,-9.12227],"Luso Buçaco":[40.3902,-8.38501],"Mangualde":[40.58662,-7.76023],"Marvão Beira":[39.44942,-7.36836],"Nelas":[40.53023,-7.84978],"Nine":[41.4549,-8.54453],"Pampilhosa":[40.3383,-8.43116],"Pombal":[39.91642,-8.63017],"Porto Campanhã":[41.14882,-8.58493],"Porto Sao Bento":[41.14556,-8.61032],"Régua":[41.15853,-7.78385],"Setúbal":[38.53055,-8.88506],"Silves":[37.1756,-8.44047],"Sintra":[38.79917,-9.38537],"Tomar":[39.59872,-8.41298],"Valença":[42.0247,-8.63928],"Viana do Castelo":[41.69527,-8.83137],"Vila Franca das Naves":[40.72454,-7.25836],"Vila Franca de Xira":[38.9549,-8.9897],"Vila Nova de Gaia":[41.12967,-8.62019],"Vila Nova de Gaia - Devesas":[41.129,-8.6209],"Vilar Formoso":[40.60614,-6.82915]}/*FIM_GEO_EST*/;
const geoNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\bV\.\s*N\.\s*/g, 'VILA NOVA DE ').replace(/\bS\.\s*/g, 'SAO ').replace(/\bSTA\.\s*/g, 'SANTA ').replace(/[^A-Z0-9]+/g, ' ').trim();
const GEO_ALIAS = {'VILA NOVA DE GAIA': 'VILA NOVA DE GAIA DEVESAS', 'GAIA': 'VILA NOVA DE GAIA DEVESAS', 'SAO BENTO': 'PORTO SAO BENTO', 'CAMPANHA': 'PORTO CAMPANHA', 'APOLONIA': 'LISBOA SANTA APOLONIA', 'ORIENTE': 'LISBOA ORIENTE'};
let GEO_IDX = null;
function coordTabela(nome) {
  if (!GEO_IDX) { GEO_IDX = new Map(); for (const [n, c] of Object.entries(GEO_EST)) if (c) GEO_IDX.set(geoNorm(n), c); }
  const n = GEO_ALIAS[geoNorm(nome)] || geoNorm(nome); if (!n) return null;
  if (GEO_IDX.has(n)) return {lat: GEO_IDX.get(n)[0], lon: GEO_IDX.get(n)[1]};
  // "LISBOA-APOLONIA" = "Lisboa Santa Apolónia": todas as palavras do nome da IP estão no nome da tabela (fica o mais curto)
  const ps = n.split(' '); let melhor = null;
  for (const [k, c] of GEO_IDX) { const ks = k.split(' '); if (ps.every((p) => ks.includes(p)) && (!melhor || k.length < melhor[0].length)) melhor = [k, c]; }
  return melhor ? {lat: melhor[1][0], lon: melhor[1][1]} : null;
}
async function coordEstacao(nome) {
  const t = coordTabela(nome); if (t) return t;
  const k = 'geo2-' + nome.toUpperCase(); const g = await IDB.get(k).catch(() => null); if (g) { try { return JSON.parse(g); } catch (e) { /* refaz */ } }
  const n = geoNorm(nome);
  const pal = String(nome).replace(/\bV\.\s*N\.\s*/gi, 'Vila Nova de ').replace(/\bS\.\s*/g, 'São ');
  const bocados = pal.split(/\s*-\s*/).filter(Boolean);
  const nomeBate = (r) => { const m = geoNorm(r.name || ''); return !!m && [n, ...bocados.map(geoNorm)].some((p) => p && (m.includes(p) || p.includes(m))); };
  const eEstacao = (r) => ['railway', 'public_transport'].includes(r.category) && ['station', 'halt', 'stop', 'stop_position', 'platform'].includes(r.type);
  for (const q of [...new Set([pal + ' station', ...bocados.map((b) => b + ' station'), 'Estação de ' + pal])]) {
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&countrycodes=pt&accept-language=pt&q=' + encodeURIComponent(q));
      const j = await r.json(); const x = Array.isArray(j) && j.find((y) => eEstacao(y) && nomeBate(y));
      if (x) { const c = {lat: +x.lat, lon: +x.lon}; IDB.set(k, JSON.stringify(c)).catch(() => {}); return c; }
    } catch (e) { /* tenta a seguinte */ }
    await new Promise((ok) => setTimeout(ok, 1100));   // regra do OpenStreetMap: 1 pedido por segundo
  }
  return null;
}
// separador Atrasos: procurar comboio, o comboio escolhido (percurso e mapa), os de Coimbra, e partidas/chegadas por estação
function vistaAtrasos(v) {
  if (S.comboioVer && S.comboioVer.c && S.comboioVer.gps) { vistaSeguir(v); return; }
  v.append(blocoOndeEsta());
  if (S.comboioVer && S.comboioVer.c) vistaComboio(v);
  const q = el('section', {className: 'card pquadro'}); v.append(q); quadroEstacao(q);
  const lg = el('section', {className: 'card plig'}); v.append(lg); caixaLigacoes(lg);
}
const ESTACOES_LOCAIS = () => [...new Set(Object.values(COMBOIOS).flat().map((x) => String(x[0]).replace(/\s*-\s*$/, '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
// estações favoritas: de cada pessoa (guardadas neste telemóvel, por matrícula)
const FAV_K = () => 'fav-estacoes-' + ((S.perfil && S.perfil.matricula) || 'x');
async function lerFavs() { try { const l = JSON.parse(await IDB.get(FAV_K()) || '[]'); return (Array.isArray(l) ? l : []).filter((f) => f && limpo(f.nome, 80)).slice(0, 100).map((f) => ({nome: limpo(f.nome, 80), id: /^\d[\d-]{2,14}$/.test(f.id) ? String(f.id) : null})); } catch (e) { return []; } }
const normEst = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
// caixa pequena que mostra a estação escolhida; ao tocar abre a lista
function campoEstacao(rotulo, nome) {
  return el('button', {type: 'button', className: 'pq-campo'}, el('small', {textContent: rotulo}), el('b', {textContent: nome || 'Escolher…'}));
}
// lista para escolher uma estação: procurar, favoritas, as da nossa escala
function seletorEstacao(favs, gravaFav, aoEscolher) {
  const ehFav = (nome) => favs.some((f) => f.nome.toUpperCase() === nome.toUpperCase());
  const lista = el('div', {className: 'pq-lista'}); const aviso = el('p', {className: 'nota'});
  const busca = el('input', {type: 'search', placeholder: '🔍 Procurar estação…'}); busca.setAttribute('aria-label', 'Procurar estação');
  const coracao = (nome, id) => {
    const b = el('button', {type: 'button', className: 'pq-cor' + (ehFav(nome) ? ' on' : ''), textContent: ehFav(nome) ? '♥' : '♡', 'aria-label': 'Favorita'});
    b.addEventListener('click', (e) => { e.stopPropagation(); const i = favs.findIndex((f) => f.nome.toUpperCase() === nome.toUpperCase()); if (i >= 0) favs.splice(i, 1); else favs.push({nome, id: id || null}); gravaFav(); desenhaLista(ultimos); });
    return b;
  };
  const escolher = async (nome, id) => {
    if (!id) {
      aviso.textContent = 'A procurar ' + nome + '…';
      let r = await chamarIP({acao: 'estacoes', nome: nome.replace(/-[A-Z]$/i, '').slice(0, 40)});
      // a IP não encontra nomes com espaços ("Figueira da Foz"): tenta só com a palavra maior
      if (!((r && r.estacoes) || []).length && /\s/.test(nome.trim())) {
        const w = nome.replace(/-[A-Z]$/i, '').split(/[\s-]+/).sort((a, b) => b.length - a.length)[0];
        if (w && w.length >= 3) r = await chamarIP({acao: 'estacoes', nome: w});
      }
      const sa = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
      const l = (r && r.estacoes) || []; const e = l.find((x) => sa(x.nome) === sa(nome)) || l.find((x) => sa(x.nome).includes(sa(nome))) || l[0];
      if (!e) { aviso.textContent = (r && r.erro) || 'Não encontrei a estação ' + nome + ' na IP.'; return; }
      id = e.id; nome = e.nome || nome;
      const f = favs.find((x) => x.nome.toUpperCase() === nome.toUpperCase()); if (f && !f.id) { f.id = id; gravaFav(); }
    }
    aoEscolher({nome, id});
  };
  const linhaEst = (nome, id) => { const b = el('button', {type: 'button', className: 'pq-l'}, el('span', {textContent: nome}), coracao(nome, id)); b.addEventListener('click', () => escolher(nome, id)); return b; };
  let ultimos = null;
  function desenhaLista(res) {
    ultimos = res; const txt = busca.value.trim().toUpperCase();
    const todas = ESTACOES_LOCAIS().filter((n) => !txt || n.toUpperCase().includes(txt));
    lista.replaceChildren(
      ...(res && res.length ? [el('div', {className: 'pq-h', textContent: 'Resultados da IP'}), el('div', {className: 'pq-g'}, ...res.map((e) => linhaEst(e.nome, e.id)))] : []),
      el('div', {className: 'pq-h', textContent: 'As minhas favoritas'}),
      favs.length ? el('div', {className: 'pq-g'}, ...favs.map((f) => linhaEst(f.nome, f.id))) : el('p', {className: 'nota', textContent: 'Toca no ♡ de uma estação para a pores aqui. As favoritas são só tuas.'}),
      el('div', {className: 'pq-h', textContent: 'Estações da nossa escala'}),
      el('div', {className: 'pq-g dupla'}, ...todas.map((n) => linhaEst(n, null))));
  }
  let tempo = null;
  busca.addEventListener('input', () => { clearTimeout(tempo); desenhaLista(); const t = busca.value.trim(); if (t.length >= 3) tempo = setTimeout(async () => { const r = await chamarIP({acao: 'estacoes', nome: t}); if (busca.value.trim() === t) desenhaLista((r && r.estacoes) || []); }, 500); });
  desenhaLista();
  setTimeout(() => { if (busca.isConnected) busca.focus({preventScroll: true}); }, 50);   // pronto a escrever
  return el('div', {className: 'pq-sel'}, busca, aviso, lista);
}
async function quadroEstacao(sec) {
  const favs = await lerFavs(); const gravaFav = () => IDB.set(FAV_K(), JSON.stringify(favs));
  const sel = S.estSel || null; const tipo = S.estTipo || 'partidas'; const hoje = hojeIso();
  if (!S.estDia || S.estDia < hoje) S.estDia = hoje; const dia = S.estDia;
  const corpo = el('div'); const zona = el('div');
  const campo = campoEstacao('Estação', sel && sel.nome);
  const tTipo = el('div', {className: 'pmd-os pq-t'}, ...[['partidas', 'Partidas'], ['chegadas', 'Chegadas']].map(([k, n]) => { const b = el('button', {type: 'button', className: 'pmd-o' + (k === tipo ? ' on' : ''), textContent: n}); b.addEventListener('click', () => { S.estTipo = k; quadroEstacao(sec); }); return b; }));
  const iDia = el('input', {type: 'date', className: 'pq-dia', value: dia}); iDia.setAttribute('aria-label', 'Dia');
  iDia.addEventListener('change', () => { if (iDia.value) { S.estDia = iDia.value; quadroEstacao(sec); } });
  sec.replaceChildren(el('h2', {textContent: 'Partidas e chegadas', style: 'margin:0 0 8px'}), el('div', {className: 'pq-linha'}, campo, iDia), zona, sel ? tTipo : '', corpo);
  campo.addEventListener('click', () => { if (zona.firstChild) { zona.replaceChildren(); return; } zona.replaceChildren(seletorEstacao(favs, gravaFav, (e) => { S.estSel = e; quadroEstacao(sec); })); });
  if (!sel) { corpo.replaceChildren(el('p', {className: 'nota', textContent: 'Toca na caixa para escolher a estação.'})); return; }
  corpo.replaceChildren(el('p', {className: 'nota', textContent: 'A pedir à IP as ' + tipo + '…'}));
  const agoraHM = () => { const d = new Date(Date.now() - 30 * 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const de0 = dia === hoje ? agoraHM() : '00:00';
  let linhas = [], fimBloco = null, blocos = 0, aviso = '';
  const fichaQ = Math.random().toString(36); sec.dataset.q = fichaQ;
  const auto = setInterval(() => { if (!sec.isConnected || sec.dataset.q !== fichaQ || !corpo.isConnected) { clearInterval(auto); return; } if (!document.hidden && !zona.firstChild && dia === hoje && blocos === 1) { linhas = []; blocos = 0; pedirBloco(dia, de0); } }, 30000);
  await pedirBloco(dia, de0);
  async function pedirBloco(d, de) {
    const r = await chamarIP({acao: 'quadro', estacao: sel.id, tipo, data: d, de, horas: 6});
    if (!r || !r.ok) { if (!linhas.length) corpo.replaceChildren(el('p', {className: 'nota', textContent: (r && r.erro) || 'Sem dados.'})); return; }
    if (String(r.de).slice(0, 10) !== d) aviso = 'A função "atrasos" ainda é a antiga: mostra só hoje. Atualiza-a no Supabase para escolher o dia.';
    const ja = new Set(linhas.map((x) => x.comboio + '|' + x.prog));
    (r.linhas || []).forEach((x) => { if (!ja.has(x.comboio + '|' + x.prog)) linhas.push(x); });
    fimBloco = r.ate; blocos += 1; desenhar();
  }
  function desenhar() {
    const mais = el('button', {type: 'button', className: 'btn plig-ir', textContent: 'Mais comboios'});
    mais.addEventListener('click', () => { if (!fimBloco) return; mais.disabled = true; mais.textContent = 'A carregar…'; pedirBloco(String(fimBloco).slice(0, 10), String(fimBloco).slice(11, 16)); });
    const cab = el('div', {className: 'pq-r pq-cab'}, el('span', {textContent: 'Hora'}), el('span', {textContent: 'Comboio'}), el('span', {textContent: tipo === 'partidas' ? 'Destino' : 'Origem'}), el('span', {textContent: 'Atraso'}));
    corpo.replaceChildren(
      aviso ? el('p', {className: 'nota', textContent: aviso}) : '',
      linhas.length ? el('div', {className: 'pq-lst'}, cab, ...linhas.map((x) => {
        const a = x.atraso; const cor = a == null ? '#9CA3AF' : a <= 0 ? '#4ade80' : a < 5 ? '#facc15' : '#ef4444';
        const b = el('button', {type: 'button', className: 'pq-r' + (x.passou ? ' ok' : '')},
          el('span', {className: 'pq-h1'}, el('b', {textContent: x.prog}), x.real && x.real !== x.prog ? el('small', {style: 'color:' + cor, textContent: x.real}) : ''),
          el('span', {className: 'pq-c'}, el('b', {textContent: x.comboio}), el('small', {textContent: x.tipo})),
          el('span', {className: 'pq-d', textContent: tipo === 'partidas' ? x.destino : x.origem}),
          el('span', {className: 'prc-a', style: 'background:' + cor, textContent: x.passou ? (tipo === 'partidas' ? 'partiu' : 'chegou') : a == null ? '—' : a > 0 ? '+' + a : 'a horas'}));
        b.addEventListener('click', () => { verComboio(x.comboio, dia); });
        return b;
      })) : el('p', {className: 'nota', textContent: 'Sem ' + tipo + ' neste período.'}),
      mais,
      el('p', {className: 'nota', textContent: (dia === hoje ? '● ao vivo · ' : fmtDia(dia) + ' · ') + linhas.length + ' comboios até às ' + String(fimBloco || '').slice(11, 16) + ' · desliza a lista para ver mais'}));
  }
}
// Ligações: comboios diretos de uma estação para outra, no dia e hora escolhidos
async function caixaLigacoes(sec) {
  const favs = await lerFavs(); const gravaFav = () => IDB.set(FAV_K(), JSON.stringify(favs));
  const L = S.lig || (S.lig = {aberta: false, o: null, d: null, res: null});
  const cab = el('h2', {textContent: 'Ligações · de onde para onde?', style: 'margin:0'});   // sempre aberta
  const zona = el('div'); const res = el('div');
  const cO = campoEstacao('Origem', L.o && L.o.nome), cD = campoEstacao('Destino', L.d && L.d.nome);
  const abre = (k) => { if (zona.dataset.k === k) { zona.dataset.k = ''; zona.replaceChildren(); return; } zona.dataset.k = k; zona.replaceChildren(el('div', {className: 'pq-h', textContent: k === 'o' ? 'Escolhe a origem' : 'Escolhe o destino'}), seletorEstacao(favs, gravaFav, (e) => { L[k] = e; L.res = null; caixaLigacoes(sec); })); };
  cO.addEventListener('click', () => abre('o')); cD.addEventListener('click', () => abre('d'));
  const troca = el('button', {type: 'button', className: 'btn plig-tr', textContent: '⇄', 'aria-label': 'Trocar origem e destino'});
  troca.addEventListener('click', () => { [L.o, L.d] = [L.d, L.o]; L.res = null; caixaLigacoes(sec); });
  const hoje = hojeIso(); if (!L.dia || L.dia < hoje) L.dia = hoje;
  const iDia = el('input', {type: 'date', className: 'pq-dia', value: L.dia}); iDia.setAttribute('aria-label', 'Dia');
  const iHora = el('input', {type: 'time', className: 'pq-dia', value: L.hora || ''}); iHora.setAttribute('aria-label', 'A partir das');
  iDia.addEventListener('change', () => { if (iDia.value) { L.dia = iDia.value; L.res = null; } });
  iHora.addEventListener('change', () => { L.hora = iHora.value; L.res = null; });
  const ir = el('button', {type: 'button', className: 'btn pri plig-ir', textContent: 'Ver comboios'});
  ir.addEventListener('click', () => procurar());
  sec.replaceChildren(cab, el('div', {className: 'plig-campos'}, cO, troca, cD), zona,
    el('div', {className: 'pq-linha'}, el('label', {className: 'pq-lab'}, el('small', {textContent: 'Dia'}), iDia), el('label', {className: 'pq-lab'}, el('small', {textContent: 'A partir das'}), iHora)), ir, res);
  if (L.res) desenha(L.res);
  function desenha(lst) {
    if (!lst.length) { res.replaceChildren(el('p', {className: 'nota', textContent: (L.aviso ? L.aviso + ' ' : '') + 'Não há comboios diretos de ' + L.o.nome + ' para ' + L.d.nome + ' neste dia.'})); return; }
    const caixaL = el('div', {className: 'plig-l plig-corre'});
    res.replaceChildren(caixaL);
    caixaL.append(
      el('div', {className: 'plig-r pq-cab'}, el('span', {textContent: 'Parte'}), el('span', {textContent: 'Comboio'}), el('span', {textContent: 'Chega'}), el('span', {textContent: 'Atraso'})),
      ...lst.map((x) => {
        const a = x.atraso; const cor = a == null ? '#9CA3AF' : a <= 0 ? '#4ade80' : a < 5 ? '#facc15' : '#ef4444';
        const hora = (p, r) => el('span', {className: 'pq-h1'}, el('b', {textContent: p}), r && r !== p ? el('small', {style: 'color:' + cor, textContent: r}) : '');
        const b = el('button', {type: 'button', className: 'plig-r'}, hora(x.parte, x.parteReal),
          el('span', {className: 'pq-c'}, el('b', {textContent: x.comboio}), el('small', {textContent: (x.tipo || '') + (x.dur ? ' · ' + hm(x.dur) : '')})),
          hora(x.chega, x.chegaReal),
          el('span', {className: 'prc-a', style: 'background:' + cor, textContent: a == null ? '—' : a > 0 ? '+' + a : 'a horas'}));
        b.addEventListener('click', () => verComboio(x.comboio, x.dia || hojeIso()));
        return b;
      }));
    res.append(el('p', {className: 'nota', textContent: (L.aviso ? L.aviso + ' ' : '') + lst.length + ' comboios diretos neste dia, sem mudar de comboio. Desliza a lista para ver os outros. Toca num para ver onde está.'}));
    // centra no comboio mais próximo da hora pesquisada
    const alvo = L.alvo != null ? L.alvo : (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })();
    const mmx = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : 0; };
    let k = 0, melhor = 1e9; lst.forEach((x, i) => { const dlt = Math.abs(mmx(x.parte) - alvo); if (dlt < melhor) { melhor = dlt; k = i; } });
    const linhas = caixaL.querySelectorAll('.plig-r:not(.pq-cab)'); if (linhas[k]) linhas[k].classList.add('perto');
    requestAnimationFrame(() => { const l = linhas[k]; if (!l) return; caixaL.scrollTop = l.offsetTop - caixaL.clientHeight / 2 + l.offsetHeight / 2; });
  }
  async function procurar() {
    if (!L.o || !L.d) { res.replaceChildren(el('p', {className: 'nota', textContent: 'Escolhe a origem e o destino.'})); return; }
    if (L.o.id === L.d.id) { res.replaceChildren(el('p', {className: 'nota', textContent: 'A origem e o destino são a mesma estação.'})); return; }
    zona.dataset.k = ''; zona.replaceChildren();
    res.replaceChildren(el('p', {className: 'nota', textContent: 'A procurar comboios de ' + L.o.nome + ' para ' + L.d.nome + '…'}));
    const dia = L.dia || hojeIso(); const agora0 = new Date();
    const de = L.hora || (dia === hojeIso() ? String(agora0.getHours()).padStart(2, '0') + ':' + String(agora0.getMinutes()).padStart(2, '0') : '06:00');
    // rápido: partidas da origem e chegadas ao destino (2 pedidos à IP); os comboios que estão nas duas listas são as ligações diretas
    // o dia todo: partidas da origem e chegadas ao destino em blocos de 6 horas, todos ao mesmo tempo
    const blocos = ['00:00', '06:00', '12:00', '18:00'];
    const junta = (rs) => { const ok = rs.filter((r) => r && r.ok); if (!ok.length) return rs[0]; const vistos = new Set(); const linhas = [];
      ok.forEach((r) => (r.linhas || []).forEach((x) => { const k = x.comboio + '|' + x.prog; if (!vistos.has(k)) { vistos.add(k); linhas.push(x); } })); return Object.assign({}, ok[0], {ok: true, linhas}); };
    const [q, qc] = await Promise.all([
      Promise.all(blocos.map((h) => chamarIP({acao: 'quadro', estacao: L.o.id, tipo: 'partidas', data: dia, de: h, horas: 6}))).then(junta),
      Promise.all([...blocos, '23:59'].map((h) => chamarIP({acao: 'quadro', estacao: L.d.id, tipo: 'chegadas', data: dia, de: h, horas: 6}))).then(junta)]);
    if (!q || !q.ok) { res.replaceChildren(el('p', {className: 'nota', textContent: (q && q.erro) || 'Sem dados da IP.'})); return; }
    const cand = (q.linhas || []).slice(0, 200); L.aviso = String(q.de).slice(0, 10) !== dia ? 'A função "atrasos" ainda é a antiga: mostra só hoje. Atualiza-a no Supabase para escolher o dia.' : '';
    const mm0 = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
    if (qc && qc.ok && !L.aviso) {
      const cheg = new Map((qc.linhas || []).map((y) => [String(y.comboio), y]));
      const out0 = [];
      for (const x of cand) {
        const y = cheg.get(String(x.comboio)); if (!y) continue;
        const a = mm0(x.prog), b = mm0(y.prog); const dur = a != null && b != null ? ((b - a) + 1440) % 1440 : null;
        if (dur == null || dur === 0 || dur > 600) continue;
        out0.push({dia, comboio: x.comboio, tipo: x.tipo, parte: x.prog, parteReal: x.real, chega: y.prog, chegaReal: y.real, atraso: x.atraso != null ? x.atraso : y.atraso, dur, ord: a});
      }
      out0.sort((p, s) => p.ord - s.ord); L.alvo = +de.slice(0, 2) * 60 + +de.slice(3, 5);
      L.res = out0; if (sec.isConnected) desenha(out0); return;
    }
    // se a IP não deu as chegadas: o método antigo, comboio a comboio
    const nO = normEst(L.o.nome), nD = normEst(L.d.nome);
    const acha = (ps, alvo, de) => { let i = ps.findIndex((p, k) => k >= de && normEst(p.estacao) === alvo); if (i < 0) i = ps.findIndex((p, k) => k >= de && (normEst(p.estacao).startsWith(alvo + ' ') || alvo.startsWith(normEst(p.estacao) + ' '))); return i; };
    const mm = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
    const alvo0 = +de.slice(0, 2) * 60 + +de.slice(3, 5); const candF = [...cand].sort((x, y) => Math.abs((mm(x.prog) || 0) - alvo0) - Math.abs((mm(y.prog) || 0) - alvo0)).slice(0, 40);
    const out = []; let i = 0;
    const trab = async () => {
      while (i < candF.length) {
        const x = candF[i++]; const r = await atrasoDe(x.comboio, dia); if (!r || !r.ok) continue;
        const ps = r.paragens || []; const iO = acha(ps, nO, 0); if (iO < 0) continue; const iD = acha(ps, nD, iO + 1); if (iD < 0) continue;
        const a = mm(ps[iO].prog), b = mm(ps[iD].prog);
        out.push({dia, comboio: x.comboio, tipo: x.tipo, parte: ps[iO].prog || x.prog, parteReal: ps[iO].real, chega: ps[iD].prog, chegaReal: ps[iD].real, atraso: r.atraso != null ? r.atraso : x.atraso, dur: a != null && b != null ? ((b - a) + 1440) % 1440 : null, ord: mm(x.prog)});
      }
    };
    await Promise.all([trab(), trab(), trab(), trab(), trab()]);
    out.sort((p, s) => p.ord - s.ord); L.alvo = +de.slice(0, 2) * 60 + +de.slice(3, 5);
    L.res = out; if (sec.isConnected) desenha(out);
  }
}
// página do comboio: atraso e onde está, numa linha com as estações
function vistaComboio(v) {
  const mostrarMapa = async (ps, iU) => {
    const mapa = v.querySelector('.pmapa'); if (!mapa || !ps.length) return;
    const chave = ps[Math.max(0, iU)].estacao + '>' + ps[Math.min(ps.length - 1, iU + 1)].estacao;
    if (mapa.dataset.chave === chave && mapa.querySelector('.pm')) return;   // mesmo troço: o comboio continua a andar sozinho
    mapa.dataset.chave = chave;
    mapa.hidden = false; mapa.replaceChildren(el('h2', {textContent: 'Mapa'}), el('p', {className: 'nota', textContent: 'A procurar no mapa…'}));
    const A = ps[Math.max(0, iU)], B = ps[Math.min(ps.length - 1, iU + 1)];
    const ca = await coordEstacao(A.estacao); const cb = A === B ? ca : await coordEstacao(B.estacao);
    if (!ca && !cb) { mapa.replaceChildren(el('h2', {textContent: 'Mapa'}), el('p', {className: 'nota', textContent: 'Não encontrei estas estações no mapa.'})); return; }
    const m = (t) => { const x = /(\d{1,2}):(\d{2})/.exec(t || ''); return x ? +x[1] * 60 + +x[2] : null; };
    const fracAgora = () => {
      const agora = new Date(); const nowM = agora.getHours() * 60 + agora.getMinutes() + agora.getSeconds() / 60;
      const tA = m(A.real || A.prog), tB = m(B.real || B.prog);
      const f = iU < 0 ? 0 : iU >= ps.length - 1 ? 1 : (tA != null && tB != null && tB !== tA ? (((nowM - tA) + 1440) % 1440) / (((tB - tA) + 1440) % 1440) : 0.5);
      return Math.max(0, Math.min(1, f > 1.5 ? 0 : f));
    };
    const a0 = ca || cb, b0 = cb || ca;
    const posEm = (f) => ({lat: a0.lat + (b0.lat - a0.lat) * f, lon: a0.lon + (b0.lon - a0.lon) * f});
    // mapa feito com os quadrados do OpenStreetMap e um comboio por cima
    const Z = 12, T = 256, N = T * 2 ** Z;
    const px = (c) => ({x: (c.lon + 180) / 360 * N, y: (1 - Math.log(Math.tan(c.lat * Math.PI / 180) + 1 / Math.cos(c.lat * Math.PI / 180)) / Math.PI) / 2 * N});
    const P0 = px(posEm(fracAgora())); const tx0 = Math.floor(P0.x / T) - 2, ty0 = Math.floor(P0.y / T) - 2;
    const camada = el('div', {className: 'pm-c', style: 'left:calc(50% - ' + (P0.x - tx0 * T) + 'px);top:calc(50% - ' + (P0.y - ty0 * T) + 'px)'});
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) camada.append(el('img', {src: 'https://tile.openstreetmap.org/' + Z + '/' + (tx0 + i) + '/' + (ty0 + j) + '.png', alt: '', style: 'left:' + i * T + 'px;top:' + j * T + 'px', loading: 'lazy'}));
    const loc = (c) => { const q = px(c); return {x: q.x - tx0 * T, y: q.y - ty0 * T}; };
    const pa = loc(a0), pb = loc(b0);
    const svgL = sv('svg', {class: 'pm-l', width: 5 * T, height: 5 * T});
    svgL.append(sv('line', {x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, stroke: '#ef4444', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': '2 9'}));
    camada.append(svgL);
    for (const [q, nome] of [[pa, A.estacao], [pb, B.estacao]]) camada.append(el('div', {className: 'pm-e', style: 'left:' + q.x + 'px;top:' + q.y + 'px'}, el('i'), el('span', {textContent: nome})));
    // virado para onde vai: o 🚄 olha para a esquerda; para a direita espelha-se, e roda com a linha
    const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI;
    const rodar = pb.x >= pa.x ? 'rotate(' + ang.toFixed(1) + 'deg) scaleX(-1)' : 'rotate(' + (ang - 180).toFixed(1) + 'deg)';
    void rodar; const comboio = el('div', {className: 'pm-t pm-ponto'});   // círculo vermelho com borda preta no lugar do comboio
    camada.append(comboio);
    const poe = () => { const q = loc(posEm(fracAgora())); comboio.style.left = q.x + 'px'; comboio.style.top = q.y + 'px'; };
    poe();
    const caixaM = el('div', {className: 'pm'}, camada, el('div', {className: 'pm-cr', textContent: '© OpenStreetMap'}));
    const P = posEm(fracAgora());
    const link = 'https://www.openstreetmap.org/?mlat=' + P.lat.toFixed(5) + '&mlon=' + P.lon.toFixed(5) + '#map=12/' + P.lat.toFixed(5) + '/' + P.lon.toFixed(5);
    mapa.replaceChildren(el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Mapa', style: 'margin:0'}), el('a', {className: 'nota', href: link, target: '_blank', rel: 'noopener', textContent: 'abrir em grande ›'})),
      caixaM, el('p', {className: 'nota', textContent: (A === B ? 'Em ' + A.estacao : 'A caminho de ' + B.estacao + ', posição estimada pelas horas') + '.'}));
    const relogio = setInterval(() => { if (!comboio.isConnected) { clearInterval(relogio); return; } poe(); }, 1000);   // o comboio anda a cada segundo
  };

  const q = S.comboioVer || {c: '', data: hojeIso()};
  const voltar = el('button', {className: 'btn', type: 'button', textContent: '✕ Fechar comboio'}); voltar.addEventListener('click', () => { S.comboioVer = null; desenhar(); });
  const bAt = el('span', {className: 'pvivo', textContent: '● ao vivo'}); let ultimo = 0, primeira = true;
  const cab = el('section', {className: 'card pcb'}); const linha = el('section', {className: 'card'}); const mapa = el('section', {className: 'card pmapa', hidden: true}); 
  const bGps = el('button', {className: 'btn pri gps-abre', type: 'button', textContent: 'Seguir com o GPS'}); bGps.addEventListener('click', () => { q.gps = true; desenhar(); });
  v.append(el('div', {className: 'pcal-nav'}, voltar, bAt), cab, bGps, linha, mapa);
  const hm2 = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const carregar = async () => {
    if (primeira) cab.replaceChildren(el('h2', {textContent: 'Comboio ' + q.c}), el('p', {className: 'nota', textContent: 'A perguntar à IP…'}));
    let r = await atrasoDe(q.c, q.data);
    if (q.auto) {
      // passou a meia-noite e o comboio partiu ontem: se o de ontem ainda vai a andar e o de hoje ainda não partiu, mostra o de ontem
      q.auto = false;
      if (q.data === hojeIso() && new Date().getHours() < 12) {
        const o = new Date(); o.setDate(o.getDate() - 1);
        const ontem = o.getFullYear() + '-' + String(o.getMonth() + 1).padStart(2, '0') + '-' + String(o.getDate()).padStart(2, '0');
        const anda = (x) => { const p = (x && x.ok && x.paragens) || []; return p.length > 1 && p.some((y) => y.passou) && !p[p.length - 1].passou && !/suprim/i.test(String(x.situacao || '')); };
        const partiu = (x) => ((x && x.ok && x.paragens) || []).some((y) => y.passou);
        const r2 = await atrasoDe(q.c, ontem);
        if (anda(r2) && !partiu(r)) { q.data = ontem; q.ontem = true; r = r2; }
      }
    }
    primeira = false; ultimo = Date.now();
    const plano = (COMBOIOS[q.c] || []).filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i);
    if (!r || !r.ok) {
      cab.replaceChildren(el('h2', {textContent: 'Comboio ' + q.c + ' · ' + fmtDia(q.data)}), el('p', {className: 'nota', textContent: ((r && r.erro) || 'Sem dados da IP.') + (plano.length ? ' Abaixo fica o horário previsto.' : '')}));
      linha.replaceChildren(el('h2', {textContent: 'Horário previsto'}), el('div', {className: 'pln'}, ...plano.map(([est, h]) => el('div', {className: 'pln-p'}, el('i'), el('span', {className: 'pln-e', textContent: est}), el('span', {className: 'pln-h', textContent: h})))));
      return;
    }
    const a = r.atraso; const cor = a == null ? '#9CA3AF' : a <= 0 ? '#4ade80' : a < 5 ? '#facc15' : '#ef4444';
    const ps = r.paragens || []; const iU = ps.map((x) => x.passou).lastIndexOf(true);
    const onde = iU < 0 ? 'Ainda não partiu de ' + (ps[0] ? ps[0].estacao : r.origem) : iU >= ps.length - 1 ? 'Chegou a ' + ps[ps.length - 1].estacao : 'Entre ' + ps[iU].estacao + ' e ' + ps[iU + 1].estacao;
    cab.replaceChildren(
      el('div', {className: 'pom-cab'}, el('div', {}, el('div', {className: 'nota', textContent: [r.tipo, fmtDia(q.data) + (q.ontem ? ' (partiu ontem)' : '')].filter(Boolean).join(' · ')}), el('h2', {textContent: 'Comboio ' + q.c, style: 'margin:0'})), el('span', {className: 'pfonte h102', textContent: 'IP · tempo real'})),
      el('div', {className: 'pcb-a', style: 'color:' + cor, textContent: a == null ? '—' : a > 0 ? '+' + a + ' min' : a < 0 ? a + ' min' : 'A horas'}),
      el('div', {className: 'pcb-o', textContent: '🚆 ' + onde}),
      el('div', {className: 'nota', textContent: [r.situacao, (r.origem || '') + ' → ' + (r.destino || '')].filter(Boolean).join(' · ')}));
    // percurso numa caixa que corre para cima e para baixo, centrada no comboio (5 estações para cada lado)
    const caixaP = el('div', {className: 'pln-box'}); let alvo = null;
    const pln = el('div', {className: 'pln'}, ...ps.flatMap((x, i) => {
      const at = x.atraso; const c2 = at == null ? '' : at <= 0 ? '#4ade80' : at < 5 ? '#facc15' : '#ef4444';
      const linhaP = el('div', {className: 'pln-p' + (x.passou ? ' ok' : '') + (i === 0 ? ' ini' : '') + (i === ps.length - 1 ? ' fim' : '')}, el('i'),
        el('span', {className: 'pln-e', textContent: x.estacao}),
        el('span', {className: 'pln-h'}, el('span', {className: 'pln-pr', textContent: x.prog}), x.real && x.real !== x.prog ? el('b', {style: 'color:' + (c2 || '#fff'), textContent: x.real}) : ''));
      if (i === iU && i < ps.length - 1) { alvo = el('div', {className: 'pln-p agora'}, el('i', {textContent: '🚆'}), el('span', {className: 'pln-e', textContent: 'O comboio está aqui'}), el('span', {className: 'pln-at', style: 'background:' + cor, textContent: a == null ? '' : a > 0 ? '+' + a + ' min' : 'a horas'})); return [linhaP, alvo]; }
      if (iU < 0 && i === 0) alvo = linhaP;
      if (iU >= ps.length - 1 && i === ps.length - 1) alvo = linhaP;
      return [linhaP];
    }));
    caixaP.append(pln);
    linha.replaceChildren(el('div', {className: 'pdet-top'}, el('h2', {textContent: 'Percurso', style: 'margin:0'}), el('span', {className: 'nota', textContent: ps.length + ' estações'})), caixaP);
    requestAnimationFrame(() => { if (alvo) { caixaP.style.scrollBehavior = 'auto'; caixaP.scrollTop = alvo.offsetTop - caixaP.clientHeight / 2 + alvo.clientHeight / 2; caixaP.style.scrollBehavior = ''; } });
    mostrarMapa(ps, iU);
    void hm2;
  };
  carregar();
  // sozinho: dados novos da IP a cada 15 segundos; o relógio do "ao vivo" anda ao segundo
  const auto = setInterval(() => { if (!cab.isConnected) { clearInterval(auto); clearInterval(seg); return; } if (!document.hidden) carregar(); }, 15000);
  const seg = setInterval(() => { if (!bAt.isConnected) { clearInterval(seg); return; } bAt.textContent = '● ao vivo · há ' + Math.round((Date.now() - ultimo) / 1000) + ' s'; }, 1000);
}
// atrasos reais (IP), só quando se carrega no botão
function blocoAtrasos(cbs, data) {
  const caixa = el('div', {className: 'patr'});
  const b = el('button', {type: 'button', className: 'pnotas', textContent: 'ATRASOS EM TEMPO REAL (' + cbs.length + ')'});
  const lista = el('div', {className: 'patr-l'});
  b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'A PERGUNTAR À IP…';
    const rs = await Promise.all(cbs.map((c) => atrasoDe(c, data)));
    lista.replaceChildren(...rs.map((r) => {
      if (!r || !r.ok) return el('div', {className: 'patr-i'}, el('b', {textContent: (r && r.comboio) || '?'}), el('span', {className: 'nota', textContent: (r && r.erro) || 'Sem dados'}));
      const a = r.atraso; const cor = a == null ? '#9CA3AF' : a <= 0 ? '#4ade80' : a < 5 ? '#facc15' : '#ef4444';
      const onde = r.ultima ? 'passou ' + r.ultima.estacao + (r.ultima.real ? ' às ' + r.ultima.real : '') : r.proxima ? 'parte de ' + r.proxima.estacao + ' às ' + r.proxima.prog : '';
      const it = el('button', {type: 'button', className: 'patr-i'}, el('b', {textContent: r.comboio}),
        el('span', {className: 'patr-a', style: 'color:' + cor, textContent: a == null ? '—' : a > 0 ? '+' + a + ' min' : a < 0 ? a + ' min' : 'a horas'}),
        el('span', {className: 'nota', textContent: [r.situacao, onde, r.origem && r.destino ? r.origem + ' → ' + r.destino : ''].filter(Boolean).join(' · ') + ' · ver onde está ›'}));
      it.addEventListener('click', () => verComboio(r.comboio, data)); return it;
    }));
    b.disabled = false; b.textContent = 'ATUALIZAR ATRASOS';
  });
  caixa.append(b, lista);
  return caixa;
}
// ===== Horas dos comboios pela IP (para os depósitos cujos comboios não estão no horário guardado, ex.: Lisboa) =====
// guarda no telemóvel por dia e comboio: {o: origem, d: destino, ps: [[estação, hora], ...]} ou null se a IP não o conhece
const HCB = new Map();
async function horasCb(c, d) {
  const k = d + '|' + c; if (HCB.has(k)) return HCB.get(k);
  const p = (async () => {
    const lk = 'hcb-' + k; const g = licLS(lk); if (g) { try { return JSON.parse(g); } catch (e) { /* pergunta outra vez */ } }
    let r; try { r = await invocarAtrasos({comboio: c, data: d}, 10000); } catch (e) { return null; }
    const x = r && !r.error ? r.data : null; const ps = (x && x.ok && x.paragens) || [];
    const v = ps.length ? {o: x.origem || ps[0].estacao || '', d: x.destino || ps[ps.length - 1].estacao || '', ps: ps.map((y) => [String(y.estacao || ''), String(y.prog || '').slice(0, 5)])} : null;
    if (v) licLS(lk, JSON.stringify(v)); return v;
  })();
  HCB.set(k, p); return p;
}
// estações de Lisboa pelos códigos da escala (o resto fica na primeira/última paragem)
const EST_LX = {SIA: 'Sintra', ORI: 'Oriente', LRO: 'Rossio', CAE: 'Cac', MEL: 'Mele', AZA: 'Azambuja', LSA: 'Santa Ap', ACA: 'Alc', CRI: 'Castanheira', ATE: 'Alverca', PMA: 'Parque', AMM: 'Amadora', ROS: 'Rossio', BAR: 'Barreiro', SET: 'Set', CSO: 'Cais do Sodr', CAS: 'Cascais'};
const nomeEst = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function horaEm(v, cod, primeira) {
  const n = EST_LX[cod]; if (n) { const a = nomeEst(n); const y = v.ps.find((z) => nomeEst(z[0]).includes(a)); if (y && y[1]) return y[1]; }
  const y = primeira ? v.ps[0] : v.ps[v.ps.length - 1]; return y ? y[1] : '';
}
// junta [partida–chegada] a cada comboio de um texto de serviço fora de Coimbra (ex.: "18050 ORI" → "18050 ORI [06:58–07:13]")
async function anotarIP(texto, d, loc) {
  const toks = String(texto || '').split('-'); const cbs = [];
  for (const t of toks) { const m = t.trim().match(/^(PR|RB|ET|RG)?(\d{4,5})(s\/s)?(?:\s+([A-Z]{3}))?/); if (m && !m[1] && !/^[23]\d{4}$/.test(m[2]) && !/\[/.test(t)) cbs.push(m[2]); }
  if (!cbs.length) return texto;
  const hs = new Map(await Promise.all([...new Set(cbs)].map(async (c) => [c, await horasCb(c, d)])));
  let l = loc || null;
  return toks.map((t0) => {
    const t = t0.trim(); const m = t.match(/^(PR|RB|ET|RG)?(\d{4,5})(s\/s)?(?:\s+([A-Z]{3}))?/);
    const lm = t.match(/([A-Z]{3})\s*$/);
    if (!m || m[1] || !hs.get(m[2])) { if (lm) l = lm[1]; return t0; }
    const v = hs.get(m[2]); const a = horaEm(v, l, true); const b = horaEm(v, m[4], false); if (m[4]) l = m[4];
    return t0.replace(t, t + ' [' + a + (b ? '–' + b : '') + ']');
  }).join('-');
}
