// Calendário em carrossel, do agente e do inspetor.
// calendário em carrossel, um mês de cada vez e sem fim, com o dia escolhido por baixo.
// novoMes() dá {celula(td, iso, fora), rodape()}: celula preenche o quadrado e devolve o que `escolher` recebe quando se toca nele.
function calendarioMeses(v, {det, novoMes, escolher, abrirNoEscolhido}) {
  const voltar = el('button', {className: 'btn voltar-b', type: 'button', textContent: '← Voltar ao início'}); voltar.addEventListener('click', () => irPara('inicio'));
  const hoje = hojeIso(); let selHoje = null, atual = null;
  const grelha = el('div', {className: 'pcal-meses'});
  const sel = (item, cel) => { escolher(item); document.querySelectorAll('.pcl td.on').forEach((x) => x.classList.remove('on')); cel.classList.add('on'); };
  const passo = (k) => { const w = grelha.clientWidth; grelha.scrollBy({left: k * w, behavior: 'smooth'}); };
  const bA = el('button', {className: 'btn', type: 'button', textContent: '‹ Anterior'}); bA.addEventListener('click', () => passo(-1));
  const bS = el('button', {className: 'btn', type: 'button', textContent: 'Seguinte ›'}); bS.addEventListener('click', () => passo(1));
  const y0 = +hoje.slice(0, 4), m0 = +hoje.slice(5, 7) - 1;
  const mkMes = (k) => {
    const ano = y0 + Math.floor((m0 + k) / 12), m = ((m0 + k) % 12 + 12) % 12; const mes = novoMes();
    const t = el('table', {className: 'pcl'}); const b = t.createTBody(); cabSemana(b);
    // grelha uniforme: 6 semanas, com os dias dos meses ao lado a cinzento
    const ini = ano + '-' + String(m + 1).padStart(2, '0') + '-01'; const ini0 = somaDias(ini, -new Date(ini + 'T00:00:00Z').getUTCDay()); let tr = null;
    for (let i = 0; i < 42; i++) {
      if (i % 7 === 0) tr = b.insertRow();
      const iso = somaDias(ini0, i); const fora = iso.slice(0, 7) !== ini.slice(0, 7); const td = tr.insertCell();
      td.className = (iso === hoje && !fora ? 'hoje ' : '') + (fora ? 'fora ' : '');
      td.append(el('span', {className: 'n', textContent: String(+iso.slice(8))}));
      const item = mes.celula(td, iso, fora);
      td.addEventListener('click', () => { sel(item, td); det.scrollIntoView({behavior: 'smooth', block: 'nearest'}); });
      if (!fora && iso === (S.calSel || hoje)) selHoje = [item, td];
    }
    const sec = el('section', {className: 'card pmes'}, el('h2', {textContent: MESES[m] + ' ' + ano}), t, mes.rodape());
    if (k === 0) atual = sec;
    return sec;
  };
  let kMin = -12, kMax = 12; for (let k = kMin; k <= kMax; k++) grelha.append(mkMes(k));
  // sem fim: ao chegar perto de uma ponta, acrescenta mais meses
  let ocupado = false;
  grelha.addEventListener('scroll', () => {
    if (ocupado) return; const w = grelha.clientWidth;
    if (grelha.scrollLeft + w > grelha.scrollWidth - 2 * w) { ocupado = true; for (let i = 0; i < 6; i++) grelha.append(mkMes(++kMax)); ocupado = false; }
    else if (grelha.scrollLeft < w) {
      ocupado = true; const sw = grelha.scrollWidth, sl = grelha.scrollLeft; const fr = document.createDocumentFragment();
      for (let i = 0; i < 6; i++) fr.prepend(mkMes(--kMin));
      grelha.style.scrollSnapType = 'none'; grelha.prepend(fr); grelha.scrollLeft = sl + grelha.scrollWidth - sw;
      requestAnimationFrame(() => { grelha.style.scrollSnapType = ''; ocupado = false; });
    }
  }, {passive: true});
  v.append(el('div', {className: 'pcal-nav'}, bA, voltar, bS), grelha, el('section', {className: 'card pcal-dc'}, det));
  // repete umas vezes enquanto a página assenta (num telemóvel lento ficava noutro mês)
  let mexeu = false; ['touchstart', 'pointerdown', 'wheel'].forEach((ev) => grelha.addEventListener(ev, () => { mexeu = true; }, {passive: true}));
  const irAtual = () => { const a = (abrirNoEscolhido && selHoje && selHoje[1].closest('section')) || atual; if (!a || mexeu || !grelha.isConnected) return; ocupado = true; grelha.style.scrollSnapType = 'none'; grelha.scrollLeft = a.offsetLeft - grelha.offsetLeft; requestAnimationFrame(() => { grelha.style.scrollSnapType = ''; ocupado = false; }); };
  ocupado = true; requestAnimationFrame(irAtual); [150, 450, 1000].forEach((t) => setTimeout(irAtual, t));
  if (selHoje) sel(...selHoje); else det.replaceChildren(el('p', {className: 'nota', textContent: 'Escolhe um dia.'}));
}
function vistaCalendario(v) {
  const mat = S.perfil.matricula; const base = baseEscala(mat);
  if (!base) {
    const voltar = el('button', {className: 'btn voltar-b', type: 'button', textContent: '← Voltar ao início'}); voltar.addEventListener('click', () => irPara('inicio'));
    v.append(el('section', {className: 'card'}, voltar, el('p', {className: 'lead', textContent: 'Ainda não há mapas H102 com o teu nome para saber a tua posição na escala.'}))); return;
  }
  const det = el('div', {className: 'pcal-det'});
  const novoMes = () => {
    const sits = new Map();   // situações do mês, para a legenda por baixo
    return {
      celula(td, iso, fora) {
        const p = diaPrevisto(mat, iso, base);
        td.style.setProperty('--c', semAzul(corDia(p))); td.className += p.real ? 'real' : p.alterado ? 'alt' : ''; const escrito = escritoCurto(p); if (escrito) td.classList.add('nt'); if (ehDescanso(p)) td.classList.add('desc'); else if (eraFolga(p) || ehFeriado(iso, minhaCat())) td.classList.add('folga');
        td.append(rotCal(rotNos(p)));
        const st = fora ? '' : situacaoDia(p); if (st) sits.set(siglaSit(st), st);
        const rp = siglaRepouso(p); if (rp) td.append(el('span', {className: 'prep-s', textContent: rp}));
        if (escrito) { td.append(el('span', {className: 'nt-t', textContent: escrito.slice(0, 40)})); td.title = escrito; }
        return p;
      },
      rodape: () => sits.size ? el('p', {className: 'nota leg-sit'}, ...[...sits].map(([s, n]) => el('span', {}, el('b', {textContent: s}), ' ' + n))) : ''
    };
  };
  calendarioMeses(v, {det, novoMes, escolher: (p) => det.replaceChildren(detalheDia(p, true))});
}
