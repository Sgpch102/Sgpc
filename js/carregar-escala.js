// Carregar uma escala nova a partir do PDF da CP (só o admin geral).
// O PDF é lido aqui (texto e traços da tabela), a função "verificar-escalas" percebe a escala, e a base de dados compara e grava.
// Vale da data de entrada em vigor para a frente; não mexe nos dias anteriores, nos que têm H102 nem nos que a pessoa alterou.
const podeCarregarEscala = (p) => !!(p && p.admin && p.admin_geral && !/^mwm/.test(p.casa || p.categoria || ''));
// escalas dos maquinistas de Coimbra carregadas por este botão: juntam-se às do dados-coimbra.js
async function lerEscalasCoimbra() {
  try {
    const { data, error } = await sb.rpc('escalas_coimbra_lista'); if (error || !Array.isArray(data)) return;
    for (const x of data) {
      if (!x || !dataOk(x.desde) || !x.escala || !x.escala[N_POS_COIMBRA]) continue;
      const nova = {alteracao: x.alteracao, desde: x.desde, escala: x.escala}; const i = ESCALAS.findIndex((e) => e.desde === x.desde);
      if (i >= 0) ESCALAS[i] = nova; else ESCALAS.push(nova);
    }
    ESCALAS.sort((a, b) => a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0);
  } catch (e) { /* ficam as que vêm com o site */ }
}
// texto e traços horizontais de cada página (os traços dizem onde acaba cada serviço)
async function escLerPdf(f, aviso) {
  await confirmarFicheiro(f, true);
  const pdfjs = await carregarPdfjs(); const O = pdfjs.OPS;
  const doc = await pdfjs.getDocument({data: new Uint8Array(await f.arrayBuffer())}).promise;
  if (doc.numPages > 60) throw new Error(limpo(f.name, 80) + ' tem páginas a mais para ser uma escala.');
  const r = (v) => Math.round(v * 10) / 10; const pags = [];
  for (let n = 1; n <= doc.numPages; n++) {
    aviso('A ler página ' + n + '/' + doc.numPages);
    const pg = await doc.getPage(n); const alto = pg.getViewport({scale: 1}).height;
    const itens = (await pg.getTextContent()).items.filter((i) => i.str && i.str.trim()).map((i) => ({s: i.str.trim(), x: r(i.transform[4]), y: r(alto - i.transform[5]), w: r(i.width)}));
    const ol = await pg.getOperatorList(); const h = [], pilha = []; let m = [1, 0, 0, 1, 0, 0];
    const traco = (a, b, c, d) => {
      const x0 = m[0] * a + m[2] * b + m[4], y0 = m[1] * a + m[3] * b + m[5], x1 = m[0] * c + m[2] * d + m[4], y1 = m[1] * c + m[3] * d + m[5];
      if (Math.abs(y0 - y1) <= 2 && Math.abs(x0 - x1) > 4) h.push([r(Math.min(x0, x1)), r(Math.max(x0, x1)), r(alto - (y0 + y1) / 2)]);
    };
    ol.fnArray.forEach((fn, i) => {
      const a = ol.argsArray[i];
      if (fn === O.save) pilha.push(m);
      else if (fn === O.restore) m = pilha.pop() || [1, 0, 0, 1, 0, 0];
      else if (fn === O.transform) m = [m[0] * a[0] + m[2] * a[1], m[1] * a[0] + m[3] * a[1], m[0] * a[2] + m[2] * a[3], m[1] * a[2] + m[3] * a[3], m[0] * a[4] + m[2] * a[5] + m[4], m[1] * a[4] + m[3] * a[5] + m[5]];
      else if (fn === O.constructPath && ol.fnArray[i + 1] !== O.clip && ol.fnArray[i + 1] !== O.eoClip) {
        const c = a[1]; let k = 0, x = 0, y = 0;
        for (const o of a[0]) {
          if (o === O.rectangle) { const [X, Y, W, H] = c.slice(k, k + 4); k += 4; if (Math.abs(W) <= 2 || Math.abs(H) <= 2) traco(X, Y, X + W, Y + H); }
          else if (o === O.moveTo) { x = c[k++]; y = c[k++]; }
          else if (o === O.lineTo) { const X = c[k++], Y = c[k++]; traco(x, y, X, Y); x = X; y = Y; }
          else if (o === O.curveTo) k += 6; else if (o === O.curveTo2 || o === O.curveTo3) k += 4;
        }
      }
    });
    pags.push({itens, h});
  }
  return pags;
}
// horas numa linha e o local por baixo
const escCelula = (t) => { const m = t.match(/^(\S+–\S+) (.+)$/); return m ? el('span', {}, el('span', {className: 'esc-h', textContent: m[1]}), el('br'), m[2]) : t; };
const escData = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const escMais = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ESC_DIAS = ['', 'dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const escDias = (s) => s === '1234567' || s === '1..7' ? 'todos' : /^\d+$/.test(s) ? [...s].map((c) => ESC_DIAS[c]).join(' ') : s.replace(/[1-7]/g, (c) => ESC_DIAS[c] + ' ').replace(/ ?\.\. ?/g, ' a ').replace(/\s+/g, ' ').trim();
// Maquinistas de Coimbra: o que muda em relação à escala da véspera (as outras compara-as a base de dados)
function escCompararCoimbra(nova, desde) {
  const velha = escalaEm(escMais(desde, -1)); const mudam = [];
  const chave = (p) => p.ap_hora || p.ret_hora ? (p.ap_hora || '…') + '–' + (p.ret_hora || '…') + ' ' + [p.ap_local, p.ret_local].filter(Boolean).join('-') : p.servico;
  for (let n = 1; n <= N_POS_COIMBRA; n++) {
    const porDia = (e) => { const m = new Map(); let u = ''; for (const p of e[n] || []) { u = p.dias || u; if (!m.has(u)) m.set(u, []); m.get(u).push(p); } return m; };
    const a = porDia(velha), b = porDia(nova);
    for (const d of new Set([...a.keys(), ...b.keys()])) {
      const t = (m) => m.has(d) ? m.get(d).map(chave).join(' + ') : null; const s = (m) => (m.get(d) || []).map((p) => p.servico).join('|');
      if (t(a) !== t(b) || s(a) !== s(b)) mudam.push({os: String(n), dias: d, antes: t(a), depois: t(b), comboios: t(a) === t(b)});
    }
  }
  return {escala: 'COBM20', desde, posicoes: Object.keys(nova).length, mudam, seq_mudam: 0, repetida: ESCALAS.some((e) => e.desde === desde)};
}
// caixa com o resumo; resolve true se carregar em Publicar. A caixa fica aberta para mostrar o progresso
function escCaixa(lida, c) {
  const horas = c.mudam.filter((x) => !x.comboios), so = c.mudam.length - horas.length; const nOs = new Set(horas.map((x) => x.os)).size;
  const ov = el('div', {className: 'lic-ov'}); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Carregar escala');
  const pub = el('button', {type: 'button', className: 'btn pri', textContent: 'Publicar'}), canc = el('button', {type: 'button', className: 'btn', textContent: 'Cancelar'});
  const estado = el('p', {className: 'nota esc-est'}); estado.setAttribute('role', 'status'); const bts = el('div', {className: 'lic-bts'}, canc, pub);
  const avisos = [...lida.avisos || []];
  if (c.faltam) avisos.push('Sem serviço no PDF em alguns dias: ' + c.faltam + '. Confirma se o PDF está completo.');
  if (c.repetida) avisos.push('Esta alteração já estava carregada. Se publicares, fica a deste PDF.');
  const p = (t, cls) => el('p', {textContent: t, className: cls || ''});
  const muda = !c.mudam.length && !c.seq_mudam ? 'Não muda nenhum serviço em relação à escala anterior.'
    : [nOs ? nOs + (nOs === 1 ? ' rotação muda' : ' rotações mudam') + ' de horário' : 'Nenhum horário muda', so ? 'há comboios diferentes em mais ' + so + (so === 1 ? ' serviço' : ' serviços') : '', c.seq_mudam ? 'a sequência muda em ' + c.seq_mudam + (c.seq_mudam === 1 ? ' dia' : ' dias') : ''].filter(Boolean).join('; ') + '.';
  const cx = el('div', {className: 'lic-cx esc-cx'}, el('h2', {textContent: c.escala + (lida.alteracao ? ' · ' + lida.alteracao + '.ª alteração' : '')}),
    p('Em vigor a partir de ' + escData(c.desde) + '.', 'esc-dt'),
    p(c.posicoes + ' posições' + (c.pessoas ? ' · ' + c.pessoas + (c.pessoas === 1 ? ' pessoa' : ' pessoas') : '') + '. ' + muda));
  if (horas.length) cx.append(el('div', {className: 'scroll esc-tab'}, tabela(['Rotação', 'Dias', 'Antes', 'Depois'], horas.map((x) => linha([x.os, escDias(x.dias), escCelula(x.antes || '(não havia)'), escCelula(x.depois || '(deixa de haver)')])))));
  avisos.slice(0, 6).forEach((t) => cx.append(p('⚠️ ' + t, 'esc-av')));
  cx.append(p('Os dias antes de ' + escData(c.desde) + ', os que já têm H102 e os que cada pessoa alterou ficam como estão.', 'nota'), estado, bts);
  ov.append(cx); document.body.append(ov); document.body.classList.add('cf-preso'); pub.focus();
  const fechar = () => { ov.remove(); document.body.classList.remove('cf-preso'); };
  const escolha = () => new Promise((ok) => { pub.onclick = () => { bts.hidden = true; ok(true); }; canc.onclick = () => { fechar(); ok(false); }; });
  return {escolha, diz: (t) => { estado.className = 'nota esc-est'; estado.textContent = t; }, falhou: (t) => { estado.className = 'erro esc-est'; estado.textContent = t; pub.textContent = 'Tentar outra vez'; canc.textContent = 'Fechar'; bts.hidden = false; },
    fim: (t) => new Promise((ok) => { estado.className = 'esc-est esc-ok'; estado.textContent = t; canc.hidden = true; pub.textContent = 'Fechar'; bts.hidden = false; pub.focus(); pub.onclick = () => { fechar(); ok(); }; })};
}
async function carregarEscala(fs, b) {
  const rot = b.textContent; b.disabled = true; const diz = (t) => { b.textContent = t; }; const rpc = async (n, a) => { const { data, error } = await sb.rpc(n, a); if (error) throw error; return data; };
  try {
    if (fs.length > 4) throw new Error('escolhe só os PDF de uma escala (no máximo 4).');
    const ficheiros = []; for (const f of fs) ficheiros.push({nome: limpo(f.name, 120), paginas: await escLerPdf(f, diz)});
    diz('A perceber a escala…');
    const r = await sb.functions.invoke('verificar-escalas', {body: {acao: 'ler_escala', ficheiros}});
    if (r.error || !r.data) throw new Error('o servidor não respondeu. Tenta outra vez.');
    if (!r.data.ok) throw new Error(r.data.erro);
    const lida = r.data.escala, coimbra = !!lida.coimbra; const args = {p_escala: lida.escala, p_desde: lida.desde, p_alteracao: lida.alteracao, p_servicos: lida.servicos, p_seq: lida.seq && lida.seq.length ? lida.seq : null};
    if (coimbra) await lerEscalasCoimbra();
    const c = coimbra ? escCompararCoimbra(lida.coimbra, lida.desde) : await rpc('escala_carregar', {...args, p_publicar: false});
    const cx = escCaixa(lida, c); let gravada = false, de = c.desde, dias = 0;
    while (await cx.escolha()) {
      try {
        cx.diz('A gravar a escala…');
        if (coimbra) { await rpc('escala_coimbra_carregar', {p_desde: lida.desde, p_alteracao: lida.alteracao, p_escala: lida.coimbra}); await lerEscalasCoimbra(); }
        else {
          if (!gravada) { await rpc('escala_carregar', {...args, p_publicar: true}); gravada = true; }
          // os dias de cada pessoa, duas semanas de cada vez (o servidor corta pedidos demorados); se falhar a meio, "Tentar outra vez" continua daqui
          while (de <= c.gerar_ate) {
            const ate = [escMais(de, 13), c.gerar_ate].sort()[0];
            cx.diz('A pôr os serviços no calendário: ' + MES[+de.slice(5, 7) - 1] + ' ' + de.slice(0, 4) + '. Não feches a página.');
            dias += num((await rpc('escala_gerar_dias', {p_escala: lida.escala, p_de: de, p_ate: ate})).dias); de = escMais(ate, 1);
          }
        }
        await cx.fim('✓ ' + lida.escala + ' publicada, a partir de ' + escData(lida.desde) + (dias ? ' (' + dias.toLocaleString('pt-PT') + ' serviços no calendário)' : '') + '.');
        arrancar(); break;
      } catch (e) { cx.falhou((gravada ? 'A escala ficou gravada, mas o calendário parou a meio: ' : 'Não foi possível publicar: ') + (e.message || e)); }
    }
  } catch (e) { alert('Não foi possível carregar a escala: ' + (e.message || e)); }
  b.textContent = rot; b.disabled = false;
}
$('b-escala').addEventListener('click', () => $('f-escala').click());
$('f-escala').addEventListener('change', () => { const fs = Array.from($('f-escala').files); $('f-escala').value = ''; if (fs.length) carregarEscala(fs, $('b-escala')); });
