// Estado da app (S), depósitos e categorias, contas (admin, inspetor…) e pequenas ajudas usadas em todo o lado.
const $ = (id) => document.getElementById(id);
const S = {perfil: null, dados: [], dia: null, vista: 'agentes', pessoa: null};
// Categorias: Maquinistas / Revisores > depósito > sub-depósito (igual à tabela categorias do Supabase)
const CATS = (() => {
  const c = {maq: ['Maquinistas', null], rev: ['Revisores', null]};
  const deps = [['coimbra', 'Coimbra'], ['lisboa', 'Lisboa'], ['porto', 'Porto'], ['barreiro', 'Barreiro'], ['beja', 'Beja'], ['algarve', 'Faro'], ['regua', 'Régua'], ['entroncamento', 'Entroncamento']];
  const subs = {lisboa: [['rossio', 'Rossio'], ['stapolonia', 'Santa Apolónia']], porto: [['sbento', 'São Bento'], ['contumil', 'Contumil']]};
  for (const g of ['maq', 'rev']) for (const [d, n] of deps) { c[g + '-' + d] = [n, g]; for (const [x, m] of (subs[d] || [])) c[g + '-' + d + '-' + x] = [m, g + '-' + d]; }
  c['maq-aveiro'] = ['Aveiro', 'maq']; c['rev-aveiro'] = ['Aveiro', 'rev'];
  return c;
})();
// número de rotações de cada depósito (o do próprio vem do servidor, em S.nPos); os outros revisores contam 120
const N_ROTACOES = {'rev-lisboa-rossio': 130, 'maq-lisboa-rossio': 150, 'maq-lisboa-stapolonia': 96, 'rev-porto-sbento': 99, 'rev-aveiro': 18, 'maq-porto-sbento': 117};
const minhaCat = () => (S.perfil && S.perfil.categoria) || 'maq-coimbra';
const caminhoCat = (id) => { const r = []; while (id && CATS[id]) { r.unshift(CATS[id][0]); id = CATS[id][1]; } return r; };
const nomeCat = (id) => caminhoCat(id).join(' › ');
const nomeDep = (id) => caminhoCat(id).slice(1).join(' › ') || id;   // só o depósito, sem "Maquinistas" / "Revisores"
// categoria "irmã" do mesmo depósito (Maquinistas de Coimbra <-> Revisores de Coimbra), para ver no Serviço e nos Repousos
const catIrma = () => { const c = minhaCat(); const o = (c.startsWith('maq-') ? 'rev-' : 'maq-') + c.slice(4); return CATS[o] ? o : null; };
const catVer = () => (S.verCat && S.verCat === catIrma() ? S.verCat : minhaCat());
const outraCat = () => catVer() !== minhaCat();
const rpcDiaCat = (d) => outraCat() ? sb.rpc('escala_do_dia_cat', {p_data: d, p_cat: catVer()}) : sb.rpc('escala_do_dia', {p_data: d});
function escolhaCat(aoMudar) {
  const irma = catIrma(); if (!irma) return '';
  const ops = [[minhaCat(), CATS[minhaCat().slice(0, 3)][0]], [irma, CATS[irma.slice(0, 3)][0]]].sort((a, b) => a[0].localeCompare(b[0]));
  return el('div', {className: 'pmd-os pq-t'}, ...ops.map(([id, n]) => { const b = el('button', {type: 'button', className: 'pmd-o' + (catVer() === id ? ' on' : ''), textContent: n}); b.addEventListener('click', () => { S.verCat = id === minhaCat() ? null : id; aoMudar(); }); return b; }));
}
const ecra = (id) => ['ecra-login', 'ecra-pass', 'ecra-app'].forEach((e) => { $(e).hidden = e !== id; });

// ---------- utilitários ----------
// texto que vem de um campo, de um ficheiro ou da rede: sem caracteres de controlo nem invisíveis, e nunca maior do que o limite
const LIXO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;
const limpo = (v, max) => typeof v === 'string' || typeof v === 'number' ? String(v).replace(LIXO, '').slice(0, max).replace(/[\uD800-\uDBFF]$/, '') : '';
// data AAAA-MM-DD que existe mesmo (31/02 não passa), dentro dos limites da base de dados
const DATA_MIN = '2000-01-01', DATA_MAX = '2100-12-31';
const dataOk = (v) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < DATA_MIN || v > DATA_MAX) return false; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; };
const entre = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
// endereço de uma ligação: só páginas, telefone, email e ficheiros feitos aqui; "javascript:" e "data:" ficam sem efeito
const hrefSeguro = (u) => { const t = String(u == null ? '' : u).trim(); try { return /^(https?|tel|mailto|blob):$/.test(new URL(t, location.href).protocol) ? t : '#'; } catch (e) { return '#'; } };
// definições guardadas no telemóvel: só entram as que se conhecem, do tipo certo e com números possíveis
function lerGuardado(padrao, txt) {
  let g = null; try { g = JSON.parse(txt || 'null'); } catch (e) { /* estragado: fica o normal */ }
  const r = {...padrao}; if (!g || typeof g !== 'object') return r;
  for (const k of Object.keys(padrao)) {
    if (typeof g[k] !== typeof padrao[k]) continue;
    if (typeof g[k] === 'number' ? g[k] >= 0 && g[k] <= 100000 : typeof g[k] === 'boolean' || g[k].length <= 40) r[k] = g[k];
  }
  return r;
}
// ficheiro escolhido pela pessoa: tamanho e conteúdo, não só o nome
async function confirmarFicheiro(f, pdf) {
  const nome = limpo(f.name, 80) || 'o ficheiro';
  if (!f.size) throw new Error(nome + ' está vazio.');
  if (f.size > 30e6) throw new Error(nome + ' é demasiado grande (máximo 30 MB).');
  if (pdf) { const ini = new TextDecoder('latin1').decode(await f.slice(0, 1024).arrayBuffer()); if (!ini.includes('%PDF-')) throw new Error(nome + ' não é um PDF.'); }
}
const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); Object.assign(e, props); if (props.href != null) e.href = hrefSeguro(props.href); filhos.forEach((f) => e.append(f)); return e; };
const fmtDia = (iso) => { const [y, m, d] = iso.split('-'); return ['dom','seg','ter','qua','qui','sex','sáb'][new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay()] + ' ' + d + '/' + m; };
const fd = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const num = (v) => Number(v) || 0;
const hm = (m) => { m = Math.round(num(m)); return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
const pt = (v) => (Math.round(v * 10) / 10).toLocaleString('pt-PT');
const trab = (t) => t !== 'Descanso' && t !== 'Ausência' && !String(t).startsWith('Feriado');
const cls = (t) => !t ? '' : t.startsWith('Fim') ? 't-Fim' : t.startsWith('Rotação') ? 't-Rot' : t.startsWith('Feriado') ? 't-Feriado' : t === 'Ausência' ? 't-Ausencia' : 't-' + t;
const FORA_REL = ['9501271', '9009879'];   // Fernando Oliveira e Acácio Tarrafa: com restrições, fora do relatório
// admin geral da CP: tem os mesmos menus de um agente, mais a caixa "Depósito" para ver qualquer depósito CP
const geralAg = () => !!(S.perfil && S.perfil.admin_geral && /^(maq|rev)-/.test(S.perfil.casa || S.perfil.categoria || ''));
const admin = () => !!(S.perfil && (S.perfil.admin || S.perfil.supervisor) && !geralAg() && !insp());   // vê os menus restritos
// conta de inspetor (supervisão, só consulta): menus de agente, depósito fixo, escolhe o colaborador cujas estatísticas vê
const insp = () => !!(S.perfil && S.perfil.inspetor);
// dentro da app SGPC do iPhone: a Apple não deixa mostrar pagamentos fora da App Store (Paga um café, renovar a licença)
const naAppIphone = () => { try { const C = window.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform && C.getPlatform() === 'ios'); } catch (e) { return false; } };
const inspPessoa = () => insp() && S.perfil.matricula !== S.perfil.matInsp;
const dias = () => Array.from(new Set(S.dados.map((r) => r.data))).sort();
const filtra = (rows) => { const q = $('busca').value.trim().toLowerCase(); return q ? rows.filter((r) => r.nome.toLowerCase().includes(q) || String(r.matricula).includes(q)) : rows; };
function tabela(cabecalho, linhas) {
  const t = el('table'); const h = t.createTHead().insertRow();
  cabecalho.forEach((c) => h.append(el('th', {textContent: c})));
  const b = t.createTBody(); linhas.forEach((l) => b.append(l)); return t;
}
function linha(celulas, aoClicar) {
  const tr = el('tr');
  celulas.forEach((c) => { const td = tr.insertCell(); if (c instanceof Node) td.append(c); else if (c && typeof c === 'object') { td.textContent = c.t == null ? '' : String(c.t); if (c.c) td.className = c.c; if (c.title) td.title = c.title; } else td.textContent = c == null ? '' : String(c); });
  if (aoClicar) { tr.style.cursor = 'pointer'; tr.addEventListener('click', aoClicar); }
  return tr;
}

// mosaico de números (Estatísticas, Histórico, Ordenado…); tileNota tem sempre a linha pequena por baixo
const tile = (lbl, val, cor, nota) => el('div', {className: 'tile', style: '--acc:' + cor}, el('div', {className: 'lbl', textContent: lbl}), el('div', {className: 'num', textContent: String(val)}), ...(nota === undefined ? [] : [el('div', {className: 'nota', textContent: nota})]));
const tileNota = (lbl, val, cor, nota) => tile(lbl, val, cor, nota || '');
// primeira hora de um texto ("07:12") em minutos, ou null
const minHora = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const semAc = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// encontra um número de comboio num texto, sem o confundir com parte de outro número
const reComboio = (n) => new RegExp('(^|[^0-9])' + String(n).replace(/[^0-9A-Za-z]/g, '\\$&') + '([^0-9]|$)');
const diaCurto = (iso) => DSEM[new Date(iso + 'T00:00:00Z').getUTCDay()] + ' ' + iso.slice(8) + '/' + iso.slice(5, 7);
const hrefTel = (tel) => 'tel:' + String(tel || '').replace(/[^0-9+]/g, '');
const ligarTel = (tel) => el('a', {href: hrefTel(tel), className: 'ptel', textContent: '📞 ' + tel});
const cabSemana = (corpo) => { const h = corpo.insertRow(); ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach((x) => { const c = h.insertCell(); c.className = 'wd'; c.textContent = x; }); };
// leitor de PDF (só se descarrega quando é preciso)
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
let PDFJS = null;
async function carregarPdfjs() {
  if (!PDFJS) { PDFJS = await import(PDFJS_URL + 'pdf.min.mjs'); PDFJS.GlobalWorkerOptions.workerSrc = PDFJS_URL + 'pdf.worker.min.mjs'; }
  return PDFJS;
}
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
const tip = el('div', {className: 'ptip', hidden: true}); document.body.append(tip);
function dica(alvo, linhas) {
  const mostra = (ev) => { tip.replaceChildren(...linhas().map((l, i) => el(i ? 'div' : 'b', {textContent: l}))); tip.hidden = false;
    const x = (ev.touches ? ev.touches[0].clientX : ev.clientX), y = (ev.touches ? ev.touches[0].clientY : ev.clientY);
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, x + 12) + 'px'; tip.style.top = (y + 14) + 'px'; };
  alvo.addEventListener('mousemove', mostra); alvo.addEventListener('mouseleave', () => { tip.hidden = true; });
}
function legenda(itens) { return el('div', {className: 'pleg'}, ...itens.map(([n, c]) => el('span', {}, el('i', {style: 'background:' + c}), n))); }
const somaDias = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const difDias = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
const hojeIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const DSEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
// posição de referência: o último dia do mapa H102 com número na coluna Rot.
// o modelo da escala (H102.service) é o dos maquinistas de Coimbra: nos outros depósitos não se usa
const escCoimbra = () => minhaCat() === 'maq-coimbra';
// página nova: começa logo no topo (sem deslizar por cima do que ainda está a aparecer)
$('versao').textContent = document.querySelector('meta[name="versao"]').content;
function irTopo() { window.scrollTo({top: 0, behavior: 'instant'}); }
// enquanto carrega outro dia, a caixa mantém a altura que tinha: a página não encolhe nem salta para cima
function segurarAltura(caixa) { const h = caixa.offsetHeight; if (h) caixa.style.minHeight = h + 'px'; return () => { caixa.style.minHeight = ''; }; }
// horas (07:12) a vermelho
function comHoras(t) {
  const f = document.createDocumentFragment(); const re = /\d{1,2}:\d{2}/g; let k = 0, m;
  t = String(t || '');
  while ((m = re.exec(t))) { if (m.index > k) f.append(t.slice(k, m.index)); f.append(el('span', {className: 'hr', textContent: m[0]})); k = m.index + m[0].length; }
  if (k < t.length) f.append(t.slice(k));
  return f;
}
const eur = (n) => (Math.round(n * 100) / 100).toLocaleString('pt-PT', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
// ===== Conta de gestão (perfis.gestor, ex.: gestão do Rossio): na página Início, caixa para escrever o nome de um colaborador
// do depósito (maquinistas e revisores) e ver o serviço de hoje dentro da mesma caixa, só consulta
const gestor = () => !!(S.perfil && S.perfil.gestor);
// põe na caixa de tamanho fixo a maior letra em que o texto cabe; se nem na mais pequena couber, o resto desliza lá dentro
function ajustarLetra(caixa) {
  caixa.classList.remove('cresce', 'rola');
  for (const z of [1.16, 1.08, 1, 0.93, 0.86, 0.8, 0.75, 0.7]) { caixa.style.setProperty('--z', z); if (caixa.scrollHeight <= caixa.clientHeight + 1) return; }
  caixa.classList.add('rola');
}
