// Material (Maquinistas de Porto São Bento): ler o mapa da chefia e mostrar as UME.
// ================= MATERIAL (só Maquinistas de Porto São Bento) =================
// O mapa "Rotação de Transição" que a chefia envia (PDF ou fotografia): em cada comboio, a UME/UTE, a linha e o comboio em que o material chegou.
const veMaterial = () => minhaCat() === 'maq-porto-sbento' || !!(S.perfil && S.perfil.admin_geral);
const MAT = {linhas: null, quando: 0};
async function materialLer(forcar) {
  if (!forcar && MAT.linhas && Date.now() - MAT.quando < 120000) return MAT.linhas;
  const { data, error } = await sb.from('material_rotacao').select('data,de,ordem,seccao,chegada,ume,partida_rot,partida,linha,carregado_nome,criado')
    .gte('data', somaDias(hojeIso(), -3)).lte('data', somaDias(hojeIso(), 7)).order('data').order('ordem');
  if (error) throw error;
  MAT.linhas = data || []; MAT.quando = Date.now(); return MAT.linhas;
}
// números de comboio que a pessoa faz num dia (pelo H102 ou, sem H102, pela escala com as alterações)
function materialMeusComboios(d) {
  if (!S.perfil || !S.perfil.matricula) return new Set();
  let txt = '';
  try {
    const p = diaPrevisto(S.perfil.matricula, d);
    if (p && !p.sit) txt = p.real ? [p.real.servico, p.real.comboios].join(' ') : (p.partes || []).map((x) => x.servico).join(' ');
    if (!p) { const r = S.dados.find((x) => x.matricula === S.perfil.matricula && x.data === d); if (r) txt = [r.servico, r.comboios].join(' '); }
  } catch (e) { /* sem escala */ }
  return new Set(String(txt || '').match(/(?<![\d:])\d{3,6}(?![\d:])/g) || []);
}
// junta as UME do mesmo comboio (unidades duplas) numa só linha
// alterado (a vermelho no mapa da chefia): a partida a realizar não é a que a rotação previa ("0" = sem partida prevista)
const matRot = (v) => { const t = String(v || '').trim(); return t === '0' ? '' : t; };
const materialAlterado = (l) => matRot(l.partida_rot) !== String(l.partida || '').trim();
const matNum = (p) => /^\d+$/.test(String(p || '').trim());
function materialAgrupar(linhas) {
  const m = new Map();
  for (const l of linhas) {
    // "Reserva" (ou outro texto) não junta unidades de secções diferentes
    const k = l.data + '|' + l.partida + (matNum(l.partida) ? '' : '|' + l.seccao + '|' + l.ume);
    if (!m.has(k)) m.set(k, {data: l.data, partida: l.partida, seccao: l.seccao, umes: [], linhas: [], chegadas: [], rots: [], alt: false});
    const g = m.get(k); const add = (a, v) => { if (v && !a.includes(v)) a.push(v); };
    add(g.umes, l.ume); add(g.linhas, l.linha); add(g.chegadas, matRot(l.chegada)); add(g.rots, matRot(l.partida_rot));
    if (materialAlterado(l)) g.alt = true;
  }
  return [...m.values()];
}
const matNome = (p) => matNum(p) ? 'Comboio ' + p : p;
const matSelo = (g) => g.alt ? el('span', {className: 'mat-alt', textContent: 'ALTERADO'}) : '';
const materialChegada = (g) => el('div', {className: 'mat-l' + (g.alt ? ' alt' : '')}, el('div', {className: 'mat-t'}, 'O teu comboio ', el('b', {textContent: g.chegadas.join(' e ')}), ' (', el('span', {className: 'mat-u', textContent: g.umes.join(' + ')}), ') segue como ', el('b', {textContent: g.partida}), matSelo(g), g.linhas.length ? ' — linha ' + g.linhas.join(' / ') : ''));
function materialCartao(g, extra) {
  return el('div', {className: 'mat-l' + (g.alt ? ' alt' : '')},
    el('div', {className: 'mat-t'}, el('b', {textContent: matNome(g.partida)}), matSelo(g), ' — ', el('span', {className: 'mat-u', textContent: g.umes.join(' + ') || '?'}), g.linhas.length ? el('span', {textContent: ' — linha '}) : '', g.linhas.length ? el('b', {className: 'mat-li', textContent: g.linhas.join(' / ')}) : ''),
    g.chegadas.length ? el('div', {className: 'mat-c', textContent: 'Material chegou em ' + g.chegadas.join(' e ')}) : '',
    g.alt ? el('div', {className: 'mat-c mat-ar', textContent: g.rots.length ? 'Pela rotação ia para ' + g.rots.join(' e ') : 'Pela rotação não tinha partida'}) : '',
    extra ? el('div', {className: 'nota', textContent: extra}) : '');
}
// as linhas do mapa que tocam nos comboios da pessoa nesse dia
function materialDaPessoa(linhas, d) {
  const meus = materialMeusComboios(d); if (!meus.size) return {parte: [], chega: []};
  const doDia = linhas.filter((l) => l.data === d);
  const parte = materialAgrupar(doDia.filter((l) => meus.has(l.partida)));
  const chega = materialAgrupar(doDia.filter((l) => meus.has(l.chegada) && !meus.has(l.partida)));
  return {parte, chega};
}
// no horário de um dia (meu ou de um colega): o material de cada comboio desse serviço, pela ordem do serviço
function blocoMaterial(texto, d) {
  const caixa = el('div', {className: 'mat-hor', hidden: true});
  if (!veMaterial() || !d) return caixa;
  const txt = String(texto || '');
  const cbs = new Set(txt.match(/(?<![\d:])\d{3,6}(?![\d:])/g) || []); if (!cbs.size) return caixa;
  materialLer().then((linhas) => {
    const doDia = linhas.filter((l) => l.data === d); if (!doDia.length) return;
    const ord = (g) => { const i = txt.search(new RegExp('(?<![\\d:])' + (g.chegadas.find((c) => cbs.has(c) && !cbs.has(g.partida)) || g.partida) + '(?![\\d:])')); return i < 0 ? 1e9 : i; };
    const parte = materialAgrupar(doDia.filter((l) => cbs.has(l.partida)));
    const chega = materialAgrupar(doDia.filter((l) => cbs.has(l.chegada) && !cbs.has(l.partida)));
    const itens = [...parte.map((g) => [ord(g), materialCartao(g)]),
      ...chega.map((g) => [ord(g), el('div', {className: 'mat-l' + (g.alt ? ' alt' : '')}, el('div', {className: 'mat-t'}, 'O ', el('b', {textContent: g.chegadas.join(' e ')}), ' (', el('span', {className: 'mat-u', textContent: g.umes.join(' + ')}), ') segue como ', el('b', {textContent: matNome(g.partida)}), matSelo(g), g.linhas.length ? ' — linha ' + g.linhas.join(' / ') : ''))])];
    if (!itens.length) return;
    itens.sort((a, b) => a[0] - b[0]);
    caixa.replaceChildren(el('div', {className: 'mat-ht', textContent: 'Material · rotação de ' + fmtDia(d)}), ...itens.map((x) => x[1]));
    caixa.hidden = false;
  }).catch(() => { /* sem material */ });
  return caixa;
}
// caixa no Início: o material dos comboios de hoje (e de amanhã, se já houver mapa)
async function materialInicio(caixa) {
  let linhas; try { linhas = await materialLer(); } catch (e) { return; }
  const out = [];
  for (const [d, rot] of [[hojeIso(), 'Hoje'], [somaDias(hojeIso(), 1), 'Amanhã']]) {
    const {parte, chega} = materialDaPessoa(linhas, d); if (!parte.length && !chega.length) continue;
    out.push(el('div', {className: 'mat-dia', textContent: rot + ' · ' + fmtDia(d)}), ...parte.map((g) => materialCartao(g)),
      ...chega.map(materialChegada));
  }
  if (out.length) caixa.replaceChildren(el('h2', {textContent: 'O teu material'}), ...out);
}
// lê a tabela a partir de palavras com posição: {t, x, y, w, h, c (confiança 0-100), p (leitura)}
function materialTabela(ws) {
  ws = ws.filter((w) => w.t && String(w.t).trim()).map((w) => ({...w, t: String(w.t).trim()}));
  const cx = (w) => w.x + w.w / 2, cy = (w) => w.y + w.h / 2;
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  // datas: "de 15/12/2026 para 16/12/2026" -> o mapa vale para o segundo dia
  const iso = (s) => { const [d, m, y] = s.split('/'); return y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'); };
  const vistas = []; for (const w of [...ws].sort((a, b) => a.y - b.y || a.x - b.x)) for (const m of w.t.match(/\d{1,2}\/\d{1,2}\/20\d\d/g) || []) if (!vistas.includes(iso(m))) vistas.push(iso(m));
  vistas.splice(2); const de = vistas.length > 1 ? vistas[0] : null, para = vistas.length ? vistas[vistas.length - 1] : null;
  // as tabelas encontram-se pelos números: em cada linha, UME (4 algarismos) seguida de dois comboios (partida por rotação e partida a realizar)
  const nums = ws.filter((w) => /^\d{3,6}$/.test(w.t));
  const hNum = med(nums.filter((w) => w.t.length >= 4).map((w) => w.h)) || 10;
  const ancoras = [];
  for (const u of nums.filter((w) => w.t.length === 4)) {
    const dir = nums.filter((w) => w !== u && w.t.length >= 4 && Math.abs(cy(w) - cy(u)) < hNum * 0.8 && cx(w) > cx(u) && cx(w) - cx(u) < u.w * 10).sort((a, c) => cx(a) - cx(c));
    const so = []; for (const w of dir) if (!so.some((o) => Math.abs(cx(o) - cx(w)) < u.w * 0.6)) so.push(w);
    if (so.length >= 2 && cx(so[1]) - cx(so[0]) > u.w * 0.8) ancoras.push({ume: cx(u), real: cx(so[1]), y: cy(u)});
  }
  const blocos = [];
  for (const a of ancoras.sort((p, q) => p.y - q.y)) {
    const d = a.real - a.ume;
    let b = blocos.find((o) => Math.abs(o.ume - a.ume) < d * 0.3 && Math.abs(o.real - a.real) < d * 0.3 && a.y - o.yMax < hNum * 9 &&
      !ws.some((w) => /[A-Za-zÀ-ú]{4}/.test(w.t) && cy(w) > o.yMax + hNum * 0.5 && cy(w) < a.y - hNum * 0.5 && cx(w) > o.ume - d && cx(w) < o.real + d));
    if (!b) { b = {as: [], yMin: a.y, yMax: a.y}; blocos.push(b); }
    b.as.push(a); b.yMax = a.y; b.ume = med(b.as.map((x) => x.ume)); b.real = med(b.as.map((x) => x.real));
  }
  // tira leituras falsas: distância UME→partida muito diferente do normal, ou tabela por cima de outra com mais linhas
  const dTip = med(ancoras.map((a) => a.real - a.ume));
  const bons = blocos.filter((b) => Math.abs((b.real - b.ume) - dTip) < dTip * 0.25);
  const sobra = bons.filter((b) => !bons.some((o) => o !== b && o.as.length >= b.as.length && (o.as.length > b.as.length || bons.indexOf(o) < bons.indexOf(b)) &&
    Math.abs(o.ume - b.ume) < dTip * 0.6 && b.yMin <= o.yMax + hNum && b.yMax >= o.yMin - hNum));
  blocos.length = 0; blocos.push(...sobra);
  for (const b of blocos) { b.hy = b.yMin - hNum * 1.5; b.yTopo = b.yMin - hNum * 1.3; }
  const NOMES = [[/bento/i, 'P. S. Bento'], [/penafiel/i, 'Penafiel'], [/braga/i, 'Braga'], [/guimar/i, 'Guimarães'], [/marco|canaves/i, 'Marco de Canaveses'], [/aveiro/i, 'Aveiro'], [/campanh/i, 'Campanhã'], [/contumil/i, 'Contumil'], [/caide/i, 'Caíde'], [/leix/i, 'Leixões']];
  const linhas = [];
  for (const b of blocos) {
    const d = b.real - b.ume; b.d = d;
    b.cols = {chegada: b.ume - 0.52 * d, ume: b.ume, partida_rot: b.ume + 0.46 * d, partida: b.real, linha: b.real + 0.67 * d};
    b.x0 = b.ume - 0.85 * d; b.x1 = b.real + 0.9 * d;
  }
  for (const b of blocos) {
    // fim da tabela: o cabeçalho seguinte que se sobrepõe em x
    const prox = blocos.filter((o) => o !== b && o.hy > b.hy + hNum && Math.abs(o.real - b.real) < b.d * 0.8).sort((a, c) => a.hy - c.hy)[0];
    const yFim = Math.min(prox ? prox.hy - 4.4 * hNum : 1e12, b.yMax + hNum * 6); b.yFim = yFim; b.hNum = hNum;
    // nome da secção: o texto logo acima do cabeçalho
    const cima = ws.filter((w) => cy(w) < b.yMin - hNum * 4 && cy(w) > b.yMin - hNum * 10 && cx(w) > b.x0 && cx(w) < b.x1 && /[a-z]{3}/i.test(w.t) && !/chegada|partida|rota|linha|realiz/i.test(w.t));
    const txt = cima.map((w) => w.t).join(' ');
    const nm = NOMES.find(([re]) => re.test(txt)); const seccao = nm ? nm[1] : txt.replace(/[^A-Za-zÀ-ú. ]/g, '').trim().slice(0, 40);
    // linhas de dados
    const corpo = ws.filter((w) => cy(w) > b.yTopo && cy(w) < yFim && cx(w) > b.x0 && cx(w) < b.x1 && /[\dA-Z]/i.test(w.t) && !/[a-z]{3}/.test(w.t))
      .sort((a, c) => cy(a) - cy(c));
    const grupos = []; for (const w of corpo) { const g = grupos[grupos.length - 1]; if (g && cy(w) - g.y0 < hNum * 1.25) g.ws.push(w); else grupos.push({y0: cy(w), ws: [w]}); }
    for (const g of grupos) {
      const cel = {};
      for (const w of g.ws) {
        let melhor = null, dist = 1e9; for (const [k, x] of Object.entries(b.cols)) { const dd = Math.abs(cx(w) - x); if (dd < dist) { dist = dd; melhor = k; } }
        if (dist > b.d * 0.42 || (melhor === 'linha' && /^\d{4,}$/.test(w.t))) continue;
        (cel[melhor] = cel[melhor] || []).push(w); (b.cxs = b.cxs || {}); (b.cxs[melhor] = b.cxs[melhor] || []).push(cx(w));
      }
      const ler = (k, re) => {
        const ws2 = cel[k] || []; const porP = new Map(); for (const w of ws2) { const p = w.p || 0; if (!porP.has(p)) porP.set(p, []); porP.get(p).push(w); }
        let best = '', bs = -1;
        for (const l of porP.values()) {
          l.sort((a, c) => a.x - c.x); let t = l.map((w) => w.t).join(k === 'linha' ? ' ' : '');
          t = k === 'linha' ? t.toUpperCase().replace(/[|[\]{}()'"`.,;:_~-]/g, '').replace(/\s+/g, '').replace(/^(\d+)([A-Z]+)$/, '$1 $2') : t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/\D/g, '');
          const c = l.reduce((s, w) => s + (w.c == null ? 90 : w.c), 0) / l.length;
          const ok = k === 'linha' ? /^\d{1,2}( ?[A-Z]{1,3})?$/.test(t) : k === 'ume' ? /^\d{3,4}$/.test(t) : /^\d{3,6}$/.test(t);
          const s = (ok ? 100 : 0) + c; if (s > bs) { bs = s; best = t; }
        }
        return best;
      };
      const r = {bloco: blocos.indexOf(b), y: g.y0, seccao, chegada: ler('chegada'), ume: ler('ume'), partida_rot: ler('partida_rot'), partida: ler('partida'), linha: ler('linha')};
      if (/^\d{3,6}$/.test(r.partida)) linhas.push(r);
    }
  }
  for (const b of blocos) { b.cx = {}; for (const k of Object.keys(b.cols)) b.cx[k] = b.cxs && b.cxs[k] && b.cxs[k].length >= 2 ? med(b.cxs[k]) : b.cols[k]; }
  return {de, para, linhas, blocos};
}
// imagem -> duas versões para o OCR: preto e branco (cabeçalhos, datas) e cinzento (números, cada coluna à parte)
function materialPrep(src) {
  const W = src.width, H = src.height; const px = src.getContext('2d').getImageData(0, 0, W, H).data;
  const n = W * H; const sat = new Uint8Array(n), mn = new Uint8Array(n), gray = new Uint8Array(n), azul = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const r = px[j], g = px[j + 1], b = px[j + 2]; const ma = Math.max(r, g, b), mi = Math.min(r, g, b);
    sat[i] = ma - mi; mn[i] = mi; gray[i] = (r * 3 + g * 6 + b) / 10; azul[i] = b > r + 50 && b > g + 30 ? 1 : 0;
  }
  // fração de pixels coloridos (fundo verde/vermelho) à volta de cada ponto
  const fr = (lim, k) => {
    const W1 = W + 1; const ii = new Float64Array(W1 * (H + 1));
    for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += sat[y * W + x] > lim ? 1 : 0; ii[(y + 1) * W1 + x + 1] = ii[y * W1 + x + 1] + s; } }
    const out = new Float32Array(n);
    for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - k), y1 = Math.min(H, y + k + 1); for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - k), x1 = Math.min(W, x + k + 1);
      out[y * W + x] = (ii[y1 * W1 + x1] - ii[y0 * W1 + x1] - ii[y1 * W1 + x0] + ii[y0 * W1 + x0]) / ((y1 - y0) * (x1 - x0)); } }
    return out;
  };
  const f = fr(60, 7);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const cx = c.getContext('2d'); return [c, cx, cx.createImageData(W, H)]; };
  const [cb, xb, ib] = mk(), [cg, xg, ig] = mk();
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const s = sat[i];
    const tinta = (gray[i] < 212 && s < 60) || azul[i] || (s >= 60 && f[i] < 0.3) || (s < 90 && mn[i] > 140 && f[i] > 0.35);
    ib.data[j] = ib.data[j + 1] = ib.data[j + 2] = tinta ? 0 : 255; ib.data[j + 3] = 255;
    const v = f[i] > 0.5 ? Math.max(0, Math.min(255, 255 - (mn[i] - s))) : Math.min(gray[i], mn[i] + 40);
    ig.data[j] = ig.data[j + 1] = ig.data[j + 2] = v; ig.data[j + 3] = 255;
  }
  xb.putImageData(ib, 0, 0); xg.putImageData(ig, 0, 0);
  return {pb: cb, cinza: cg};
}
let TESS = null;
async function materialTesseract(msg) {
  if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => ko(new Error('não foi possível carregar o leitor de imagens (sem rede?)')); document.head.append(s); });
  if (!TESS) { msg('A preparar o leitor (só da primeira vez)…'); TESS = await window.Tesseract.createWorker('eng', 1); }
  return TESS;
}
const tessPalavras = (r, f, dx, dy, p) => { const out = []; for (const b of r.data.blocks || []) for (const pa of b.paragraphs) for (const l of pa.lines) for (const w of l.words) out.push({t: w.text, x: dx + w.bbox.x0 / f, y: dy + w.bbox.y0 / f, w: (w.bbox.x1 - w.bbox.x0) / f, h: (w.bbox.y1 - w.bbox.y0) / f, c: w.confidence, p}); return out; };
const tessLinhas = (r, f, dx, dy) => { const out = []; for (const b of r.data.blocks || []) for (const pa of b.paragraphs) for (const l of pa.lines) out.push({t: l.text.trim(), y: dy + (l.bbox.y0 + l.bbox.y1) / 2 / f, c: l.confidence}); return out; };
// lê um mapa a partir de uma imagem (canvas)
async function materialOCR(origem, msg) {
  // tamanho de trabalho: ~1320 px de largura (o tamanho de uma captura do telemóvel)
  const esc = 1320 / origem.width; const src = document.createElement('canvas'); src.width = Math.round(origem.width * esc); src.height = Math.round(origem.height * esc);
  const sx = src.getContext('2d'); sx.fillStyle = '#fff'; sx.fillRect(0, 0, src.width, src.height); sx.imageSmoothingQuality = 'high'; sx.drawImage(origem, 0, 0, src.width, src.height);
  const w = await materialTesseract(msg);
  msg('A preparar a imagem…'); await new Promise((r) => setTimeout(r, 30));
  const {pb, cinza} = materialPrep(src);
  msg('A ler o mapa… (1/2)');
  await w.setParameters({tessedit_pageseg_mode: '11'});
  const r1 = await w.recognize(pb, {}, {blocks: true, text: false});
  const r2 = await w.recognize(cinza, {}, {blocks: true, text: false});
  const res = materialTabela([...tessPalavras(r1, 1, 0, 0, 1), ...tessPalavras(r2, 1, 0, 0, 2)]);
  if (!res.blocos.length) return res;
  // 2.ª leitura: cada coluna de cada tabela à parte, em cinzento e ao dobro do tamanho (muito mais certa nos números)
  await w.setParameters({tessedit_pageseg_mode: '6'});
  const COLS = ['partida', 'ume', 'chegada', 'partida_rot', 'linha']; let feitas = 0; const total = res.blocos.length * COLS.length;
  for (const [bi, b] of res.blocos.entries()) {
    const minhas = res.linhas.filter((l) => l.bloco === bi);
    const yFim = Math.min(b.yFim, (minhas.length ? Math.max(...minhas.map((l) => l.y)) : b.yTopo) + b.hNum * 3, src.height);
    if (yFim <= b.yTopo) continue;
    for (const k of COLS) {
      msg('A ler o mapa… (2/2) ' + Math.round(++feitas / total * 100) + '%');
      const meia = b.d * (k === 'linha' ? 0.32 : 0.24); const x0 = Math.max(0, Math.round(b.cx[k] - meia)), x1 = Math.min(src.width, Math.round(b.cx[k] + meia));
      const y0 = Math.round(b.yTopo), alt = Math.round(yFim - y0); if (x1 - x0 < 8 || alt < 8) continue;
      const c = document.createElement('canvas'); c.width = (x1 - x0) * 2 + 80; c.height = alt * 2 + 80; const cx = c.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.imageSmoothingQuality = 'high'; cx.drawImage(cinza, x0, y0, x1 - x0, alt, 40, 40, (x1 - x0) * 2, alt * 2);
      const ls = tessLinhas(await w.recognize(c, {}, {blocks: true, text: false}), 2, 0, y0 - 20);
      for (const l of ls) {
        let t = l.t; t = k === 'linha' ? t.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^(\d+)([A-Z]+)$/, '$1 $2') : t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/\D/g, '');
        const ok = k === 'linha' ? /^\d{1,2}( [A-Z]{1,3})?$/.test(t) : k === 'ume' ? /^\d{3,4}$/.test(t) : /^\d{3,6}$/.test(t);
        if (!ok || l.c < 50) continue;
        let alvo = null, dist = b.hNum * 1.4; for (const r of minhas) { const dd = Math.abs(r.y - l.y); if (dd < dist) { dist = dd; alvo = r; } }
        if (alvo) { if (!alvo[k] || t.length >= alvo[k].length) alvo[k] = t; }
        else if (k === 'partida') { const nova = {bloco: bi, y: l.y, seccao: minhas[0] ? minhas[0].seccao : '', chegada: '', ume: '', partida_rot: '', partida: t, linha: ''}; minhas.push(nova); res.linhas.push(nova); }
      }
    }
  }
  return res;
}
// PDF: com texto, lê o texto; sem texto (digitalizado), passa a imagem pelo leitor
async function materialLerFicheiro(f, msg) {
  const pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; await confirmarFicheiro(f, pdf);
  if (pdf) {
    const pdfjs = await carregarPdfjs();
    msg('A ler o PDF…');
    const doc = await pdfjs.getDocument({data: new Uint8Array(await f.arrayBuffer())}).promise;
    const pg = await doc.getPage(1); const vp = pg.getViewport({scale: 1});
    const its = (await pg.getTextContent()).items.filter((i) => i.str && i.str.trim());
    if (its.some((i) => /realiz/i.test(i.str))) {
      const ws = its.map((i) => { const h = i.height || Math.hypot(i.transform[2], i.transform[3]) || 8; return {t: i.str.trim(), x: i.transform[4], y: vp.height - i.transform[5] - h, w: i.width || h * i.str.length * 0.5, h, c: 99, p: 0}; });
      const r = materialTabela(ws); if (r.linhas.length) return r;
    }
    const v2 = pg.getViewport({scale: 1320 / vp.width}); const c = document.createElement('canvas'); c.width = Math.round(v2.width); c.height = Math.round(v2.height);
    await pg.render({canvasContext: c.getContext('2d'), viewport: v2}).promise;
    return materialOCR(c, msg);
  }
  const img = await createImageBitmap(f);
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
  return materialOCR(c, msg);
}
// botão "Material" (mesmas cores do H102) e a página
// botão Material no Início: abre logo a escolha do ficheiro (PDF ou fotografia) e mostra a revisão ali mesmo
// lê o ficheiro escolhido e mostra a revisão em `corpo`; o botão fica parado entretanto
async function materialCarregar(f, botao, estado, corpo) {
  botao.disabled = true; const msg = (t) => { estado.textContent = t; }; let ok = false;
  try {
    const r = await materialLerFicheiro(f, msg);
    msg(''); if (!r.linhas.length) throw new Error('não encontrei a tabela da Rotação de Transição neste ficheiro.');
    materialRever(corpo, r, () => desenhar()); ok = true;
  } catch (e) { msg('Não foi possível ler o mapa: ' + (e.message || e)); }
  botao.disabled = false; return ok;
}
function botaoMaterial(zona) {
  const fi = el('input', {type: 'file', accept: '.pdf,application/pdf,image/*', hidden: true});
  const b = el('button', {className: 'btn pri b-h102', type: 'button', textContent: 'Material'});
  b.addEventListener('click', () => fi.click());
  fi.addEventListener('change', async () => {
    const f = fi.files[0]; fi.value = ''; if (!f) return;
    const caixa = zona || el('div'); if (!zona) b.after(caixa);
    const estado = el('p', {className: 'nota'}); const corpo = el('div');
    caixa.hidden = false; caixa.replaceChildren(estado, corpo);
    if (await materialCarregar(f, b, estado, corpo)) caixa.scrollIntoView({behavior: 'smooth', block: 'start'});
  });
  return el('span', {className: 'mat-b'}, b, fi);
}
function vistaMaterial(v) {
  if (!veMaterial()) { v.append(el('section', {className: 'card'}, el('p', {className: 'lead', textContent: 'O Material só existe para os maquinistas de Porto São Bento.'}))); return; }
  const fi = el('input', {type: 'file', accept: '.pdf,application/pdf,image/*', hidden: true});
  const bc = el('button', {className: 'btn pri b-h102', type: 'button', textContent: 'Carregar o mapa da chefia'});
  const estado = el('div', {className: 'nota'});
  bc.addEventListener('click', () => fi.click());
  const corpo = el('div', {}, el('p', {className: 'nota', textContent: 'A carregar…'}));
  v.append(el('section', {className: 'card pup cafe'}, el('div', {}, el('h2', {textContent: 'Material', style: 'margin:0'}), el('div', {className: 'nota', textContent: 'Rotação de Transição: a UME/UTE e a linha de cada comboio.'})), bc, fi), estado, corpo);
  fi.addEventListener('change', async () => {
    const f = fi.files[0]; fi.value = ''; if (!f) return;
    await materialCarregar(f, bc, estado, corpo);
  });
  materialMostrar(corpo);
}
async function materialMostrar(corpo) {
  let linhas; try { linhas = await materialLer(true); } catch (e) { corpo.replaceChildren(el('p', {className: 'nota', textContent: 'Não foi possível ler o material: ' + (e.message || e)})); return; }
  const dias = [...new Set(linhas.map((l) => l.data))].sort();
  if (!dias.length) { corpo.replaceChildren(el('section', {className: 'card'}, el('p', {className: 'lead', textContent: 'Ainda não há mapa do material. Quem tiver o mapa da chefia carrega-o no botão acima (PDF ou fotografia).'}))); return; }
  const hoje = hojeIso(); if (!S.matDia || !dias.includes(S.matDia)) S.matDia = dias.includes(hoje) ? hoje : (dias.find((d) => d > hoje) || dias[dias.length - 1]);
  const d = S.matDia; const doDia = linhas.filter((l) => l.data === d);
  const chips = el('div', {className: 'pmd-os pq-t'}, ...dias.map((x) => { const b = el('button', {type: 'button', className: 'pmd-o' + (x === d ? ' on' : ''), textContent: (x === hoje ? 'Hoje · ' : x === somaDias(hoje, 1) ? 'Amanhã · ' : '') + fmtDia(x)}); b.addEventListener('click', () => { S.matDia = x; materialMostrar(corpo); }); return b; }));
  const l0 = doDia[0]; const quem = l0 && l0.carregado_nome ? 'Carregado por ' + l0.carregado_nome.split(' ')[0] + ' ' + l0.carregado_nome.split(' ').slice(-1)[0] + ' · ' + new Date(l0.criado).toLocaleString('pt-PT', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '';
  // os meus comboios
  const {parte, chega} = materialDaPessoa(linhas, d);
  const meu = el('section', {className: 'card mat-meu'}, el('h2', {textContent: 'Os teus comboios'}),
    parte.length || chega.length ? '' : el('p', {className: 'nota', textContent: 'Nenhum dos teus comboios deste dia está no mapa.'}),
    ...parte.map((g) => materialCartao(g)),
    ...chega.map(materialChegada));
  // procurar
  const q = el('input', {type: 'search', placeholder: 'Procurar comboio ou UME', className: 'mat-q', inputMode: 'numeric'});
  const lista = el('div', {});
  const nAlt = materialAgrupar(doDia).filter((g) => g.alt).length;
  const bAlt = el('button', {type: 'button', className: 'pmd-o mat-fa', textContent: 'Só os alterados (' + nAlt + ')', hidden: !nAlt});
  bAlt.addEventListener('click', () => { S.matSoAlt = !S.matSoAlt; pintar(); });
  const pintar = () => {
    const t = q.value.replace(/\D/g, ''); bAlt.classList.toggle('on', !!S.matSoAlt);
    const gs = materialAgrupar(doDia.filter((l) => !t || [l.partida, l.ume, l.chegada, l.partida_rot].some((x) => String(x).includes(t)))).filter((g) => !S.matSoAlt || g.alt);
    const porS = new Map(); for (const g of gs) { if (!porS.has(g.seccao)) porS.set(g.seccao, []); porS.get(g.seccao).push(g); }
    lista.replaceChildren(...(gs.length ? [...porS].map(([s, arr]) => el('div', {className: 'mat-s'}, el('div', {className: 'mat-sn', textContent: s || 'Outros'}), ...arr.map((g) => materialCartao(g)))) : [el('p', {className: 'nota', textContent: 'Nada encontrado.'})]));
  };
  q.addEventListener('input', pintar); pintar();
  corpo.replaceChildren(chips, meu, el('section', {className: 'card'}, el('h2', {textContent: 'Mapa de ' + fmtDia(d)}), el('div', {className: 'nota', textContent: (l0 && l0.de ? 'Transição de ' + fmtDia(l0.de) + ' para ' + fmtDia(d) + '. ' : '') + quem}), nAlt ? el('div', {className: 'mat-na'}, el('span', {className: 'mat-alt', textContent: 'ALTERADO'}), ' ' + nAlt + (nAlt === 1 ? ' comboio não segue' : ' comboios não seguem') + ' a rotação normal ', bAlt) : '', q, lista));
}
// rever o que o leitor encontrou antes de gravar (a leitura de fotografias pode trocar números)
function materialRever(corpo, r, feito) {
  const data = el('input', {type: 'date', value: dataOk(r.para) ? r.para : somaDias(hojeIso(), 1)});
  const de = dataOk(r.de) ? r.de : null;
  const cab = ['Secção', 'Chegada', 'UME/UTE', 'Partida por rotação', 'Partida a realizar', 'Linha', ''];
  const tb = el('tbody', {});
  const campos = ['seccao', 'chegada', 'ume', 'partida_rot', 'partida', 'linha'];
  const linhaTr = (l) => { const tr = el('tr', {}); for (const k of campos) { const i = el('input', {maxLength: k === 'seccao' ? 40 : 12, value: limpo(l[k] || '', k === 'seccao' ? 40 : 12), className: 'mat-in mat-' + k, inputMode: k === 'seccao' || k === 'linha' ? 'text' : 'numeric'}); i.dataset.k = k; tr.append(el('td', {}, i)); }
    const x = el('button', {type: 'button', className: 'btn', textContent: '✕', title: 'Apagar linha'}); x.addEventListener('click', () => tr.remove()); tr.append(el('td', {}, x)); return tr; };
  r.linhas.forEach((l) => tb.append(linhaTr(l)));
  const mais = el('button', {type: 'button', className: 'btn', textContent: '+ Linha'}); mais.addEventListener('click', () => tb.append(linhaTr({seccao: (r.linhas[0] || {}).seccao || ''})));
  const gravar = el('button', {type: 'button', className: 'btn pri b-h102', textContent: 'Gravar o mapa'});
  const cancelar = el('button', {type: 'button', className: 'btn', textContent: 'Cancelar'}); cancelar.addEventListener('click', () => materialMostrar(corpo));
  const erro = el('div', {className: 'nota'});
  gravar.addEventListener('click', async () => {
    const linhas = [...tb.rows].map((tr) => Object.fromEntries([...tr.querySelectorAll('input')].map((i) => [i.dataset.k, limpo(i.value, i.maxLength).trim()]))).filter((l) => l.partida);
    if (!dataOk(data.value)) { erro.textContent = 'Falta a data.'; return; }
    if (!linhas.length) { erro.textContent = 'Não há linhas para gravar.'; return; }
    gravar.disabled = true; erro.textContent = 'A gravar…';
    const { error } = await sb.rpc('material_gravar', {p_data: data.value, p_de: dataOk(de) ? de : null, p_linhas: linhas});
    gravar.disabled = false;
    if (error) { erro.textContent = 'Não foi possível gravar: ' + (error.message || error.code); return; }
    S.matDia = data.value; MAT.quando = 0; feito();
  });
  corpo.replaceChildren(el('section', {className: 'card'}, el('h2', {textContent: 'Confere o mapa antes de gravar'}),
    el('p', {className: 'nota', textContent: 'Encontrei ' + r.linhas.length + ' linhas. Compara com o mapa da chefia e corrige o que estiver mal (sobretudo se for uma fotografia). Gravar substitui o mapa que já houver para esse dia.'}),
    el('label', {className: 'mat-dt'}, 'Mapa para o dia ', data, de ? el('span', {className: 'nota', textContent: ' (transição de ' + fmtDia(de) + ')'}) : ''),
    el('div', {className: 'scroll'}, el('table', {className: 'mat-tab'}, el('thead', {}, el('tr', {}, ...cab.map((c) => el('th', {textContent: c})))), tb)),
    el('div', {className: 'mat-bt'}, mais, cancelar, gravar), erro));
}
