// Carrossel nas faixas que deslizam para o lado.
// Carrossel nos menus que deslizam na horizontal: o que está ao centro fica maior e destacado, os vizinhos mais pequenos e
// esbatidos, com reflexo por baixo e pontinhos a indicar a posição (tocar num pontinho leva lá). Só liga quando a faixa
// corre mesmo (tem mais do que cabe); se deixar de correr, volta ao normal.
const CARR_SEL = '#menu-barra, .psemana, .pfaixa, .pom-tira, .pq-tab, .psv-grelha, .pq-g';
const CARR_MAX_PTS = 13;
// colunas da faixa pela posição (numa grelha os cartões podem vir por linhas): lista das posições à esquerda, sem repetidos
function carrCols(c) { return [...new Set([...c.children].map((x) => x.offsetLeft))].sort((a, b) => a - b); }
function carrGrupos(c) { return (c._cols || []).length || c.children.length; }
function carrDaCol(c, g) { const l = (c._cols || [])[g]; return l === undefined ? c.children[g] : [...c.children].find((x) => x.offsetLeft === l); }
function carrPts(c) {
  let p = c._carrPts;
  if (!p || p.previousElementSibling !== c) { if (p) p.remove(); p = el('div', {className: 'carr-pts'}); p.setAttribute('aria-hidden', 'true'); c.after(p); c._carrPts = p; }
  if (c.classList.contains('psemana')) {   // na faixa dos dias: em vez dos pontinhos, uma casa que volta ao dia de hoje
    if (!p.classList.contains('casa')) {
      p.classList.add('casa'); p.removeAttribute('aria-hidden');
      const b = el('button', {type: 'button', className: 'btn carr-casa', title: 'Voltar a hoje'}); b.setAttribute('aria-label', 'Voltar ao dia de hoje');
      b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/></svg>';
      b.addEventListener('click', () => { const h = c.querySelector(':scope>.hoje'); if (!h) return; if (!h.classList.contains('on')) h.click(); else carrCentrar(c, h); });
      p.replaceChildren(b);
    }
    return p;
  }
  const n = carrGrupos(c), k = Math.min(n, CARR_MAX_PTS);
  if (p.children.length !== k) {
    p.replaceChildren(...Array.from({length: k}, (_, j) => { const i = el('i'); i.addEventListener('click', () => { const g = n <= k ? j : j <= 1 ? j : j >= k - 2 ? n - (k - j) : 2 + Math.round((j - 2) * (n - 5) / Math.max(k - 5, 1)); const alvo = carrDaCol(c, g); if (alvo) carrCentrar(c, alvo); }); return i; }));
  }
  return p;
}
function carrCentrar(c, alvo) { const fa = c.getBoundingClientRect(), cr = alvo.getBoundingClientRect(); c.scrollBy({left: (cr.left + cr.width / 2) - (fa.left + fa.width / 2), behavior: 'smooth'}); }
function carrDesenhar(c) {
  c._carrRaf = 0;
  if (!c.classList.contains('carr')) return;
  const fa = c.getBoundingClientRect(), meio = fa.left + fa.width / 2, meia = Math.max(fa.width / 2, 1);
  let melhor = null, dMin = Infinity;
  [...c.children].forEach((x) => {
    const r = x.getBoundingClientRect(); const d = (r.left + r.width / 2 - meio) / meia; const a = Math.min(Math.abs(d), 1);
    const h = Math.max(x.offsetHeight, 1), cresce = c._grelha ? .05 : c.id === 'menu-barra' ? .07 : Math.min(.16, 22 / h), encolhe = Math.min(.24, 90 / h);   // cartões altos crescem e encolhem menos (não ficam cortados)
    x.style.setProperty('--cs', (1 + cresce - a * (cresce + encolhe)).toFixed(3)); x.style.setProperty('--co', (1 - a * .6).toFixed(3)); x.style.setProperty('--cy', (c._grelha ? 0 : (c.id === 'menu-barra' ? -2 : -6) * (1 - Math.min(a * 3, 1))).toFixed(1) + 'px');
    if (Math.abs(d) < dMin) { dMin = Math.abs(d); melhor = x; }
  });
  const xm = melhor ? melhor.getBoundingClientRect().left : 0;   // numa grelha fica destacada a coluna toda do meio
  [...c.children].forEach((x) => x.classList.toggle('carr-c', !!melhor && (x === melhor || (c._grelha && Math.abs(x.getBoundingClientRect().left - xm) < 3))));
  const p = carrPts(c), n = carrGrupos(c), k = p.children.length, g = Math.max(0, (c._cols || []).indexOf(melhor ? melhor.offsetLeft : -1));
  // pontinhos: os dois primeiros e os dois últimos são exatos (o 2.º cartão/coluna acende o 2.º ponto); o meio é proporcional
  const on = n <= k ? g : g <= 1 ? g : g >= n - 2 ? k - (n - g) : 2 + Math.round((g - 2) * (k - 5) / Math.max(n - 5, 1));
  if (!p.classList.contains('casa')) [...p.children].forEach((i, j) => i.classList.toggle('on', j === on));
}
function carrPedir(c) { if (!c._carrRaf) c._carrRaf = requestAnimationFrame(() => carrDesenhar(c)); }
function carrDesligar(c) {
  c.classList.remove('carr'); c.style.paddingLeft = c.style.paddingRight = ''; c._carrW = null;
  [...c.children].forEach((x) => { x.style.flex = ''; x.style.removeProperty('--cs'); x.style.removeProperty('--co'); x.classList.remove('carr-c'); });
  if (c._carrPts) { c._carrPts.remove(); c._carrPts = null; }
}
function carrAtualizar(c) {
  if (!c.isConnected) return;
  const cs = getComputedStyle(c);
  const horizontal = ((cs.display.includes('flex') && cs.flexDirection.startsWith('row')) || (cs.display.includes('grid') && cs.gridAutoFlow.startsWith('column'))) && /auto|scroll/.test(cs.overflowX) && c.children.length > 1 && c.offsetParent !== null;
  if (!c._carrLigado) { c._carrLigado = true; c.addEventListener('scroll', () => carrPedir(c), {passive: true}); }
  if (!horizontal) { if (c.classList.contains('carr')) carrDesligar(c); return; }
  // espaço nas pontas para o primeiro e o último também poderem ficar ao centro
  const f = c.firstElementChild, u = c.lastElementChild;
  const corre = c.scrollWidth - (parseFloat(c.style.paddingLeft) || 0) - (parseFloat(c.style.paddingRight) || 0) > c.clientWidth + 4;
  if (!corre && !c.classList.contains('carr')) return;
  c.classList.add('carr'); c._grelha = cs.display.includes('grid');
  if (cs.display.includes('flex')) {   // larguras em % ficam como eram sem o espaço das pontas (senão os cartões encolhem)
    const larg = c.clientWidth - (parseFloat(c.style.paddingLeft) || 0) - (parseFloat(c.style.paddingRight) || 0);
    if (c._carrW !== larg || c._carrN !== c.children.length || c._carrIni !== c.firstElementChild) {
      c.style.paddingLeft = c.style.paddingRight = ''; [...c.children].forEach((x) => { x.style.flex = ''; });
      const ws = [...c.children].map((x) => x.offsetWidth);   // offsetWidth não conta com a escala (que pode estar a meio da animação)
      [...c.children].forEach((x, i) => { x.style.flex = '0 0 ' + ws[i].toFixed(1) + 'px'; });
      c._carrW = c.clientWidth; c._carrN = c.children.length;
    }
  }
  c.style.paddingLeft = Math.max(4, (c.clientWidth - f.offsetWidth) / 2) + 'px';
  c.style.paddingRight = Math.max(4, (c.clientWidth - u.offsetWidth) / 2) + 'px';
  c._cols = carrCols(c);
  if (c._carrIni !== c.firstElementChild) {   // primeira vez (ou faixa refeita): o escolhido começa ao centro
    c._carrIni = c.firstElementChild;
    let esc = c.querySelector(':scope>[aria-selected="true"]') || c.querySelector(':scope>.on') || c.querySelector(':scope>.hoje') || c.querySelector(':scope>.psv.agora');   // Serviço: cada período abre em quem está ao serviço agora
    if (!esc) {   // sem escolhido: abre já no segundo (cartões dos dois lados, sem vazio à esquerda); numa grelha, na segunda coluna
      esc = c._grelha ? carrDaCol(c, Math.min(1, c._cols.length - 1)) : c.firstElementChild;   // a grelha Todos A-Z abre na 2.ª coluna; as listas (Noite, Manhã, Repousos) no primeiro
    }
    if (esc) { const fa = c.getBoundingClientRect(), cr = esc.getBoundingClientRect(); c.scrollLeft += (cr.left + cr.width / 2) - (fa.left + fa.width / 2); }
    carrDesenhar(c);   // logo com os pontinhos, para o que está por baixo não descer depois
    return;
  }
  carrPedir(c);
}
(() => {
  let pendente = false;
  const varrer = () => {
    pendente = false;
    document.querySelectorAll(CARR_SEL).forEach(carrAtualizar);
    document.querySelectorAll('.carr-pts').forEach((p) => { const c = p.previousElementSibling; if (!c || !c.classList.contains('carr')) p.remove(); });
  };
  const pedir = () => { if (!pendente) { pendente = true; requestAnimationFrame(varrer); } };
  // página ou caixa principal refeita: monta os carrosséis antes de aparecer (senão o que está por baixo descia logo a seguir)
  const principal = (t) => t.id === 'vista' || (t.parentElement && t.parentElement.id === 'vista');
  new MutationObserver((ms) => {
    const l = ms.filter((m) => !(m.target.closest && m.target.closest('.carr-pts')));
    if (l.some((m) => m.type === 'childList' && principal(m.target))) varrer(); else if (l.length) pedir();
  }).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']});
  addEventListener('resize', pedir);
  document.addEventListener('DOMContentLoaded', pedir); pedir();
})();
