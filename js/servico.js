// Serviço, Repousos e Quem faz?, e a página de um colega.
// Entradas e repousos: quem entra e sai num dia, por hora, e quem fica a repousar fora
// nome que abre a página da pessoa: serviço desse dia em cima e o calendário dela em baixo
function nomeLink(x, abrirFn) {
  const b = el('button', {type: 'button', className: 'pnome-l', textContent: x.nome + ' ›'}); b.setAttribute('aria-label', 'Abrir o calendário de ' + x.nome);
  b.addEventListener('click', () => abrirFn(x)); return b;
}
// página de um colega: `topo` em cima e o calendário dele em baixo; "Voltar à lista" repõe a lista na altura y0
function paginaColega(caixa, secs, y0, topo, mat, d, cat) {
  const aLista = () => { NAV.sub = null; botaoVoltar(); caixa.replaceChildren(...secs); window.scrollTo({top: y0}); };
  const voltar = el('button', {className: 'btn voltar-b', type: 'button', textContent: '← Voltar à lista'}); voltar.addEventListener('click', aLista);
  const cal = el('section', {className: 'card'}); const detD = el('section', {className: 'card psv-det', hidden: true});
  caixa.replaceChildren(el('section', {className: 'card psv-pag'}, voltar, ...topo), cal, detD); subPagina(aLista);
  if (mat) calPessoa(cal, detD, mat, d, cat); else cal.append(el('p', {className: 'nota', textContent: 'Calendário indisponível.'}));
  window.scrollTo({top: 0});
}
function vistaEntradas(v) {
  const dia = el('input', {type: 'date', value: S.enDia || hojeIso()}); dia.setAttribute('aria-label', 'Dia');
  const caixa = el('div');
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'Repousos'}), escolhaCat(() => { v.replaceChildren(); vistaEntradas(v); }), el('div', {className: 'pqf'}, dia)), caixa);
  const fim = (x) => { const m = minHora(x.sai); return m == null ? 9999 : m <= x.m ? m + 1440 : m; };
  const carregar = async () => {
    const d = dia.value || hojeIso(); S.enDia = d;
    const soltar = segurarAltura(caixa);
    caixa.replaceChildren(el('p', {className: 'nota', textContent: 'A carregar…'}));
    const r = await rpcDiaCat(d); soltar();
    if (r.error) { caixa.replaceChildren(el('section', {className: 'card'}, el('p', {className: 'nota', textContent: outraCat() ? 'Não foi possível carregar agora. Tenta outra vez daqui a pouco.' : 'Não foi possível carregar. Confirma que o trocas.sql foi corrido no Supabase.'}))); return; }
    const rf = linhasDoDia(r.data, d).filter((x) => x.fora);
    const grupos = new Map();
    for (const x of rf) { const k = (x.para || '?').toUpperCase(); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x); }
    const abrir = (x) => paginaColega(caixa, secs, window.scrollY, [el('h2', {textContent: x.nome}), ...servicoDaLinha(x, d), x.tel ? ligarTel(x.tel) : ''], x.mat, d);
    const secs = [el('p', {className: 'nota psv-tot', textContent: rf.length ? rf.length + ' a repousar fora em ' + fmtDia(d) + ', em ' + grupos.size + (grupos.size === 1 ? ' local.' : ' locais.') : 'Ninguém a repousar fora em ' + fmtDia(d) + '.'})];
    for (const [loc, g] of [...grupos.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
      g.sort((a, b) => fim(a) - fim(b) || a.nome.localeCompare(b.nome));
      secs.push(el('section', {className: 'card'}, el('h2', {textContent: '🛏 ' + loc + ' (' + g.length + ')'}),
        el('div', {className: 'pfaixa'}, ...g.map((x) => quadroLinha(x, abrir)))));
    }
    caixa.replaceChildren(...secs);
  };
  dia.addEventListener('change', carregar);
  carregar();
}
// linhas do dia (quem trabalha, horas, serviço completo, se dorme fora)
function linhasDoDia(dados, d) {
  const ls = [];
    for (const x of dados || []) {
      let ent = null, sai = null, de = '', para = '', oque = '', fora = false;
      if (x.fonte === 'H102' || catVer() !== 'maq-coimbra' || /\d{1,2}:\d{2}/.test(String(x.horario || ''))) {
        const t = String(x.horario || '').match(/\d{1,2}:\d{2}/g); if (!t) continue;
        ent = t[0]; sai = t[1] || null; de = x.ap_local || 'COB'; para = x.ret_local || ''; fora = !!num(x.dormida_fora);
        const txt = servicoLimpo(x.servico);
        oque = txt ? [H102.anotar(txt, x.ap_local || 'COB')] : (x.comboios ? [String(x.comboios)] : []);
      } else {
        const tr = H102.service(String(x.posicao), d).filter((y) => y.servico && y.servico !== 'Descanso' && y.servico !== 'SUPRA');
        const a = tr.find((y) => y.ap_hora); const f = H102.saida(x.posicao, d);
        if (!a) continue;
        ent = a.ap_hora; de = a.ap_local || 'COB'; sai = f ? f.hora : null; para = f ? f.loc : ''; fora = tr.some((y) => y.rep_f);
        oque = tr.map(textoParte);
      }
      ls.push({nome: x.nome, mat: x.matricula, pos: x.posicao, fonte: x.fonte, ent, sai, de, para, oque, fora, tel: x.telefone, m: minHora(ent)});
    }
  return ls;
}
// texto do serviço como vem do mapa, sem os "PT 1[07:30 - 13:14] ="
const servicoLimpo = (t) => String(t || '').replace(/PT \d\[[^\]]*\]\s*=\s*/g, '').replace(/\^\s*/g, ' ; ');
// uma parte do serviço da escala: "COB 07:30 · 6451 … · LEI 13:14"
const textoParte = (y) => (y.ap_hora ? (y.ap_local || 'COB') + ' ' + y.ap_hora + ' · ' : '') + H102.anotar(y.servico, y.ap_local || 'COB') + (y.ret_hora ? ' · ' + (y.ret_local || '') + ' ' + y.ret_hora : '');
// entrada e saída de uma posição da escala: "COB 07:30 → LEI 13:14", ou '' se nesse dia não trabalha
const horasPosicao = (i, d) => { const hs = H102.service(String(i), d).filter((x) => x.servico && x.servico !== 'Descanso' && x.servico !== 'SUPRA'); const a = hs.find((x) => x.ap_hora); const f = H102.saida(i, d); return a ? (a.ap_local || 'COB') + ' ' + a.ap_hora + (f ? ' → ' + f.loc + ' ' + f.hora : '') : ''; };
// rotação que ninguém tem nesse dia: mostra na mesma o serviço dela na escala (há mais rotações do que pessoas)
function rotacaoVaga(n, d) {
  const sp = el('span', {textContent: 'a procurar o serviço…'}); const det = el('div', {className: 'nota', style: 'margin-top:4px;white-space:normal'});
  if (catVer() === 'maq-coimbra') {
    const tr = H102.service(String(n), d).map((x) => x.servico).filter(Boolean);
    sp.replaceChildren(comHoras(horasPosicao(n, d) || tr[0] || 'Sem serviço na escala.')); if (horasPosicao(n, d)) det.textContent = tr.join(' · ');
  } else servicoDaPos(n, d, outraCat() ? catVer() : null).then((v) => {
    sp.replaceChildren(comHoras(v ? resumoPos(v) : 'Sem horas na escala para este dia.'));
    if (v && v.horario) det.textContent = servicoLimpo(v.servico).replace(/^OS \d+: /, '');
  });
  return el('div', {className: 'popc', style: 'display:block;cursor:default'}, el('b', {style: 'display:block', textContent: 'Rotação ' + n + ' · ninguém em ' + fmtDia(d)}), sp, det);
}
// posições da escala de Coimbra (maquinistas) que levam este comboio, para os dias ainda sem H102; em Coimbra não é preciso
function posicoesCoimbra(comboio, d) {
  if (catVer() === 'maq-coimbra') return [];
  const re = reComboio(comboio);
  return Array.from({length: 104}, (_, i) => i + 1).filter((i) => H102.serviceCb(String(i), d).some((y) => re.test(String(y.servico || ''))));
}
// serviço de uma linha do dia, para a página da pessoa
const servicoDaLinha = (x, d) => [
  el('div', {className: 'nota', textContent: fmtDia(d) + ' · Serviço ' + (x.posV || x.pos) + ' · ' + x.fonte}),
  el('div', {className: 'pdet-h'}, comHoras(x.de + ' ' + x.ent + ' → ' + (x.para || '') + ' ' + (x.sai || '…'))),
  x.oque && x.oque.length ? el('div', {className: 'pserv'}, ...x.oque.map((t) => el('div', {}, comHoras(t)))) : '',
  x.fora ? el('div', {className: 'prep', textContent: 'Repousa fora' + (x.para ? ' · ' + x.para : '')}) : ''];
// quadro de uma linha do dia, nas listas do Serviço e dos Repousos
const quadroLinha = (x, abrir, ...antes) => el('div', {className: 'pecx psv'}, ...antes,
  nomeLink(x, abrir),
  el('div', {className: 'nota', textContent: 'Serviço ' + (x.posV || x.pos) + ' · ' + x.fonte + (x.tr ? ' · ⇄ ' + x.tr : '')}),
  el('div', {className: 'pent'}, comHoras(x.de + ' ' + x.ent), el('br'), comHoras('→ ' + (x.para || '') + ' ' + (x.sai || '…'))),
  x.oque && x.oque.length ? el('div', {className: 'ptrens'}, ...x.oque.map((t) => el('div', {}, comHoras(t)))) : '',
  x.tel ? ligarTel(x.tel) : '');
// quadro do dia por baixo do calendário de um colega: sempre do mesmo tamanho; a letra adapta-se ao texto
function quadroFixo() {
  const cx = el('div', {className: 'pdet-caixa'});
  const ajustar = () => { if (cx.isConnected) ajustarLetra(cx); };
  new MutationObserver(ajustar).observe(cx, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden']});   // o material chega depois
  new ResizeObserver(ajustar).observe(cx);
  return cx;
}
// calendário mensal de um colega, com o número do serviço; ao tocar num dia mostra o serviço por baixo
function calPessoa(cal, detD, mat, dia0, catN) {
  // catN: colega de outro depósito (pesquisa nacional); a rotação de Coimbra só serve para maq-coimbra
  const usaEscala = !catN || catN === 'maq-coimbra';
  let ano = +dia0.slice(0, 4), mes = +dia0.slice(5, 7) - 1;
  const quadro = quadroFixo(); detD.replaceChildren(quadro);
  const desenha = async () => {
    const ini = ano + '-' + String(mes + 1).padStart(2, '0') + '-01';
    const nd = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
    const fim = ano + '-' + String(mes + 1).padStart(2, '0') + '-' + String(nd).padStart(2, '0');
    const bA = el('button', {className: 'btn', type: 'button', textContent: '‹'}); const bS = el('button', {className: 'btn', type: 'button', textContent: '›'});
    bA.addEventListener('click', () => { mes -= 1; if (mes < 0) { mes = 11; ano -= 1; } desenha(); });
    bS.addEventListener('click', () => { mes += 1; if (mes > 11) { mes = 0; ano += 1; } desenha(); });
    cal.replaceChildren(el('div', {className: 'pcal-nav'}, bA, el('h2', {textContent: MESES[mes] + ' ' + ano, style: 'margin:0'}), bS), el('p', {className: 'nota', textContent: 'A carregar…'}));
    const r = catN ? await sb.rpc('escala_pessoa_nacional', {p_matricula: mat, p_ini: ini, p_fim: fim}) : outraCat() ? await sb.rpc('escala_pessoa_cat', {p_matricula: mat, p_ini: ini, p_fim: fim, p_cat: catVer()}) : await sb.rpc('escala_pessoa', {p_matricula: mat, p_ini: ini, p_fim: fim});
    if (r.error) { cal.lastChild.textContent = 'Não foi possível carregar. Corre o trocas.sql mais recente no Supabase.'; return; }
    const dias = new Map((r.data || []).map((y) => [String(y.data).slice(0, 10), y]));
    const t = el('table', {className: 'pcl'}); const b = t.createTBody(); cabSemana(b);
    const off = new Date(ini + 'T00:00:00Z').getUTCDay(); let tr = b.insertRow(); for (let i = 0; i < off; i++) tr.insertCell();
    const hoje = hojeIso(); let selTd = null;
    const info = (y, iso) => {
      if (!y) return {cod: '…', hs: []};
      if (y.estado && /supra/i.test(y.estado)) return {cod: 'SUP', hs: []};
      if (!y.estado && /SUPRA/i.test([y.codigo, y.horario, y.servico].join(' ')) && !/\d{1,2}:\d{2}/.test(String(y.horario || ''))) return {cod: 'SUP', hs: []};
      if (y.estado) return {cod: siglaSit(y.estado), hs: [], cor: y.estado === 'Descanso' ? '#6b6b6b' : '#22c55e'};
      if (y.fonte === 'H102' && y.horario) return {cod: y.efetiva ? 'S' + y.efetiva : 'Serv.', hs: String(y.horario).match(/\d{1,2}:\d{2}/g) || []};
      if (y.efetiva && !usaEscala) return {cod: 'S' + y.efetiva, hs: String(y.horario || '').match(/\d{1,2}:\d{2}/g) || []};
      if (y.efetiva) {
        const ps = H102.service(String(y.efetiva), iso).filter((z) => z.servico);
        if (ps.some((z) => z.servico === 'Descanso')) return {cod: 'D', hs: [], cor: '#6b6b6b'};
        if (ps.some((z) => z.servico === 'SUPRA')) return {cod: 'SUP', hs: [], cor: '#eab308'};
        const a = ps.find((z) => z.ap_hora); const f = H102.saida(y.efetiva, iso);
        return {cod: 'S' + y.efetiva, hs: [a && a.ap_hora, f && f.hora].filter(Boolean), ps};
      }
      return {cod: '—', hs: []};
    };
    const mostra = (y, iso, td) => {
      if (selTd) selTd.classList.remove('on'); selTd = td; td.classList.add('on');
      const k = info(y, iso); detD.hidden = false;
      const linhas = [];
      if (y && !y.estado && (y.fonte === 'H102' || !usaEscala) && y.servico) {
        const txt = servicoLimpo(y.servico);
        linhas.push(el('div', {className: 'pserv'}, comHoras(H102.anotar(txt, y.ap_local || 'COB'))));
      } else if (k.ps) for (const z of k.ps) linhas.push(el('div', {className: 'pserv'}, comHoras(textoParte(z))));
      quadro.scrollTop = 0;
      quadro.replaceChildren(el('div', {className: 'pdet'},
        el('div', {className: 'pdet-top'}, el('b', {textContent: fmtDia(iso)}), el('span', {className: 'nota', textContent: y && y.efetiva && !y.estado && k.cod !== 'D' && k.cod !== 'SUP' ? 'serviço ' + y.efetiva : ''}), el('span', {className: 'pfonte-w'}, el('span', {className: 'pfonte', textContent: y ? (y.fonte === 'H102' ? 'H102' : y.fonte === 'alterado' ? 'Alterado' : 'Previsto') : ''}))),
        el('div', {className: 'pdet-h'}, y && y.estado ? y.estado : comHoras(k.hs.length ? k.hs[0] + (k.hs[1] ? '–' + k.hs[1] : '') : '—')),
        ...linhas,
        y && !y.estado ? blocoMaterial(y && (y.fonte === 'H102' || !usaEscala) && y.servico ? String(y.servico) : (k.ps || []).map((z) => z.servico || '').join(' - '), iso) : '',
        y && num(y.dormida_fora) ? el('div', {className: 'prep', textContent: 'Repouso fora'}) : ''));
    };
    for (let dd = 1; dd <= nd; dd++) {
      if ((off + dd - 1) % 7 === 0 && dd > 1) tr = b.insertRow();
      const iso = ini.slice(0, 8) + String(dd).padStart(2, '0'); const y = dias.get(iso); const k = info(y, iso);
      const td = tr.insertCell(); td.className = (iso === hoje ? 'hoje' : '') + (k.cod === 'D' ? ' desc' : ''); td.style.setProperty('--c', k.cor || '#D1D5DB');
      // como no resto do site: só o número (verde), D (vermelho) ou S de supra (azul), sem horas
      const cc = String(k.cod).replace(/^S(?=\d)/, '').replace(/^SUP$/, 'S');
      td.append(el('span', {className: 'n', textContent: String(dd)}), el('span', {className: 'sv cod'}, ...(/^(D|S|\d+)$/.test(cc) ? [rotSpan(cc)] : y && y.estado ? [...(String(y.origem || '') === 'D' ? [rotSpan('D'), '-'] : []), el('span', {className: 'rot-a' + (SIT_TRAB.includes(y.estado) ? ' trab' : ''), textContent: cc, title: y.estado})] : [cc])));
      { const rp = y && num(y.dormida_fora) ? String(y.ret_local || '').trim().toUpperCase() : (k.ps && k.ps.some((z) => z.rep_f) ? String(([...k.ps].reverse().find((z) => z.rep_f && z.ret_local) || [...k.ps].reverse().find((z) => z.ret_local) || {}).ret_local || '').toUpperCase() : ''); if (rp) td.append(el('span', {className: 'prep-s', textContent: rp})); }
      td.addEventListener('click', () => { mostra(y, iso, td); detD.scrollIntoView({behavior: 'smooth', block: 'nearest'}); });
      if (iso === dia0) { selTd = null; setTimeout(() => mostra(y, iso, td), 0); }
    }
    cal.replaceChildren(el('div', {className: 'pcal-nav'}, bA, el('h2', {textContent: MESES[mes] + ' ' + ano, style: 'margin:0'}), bS), t);
  };
  desenha();
}
// Ao serviço: quem trabalha no dia, por período de entrada, e o que está a fazer
function vistaServico(v) {
  if (S.svDia && S.svDia === S.svHoje && S.svDia !== hojeIso()) S.svDia = null;   // ficou no "hoje" de ontem (app aberta de um dia para o outro)
  const dia = el('input', {type: 'date', value: S.svDia || hojeIso()}); dia.setAttribute('aria-label', 'Dia');
  const caixa = el('div');
  // pesquisa por nome (mesma categoria/depósito): ao tocar no nome abre o calendário da pessoa
  const nomeQ = el('input', {type: 'search', placeholder: 'Nome, rotação (ex.: 30) ou comboio (ex.: 16820)…', autocomplete: 'off'}); nomeQ.setAttribute('aria-label', 'Procurar por nome, rotação ou comboio');
  const resN = el('div', {className: 'psv-res'});
  let atual = null, atualizarVerde = null;
  let nacT = null, nacN = 0, nac = {q: '', l: [], erro: false}, nacC = {q: '', l: [], erro: false};
  const fechar = () => { nomeQ.value = ''; resN.replaceChildren(); nomeQ.blur(); S.svY = 0; };
  const cartao = (x, txt) => { const b = el('button', {type: 'button', className: 'popc'}, el('b', {textContent: x.nome}), el('span', {textContent: txt != null ? txt : (x.ent ? 'Serviço ' + (x.posV || x.pos) + ' · ' + x.ent : (x.estado || '')) + (x.tr ? ' · ⇄ ' + x.tr : '')})); b.addEventListener('click', () => { fechar(); atual.abrir(x); }); return b; };
  const filtrar = () => {
    const raw = nomeQ.value.trim(); const q = semAc(raw); if (!q || !atual) { resN.replaceChildren(); return; }
    // número: rotação (serviço) ou comboio
    if (/^\d{1,6}$/.test(raw)) {
      const d = dia.value || hojeIso(); const n = +raw;
      const rot = raw.length <= 3 && n >= 1 ? atual.todos.filter((x) => +(x.posV || x.pos) === n) : [];
      const re = reComboio(raw);
      const trensDe = (x) => { let s = (x.oque || []).join(' '); if (!s && x.pos && catVer() === 'maq-coimbra') s = H102.service(String(x.pos), d).map((y) => y.servico || '').join(' '); return s; };
      const cb = atual.todos.filter((x) => x.ent && !rot.includes(x) && re.test(trensDe(x)));
      const itens = [];
      if (rot.length) itens.push(el('div', {className: 'plista-t', textContent: 'Rotação ' + raw}), ...rot.map((x) => cartao(x)));
      else if (raw.length <= 3 && n >= 1 && n <= (N_ROTACOES[catVer()] || (catVer().startsWith('rev') ? 120 : NPOS())) && !gestor()) itens.push(rotacaoVaga(n, d));
      if (cb.length) itens.push(el('div', {className: 'plista-t', textContent: 'Comboio ' + raw}), ...cb.map((x) => cartao(x, 'Serviço ' + (x.posV || x.pos) + ' · ' + (x.ent || ''))));
      // comboio (3 a 6 algarismos): também nos outros depósitos do país, como no "Quem faz?"
      const ehCb = raw.length >= 3 && !gestor() && /^(maq|rev)$/.test(catVer().slice(0, 3));
      if (ehCb && nacC.q === raw + ' ' + d + ' ' + catVer().slice(0, 3)) {
        const meus = new Set(atual.todos.map((x) => x.mat)); const visto = new Set();
        const fora = nacC.l.filter((x) => x.categoria !== catVer() && !meus.has(x.matricula) && !visto.has(x.matricula) && visto.add(x.matricula));
        const fn = (x) => x.categoria.slice(0, 3) === 'rev' ? 'Revisores' : 'Maquinistas';
        fora.sort((a, b) => (fn(a) === fn(b) ? 0 : fn(a) === (catVer().startsWith('rev') ? 'Revisores' : 'Maquinistas') ? -1 : 1));
        fora.forEach((x, i) => { x.tit = !i || fn(fora[i - 1]) !== fn(x) ? 'Comboio ' + raw + ' · ' + fn(x) + ' de outros depósitos' : null; });
        if (fora.length) itens.push(...fora.flatMap((x) => {
          const t = String(x.horario || '').match(/\d{1,2}:\d{2}/g) || [];
          const b = el('button', {type: 'button', className: 'popc'}, el('b', {textContent: x.nome}), el('span', {textContent: '📍 ' + nomeDep(x.categoria) + (x.posicao ? ' · Serviço ' + x.posicao : '') + (t.length ? ' · ' + (x.ap_local ? x.ap_local + ' ' : '') + t[0] + (t[1] ? ' → ' + (x.ret_local ? x.ret_local + ' ' : '') + t[1] : '') : '')}));
          // outra função: o calendário não está acessível, mostra o serviço desse dia ao tocar
          if (x.categoria.slice(0, 3) !== catVer().slice(0, 3)) {
            const det = el('div', {className: 'nota', hidden: true, style: 'margin-top:4px;white-space:normal', textContent: String(x.servico || x.comboios || 'Sem pormenores do serviço.').replace(/PT \d\[[^\]]*\]\s*=\s*/g, '')});
            b.append(det); b.addEventListener('click', () => { det.hidden = !det.hidden; });
          } else b.addEventListener('click', () => { fechar(); atual.abrirNac(x); });
          return x.tit ? [el('div', {className: 'plista-t', textContent: x.tit}), b] : [b];
        }));
      } else if (ehCb) itens.push(el('p', {className: 'nota', textContent: 'A procurar o comboio ' + raw + ' em todos os depósitos…'}));
      if (ehCb && nacC.q === raw + ' ' + d + ' ' + catVer().slice(0, 3) && nacC.erro) itens.push(el('p', {className: 'nota', textContent: 'Não foi possível procurar nos outros depósitos agora.'}));
      resN.replaceChildren(...(itens.length ? itens : [el('p', {className: 'nota', textContent: 'Ninguém com a rotação ou comboio ' + raw + ' em ' + fmtDia(d) + (ehCb ? ', em nenhum depósito com escala carregada' : '') + '.'})]));
      return;
    }
    // nome
    const ws = q.split(/\s+/); const l = atual.todos.filter((x) => { const n = semAc(x.nome); return ws.every((w) => n.includes(w)); }).slice(0, 15);
    const meus = new Set(atual.todos.map((x) => x.mat));
    const fora = nac.q === q ? nac.l.filter((x) => x.categoria !== catVer() && !meus.has(x.matricula)) : [];
    const itens = l.map((x) => cartao(x));
    if (fora.length) itens.push(el('div', {className: 'plista-t', textContent: 'Outros depósitos'}), ...fora.map((x) => {
      const b = el('button', {type: 'button', className: 'popc'}, el('b', {textContent: x.nome}), el('span', {textContent: '📍 ' + nomeDep(x.categoria)}));
      b.addEventListener('click', () => { fechar(); atual.abrirNac(x); });
      return b;
    }));
    if (!gestor() && q.length >= 2 && nac.q !== q) itens.push(el('p', {className: 'nota', textContent: 'A procurar em todos os depósitos…'}));
    else if (nac.erro) itens.push(el('p', {className: 'nota', textContent: 'Para procurar em todos os depósitos, corre o pesquisa_nacional.sql no Supabase.'}));
    resN.replaceChildren(...(itens.length ? itens : [el('p', {className: 'nota', textContent: q.length < 2 ? 'Escreve mais uma letra…' : 'Ninguém com esse nome.'})]));
  };
  // nomes de todos os depósitos (mesma função), à medida que se escreve
  const procurarNac = () => {
    clearTimeout(nacT); const q = semAc(nomeQ.value.trim());
    // comboio: quem o faz nos outros depósitos (mesma função), nesse dia
    if (!gestor() && /^\d{3,6}$/.test(q) && /^(maq|rev)$/.test(catVer().slice(0, 3))) {
      nacT = setTimeout(async () => {
        const n = ++nacN; const d = dia.value || hojeIso();
        const g = catVer().slice(0, 3); const r = await sb.rpc('quem_faz_nacional', {p_data: d, p_comboio: q, p_grupo: g, p_posicoes: g === 'maq' ? posicoesCoimbra(q, d) : []});
        if (n !== nacN) return;
        nacC = {q: q + ' ' + d + ' ' + g, l: r.error ? [] : (r.data || []), erro: !!r.error}; filtrar();
      }, 300);
      return;
    }
    if (gestor() || q.length < 2 || /^\d+$/.test(nomeQ.value.trim())) return;
    nacT = setTimeout(async () => {
      const n = ++nacN; const r = await sb.rpc('procurar_colegas', {p_q: q, p_grupo: catVer().slice(0, 3)});
      if (n !== nacN) return;
      nac = {q, l: r.error ? [] : (r.data || []), erro: !!r.error}; filtrar();
    }, 250);
  };
  nomeQ.addEventListener('input', () => { filtrar(); procurarNac(); });
  v.append(el('section', {className: 'card'}, el('h2', {textContent: 'Serviço'}), escolhaCat(() => { v.replaceChildren(); vistaServico(v); }), el('div', {className: 'pqf'}, dia, nomeQ), resN), caixa);
  const PER = [
    ['Noites', '01:59 – 09:00', (m) => m >= 119 && m < 361],
    ['Manhã', '06:01 – 14:00', (m) => m >= 361 && m < 720],
    ['Tarde', '12:00 – 20:00', (m) => m >= 720 && m < 960],
    ['Noite', '16:00 – 02:00', (m) => m >= 960 || m < 119]
  ];
  const carregar = async () => {
    const d = dia.value || hojeIso(); S.svDia = d; S.svHoje = d === hojeIso() ? d : null;
    const soltar = segurarAltura(caixa);
    caixa.replaceChildren(el('section', {className: 'card'}, el('p', {className: 'nota', textContent: 'A carregar…'})));
    const [r, rt] = await Promise.all([rpcDiaCat(d), sb.rpc('trocas_do_dia', {p_data: d, p_cat: catVer()})]); soltar();
    if (r.error) { caixa.replaceChildren(el('section', {className: 'card'}, el('p', {className: 'nota', textContent: outraCat() ? 'Não foi possível carregar agora. Tenta outra vez daqui a pouco.' : 'Não foi possível carregar. Confirma que o trocas.sql foi corrido no Supabase.'}))); return; }
    // trocas do dia: "45-60" (fazia o 45, faz o 60), "D-14" (estava de descanso, faz o 14), "14-D"
    const TR = new Map(); if (!rt.error) for (const t of rt.data || []) TR.set(t.matricula, t);
    const cod = (v) => { v = String(v == null ? '' : v).trim(); if (!v) return '?'; if (/^\d+$/.test(v)) return catVer() === 'maq-coimbra' && H102.service(v, d).some((z) => z.servico === 'Descanso') ? 'D' : v; return v === 'Descanso' ? 'D' : v === 'Ausência' ? 'AUS' : v === 'Feriado' ? 'FER' : /^supra/i.test(v) ? 'SUP' : v.slice(0, 4); };
    const ls = linhasDoDia(r.data, d);
    // minutos de agora (null se o dia escolhido não for hoje); lido na altura, para o verde acompanhar as horas
    const agora = () => { if (d !== hojeIso()) return null; const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
    const aTrabalhar = (x) => { const a = agora(); if (a == null || x.m == null) return false; let f = minHora(x.sai); if (f == null) f = x.m + 480; if (f <= x.m) f += 1440; return a >= x.m && a < f; };
    const ord = (m) => (m < 119 ? m + 1440 : m);
    const tot = el('p', {className: 'nota psv-tot'});
    const vivos = [];   // [quadro, pessoa]: os quadros que ficam a verde
    const marcar = () => {
      tot.replaceChildren((outraCat() ? CATS[catVer().slice(0, 3)][0] + ': ' : '') + ls.length + ' pessoas a trabalhar em ' + fmtDia(d), ...(agora() != null ? [' · ', el('span', {className: 'pagora', textContent: '● ' + ls.filter(aTrabalhar).length + ' ao serviço agora'})] : []), '.');
      for (const [q, x] of vivos) { const on = aTrabalhar(x); q.classList.toggle('agora', on); if (q._agora) q._agora.hidden = !on; }
    };
    const secs = [tot];
    const curto = (n) => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? w[0] + ' ' + w[w.length - 1] : w[0] || '?'; };
    const abrir = (x) => paginaColega(caixa, secs, S.svY || 0, [el('h2', {textContent: x.nome}),
      ...(x.ent ? [aTrabalhar(x) ? el('span', {className: 'pagora', textContent: '● a trabalhar agora'}) : '', ...servicoDaLinha(x, d)]
        : [el('div', {className: 'nota', textContent: fmtDia(d)}), el('div', {className: 'pdet-h', textContent: x.estado || 'Sem serviço'})]),
      x.tr ? el('div', {className: 'psv-tr', textContent: '⇄ Troca: ' + x.tr}) : '',
      x.tel ? ligarTel(x.tel) : ''], x.mat, d);
    // colega de outro depósito (pesquisa nacional): só o calendário dele
    const abrirNac = (x) => paginaColega(caixa, secs, S.svY || 0, [el('h2', {textContent: x.nome}), el('div', {className: 'nota', textContent: '📍 ' + nomeCat(x.categoria)})], x.matricula, d, x.categoria);
    // todos os colaboradores do dia (mesmo de descanso ou ausentes)
    const porMat = new Map(ls.map((x) => [x.mat || x.nome, x]));
    const todos = (r.data || []).map((y) => {
      const w = porMat.get(y.matricula || y.nome); if (w) return w;
      let est = y.estado;
      if (!est) { const tr = y.posicao && catVer() === 'maq-coimbra' ? H102.service(String(y.posicao), d).filter((z) => z.servico) : []; est = tr.some((z) => z.servico === 'SUPRA') ? 'SUPRA' : tr.some((z) => z.servico === 'Descanso') ? 'Descanso' : 'Sem serviço'; }
      return {nome: y.nome, mat: y.matricula, pos: y.posicao, fonte: y.fonte, tel: y.telefone, estado: est, m: null};
    });
    for (const x of todos) { const t = x.mat && TR.get(x.mat); if (!t) continue; const a = cod(t.de), b = cod(t.para); if (a === b) continue; if (/^\d+$/.test(String(t.para || ''))) x.posV = +t.para; if (/^(D|S|SUP|SUPRA)$/i.test(a)) continue; x.tr = a + '-' + b; }   // de folga ou supra: mostra só o serviço, sem troca
    const az = todos.sort((a, b) => curto(a.nome).localeCompare(curto(b.nome), 'pt'));
    atual = {todos: az, abrir, abrirNac}; filtrar(); if (/^\d{3,6}$/.test(nomeQ.value.trim())) procurarNac();
    secs.push(el('section', {className: 'card'}, el('h2', {textContent: 'Todos · A–Z (' + az.length + ')'}),
      el('div', {className: 'psv-grelha'}, ...az.map((x, i) => { const cols = Math.ceil(az.length / 3); const b = el('button', {type: 'button', className: 'psv-q' + (x.ent ? '' : ' folga') + (x.tr ? ' troca' : ''), style: 'grid-row:' + (Math.floor(i / cols) + 1) + ';grid-column:' + (i % cols + 1)},
        el('span', {className: 'psv-h' + (!x.ent && x.estado === 'Descanso' ? ' vermelho' : ''), textContent: x.ent || (x.estado === 'Descanso' ? 'D' : x.estado === 'Ausência' ? 'AUS' : x.estado === 'SUPRA' || x.estado === 'Supra' ? 'SUP' : /^sem servi/i.test(String(x.estado || '')) ? '—' : String(x.estado || '—').slice(0, 5))}),
        el('span', {className: 'psv-n', textContent: curto(x.nome)}), el('span', {className: 'psv-s', textContent: x.ent ? 'Serviço ' + (x.posV || x.pos) : (x.estado || '')}), x.tr ? trocaTile(x.tr) : ''); b.addEventListener('click', () => { S.svY = window.scrollY; abrir(x); }); vivos.push([b, x]); return b; }))));
    for (const [nome, int, ok] of PER) {
      const g = ls.filter((x) => x.m != null && ok(x.m)).sort((a, b) => ord(a.m) - ord(b.m) || a.nome.localeCompare(b.nome));
      const caixas = g.map((x) => { const ag = el('span', {className: 'pagora', textContent: '● agora'}); const q = quadroLinha(x, (p) => { S.svY = window.scrollY; abrir(p); }, ag); q._agora = ag; vivos.push([q, x]); return q; });
      secs.push(el('section', {className: 'card'}, el('h2', {textContent: nome + ' · ' + int + ' (' + g.length + ')'}),
        g.length ? el('div', {className: 'pfaixa'}, ...caixas) : el('p', {className: 'nota', textContent: 'Ninguém a entrar neste período.'})));
    }
    marcar();
    caixa.replaceChildren(...secs);
    atualizarVerde = marcar;
    // vindo do "Quem faz?": abre logo a página da pessoa
    if (S.svAbrir) { const q = S.svAbrir; S.svAbrir = null; let x = az.find((y) => (q.mat && y.mat === q.mat) || y.nome === q.nome); if (!x && q.pos) x = linhasDoDia([{nome: q.nome, matricula: q.mat, posicao: q.pos, fonte: q.fonte || 'previsto', telefone: q.tel}], d)[0]; if (x) { S.svY = 0; abrir(x); } }
  };
  dia.addEventListener('change', carregar);
  // o verde acompanha as horas: de minuto a minuto e ao voltar à app; se o dia mudou entretanto, passa para o novo "hoje"
  const aCadaMinuto = () => {
    if (!v.contains(caixa)) { clearInterval(rel); document.removeEventListener('visibilitychange', aCadaMinuto); return; }
    if (document.hidden) return;
    if (S.svHoje && S.svHoje !== hojeIso() && !caixa.querySelector('.psv-pag')) { dia.value = hojeIso(); atualizarVerde = null; carregar(); return; }
    if (atualizarVerde) atualizarVerde();
  };
  const rel = setInterval(aCadaMinuto, 60000); document.addEventListener('visibilitychange', aCadaMinuto);
  carregar();
}
function blocoQuemFaz() {
  const dia = el('input', {type: 'date', value: S.qfDia || hojeIso()}); dia.setAttribute('aria-label', 'Dia');
  const txt = el('input', {type: 'search', placeholder: 'Serviço (ex.: 30) ou comboio (ex.: 16820)', value: S.qfTxt || ''}); txt.setAttribute('aria-label', 'Serviço ou comboio'); txt.inputMode = 'numeric';
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Procurar'});
  const out = el('div');
  // serviço completo, aberto por "Ver serviço"
  const detalhe = (linhas, fora, vazio) => el('div', {className: 'pqr-det', hidden: true}, ...(linhas.length ? linhas.map((t) => el('div', {}, comHoras(t))) : [el('div', {className: 'nota', textContent: vazio})]),
    fora ? el('div', {className: 'prep', textContent: 'Repousa fora'}) : '');
  const botaoVer = (aoClicar) => { const bV = el('button', {type: 'button', className: 'btn pqr-v', textContent: 'Ver serviço ›'}); bV.addEventListener('click', () => aoClicar(bV)); return bV; };
  const abreFecha = (det) => (bV) => { det.hidden = !det.hidden; bV.textContent = det.hidden ? 'Ver serviço ›' : 'Fechar ‹'; };
  const telefone = (x) => el('a', {className: 'pqr-t', href: hrefTel(x.telefone), textContent: '📞 ' + x.telefone});
  // colega do meu depósito: "Ver serviço" abre a página dele no Serviço
  const cartaoMeu = (x, d, ...nota) => el('div', {className: 'pqr'},
    el('div', {className: 'pqr-c'}, el('b', {textContent: x.nome}), el('div', {className: 'nota'}, ...nota)),
    el('div', {className: 'pqr-b'}, x.telefone ? telefone(x) : el('span', {className: 'nota', textContent: 'sem telemóvel'}),
      botaoVer(() => { S.svDia = d; S.svAbrir = {nome: x.nome, mat: x.matricula || null, pos: x.posicao, fonte: x.fonte, tel: x.telefone}; irPara('servico'); })));
  const procurar = async () => {
    const q = txt.value.trim(); const d = dia.value || hojeIso(); S.qfDia = d; S.qfTxt = q;
    if ((outraCat() || catVer() !== 'maq-coimbra') && /^\d{1,6}$/.test(q)) return procurarCat(q, d);   // só os Maquinistas de Coimbra usam a escala de 104 posições
    if (!/^\d{1,6}$/.test(q)) { out.replaceChildren(el('p', {className: 'nota', textContent: 'Escreve o número do serviço (1 a ' + NPOS() + ') ou do comboio.'})); return; }
    let pos = [], comboio = '';
    if (q.length <= 3 && +q >= 1 && +q <= NPOS()) pos = [+q];
    else { comboio = q; const re = reComboio(q); for (let i = 1; i <= NPOS(); i++) if (H102.service(String(i), d).some((x) => re.test(String(x.servico || '')))) pos.push(i); }
    out.replaceChildren(el('p', {className: 'nota', textContent: 'A procurar…'}));
    const r = await sb.rpc('quem_faz', {p_data: d, p_posicoes: pos, p_comboio: comboio});
    if (r.error) { out.replaceChildren(el('p', {className: 'nota', textContent: 'Não foi possível procurar (' + (r.error.message || r.error.code) + '). Confirma que o trocas.sql foi corrido no Supabase.'})); return; }
    const l = r.data || [];
    if (!l.length && !comboio) { out.replaceChildren(el('p', {className: 'nota', textContent: 'O serviço ' + q + ' está vago em ' + fmtDia(d) + '.'})); return; }
    // rotações que levam o comboio e que ninguém tem nesse dia: VAGO por atribuir
    const vagos = comboio ? pos.filter((i) => !l.some((x) => +x.posicao === i)).map((i) => {
      const tr = H102.service(String(i), d).filter((y) => y.servico);
      const det = detalhe(tr.map(textoParte), tr.some((y) => y.rep_f), 'Sem serviço na escala.');
      const h = horasPosicao(i, d);
      return el('div', {className: 'pqr'},
        el('div', {className: 'pqr-c'}, el('b', {className: 'pqr-vago', textContent: 'VAGO por atribuir'}), el('div', {className: 'nota'}, 'Serviço ' + i + (h ? ' · ' : ''), comHoras(h), ' · sem maquinista atribuído')),
        el('div', {className: 'pqr-b'}, botaoVer(abreFecha(det))), det);
    }) : [];
    const own = l.map((x) => cartaoMeu(x, d, 'Serviço ' + x.posicao + ' · ', comHoras(horasPosicao(x.posicao, d)), ' · ' + x.fonte));
    if (comboio) return comNacional(comboio, d, own.concat(vagos));
    out.replaceChildren(...(own.length ? own : [el('p', {className: 'nota', textContent: 'Ninguém do teu depósito com o comboio ' + q + ' em ' + fmtDia(d) + '.'})]));
  };
  // revisores, ou a categoria "irmã": procura nos serviços do dia dessa categoria
  const procurarCat = async (q, d) => {
    out.replaceChildren(el('p', {className: 'nota', textContent: 'A procurar…'}));
    const r = await rpcDiaCat(d);
    if (r.error) { out.replaceChildren(el('p', {className: 'nota', textContent: 'Não foi possível procurar agora. Tenta outra vez daqui a pouco.'})); return; }
    const npos = N_ROTACOES[catVer()] || (catVer().startsWith('rev') ? 120 : NPOS()); const porPos = q.length <= 3 && +q >= 1 && +q <= npos;
    const re = reComboio(q);
    const l = (r.data || []).filter((x) => porPos ? +x.posicao === +q
      : (re.test(String(x.servico || '')) || (x.fonte !== 'H102' && x.posicao && catVer() === 'maq-coimbra' && H102.service(String(x.posicao), d).some((y) => re.test(String(y.servico || ''))))));
    if (!l.length && porPos && !gestor()) { out.replaceChildren(rotacaoVaga(+q, d)); return; }
    if (!l.length && porPos) { out.replaceChildren(el('p', {className: 'nota', textContent: 'Ninguém com o serviço ' + q + ' em ' + fmtDia(d) + '.'})); return; }
    const own = l.map((x) => {
      const w = linhasDoDia([x], d)[0];
      return cartaoMeu(x, d, 'Serviço ' + x.posicao + ' · ', w ? comHoras(w.de + ' ' + w.ent + ' → ' + (w.para || '') + ' ' + (w.sai || '…')) : (x.estado || 'sem serviço'), w && w.fora ? ' · repousa fora' : '');
    });
    if (!porPos) return comNacional(q, d, own);
    out.replaceChildren(...own);
  };
  // comboio: junta o que se encontrou no teu depósito com os outros depósitos do país (mesma função)
  const comNacional = async (q, d, own) => {
    const nota = (t) => el('p', {className: 'nota', textContent: t});
    const grupo = catVer().slice(0, 3);
    out.replaceChildren(...own, nota('A procurar nos outros depósitos…'));
    const r = await sb.rpc('quem_faz_nacional', {p_data: d, p_comboio: q, p_grupo: grupo, p_posicoes: grupo === 'maq' ? posicoesCoimbra(q, d) : []});
    if (r.error) { out.replaceChildren(...(own.length ? own : [nota('Ninguém do teu depósito com o comboio ' + q + ' em ' + fmtDia(d) + '.')]), nota('Para procurar em todos os depósitos, corre o pesquisa_nacional.sql no Supabase.')); return; }
    const visto = new Set(); const chave = (x) => x.matricula || (x.categoria + '#' + x.posicao); const outros = (r.data || []).filter((x) => (x.categoria !== catVer() || x.fonte === 'vago') && !visto.has(chave(x)) && visto.add(chave(x)));
    if (!own.length && !outros.length) { out.replaceChildren(nota('Ninguém encontrado com o comboio ' + q + ' em ' + fmtDia(d) + ', em nenhum depósito com escala carregada.')); return; }
    const cartao = (x) => {
      const cb = x.categoria === 'maq-coimbra';
      const tr = cb && !x.servico && x.posicao ? H102.serviceCb(String(x.posicao), d).filter((y) => y.servico) : [];
      let horas = '', linhas = [];
      if (x.servico || x.horario) {
        const t = String(x.horario || '').match(/\d{1,2}:\d{2}/g) || [];
        horas = t.length ? (x.ap_local ? x.ap_local + ' ' : '') + t[0] + (t[1] ? ' → ' + (x.ret_local ? x.ret_local + ' ' : '') + t[1] : '') : '';
        const txt = servicoLimpo(x.servico || x.comboios);
        linhas = txt.split(' | ').filter(Boolean).map((z) => cb ? H102.anotar(z, x.ap_local || 'COB') : z);
      } else if (tr.length) {
        horas = horasPosicao(x.posicao, d);
        linhas = tr.map(textoParte);
      }
      const det = detalhe(linhas, num(x.dormida_fora) || tr.some((y) => y.rep_f), 'Sem pormenores do serviço.');
      let anotado = cb;
      const bV = botaoVer((b) => {
        abreFecha(det)(b);
        // fora de Coimbra: horas de cada comboio pela IP, quando se abre o serviço
        if (!det.hidden && !anotado && linhas.length) { anotado = true; const ds = [...det.children].slice(0, linhas.length);
          linhas.forEach((z, i) => anotarIP(z, d, x.ap_local).then((t) => { if (t !== z && ds[i]) ds[i].replaceChildren(comHoras(t)); }).catch(() => {})); }
      });
      return el('div', {className: 'pqr'},
        el('div', {className: 'pqr-c'}, x.fonte === 'vago' ? el('b', {className: 'pqr-vago', textContent: 'VAGO por atribuir'}) : el('b', {textContent: x.nome}), el('div', {className: 'nota'}, '📍 ' + nomeDep(x.categoria) + (x.posicao ? ' · Serviço ' + x.posicao : '') + (horas ? ' · ' : ''), comHoras(horas), ' · ' + (x.fonte === 'vago' ? 'sem ' + (x.categoria.startsWith('rev') ? 'revisor' : 'maquinista') + ' atribuído' : x.fonte))),
        el('div', {className: 'pqr-b'}, x.telefone ? telefone(x) : '', bV), det);
    };
    const tit = (t) => el('div', {className: 'nota', style: 'margin:10px 0 4px;font-weight:700', textContent: t});
    // separado por função: Maquinistas e Revisores, de todos os depósitos (o teu depósito primeiro)
    const seccao = (g, nomeG) => {
      const meus = grupo === g ? own : []; const deles = outros.filter((x) => x.categoria.slice(0, 3) === g);
      const n = meus.length + deles.length;
      return [el('div', {className: 'plista-t', style: 'margin-top:12px', textContent: nomeG + ' (' + n + ')'}),
        ...(n ? [...(meus.length ? [tit(nomeDep(catVer())), ...meus] : []), ...deles.map(cartao)] : [nota('Nenhum ' + (g === 'maq' ? 'maquinista' : 'revisor') + ' com o comboio ' + q + ' em ' + fmtDia(d) + ', nas escalas carregadas.')])];
    };
    const ordem = grupo === 'rev' ? [['rev', 'Revisores']] : [['maq', 'Maquinistas']];   // só a função escolhida no seletor, de todo o país
    out.replaceChildren(...ordem.flatMap(([g, n]) => seccao(g, n)));
  };
  const procurarSeguro = async () => {
    if (matchMedia('(pointer: coarse)').matches) txt.blur();   // fecha o teclado, para se ver o resultado
    try { await procurar(); } catch (e) { out.replaceChildren(el('p', {className: 'nota', textContent: 'Não foi possível procurar (' + ((e && e.message) || e) + '). Tenta outra vez.'})); }
  };
  b.addEventListener('click', procurarSeguro); txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') procurarSeguro(); });
  const sec = el('section', {className: 'card pqfaz cafe'});
  sec.append(el('h2', {textContent: 'Quem faz?'}), escolhaCat(() => { sec.replaceWith(blocoQuemFaz()); }), el('div', {className: 'pqf'}, txt, dia, b), out);
  return sec;
}
