// Página Início do agente: Os meus dias e o resumo pessoal.
function blocoEscala(v, mat, soDias, fonte) {   // soDias: só o quadro e a faixa (conta de gestão, dias de um colega)   // fonte: outra escala (a dos inspetores)
  const base = fonte ? null : baseEscala(mat); if (!base && !fonte) return;
  const hoje = hojeIso();
  const diaDe = fonte ? fonte.dia : (iso) => diaPrevisto(mat, iso, base);
  const ph = diaDe(hoje);
  // um mês de dias numa só linha, a deslizar para o lado
  const det = el('div', {className: 'pdet-caixa'});
  // a letra adapta-se à caixa (até 2 tamanhos abaixo ou acima), sem barra de deslizar
  const ZOOMS = [1.16, 1.08, 1, 0.93, 0.86, 0.8, 0.75, 0.7];
  let aAjustar = false;
  const ajustar = () => {
    aAjustar = false; if (!det.isConnected || det.classList.contains('livre')) return;
    det.classList.remove('cresce', 'rola');
    for (const z of ZOOMS) { det.style.setProperty('--z', z); if (det.scrollHeight <= det.clientHeight + 1) return; }
    det.classList.add('rola');   // nem no tamanho mais pequeno cabe: a caixa fica do mesmo tamanho e o resto desliza lá dentro
  };
  const pedirAjuste = () => { if (!aAjustar) { aAjustar = true; requestAnimationFrame(ajustar); } };
  new MutationObserver(pedirAjuste).observe(det, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']});
  if (!window.ajCaixa) addEventListener('resize', () => window.ajCaixa());
  window.ajCaixa = pedirAjuste;
  const faixa = el('div', {className: 'psemana'});
  // dias vizinhos a espreitar dos lados do quadro grande (tocar leva a esse dia)
  const fanE = el('div', {className: 'pdet pdet-fan esq', hidden: true}), fanD = el('div', {className: 'pdet pdet-fan dir', hidden: true});
  const detW = el('div', {className: 'pdet-carr'}, fanE, det, fanD);
  const fanAtual = () => {
    const on = faixa.querySelector('.pdia.on'); const l = [...faixa.children]; const i = l.indexOf(on);
    [[fanE, l[i - 1]], [fanD, l[i + 1]]].forEach(([f, c]) => {
      f.hidden = i < 0 || !c; if (f.hidden) return;
      const r = c.querySelector('.pdia-r');
      f.replaceChildren(el('div', {className: 'fan-d', textContent: (c.querySelector('.pdia-d') || {}).textContent || ''}), el('div', {className: 'fan-r'}, ...(r ? [...r.childNodes].map((n) => n.cloneNode(true)) : [])));
      f.onclick = () => c.click();
    });
    detW.classList.toggle('livre-w', det.classList.contains('livre'));
  };
  new MutationObserver(fanAtual).observe(det, {attributes: true, attributeFilter: ['class']});
  // ao deslizar a faixa dos dias, quando pára, o quadro de cima passa para o dia que ficou ao centro
  // só conta quando é a pessoa a deslizar (dedo, rato ou roda); os deslizes feitos pela página (centrar, voltar a hoje) não mudam o quadro
  { let tPara = 0, peloDedo = false, dedoEmCima = false;
    const fim = () => {
      if (dedoEmCima) return;   // ainda com o dedo na faixa: espera que largue
      peloDedo = false;
      if (!faixa.isConnected || det.classList.contains('livre')) return;
      const fa = faixa.getBoundingClientRect(), meio = fa.left + fa.width / 2;
      let m = null, dm = Infinity; for (const x of faixa.children) { const r = x.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - meio); if (d < dm) { dm = d; m = x; } }
      if (m && !m.classList.contains('on')) m.click();
    };
    const esperar = () => { clearTimeout(tPara); tPara = setTimeout(fim, 250); };
    const comeca = () => { peloDedo = true; dedoEmCima = true; clearTimeout(tPara); }, larga = () => { dedoEmCima = false; if (peloDedo) esperar(); };
    faixa.addEventListener('touchstart', comeca, {passive: true}); faixa.addEventListener('pointerdown', comeca, {passive: true}); faixa.addEventListener('wheel', () => { peloDedo = true; esperar(); }, {passive: true});
    faixa.addEventListener('touchend', larga, {passive: true}); faixa.addEventListener('touchcancel', larga, {passive: true}); faixa.addEventListener('pointerup', larga, {passive: true}); faixa.addEventListener('pointercancel', larga, {passive: true});
    faixa.addEventListener('scroll', () => { if (peloDedo && !dedoEmCima) esperar(); }, {passive: true});
  }
  { const vv = $('vista'); if (vv) vv.classList.add('casa'); }   // ecrã principal (também para admins, cujo data-v não é "inicio")
  const mostra = (p, cart) => { S.iniSel = p.data === hoje ? null : p.data; faixa.querySelectorAll('.pdia.on').forEach((x) => x.classList.remove('on')); if (cart) cart.classList.add('on'); det.replaceChildren(fonte ? fonte.detalhe(p) : detalheDia(p, false)); fanAtual(); if (cart && faixa.isConnected) { const fa = faixa.getBoundingClientRect(), cr = cart.getBoundingClientRect(); faixa.scrollBy({left: (cr.left + cr.width / 2) - (fa.left + fa.width / 2), behavior: 'smooth'}); } };
  let escolhido = null;
  let cHoje = null;
  for (let i = -30; i < 35; i++) {
    const p = i === 0 ? ph : diaDe(somaDias(hoje, i));
    const c = (fonte ? fonte.cartao : cartaoDia)(p, (q) => mostra(q, c)); faixa.append(c);
    if (i === 0) cHoje = c;
    if (p.data === (S.iniSel || hoje)) escolhido = [p, c];
  }
  if (escolhido) mostra(...escolhido);
  // deslizar o quadro do dia: para a esquerda vai para o dia seguinte, para a direita para o anterior; a faixa de baixo acompanha
  {
    let x0 = 0, y0 = 0, t0 = 0, dx = 0, modo = null, aAnimar = false;
    const quadro = () => det.firstElementChild;
    const vizinho = (passo) => { const on = faixa.querySelector('.pdia.on'); const l = [...faixa.children]; const i = l.indexOf(on); return i < 0 ? null : l[i + passo] || null; };
    det.addEventListener('touchstart', (e) => {
      if (aAnimar || e.touches.length !== 1 || det.classList.contains('livre') || e.target.closest('input,textarea,select')) { modo = 'nao'; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); dx = 0; modo = null;
    }, {passive: true});
    det.addEventListener('touchmove', (e) => {
      if (modo === 'nao') return;
      const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!modo) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; modo = Math.abs(mx) > Math.abs(my) ? 'lado' : 'nao'; if (modo === 'nao') return; }
      e.preventDefault();
      dx = mx; const q = quadro(); if (!q) return;
      const temOutro = !!vizinho(dx < 0 ? 1 : -1);
      q.style.transition = 'none'; q.style.transform = 'translateX(' + (temOutro ? dx : dx / 4) + 'px)'; q.style.opacity = String(1 - Math.min(Math.abs(dx) / det.clientWidth, 1) * .4);
    }, {passive: false});
    const largar = () => {
      if (modo !== 'lado') { modo = null; return; }
      modo = null; const q = quadro(); if (!q) return;
      const rapido = Math.abs(dx) > 30 && Date.now() - t0 < 300;
      const passo = dx < 0 ? 1 : -1; const alvo = vizinho(passo);
      if (!alvo || (Math.abs(dx) < det.clientWidth * .25 && !rapido)) { q.style.transition = 'transform .2s ease, opacity .2s ease'; q.style.transform = ''; q.style.opacity = ''; return; }
      aAnimar = true; const w = det.clientWidth;
      q.style.transition = 'transform .16s ease-in, opacity .16s ease-in'; q.style.transform = 'translateX(' + (-passo * w) + 'px)'; q.style.opacity = '0';
      setTimeout(() => {
        alvo.click();   // mostra o dia e centra-o na faixa de baixo
        const n = quadro();
        if (n) { n.style.transition = 'none'; n.style.transform = 'translateX(' + (passo * w * .6) + 'px)'; n.style.opacity = '0'; void n.offsetWidth; n.style.transition = 'transform .2s ease-out, opacity .2s ease-out'; n.style.transform = ''; n.style.opacity = ''; }
        setTimeout(() => { aAnimar = false; }, 210);
      }, 160);
    };
    det.addEventListener('touchend', largar); det.addEventListener('touchcancel', largar);
  }
  // 30 segundos sem mexer na página: volta sozinho ao dia de hoje (não mexe se estiver a ALTERAR ou a escrever)
  {
    const voltarHoje = () => {
      if (!cHoje || !faixa.isConnected || document.hidden || det.classList.contains('livre')) return;
      const a = document.activeElement; if (a && a.matches('input,textarea,select')) return;
      if (!cHoje.classList.contains('on')) { cHoje.click(); return; }
      const fa = faixa.getBoundingClientRect(), cr = cHoje.getBoundingClientRect(); const d = (cr.left + cr.width / 2) - (fa.left + fa.width / 2);
      if (Math.abs(d) > 4) faixa.scrollBy({left: d, behavior: 'smooth'});
    };
    window.iniMexeu = () => { clearTimeout(window.iniParado); if (faixa.isConnected) window.iniParado = setTimeout(voltarHoje, 30000); };
    if (!window.iniOuvir) { window.iniOuvir = true; ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown', 'scroll'].forEach((t) => addEventListener(t, () => window.iniMexeu(), {passive: true, capture: true})); }
    window.iniMexeu();
  }
  const bCal = el('button', {className: 'btn pri pcalbtn', type: 'button', textContent: '📅 Calendário completo'});
  bCal.addEventListener('click', () => irPara('calendario'));
  if (soDias) v.append(detW, faixa);
  else { v.append(el('section', {className: 'card cafe'}, el('h2', {textContent: 'Os meus dias'}), detW, faixa, bCal)); v.append(blocoQuemFaz()); v.append(blocoOndeEsta()); }
  // centrado no dia escolhido (o da última troca ou alteração); sem escolha, no dia de hoje
  const cAlvo = (escolhido && escolhido[1]) || cHoje;
  const centrar = () => { if (!cAlvo || !faixa.isConnected) return; const a = faixa.getBoundingClientRect(), c = cAlvo.getBoundingClientRect(); faixa.scrollLeft += (c.left + c.width / 2) - (a.left + a.width / 2); };
  requestAnimationFrame(() => { centrar(); setTimeout(centrar, 150); });
}
function vistaPessoal(v) {
  const meus = meusCompletos();
  if (!meus.length) { v.append(el('section', {className: 'card'}, el('p', {className: 'lead', textContent: 'Ainda não há mapas com o teu nome.'}))); return; }
  const p = porAgente(meus).find((x) => x.matricula === S.perfil.matricula);

  blocoEscala(v, S.perfil.matricula);

  // --- carregar o H102 de hoje (qualquer agente; só dias ainda não carregados)
  const fi = el('input', {type: 'file', accept: '.pdf,application/pdf', hidden: true});
  const bh = el('button', {className: 'btn pri b-h102', type: 'button', textContent: 'Carrega aqui o H102 de hoje'});
  bh.addEventListener('click', () => fi.click());
  fi.addEventListener('change', async () => { const fs = Array.from(fi.files); fi.value = ''; if (fs.length) await carregarFicheiros(fs, bh, 'Carrega aqui o H102 de hoje'); });
  const zonaMat = el('section', {className: 'card mat-rev', hidden: true});
  if (!insp()) v.append(el('section', {className: 'card pup cafe'}, el('div', {}, el('b', {textContent: 'Tens o mapa H102 de hoje?'})), veMaterial() ? el('div', {className: 'pup-bts'}, bh, botaoMaterial(zonaMat)) : bh, fi), zonaMat);
  if (veMaterial()) { const cm = el('section', {className: 'card mat-meu', hidden: true}); v.append(cm); materialInicio(cm).then(() => { if (cm.childElementCount) cm.hidden = false; }); }

  // --- números
  const temHoras = meus.some((r) => r.conducao_min !== undefined);
  const tiles = el('div', {className: 'tiles'},
    tileNota('Dias ao serviço', p.dias_servico, COR['Serviço']), tileNota('PBS', p.pbs, COR.PBS, 'descansos trabalhados'), tileNota('Descansos', p.descansos, '#94a3b8'),
    tileNota('Dormidas fora', p.dormidas, 'var(--tl)'), tileNota('Férias', p.ferias, COR['Férias'], 'dias'));
  const REV = minhaCat().startsWith('rev'); const revR = REV ? meus.filter((r) => trab(r.tipo) && r.data <= hojeIso()) : [];
  if (REV) { const semCb = revR.filter((r) => minES(r) > 0 && !efetivoMin(r)).length; tiles.append(tileNota('Trabalho efetivo', pt(revR.reduce((a, r) => a + efetivoMin(r), 0) / 60) + ' h', '#22d3ee', semCb ? 'em cima do comboio · ' + semCb + ' dias sem comboios' : 'em cima do comboio'), tileNota('Horas de trabalho', pt(revR.reduce((a, r) => a + minES(r), 0) / 60) + ' h', 'var(--gr)', 'da entrada à saída')); }
  else if (temHoras) tiles.append(tileNota('Condução', pt(p.conducao_h) + ' h', '#22d3ee'), tileNota('Reserva', pt(p.reserva_h) + ' h', COR['Ausência']), tileNota('Horas de serviço', pt(p.horas_servico) + ' h', 'var(--gr)'));
  v.append(tiles);

  // --- por mês
  const meses = []; const porMes = new Map();
  for (const r of meus) { const k = r.data.slice(0, 7); if (!porMes.has(k)) { porMes.set(k, []); meses.push(k); } porMes.get(k).push(r); }
  if (!S.mesSel || !porMes.has(S.mesSel)) S.mesSel = null;
  const W = 640, H = 220, L = 30, B = 24, T = 10; const bw = (W - L - 8) / meses.length;
  const maxD = Math.max(...meses.map((k) => porMes.get(k).length));
  const g1 = sv('svg', {viewBox: `0 0 ${W} ${H}`, class: 'pchart', role: 'img', 'aria-label': 'Dias por mês e situação'});
  eixoGrafico(g1, {W, H, L, B, T}, [0, 10, 20, 30].filter((t) => t <= maxD), maxD);
  meses.forEach((k, i) => {
    const rs = porMes.get(k); const cnt = {}; rs.forEach((r) => { const c = categoria(r); cnt[c] = (cnt[c] || 0) + 1; });
    let y = H - B; const x = L + i * bw + bw * 0.18, w = bw * 0.64;
    const grp = sv('g', {class: 'pbar' + (S.mesSel && S.mesSel !== k ? ' apag' : '')});
    for (const [c, cor] of CAT) { const n = cnt[c] || 0; if (!n) continue; const h = (H - B - T) * n / maxD; y -= h; grp.append(sv('rect', {x, y: y + 1, width: w, height: Math.max(0, h - 2), rx: 3, fill: cor})); }
    colunaMes(g1, grp, {H, L, B, T}, i, bw, x + w / 2, k);
    dica(grp, () => [MES[+k.slice(5) - 1] + ' ' + k.slice(0, 4), ...CAT.filter(([c]) => cnt[c]).map(([c]) => c + ': ' + cnt[c] + ' dias')]);
    grp.style.cursor = 'pointer'; grp.addEventListener('click', () => { S.mesSel = S.mesSel === k ? null : k; desenhar(); });
    g1.append(grp);
  });
  const caixa = (titulo, nota, ...filhos) => el('section', {className: 'card'}, el('h2', {textContent: titulo}), '', ...filhos);
  const grade = el('div', {className: 'pgrid2'});
  grade.append(caixa('Os meus dias, mês a mês', 'Toca num mês para o ver em detalhe no calendário e na tabela.', legenda(CAT), g1));

  // --- donut
  const tot = {}; meus.forEach((r) => { const c = categoria(r); tot[c] = (tot[c] || 0) + 1; });
  const g2 = sv('svg', {viewBox: '0 0 200 200', class: 'pdonut', role: 'img', 'aria-label': 'Distribuição dos dias'});
  let a0 = -Math.PI / 2; const R = 80, r0 = 54, N = meus.length;
  for (const [c, cor] of CAT) {
    const n = tot[c] || 0; if (!n) continue; const a1 = a0 + 2 * Math.PI * n / N - 0.02;
    const pts = (a, r) => [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
    const [x0, y0] = pts(a0, R), [x1, y1] = pts(a1, R), [x2, y2] = pts(a1, r0), [x3, y3] = pts(a0, r0); const big = a1 - a0 > Math.PI ? 1 : 0;
    const path = sv('path', {d: `M${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`, fill: cor, class: 'pfatia'});
    dica(path, () => [c, n + ' dias · ' + Math.round(n / N * 100) + '%']); g2.append(path); a0 = a1 + 0.02;
  }
  const ct = sv('text', {x: 100, y: 98, 'text-anchor': 'middle', class: 'pbig'}); ct.textContent = Math.round(((tot['Serviço'] || 0) + (tot.PBS || 0)) / N * 100) + '%';
  const ct2 = sv('text', {x: 100, y: 118, 'text-anchor': 'middle', class: 'pax'}); ct2.textContent = 'dos dias a trabalhar'; g2.append(ct, ct2);
  const lista = el('div', {className: 'plist'}, ...CAT.filter(([c]) => tot[c]).map(([c, cor]) => el('div', {}, el('i', {style: 'background:' + cor}), el('span', {textContent: c}), el('b', {textContent: String(tot[c])}))));
  grade.append(caixa('Como se dividem os teus dias', '', el('div', {className: 'pdwrap'}, g2, lista)));
  v.append(grade);

  // --- horas por mês
  if (temHoras || REV) {
    const hm2 = meses.map((k) => { const rs = porMes.get(k); return REV ? [k, revR.filter((r) => r.data.startsWith(k)).reduce((s, r) => s + efetivoMin(r), 0) / 60, 0] : [k, rs.reduce((s, r) => s + num(r.conducao_min), 0) / 60, rs.reduce((s, r) => s + num(r.reserva_min), 0) / 60]; });
    const mx = Math.max(1, ...hm2.map((x) => Math.max(x[1], x[2])));
    const g3 = sv('svg', {viewBox: `0 0 ${W} ${H}`, class: 'pchart', role: 'img', 'aria-label': 'Horas de condução e reserva por mês'});
    const passo = mx > 60 ? 20 : mx > 30 ? 10 : 5;
    eixoGrafico(g3, {W, H, L, B, T}, ticksAte(mx, passo), mx);
    hm2.forEach(([k, c, r], i) => {
      const x = L + i * bw + bw * 0.14, w = bw * 0.34; const grp = sv('g', {class: 'pbar' + (S.mesSel && S.mesSel !== k ? ' apag' : '')});
      (REV ? [[c, '#22d3ee', .5]] : [[c, '#22d3ee', 0], [r, COR['Ausência'], 1]]).forEach(([val, cor, j]) => { const h = (H - B - T) * val / mx; grp.append(sv('rect', {x: x + j * (w + 2), y: H - B - h, width: w, height: Math.max(0, h), rx: 3, fill: cor})); });
      colunaMes(g3, grp, {H, L, B, T}, i, bw, x + w, k);
      dica(grp, () => REV ? [MES[+k.slice(5) - 1] + ' ' + k.slice(0, 4), 'Trabalho efetivo: ' + pt(c) + ' h'] : [MES[+k.slice(5) - 1] + ' ' + k.slice(0, 4), 'Condução: ' + pt(c) + ' h', 'Reserva: ' + pt(r) + ' h']);
      grp.style.cursor = 'pointer'; grp.addEventListener('click', () => { S.mesSel = S.mesSel === k ? null : k; desenhar(); });
      g3.append(grp);
    });
    v.append(REV ? caixa('Trabalho efetivo por mês', 'Horas em cima dos comboios que fazes, da partida à chegada, pelos horários CP.', legenda([['Trabalho efetivo', '#22d3ee']]), g3)
      : caixa('Horas de condução e de reserva por mês', 'Condução: tempo ao comando dos comboios, pelos horários CP. Reserva: início e fim do turno.', legenda([['Condução', '#338ced'], ['Reserva', COR['Ausência']]]), g3));
  }

  // --- calendário
  const cal = el('div', {className: 'pcal'}); const det = el('div', {className: 'pdet', textContent: 'Toca num dia para veres o serviço.'});
  const porDia = new Map(meus.map((r) => [r.data, r]));
  const calMeses = []; if (meses.length) { const fimK = hojeIso().slice(0, 7) > meses[meses.length - 1] ? hojeIso().slice(0, 7) : meses[meses.length - 1]; for (let k = meses[0]; k <= fimK; ) { calMeses.push(k); const [yy, mm] = k.split('-').map(Number); k = mm === 12 ? (yy + 1) + '-01' : yy + '-' + String(mm + 1).padStart(2, '0'); } }
  for (const k of calMeses) {
    const linha = el('div', {className: 'pcal-l' + (S.mesSel && S.mesSel !== k ? ' apag' : '')}, el('span', {className: 'pcal-m', textContent: MES[+k.slice(5) - 1]}));
    const nd = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5), 0)).getUTCDate();
    for (let d = 1; d <= nd; d++) {
      const iso = k + '-' + String(d).padStart(2, '0'); const r = porDia.get(iso);
      const c = el('button', {className: 'pcd', type: 'button', textContent: String(d)});
      if (r) { const cat = categoria(r); c.style.background = COR[cat]; c.title = fmtDia(iso) + ' · ' + cat + (r.horario ? ' · ' + r.horario : '');
        c.addEventListener('click', () => { cal.querySelectorAll('.pcd.on').forEach((x) => x.classList.remove('on')); c.classList.add('on');
          det.replaceChildren(el('b', {textContent: fmtDia(iso) + ' · ' + cat + (r.codigo ? ' (' + r.codigo + ')' : '')}),
            el('div', {textContent: [r.horario, r.ap_local && r.ret_local ? r.ap_local + ' → ' + r.ret_local : '', num(r.dormida_fora) ? 'dormida fora' : ''].filter(Boolean).join(' · ')}),
            r.comboios ? el('div', {className: 'trens', textContent: 'Comboios ' + r.comboios}) : '',
            r.conducao_min !== undefined && (cat === 'Serviço' || cat === 'PBS') ? el('div', {textContent: 'Condução ' + hm(r.conducao_min) + ' · Reserva ' + hm(r.reserva_min)}) : '',
            r.servico ? el('div', {className: 'serv', textContent: r.servico}) : '', r.observacoes ? el('div', {className: 'nota', textContent: r.observacoes}) : ''); });
      } else {
        // sem H102: conta pela escala (com as tuas alterações)
        const p = diaPrevisto(S.perfil.matricula, iso);
        const cat = !p ? null : ehDescanso(p) ? 'Descanso' : p.sit ? (SIT_TRAB.includes(p.sit) ? (p.sit === 'Formação' ? 'Formação' : 'Serviço') : 'Ausência') : (p.tipo === 'Serviço' || p.tipo === 'SUPRA') ? (eraFolga(p) ? 'PBS' : 'Serviço') : null;
        if (cat) {
          c.style.background = COR[cat]; c.classList.add('prev'); c.title = fmtDia(iso) + ' · ' + cat + ' (pela escala)';
          c.addEventListener('click', () => { cal.querySelectorAll('.pcd.on').forEach((x) => x.classList.remove('on')); c.classList.add('on'); det.replaceChildren(detalheDia(p)); });
        } else { c.disabled = true; c.title = fmtDia(iso) + ' · sem dados'; }
      }
      linha.append(c);
    }
    cal.append(linha);
  }
  v.append(caixa('O meu calendário', 'Cada quadrado é um dia. Onde não há H102 conta a escala, com as tuas alterações.', legenda(CAT), el('div', {className: 'scroll'}, cal), det));

  // --- comboios e dormidas
  const conta = (arr) => { const m = new Map(); arr.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return Array.from(m).sort((a, b) => b[1] - a[1]); };
  const trens = conta(meus.flatMap((r) => String(r.comboios || '').split(', ').filter(Boolean))).slice(0, 8);
  const dorm = conta(noitesFora(meus).map((n) => NOMES_EST[n.local] || n.local || '?'));
  const barras = (pares, cor, un) => { const mx = Math.max(1, ...pares.map((x) => x[1])); return el('div', {className: 'phbars'}, ...pares.map(([n, c]) => el('div', {className: 'phb'}, el('span', {textContent: n}), el('div', {className: 'phb-t'}, el('div', {style: 'width:' + Math.round(c / mx * 100) + '%;background:' + cor})), el('b', {textContent: c + un})))); };
  const g4 = el('div', {className: 'pgrid2'});
  g4.append(caixa('Comboios que mais fizeste', '', trens.length ? barras(trens, '#338ced', ' dias') : el('p', {className: 'nota', textContent: 'Sem comboios registados.'})));
  g4.append(caixa('Onde dormiste fora', '', dorm.length ? barras(dorm, '#14b8a6', ' noites') : el('p', {className: 'nota', textContent: 'Nenhuma dormida fora no período.'})));
  v.append(g4);

  // --- tabela
  const rows = S.mesSel ? porMes.get(S.mesSel) : meus;
  const cab = ['Dia', 'Situação', 'Horário', 'De', 'Até', 'Comboios'].concat(temHoras ? ['Condução', 'Reserva'] : [], ['Serviço', 'Observações']);
  const linhas = rows.slice().reverse().map((r) => { const cat = categoria(r); const tr = cat === 'Serviço' || cat === 'PBS';
    return linha([fmtDia(r.data), {t: cat + (r.codigo ? ' · ' + r.codigo : ''), c: 'pcat', title: r.tipo}, r.horario, r.ap_local, r.ret_local, {t: r.comboios, c: 'trens'}].concat(temHoras ? [tr ? hm(r.conducao_min) : '', tr ? hm(r.reserva_min) : ''] : [], [{t: r.servico, c: 'serv'}, r.observacoes])); });
  linhas.forEach((tr, i) => { const cat = categoria(rows[rows.length - 1 - i]); tr.cells[1].style.boxShadow = 'inset 4px 0 0 ' + COR[cat]; });
  const limpar = el('button', {className: 'btn', type: 'button', textContent: 'Ver todos os meses', hidden: !S.mesSel}); limpar.addEventListener('click', () => { S.mesSel = null; desenhar(); });
  v.append(caixa(S.mesSel ? 'Os meus serviços · ' + MES[+S.mesSel.slice(5) - 1] + ' ' + S.mesSel.slice(0, 4) : 'Os meus serviços (mais recentes primeiro)', '', limpar, el('div', {className: 'scroll'}, tabela(cab, linhas))));
}
