// Aba Escalas e AE: verificar escalas novas contra o Acordo de Empresa.
// ===== Aba "Escalas e AE": verificar escalas novas contra o Acordo de Empresa =====
// A aba só aparece se o servidor disser que a conta pode (pode_verificar_escalas); e a função verificar-escalas
// volta a confirmar a conta antes de fazer seja o que for. O PDF é lido aqui (pdf.js) e só o texto vai para o servidor.
const AE = {pode: false, rel: null, id: null, quando: null, autor: null, ficheiros: [], ocupado: false, info: undefined};
async function aeVerAcesso() {
  if (window.DEMO) return;
  try {
    const r = await sb.rpc('pode_verificar_escalas');
    const pode = !r.error && r.data === true;
    if (pode !== AE.pode) { AE.pode = pode; montarMenu(); }
  } catch (e) { /* sem acesso */ }
}
function aeBotao() { const b = botaoMenu('escalas_ae', 'Escalas e AE'); b.dataset.v = 'escalas_ae'; return b; }
// tira de cada página os bocados de texto com a posição (é o que o servidor precisa para ler as colunas)
async function aeLerPdf(f, cadaPagina) {
  await confirmarFicheiro(f, true);
  const pdfjs = await carregarPdfjs();
  const doc = await pdfjs.getDocument({data: new Uint8Array(await f.arrayBuffer())}).promise;
  const pags = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (cadaPagina) cadaPagina(n, doc.numPages);
    const pg = await doc.getPage(n); const vp = pg.getViewport({scale: 1});
    const its = (await pg.getTextContent()).items.filter((i) => i.str && i.str.trim())
      .map((i) => ({s: i.str.trim(), x: Math.round(i.transform[4] * 10) / 10, y: Math.round((vp.height - i.transform[5]) * 10) / 10, w: Math.round(i.width * 10) / 10}));
    pags.push({l: Math.round(vp.width), a: Math.round(vp.height), itens: its});
  }
  return pags;
}
async function aeChamar(corpo) {
  const r = await sb.functions.invoke('verificar-escalas', {body: corpo});
  if (r.error) return {ok: false, erro: 'O verificador ainda não está ligado no servidor.'};
  return r.data || {ok: false, erro: 'Sem resposta do servidor.'};
}
const aeData = (iso) => { try { return new Date(iso).toLocaleString('pt-PT', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}); } catch (e) { return iso; } };
const aeDataCurta = (iso) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '?';
// texto simples com listas "-" e **negrito** (o resumo do agente)
function aeTexto(txt) {
  const caixa = el('div', {className: 'ae-sum'}); let ul = null;
  const linha = (t) => { const s = el('span'); t.split(/(\*\*[^*]+\*\*)/).forEach((p) => s.append(/^\*\*[^*]+\*\*$/.test(p) ? el('b', {textContent: p.slice(2, -2)}) : p)); return s; };
  for (const l of String(txt).split('\n')) {
    const t = l.trim();
    if (!t) { ul = null; continue; }
    if (/^[-•*]\s+/.test(t)) { if (!ul) { ul = el('ul'); caixa.append(ul); } ul.append(el('li', {}, linha(t.replace(/^[-•*]\s+/, '')))); }
    else { ul = null; caixa.append(el('p', {style: 'margin:4px 0'}, linha(t))); }
  }
  return caixa;
}
function aeRelatorioTexto(rel) {
  const L = ['Verificação das escalas contra o Acordo de Empresa (' + aeData(rel.gerado) + ')', ''];
  for (const e of rel.escalas) {
    L.push('== ' + e.nome + (e.deposito ? ' (' + e.deposito + ')' : '') + ', alteração em vigor a ' + aeDataCurta(e.vigor));
    if (e.erro) { L.push(e.erro, ''); continue; }
    if (!e.achados.length) L.push('Cumpre todas as regras verificadas.');
    let ult = '';
    for (const a of e.achados) {
      const rg = rel.regras[a.regra];
      if (a.regra !== ult) { L.push('', (a.grav === 'erro' ? '[NÃO CUMPRE] ' : '[AVISO] ') + rg.titulo + ' (' + rg.clausula + ')'); ult = a.regra; }
      L.push('- ' + a.texto);
    }
    L.push('');
  }
  return L.join('\n');
}
function aeMostrarRelatorio(caixa, rel) {
  caixa.replaceChildren();
  caixa.append(el('h2', {textContent: 'Relatório', style: 'margin:0 0 2px'}),
    el('p', {className: 'nota', textContent: 'Feito a ' + aeData(rel.gerado) + (AE.autor ? ' por ' + AE.autor : '') + ' · ' + rel.ficheiros.join(', ')}));
  if (rel.resumo) caixa.append(el('div', {className: 'nota', textContent: 'O que o agente diz:', style: 'margin-top:8px'}), aeTexto(rel.resumo));
  for (const e of rel.escalas) {
    const nE = e.achados.filter((a) => a.grav === 'erro').length, nA = e.achados.length - nE;
    const bloco = el('div', {className: 'ae-res' + (e.erro || nE ? ' mau' : nA ? ' av' : '')});
    bloco.append(el('h3', {textContent: (e.erro ? '⚠️ ' : nE ? '❌ ' : '✅ ') + e.nome + (e.deposito ? ' · ' + e.deposito : '')}));
    if (e.erro) { bloco.append(el('p', {textContent: e.erro})); caixa.append(bloco); continue; }
    bloco.append(el('p', {className: 'nota', textContent: 'Alteração em vigor a ' + aeDataCurta(e.vigor) + '. ' + e.N + (e.modo === 'diario' ? ' posições (avança uma por dia)' : ' rotações') + ', ' + e.nLinhas + ' linhas de serviço. Segui cada ' + (e.modo === 'diario' ? 'posição' : 'rotação') + ' durante um ano a partir de ' + e.simuladoDesde + ', com os feriados nacionais. Sede: ' + (e.sede.join(', ') || '?') + '.'}));
    bloco.append(el('p', {style: 'margin:6px 0;font-weight:700', textContent: nE ? nE + (nE === 1 ? ' situação não cumpre' : ' situações não cumprem') + ' o AE' + (nA ? ', e ' + nA + (nA === 1 ? ' aviso' : ' avisos') + ' a confirmar.' : '.') : nA ? 'Cumpre as regras verificadas. Há ' + nA + (nA === 1 ? ' aviso' : ' avisos') + ' a confirmar.' : 'Cumpre todas as regras verificadas.'}));
    const grupos = new Map();
    for (const a of e.achados) { if (!grupos.has(a.regra)) grupos.set(a.regra, []); grupos.get(a.regra).push(a); }
    for (const [rg, lst] of grupos) {
      const R = rel.regras[rg] || {titulo: rg, clausula: ''};
      const d = el('details', {className: 'ae-regra'});
      if (lst[0].grav === 'erro' && grupos.size <= 4) d.open = true;
      d.append(el('summary', {}, (lst[0].grav === 'erro' ? '❌ ' : '⚠️ ') + R.titulo + ' (' + lst.length + ')', el('span', {className: 'cl', textContent: R.clausula})));
      const ul = el('ul');
      for (const a of lst.slice(0, 60)) {
        ul.append(el('li', {textContent: a.texto}));
      }
      if (lst.length > 60) ul.append(el('li', {className: 'nota', textContent: '… e mais ' + (lst.length - 60) + '.'}));
      d.append(ul);
      const c = rel.clausulas && rel.clausulas[rg];
      if (c) {
        d.append(el('div', {className: 'nota', textContent: 'O que diz o AE' + (c.pagina ? ' (pág. ' + c.pagina + ')' : '') + ':', style: 'margin-top:6px'}), el('div', {className: 'ae-cit', textContent: c.texto}));
        if (c.url) d.append(el('a', {href: c.url, target: '_blank', rel: 'noopener', className: 'nota', textContent: 'Abrir o AE nesta página'}));
      }
      bloco.append(d);
    }
    if (e.avisos.length || e.semDef.length) {
      const d = el('details', {className: 'ae-regra'});
      d.append(el('summary', {textContent: 'Notas sobre a leitura do PDF'}));
      const ul = el('ul'); e.avisos.forEach((t) => ul.append(el('li', {textContent: t}))); e.semDef.forEach((t) => ul.append(el('li', {className: 'nota', textContent: t})));
      d.append(ul); bloco.append(d);
    }
    caixa.append(bloco);
  }
  (rel.avisos || []).forEach((t) => caixa.append(el('p', {className: 'nota', textContent: '⚠️ ' + t})));
  caixa.append(el('p', {className: 'nota', textContent: 'Regras verificadas: duração do período de trabalho, refeição (TR), trabalho noturno, entradas e saídas na sede de madrugada, repousos na sede e fora, descanso semanal, 5 períodos por semana, fins de semana de descanso e o limite de 12 semanas. Ainda não verifica a duração de cada refeição nem a condução contínua (precisam dos horários de todos os comboios) nem os feriados municipais. É uma verificação automática: confirma na escala e no AE antes de reclamar.'}));
  const copiar = el('button', {className: 'btn', type: 'button', textContent: 'Copiar o relatório'});
  copiar.addEventListener('click', async () => { try { await navigator.clipboard.writeText(aeRelatorioTexto(rel) + (rel.resumo ? '\n' + rel.resumo : '')); copiar.textContent = 'Copiado ✓'; } catch (e) { copiar.textContent = 'Não consegui copiar'; } setTimeout(() => { copiar.textContent = 'Copiar o relatório'; }, 2500); });
  caixa.append(copiar);
}
async function vistaEscalasAE(v) {
  const prog = el('p', {className: 'nota ae-prog'}); prog.setAttribute('aria-live', 'polite');
  const lista = el('div', {className: 'ae-fich'});
  const inp = el('input', {type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, className: 'ae-inp'});
  const escolher = el('button', {className: 'btn', type: 'button', textContent: '📎 Escolher PDF da escala'});
  const verificarB = el('button', {className: 'btn pri', type: 'button', textContent: 'Verificar escala', disabled: !AE.ficheiros.length});
  const pintaLista = () => { lista.replaceChildren(...AE.ficheiros.map((f) => el('span', {textContent: f.name}))); verificarB.disabled = !AE.ficheiros.length || AE.ocupado; };
  escolher.addEventListener('click', () => inp.click());
  inp.addEventListener('change', () => { AE.ficheiros = [...inp.files].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)).slice(0, 12); pintaLista(); prog.textContent = ''; });
  const caixaRel = el('section', {className: 'card', hidden: !AE.rel});
  const aeInfo = el('p', {className: 'nota', textContent: 'Acordo de Empresa: a confirmar…'});
  const inpAE = el('input', {type: 'file', accept: 'application/pdf,.pdf', hidden: true});
  const botAE = el('button', {className: 'btn', type: 'button', textContent: 'Pôr o AE outra vez (PDF)'});
  botAE.addEventListener('click', () => inpAE.click());
  inpAE.addEventListener('change', async () => {
    const f = inpAE.files[0]; if (!f) return;
    botAE.disabled = true; aeInfo.textContent = 'A ler o AE…';
    try {
      const pags = await aeLerPdf(f, (n, t) => { aeInfo.textContent = 'A ler o AE: página ' + n + ' de ' + t + '…'; });
      // texto de cada página, linha a linha
      const paginas = pags.map((p, k) => {
        const L = new Map(); p.itens.sort((a, b) => a.y - b.y || a.x - b.x).forEach((i) => { const y = [...L.keys()].find((z) => Math.abs(z - i.y) < 2.5); if (y === undefined) L.set(i.y, [i.s]); else L.get(y).push(i.s); });
        return {pagina: k + 1, texto: [...L.values()].map((l) => l.join(' ')).join('\n')};
      });
      const bytes = new Uint8Array(await f.arrayBuffer()); let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      aeInfo.textContent = 'A guardar o AE no servidor…';
      const r = await aeChamar({acao: 'carregar_ae', nome: f.name, paginas, pdf: bytes.length < 20e6 ? btoa(bin) : undefined});
      aeInfo.textContent = r.ok ? '✓ AE guardado (' + r.paginas + ' páginas). É este que o agente passa a usar.' : (r.erro || 'Não consegui guardar o AE.');
      AE.info = undefined; if (r.ok) setTimeout(() => desenharAEInfo(), 2500);
    } catch (e) { aeInfo.textContent = 'Não consegui ler esse PDF.'; }
    botAE.disabled = false; inpAE.value = '';
  });
  const desenharAEInfo = async () => {
    if (AE.info === undefined) { const r = await aeChamar({acao: 'ae'}); AE.info = r.ok ? r.ae : null; if (!r.ok && r.erro) { aeInfo.textContent = r.erro; return; } }
    aeInfo.textContent = AE.info ? 'Acordo de Empresa em uso: ' + AE.info.documento + ' (' + AE.info.paginas + ' páginas).' : 'Ainda não há AE no servidor: o relatório sai na mesma, com o número das cláusulas, mas sem o texto. Põe o PDF do AE no botão acima.';
  };
  const hist = el('section', {className: 'card'}, el('h2', {textContent: 'Verificações anteriores', style: 'margin-top:0'}), el('p', {className: 'nota', textContent: 'A carregar…'}));
  const desenharHist = async () => {
    const r = await aeChamar({acao: 'historico'});
    const corpo = [el('h2', {textContent: 'Verificações anteriores', style: 'margin-top:0'})];
    if (!r.ok) corpo.push(el('p', {className: 'nota', textContent: r.erro || 'Não consegui ler.'}));
    else if (!r.lista.length) corpo.push(el('p', {className: 'nota', textContent: 'Ainda não há verificações.'}));
    else corpo.push(el('div', {className: 'scroll'}, tabela(['Quando', 'Escala', 'Resultado', ''], r.lista.map((x) => {
      const abrir = el('button', {className: 'btn', type: 'button', textContent: 'Abrir'});
      abrir.addEventListener('click', async () => { abrir.disabled = true; const d = await aeChamar({acao: 'abrir', id: x.id}); abrir.disabled = false; if (d.ok) { AE.rel = d.relatorio; AE.id = d.id; AE.autor = d.autor; aeMostrarRelatorio(caixaRel, AE.rel); caixaRel.hidden = false; caixaRel.scrollIntoView({behavior: 'smooth'}); } });
      const apagar = el('button', {className: 'btn', type: 'button', textContent: 'Apagar', style: 'margin-left:4px'});
      apagar.addEventListener('click', async () => { if (apagar.dataset.c !== '1') { apagar.dataset.c = '1'; apagar.textContent = 'Confirmar'; return; } await aeChamar({acao: 'apagar', id: x.id}); desenharHist(); });
      return linha([aeData(x.criado) + (x.autor ? ' · ' + x.autor : ''), (x.escalas || []).join(', '), x.erros ? '❌ ' + x.erros + ' não cumpre' + (x.erros > 1 ? 'm' : '') : x.avisos ? '⚠️ ' + x.avisos + ' aviso(s)' : '✅ cumpre', el('span', {}, abrir, apagar)]);
    }))));
    hist.replaceChildren(...corpo); hist.classList.add('ae-hist');
  };
  verificarB.addEventListener('click', async () => {
    if (AE.ocupado || !AE.ficheiros.length) return;
    AE.ocupado = true; verificarB.disabled = true; escolher.disabled = true;
    try {
      const ficheiros = [];
      for (const [k, f] of AE.ficheiros.entries()) ficheiros.push({nome: f.name, paginas: await aeLerPdf(f, (n, t) => { prog.textContent = 'A ler ' + f.name + ' (' + (k + 1) + '/' + AE.ficheiros.length + '): página ' + n + ' de ' + t + '…'; })});
      prog.textContent = 'O agente está a verificar cada rotação contra o AE… (pode levar até um minuto)';
      const r = await aeChamar({acao: 'verificar', ficheiros});
      if (!r.ok) { prog.textContent = r.erro || 'Não consegui verificar.'; }
      else { AE.rel = r.relatorio; AE.id = r.id; AE.autor = S.perfil && S.perfil.nome; prog.textContent = '✓ Feito.'; aeMostrarRelatorio(caixaRel, AE.rel); caixaRel.hidden = false; caixaRel.scrollIntoView({behavior: 'smooth'}); desenharHist(); }
    } catch (e) { prog.textContent = 'Não consegui ler esse PDF. É o PDF da escala da CP?'; }
    AE.ocupado = false; escolher.disabled = false; pintaLista();
  });
  v.append(el('section', {className: 'card'},
    el('h2', {textContent: 'Escalas e Acordo de Empresa', style: 'margin-top:0'}),
    el('p', {textContent: 'Põe aqui o PDF da escala nova. O agente lê os serviços e a sequência, segue cada rotação durante um ano (com feriados) e diz se cumpre o Acordo de Empresa. Se não cumprir, faz o relatório com as rotações que não estão de acordo e a cláusula do AE.'}),
    el('p', {className: 'nota', textContent: 'Se a escala vier em dois PDF (caracterização dos serviços e sequência), escolhe os dois ao mesmo tempo. O PDF é lido neste telemóvel; só o texto vai para o servidor.'}),
    el('div', {className: 'ae-env'}, escolher, verificarB, inp), lista, prog,
    el('div', {className: 'ae-env', style: 'margin-top:14px'}, botAE, inpAE), aeInfo));
  v.append(caixaRel, hist);
  pintaLista();
  if (AE.rel) aeMostrarRelatorio(caixaRel, AE.rel);
  desenharAEInfo(); desenharHist();
}
