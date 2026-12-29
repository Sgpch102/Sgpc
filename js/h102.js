// Leitura dos mapas H102 em PDF e regras da escala (dias, serviço de cada posição, horas).
// ===== Leitura dos mapas H102 em PDF (porta de parse.py + build_ano.py + rules.py + calc_horas.py) =====
// Usa escalaEm (escala COBM20 em vigor em cada dia) e COMBOIOS (horários CP), injetados na página.
const H102 = (() => {
  const X_MAT = 181, X_ROT = 218, X_PREV = 258, X_OBS = 449;

  // ---------- leitura do PDF (pdf.js) ----------
  async function lerPdf(pdfjs, bytes) {
    const doc = await pdfjs.getDocument({data: bytes}).promise;
    let data = null, escala = null; const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pg = await doc.getPage(n); const H = pg.getViewport({scale: 1}).height;
      const its = (await pg.getTextContent()).items.filter((i) => i.str && i.str.trim()).map((i) => ({s: i.str.trim(), x: i.transform[4], y: H - i.transform[5]}));
      for (const i of its) { const m = i.s.match(/Mapa H102 de .*?(\d\d\/\d\d\/\d{4})/); if (m) data = m[1]; }
      const body = its.filter((i) => i.y > 122 && i.y < H - 50);
      const marcas = body.filter((i) => i.s === 'Escala' && i.x < 40).map((w) => { const nx = body.filter((v) => Math.abs(v.y - w.y) < 2 && v.x > w.x).sort((a, b) => a.x - b.x)[0]; return {y: w.y, nome: nx ? nx.s : '?'}; });
      const mats = body.filter((i) => /^\d{7}$/.test(i.s) && i.x >= X_MAT - 2 && i.x < X_ROT).sort((a, b) => a.y - b.y);
      mats.forEach((mw, k) => {
        const t0 = mw.y - 3, t1 = k + 1 < mats.length ? mats[k + 1].y - 3 : 1e9;
        for (const mk of marcas) if (mk.y < t0) escala = mk.nome;
        const row = body.filter((w) => w.y >= t0 && w.y < t1 && !marcas.some((mk) => Math.abs(w.y - mk.y) < 2));
        const nome = row.filter((w) => w.x < X_MAT - 2 && Math.abs(w.y - mw.y) < 2).sort((a, b) => a.x - b.x).map((w) => w.s).join(' ');
        const rot = row.filter((w) => w.x >= X_ROT && w.x < X_PREV).map((w) => w.s).join(' ');
        const linhas = (sel) => { const L = new Map(); sel.sort((a, b) => Math.round(a.y) - Math.round(b.y) || a.x - b.x).forEach((w) => { const k2 = Math.round(w.y); if (!L.has(k2)) L.set(k2, []); L.get(k2).push(w.s); }); return Array.from(L.values()).map((v) => v.join(' ')); };
        out.push({escala, nome, mat: mw.s, rot, previsto: linhas(row.filter((w) => w.x >= X_PREV && w.x < X_OBS)), obs: linhas(row.filter((w) => w.x >= X_OBS))});
      });
    }
    return {data, linhas: out};
  }

  // ---------- regras da escala (IET 14) ----------
  const pascoa = (y) => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mes = Math.floor((h + l - 7 * m + 114) / 31), dia = (h + l - 7 * m + 114) % 31 + 1; return Date.UTC(y, mes - 1, dia); };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const FER = new Set();
  for (let y = 2000; y <= 2100; y++) { const p = pascoa(y); [[1, 1], [4, 25], [5, 1], [6, 10], [8, 15], [10, 5], [11, 1], [12, 1], [12, 8], [12, 25]].forEach(([m, d]) => FER.add(iso(Date.UTC(y, m - 1, d)))); [p - 2 * 864e5, p, p + 60 * 864e5].forEach((t) => FER.add(iso(t))); }
  const somaDia = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * 864e5);
  const dtype = (d) => FER.has(d) ? 'F' : FER.has(somaDia(d, 1)) ? 'V' : FER.has(somaDia(d, -1)) ? 'S' : 'N';
  const dow = (d) => new Date(d + 'T00:00:00Z').getUTCDay() + 1; // 1 = domingo
  function match(spec, day, t) {
    for (const tok of spec.split(/\s+/)) { const m = tok.match(/^(\d)(?:\.\.(\d))?([NFVS]*)$/); if (!m) continue; const a = +m[1], b = +(m[2] || m[1]); if (a <= day && day <= b && (!m[3] || m[3].includes(t))) return true; }
    return false;
  }
  // de: o dia que escolhe a alteração da escala, quando não é o próprio dia
  function service(os, d, de) {
    const day = dow(d), t = dtype(d), hits = []; let prev = false;
    for (const x of (escalaEm(de || d)[os] || [])) { if (!x.dias) { if (prev) hits.push(x); continue; } prev = match(x.dias, day, t); if (prev) hits.push(x); }
    return hits;
  }

  // ---------- construir as linhas (build_ano.py) ----------
  const DOW = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  const RE_PTS = /PT \d\[(\d\d:\d\d)(?::\d\d)? - ?(\d\d:\d\d)(?::\d\d)?\]/g;
  function MOT(c, d) { d = d.replace(/\s*\(.*/, '').trim(); const dl = d.toLowerCase(); if (c === 'A7023') return 'Compensação'; if (dl.includes('férias')) return 'Férias'; if (dl.includes('baixa')) return 'Baixa'; if (dl.includes('licen') || dl.includes('parental')) return 'Licença'; if (dl.includes('forma')) return 'Formação'; return d; }
  function ptparts(t) { const out = []; const re = /PT \d\[(\d\d:\d\d)(?::\d\d)? - ?(\d\d:\d\d)(?::\d\d)?\]\s*=\s*(.*?)(?=\s*;?\s*\^?\s*PT \d\[|$)/g; let m; while ((m = re.exec(t))) { out.push({ini: m[1], fim: m[2], loc: 'COB', texto: m[3].trim()}); if (m[0] === '') re.lastIndex++; } return out; }
  const titulo = (s) => s.toLowerCase().replace(/(^|[^a-zà-ÿ])([a-zà-ÿ])/g, (a, b, c) => b + c.toUpperCase());
  const tira = (s) => s.replace(/\s*M\d\d - \/ ROT\. \w+/g, '').trim();

  // quem fez serviço na véspera e já não vinha em viagem às 00:00 (y: a linha da véspera; sem ela, ou sem horário, não se sabe)
  function acabouNaVespera(y) {
    if (!y) return false;
    const hs = Array.from(String(y.horario || '').matchAll(/(\d\d:\d\d)–(\d\d:\d\d)/g));
    return hs.length ? !hs.some((h) => h[2] === '24:00' || h[2] <= h[1]) : /^(D|AUS|A\d{4})$/.test(String(y.codigo || ''));
  }
  // vespera: Map matrícula → linha do dia anterior (se houver)
  function construir(diaIso, linhas, vespera) {
    const rows = [];
    linhas.forEach((r, ordem) => {
      const prev = r.previsto, first = prev[0] || '';
      let txt = ''; for (const ln of prev.slice(1)) txt += (txt.endsWith('-') || !txt) ? ln : ' ' + ln;
      const pts = Array.from(txt.matchAll(RE_PTS)).map((m) => [m[1], m[2]]);
      let servico = '', rotef = '', tipo = '', cod = '', partes = [], motivo = '';
      const m2 = first.match(/^(M\d\d) - ROT\. (<-)?([A-Z]{0,2}\d+[A-Z]?)(\^+)?/);
      if (first === 'Ausência') { tipo = 'Ausência'; cod = 'AUS'; motivo = 'Ausência'; }
      else if (/^A\d{4}$/.test(first)) {
        const o = r.obs.find((x) => x.startsWith(first)); const desc = (o ? o.replace(/^A\d{4}\s*-\s*/, '') : '') || first;
        if (first === 'A0033') { tipo = 'Feriado (A0033)'; cod = first; } else if (first === 'A0032') { tipo = 'Descanso'; cod = 'D'; } else { tipo = 'Ausência'; motivo = MOT(first, desc); cod = first; }
      } else if (m2) {
        rotef = m2[3]; const alt = !!m2[4];
        if (m2[2]) { tipo = 'Fim do serviço da véspera'; cod = '<-' + rotef; const m3 = txt.match(/ROT\. (\w+)/); if (m3) { cod += ' / ' + m3[1]; rotef = m3[1]; } }
        else if (!/^\d/.test(rotef)) { tipo = 'Rotação ' + rotef.match(/^[A-Z]+/)[0]; cod = rotef + (alt ? '^' : ''); }
        else if (alt) { tipo = 'Alterado'; cod = rotef + '^'; }
        else if (rotef !== r.rot) { tipo = 'Trocado'; cod = '→' + rotef; }
        else { tipo = 'Escalado'; cod = rotef; }
      } else if (first) { tipo = 'Outro'; cod = first; }
      else if (r.rot === 'D') { tipo = 'Descanso'; cod = 'D'; }
      else { tipo = 'Escalado'; cod = r.rot; rotef = r.rot; }
      const dig = /^\d+$/.test(rotef);
      // rotação que começa com o fim da véspera (ex.: a 12, 00:00–00:34): se ontem não a fez, esse bocado não é dele,
      // quer tenha trocado hoje, quer faça a sua rotação depois de ontem ter feito outra ou estado ausente
      const soHoje = (tipo === 'Trocado' || tipo === 'Escalado') && !!vespera && acabouNaVespera(vespera.get(r.mat));
      const base = () => { const l = service(rotef, diaIso); return soHoje && l.some((x) => x.ap_hora) ? l.slice(l.findIndex((x) => x.ap_hora)) : l; };
      // fim da véspera + serviço de hoje já alterado (ROT. 74^ com PT próprio): o PT do H102 substitui a rotação base, não se soma
      // só fim da véspera ("<-59" com PT, sem outra rotação): também só conta o PT do H102, a rotação base não se junta
      const proprio = tipo === 'Fim do serviço da véspera' && (/PT \d\[.*ROT\. \w+\^+\s*PT \d\[/.test(txt) || (pts.length > 0 && !cod.includes(' / ')));
      if (proprio) {
        servico = tira(txt); partes = ptparts(txt);
      } else if (pts.length && tipo === 'Fim do serviço da véspera' && dig) {
        const h = service(rotef, diaIso); const parte = tira(txt);
        servico = parte + ' ; ROT. ' + rotef + ': ' + h.map((x) => x.servico).join(' ; ');
        partes = pts.length > 1 ? ptparts(txt) : ptparts(parte).concat(h.filter((x) => x.ap_hora).map((x) => ({ini: x.ap_hora, fim: x.ret_hora, loc: x.ap_local, texto: x.servico})));
      } else if (pts.length) { servico = tira(txt); partes = ptparts(servico); }
      else if (dig && r.escala === 'M20' && tipo !== 'Ausência' && tipo !== 'Descanso') {
        const h = base();
        if (h.length) {
          servico = h.map((x) => x.servico).join(' ; ');
          partes = h.map((x) => ({ini: x.ap_hora, fim: x.ret_hora, loc: x.ap_local, texto: x.servico}));
          if (h.every((x) => x.servico === 'Descanso') && tipo === 'Escalado') tipo = 'Descanso';
          if (h.some((x) => x.servico === 'SUPRA') && tipo === 'Escalado') tipo = 'SUPRA';
        }
      }
      let ap = '', ret = ''; const hor = pts.map(([a, b]) => a + '–' + b);
      if (proprio) {
        const cods = (servico.slice(Math.max(0, servico.lastIndexOf('^ PT '))).match(/\b[A-Z]{3}\b/g) || []);
        if (cods.length) ret = cods[cods.length - 1];
      } else if (!pts.length || tipo === 'Fim do serviço da véspera') {
        if (dig && r.escala === 'M20' && tipo !== 'Ausência') {
          const hh = base();
          if (hh.length && !pts.length) { const f = hh.find((x) => x.ap_hora); ap = f ? f.ap_local : ''; ret = hh[hh.length - 1].ret_local; }
          else if (hh.length && tipo === 'Fim do serviço da véspera') ret = hh[hh.length - 1].ret_local;
          for (const x of hh) if (x.ap_hora || x.ret_hora) hor.push((x.ap_hora || '00:00') + '–' + (x.ret_hora || '24:00'));
        }
      }
      if (pts.length && tipo !== 'Fim do serviço da véspera') {
        const corpo = servico.replace(/PT \d\[[^\]]*\]\s*=\s*/g, '');
        const cods = (corpo.match(/\b[A-Z]{3}\b/g) || []).filter((c) => c !== 'PT' && c !== 'ROT');
        if (cods.length) { ap = cods[0]; ret = cods[cods.length - 1]; }
      }
      const [y, mo, dd] = diaIso.split('-').map(Number); const wd = (new Date(Date.UTC(y, mo - 1, dd)).getUTCDay() + 6) % 7;
      rows.push({partes, ap_local: ap, ret_local: ret, horario: hor.join(' + '), data: diaIso, dia: DOW[wd], tipo_dia: dtype(diaIso), escala: r.escala, matricula: r.mat, nome: titulo(r.nome), ordem, rot_escala: r.rot, codigo: cod, tipo, rot_efetiva: rotef, servico, observacoes: r.obs.join(' '), motivo});
    });
    for (const x of rows) {
      x.folga = x.tipo === 'Descanso' ? 1 : 0;
      x.folga_trabalhada = (x.rot_escala === 'D' && x.tipo !== 'Descanso' && x.tipo !== 'Ausência' && !x.tipo.startsWith('Feriado') && !(x.tipo.startsWith('Fim') && !x.codigo.includes(' / '))) ? 1 : 0;
      const t = x.servico.replace(/PT \d\[[^\]]*\]/g, '').replace(/\d{1,2}:\d\d/g, '');
      const nums = []; for (const m of t.matchAll(/(?<![\d:])(\d{3,5})(?![\d:])/g)) if (!nums.includes(m[1])) nums.push(m[1]);
      x.comboios = nums.join(', ');
      const nt = x.tipo === 'Descanso' || x.tipo === 'Ausência' || x.tipo.startsWith('Feriado');
      x.minutos = nt ? 0 : dur(x.horario);
      x.reservas = (x.servico.match(/Resv\.|Reserva/g) || []).length;
      x.supra = x.servico.includes('SUPRA') && x.tipo !== 'Descanso' && x.tipo !== 'Ausência' ? 1 : 0;
      horas(x);
      const trab = !nt; const fora = (c) => !!c && !SEM_REPOUSO.has(c);
      if (x.servico.startsWith('PT')) x.ap_local = inicio(x);
      // em Campanhã (PCA) só há dormida se o serviço acabar lá: às 00:00 ainda segue viagem, e o táxi sem destino é a volta a casa
      const segue = x.ret_local === 'PCA' && (/–(00:00|24:00)$/.test(x.horario) || /-\s*t[aá]xi s\/s\s*$/i.test(x.servico));
      x.dormida_fora = trab && fora(x.ret_local) && !segue ? 1 : 0;   // acaba fora: dorme fora nessa noite
      x.inicio_fora = trab && fora(x.ap_local) ? 1 : 0;     // começa fora: dormiu fora na noite anterior
      // às 00:00 ainda vinha em serviço da véspera: a dormida é onde acaba esse primeiro período (em casa não conta)
      if (trab && /^PT \d\[00:00/.test(x.servico) && x.partes.length) {
        const p1 = tira(x.partes[0].texto);
        const fim = (p1.match(/\b[A-Z]{3}\b/g) || []).pop() || (/^RG(16|36)830\b/.test(p1) ? 'FFO' : '');   // 16830 e 36830 acabam na Figueira da Foz
        if (fim && fora(fim) && x.partes.length > 1) { x.inicio_fora = 1; x.ap_local = fim; } else if (fim) x.inicio_fora = 0;
      }
    }
    return rows;
  }
  function dur(h) { let t = 0; for (const m of (h || '').matchAll(/(\d{1,2}:\d\d)–(\d{1,2}:\d\d)/g)) { const [ha, ma] = m[1].split(':').map(Number), [hb, mb] = m[2].split(':').map(Number); const a = ha * 60 + ma; let b = hb * 60 + mb; if (b <= a) b += 1440; t += b - a; } return t; }

  // ---------- horas de condução e reserva (calc_horas.py) ----------
  const ST = {COB: 'Coimbra-B', AVO: 'Aveiro', AVV: 'Aveiro', FFO: 'Figueira da Foz', ENT: 'Entroncamento', PCA: 'Porto Campanhã', ALF: 'Granja do Ulmeiro', POM: 'Pombal', SOU: 'Soure', ESP: 'Espinho', OVA: 'Ovar', PSB: 'Porto São Bento', OAZ: 'Oliveira de Azeméis', SVO: 'Sernada do Vouga', MAC: 'Macinhata', ESV: 'Espinho - Vouga', AGU: 'Águeda', CPA: 'Porto Campanhã', VEE: 'Verride', MTM: 'Montemor', LRS: 'Lares', TAV: 'Taveiro', EIX: 'Eixo', SJM: 'São João da Madeira', GUA: 'Guarda', VFO: 'Vilar Formoso', COV: 'Covilhã', LSA: 'Lisboa Santa Apolónia', ORI: 'Lisboa Oriente', BLA: 'Braga', BRA: 'Braga', COL: 'Contumil', ERM: 'Ermesinde', LOO: 'Lousado', FAM: 'Famalicão', NIN: 'Nine', GUS: 'Guimarães', MCS: 'Marco de Canaveses', PEN: 'Penafiel', LBA: 'Leça do Balio', GAI: 'Vila Nova de Gaia', CAE: 'Caxarias', CRA: 'Caldas da Rainha', TVE: 'Torres Vedras', LRA: 'Leiria', MRG: 'Marinha Grande'};
  const tm = (s) => { if (!s) return null; const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  function stops(n) {
    const v = COMBOIOS[n]; if (!v) return null;
    const seen = new Map(); for (const [st, t] of v) if (!seen.has(st)) seen.set(st, tm(t));
    let items = Array.from(seen).sort((a, b) => a[1] - b[1]);
    const ts = items.map((x) => x[1]);
    if (ts.length && ts[ts.length - 1] - ts[0] > 720) { items = items.map(([s, t]) => [s, t < 720 ? t + 1440 : t]); items.sort((a, b) => a[1] - b[1]); }
    return items;
  }
  function at(n, code, first) {
    const s = stops(n); if (!s) return null; const name = ST[code];
    if (name) for (const [st, t] of s) if (st.startsWith(name) || name.startsWith(st.replace(/[ -]+$/, ''))) return t;
    return first ? s[0][1] : null;
  }
  const last = (n) => { const s = stops(n); return s ? s[s.length - 1][1] : null; };
  // estação onde se apanha o comboio, com o serviço a começar às S (minutos)
  function apanha(n, S) {
    const s = stops(n); if (!s) return null;
    const p = s.find(([, t]) => S === null || t >= S - 5) || s[0];
    return code(p[0]);
  }
  function parte(p) {
    const todos = p.texto.split('-').map((t) => t.trim()).filter(Boolean);
    let toks = todos.filter((t) => !/^(PR|RB|ET|RG)?[23]\d{4}\b/.test(t));
    let loc = p.loc || 'COB'; let S = tm(p.ini), E = tm(p.fim);
    if (E === null && S !== null) E = 1440; if (S === null && E !== null) S = 0;
    // só reserva, sem comboios: conta o horário todo, menos 50 min de refeição se houver (TR)
    if (S !== null && todos.some((t) => t !== '(TR)') && todos.every((t) => /^(\(TR\)|Resv\.?|Reserva)$/.test(t))) return [0, true, Math.max(0, E - S + (E <= S ? 1440 : 0) - (todos.includes('(TR)') ? 50 : 0)), true];
    // o 1.º comboio acaba onde se julgava começar (ex.: "PR5402-5402 COB"): a pessoa começa fora, na estação onde o apanha
    // (às 00:00 já vinha em serviço da véspera e não se sabe onde o apanhou: fica como estava)
    const i1 = toks.findIndex((t) => /^((PR|RB)?\d{3,5}(?!\d)|t[aá]xi)/i.test(t));
    const m1 = i1 < 0 ? null : toks.slice(i1, i1 + 3).filter((t) => t !== '(TR)').join('-').match(/^(?:(?:PR|RB)(\d{3,5})-)?(\d{3,5})\s*([A-Z]{3})/);
    if (m1 && S !== 0 && m1[3] === loc && (!m1[1] || m1[1] === m1[2])) loc = apanha(m1[2], S) || loc;
    let cond = 0, ok = true, firstEv = null, lastArr = null, iF = null, iL = null, primeiro = true;
    // comboio que passa a meia-noite: o mapa corta o serviço às 00:00 e cada dia conta só a sua parte, para nenhum minuto contar duas vezes
    const conduz = (d, a) => {
      if (S === 0 && primeiro && E !== null && d > E) { d -= 1440; a -= 1440; }
      if (S === 0 && primeiro && d < 0 && a >= 0) d = 0;
      if (S !== null && S > 0 && (E === 0 || E === 1440) && d < 1440 && a > 1440) { a = 1440; if (d < S) d = S; }
      return a - d;
    };
    toks.forEach((t, i) => {
      let m = t.match(/^(PR|RB)(\d{3,5})$/);
      if (m) { const d = at(m[2], loc, true); if (firstEv === null) { iF = i; if (d === null) { ok = false; firstEv = false; } else firstEv = d - (m[1] === 'PR' ? 40 : 0); } return; }
      m = t.match(/^(\d{3,5})(s\/s)?\s*([A-Z]{3})?(.*)$/);
      if (m && !t.startsWith('ET') && !t.startsWith('RG')) {
        const n = m[1], ss = m[2], X = m[3]; let d = at(n, loc, true);
        // às 00:00 já vinha a andar neste comboio: conta desde a meia-noite, sem precisar de saber onde o apanhou
        if (S === 0 && primeiro && firstEv === null) { const s = stops(n); if (s && s[0][1] < 1440 && s[s.length - 1][1] > 1440) d = 1440; } let a = X ? at(n, X) : last(n);
        if (!X && a !== null && E !== null && d !== null) { const e2 = E >= d ? E : E + 1440; const aa = a >= d ? a : a + 1440; a = Math.min(aa, e2); }
        if (firstEv === null) { iF = i; firstEv = d !== null ? d : false; }
        if (d === null || a === null) { if (!ss) ok = false; lastArr = a; }
        else { if (a < d) a += 1440; const dm = conduz(d, a); if (S !== null && E !== null && dm > (((E - S) % 1440 + 1440) % 1440 || 1440)) ok = false; else if (!ss) cond += dm; lastArr = a; }
        primeiro = false; iL = i; if (X) loc = X; return;
      }
      m = t.match(/^t[aá]xi s\/s ([A-Z]{3})/i); if (m) loc = m[1];
    });
    let res = 0, resOk = true;
    const pre = iF !== null ? toks.slice(0, iF) : toks;
    if (pre.some((t) => t.startsWith('Resv') || t.startsWith('Reserva')) && iF !== null) {
      if (firstEv === false || firstEv === null || S === null) resOk = false;
      else {
        let f = firstEv; if (f < S) f += 1440;
        // pelo horário atual o comboio já partiu antes de o serviço começar (ex.: o 121 passou das 09:51 para as 08:46): não se sabe a reserva
        if (E !== null && f - S > (((E - S) % 1440 + 1440) % 1440 || 1440)) resOk = false;
        else res += Math.max(0, f - S - (pre.includes('(TR)') ? 50 : 0));
      }
    }
    if (iL !== null) {
      const post = toks.slice(iL + 1).filter((t) => !/^(ET|RG)\d/.test(t));
      if (post.some((t) => t.startsWith('Resv') || t.startsWith('Reserva'))) {
        if (lastArr === null || E === null) resOk = false;
        else { let e = E; while (e < lastArr) e += 1440; const rg = toks.slice(iL + 1).some((t) => t.startsWith('RG')) ? 30 : 0; res += Math.max(0, e - lastArr - (post.includes('(TR)') ? 50 : 0) - rg); }
      }
    }
    return [cond, ok, res, resOk];
  }

  // Texto do serviço com as horas dos comboios, como na escala: "RB804 [19:48]-(TR)-804 [19:48–22:03] CRA"
  const hhmm = (m) => m == null ? '?' : String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  function anotar(texto, loc) {
    loc = loc || 'COB';
    return String(texto || '').split('-').map((t0) => {
      const t = t0.trim();
      let m = t.match(/^(?:Taxi|Táxi|taxi|TAXI) s\/s ([A-Z]{3})/); if (m) { loc = m[1]; return t; }
      m = t.match(/^Segue a ([A-Z]{3})/); if (m) { loc = m[1]; return t; }
      m = t.match(/^(PR|RB|ET|RG)?(\d{3,5})(s\/s)?(?:\s+([A-Z]{3}))?/);
      if (!m || m[1] === 'ET' || m[1] === 'RG' || !COMBOIOS[m[2]]) { if (m && m[4]) loc = m[4]; return t; }
      const dep = at(m[2], loc, false);
      if (m[4]) { const arr = at(m[2], m[4], false); loc = m[4]; return dep == null && arr == null ? t : t + ' [' + hhmm(dep) + '–' + hhmm(arr) + ']'; }
      return dep == null ? t : t + ' [' + hhmm(dep) + ']';
    }).join('-');
  }
  const INV = {}; for (const [k, v] of Object.entries(ST)) if (!(v in INV)) INV[v] = k;
  const code = (st) => { for (const [name, c] of Object.entries(INV)) if (st.startsWith(name) || name.startsWith(st.replace(/[ -]+$/, ''))) return c; return null; };
  function inicio(x) {
    const p = (x.partes || []).filter((q) => q.texto)[0]; if (!p) return '';
    const S = tm(p.ini);
    for (const t of p.texto.split('-').map((q) => q.trim())) {
      if (/^(táxi|taxi)/i.test(t)) return '';
      const m = t.match(/^(PR|RB)?(\d{3,5})/);
      if (m && !/^[23]\d{4}/.test(m[2]) && !t.startsWith('ET') && !t.startsWith('RG')) {
        const s = stops(m[2]); if (!s) return '';
        for (const [st, tt] of s) if (S === null || tt >= S - 5) return code(st) || '';
        // pelo horário atual o comboio já tinha passado: numa viagem s/s não se sabe onde a apanhou (antes punha a origem do comboio e contava uma dormida a mais)
        return /s\/s/.test(t) ? '' : code(s[0][0]) || '';
      }
    }
    return '';
  }
  function horas(x) {
    let c = 0, rs = 0, okc = true, okr = true, has = false;
    for (const p of x.partes || []) { if (!p.texto || p.texto === 'SUPRA' || p.texto === 'Descanso') continue; has = true; const [a, b, cc, d] = parte(p); c += a; rs += cc; okc = okc && b; okr = okr && d; }
    x.conducao_min = has ? c : 0; x.conducao_ok = (okc || !has) ? 1 : 0; x.reserva_min = rs; x.reserva_ok = okr ? 1 : 0;
  }
  // fora do módulo: a escala COBM20 só serve aos Maquinistas de Coimbra; os outros depósitos usam os serviços carregados (H102 ou previstos pela escala deles)
  const serviceVer = (os, d, de) => catVer() === 'maq-coimbra' ? service(os, d, de) : [];
  // revisores: minutos em cima dos comboios que a pessoa faz (partida → chegada de cada comboio, pelos horários CP)
  // não conta comboios s/s (viagem sem serviço), ET/RG/PR/RB, táxis nem rodoviários (2xxxx/3xxxx)
  function emComboio(texto, ap) {
    let loc = ap || null, min = 0, n = 0, ok = true;
    for (const parte of String(texto || '').split(/\s+;\s+/)) {
      for (let t of parte.replace(/^Serviço [^:]*:\s*/i, '').replace(/^PT \d+\[[^\]]*\]\s*=\s*/, '').split('-')) {
        t = t.trim(); let m = t.match(/^Segue a ([A-Z]{3})/); if (m) { loc = m[1]; continue; }
        m = t.match(/^t[aá]xi s\/s ([A-Z]{3})/i); if (m) { loc = m[1]; continue; }
        m = t.match(/^(PR|RB|ET|RG)?(\d{3,5})(s\/s)?(?:\s+([A-Z]{3}))?/); if (!m) continue;
        const X = m[4];
        if (!m[1] && !m[3] && !/^[23]\d{4}$/.test(m[2])) {
          const d = loc ? at(m[2], loc, true) : (stops(m[2]) || [[0, null]])[0][1]; let a = X ? at(m[2], X) : last(m[2]);
          if (d == null || a == null) ok = false; else { if (a < d) a += 1440; if (a - d > 600) ok = false; else { min += a - d; n++; } }
        }
        if (X) loc = X;
      }
    }
    return {min, n, ok};
  }
  // onde e a que horas acaba o serviço de uma posição. Quando passa a meia-noite, a escala guarda o fim no dia seguinte
  // da rotação seguinte (ex.: a 43 acaba às 00:12 na FFO, escrito na 44): vai buscá-lo aí
  function saida(os, d) {
    const l = serviceVer(String(os), d).filter((x) => x.servico && x.servico !== 'Descanso' && x.servico !== 'SUPRA'); const u = l[l.length - 1]; if (!u) return null;
    const f = u.ret_hora ? u : serviceVer(String(+os % N_POS_COIMBRA + 1), somaDia(d, 1), d).find((x) => !x.ap_hora && x.ret_hora);
    return f ? {loc: f.ret_local || '', hora: f.ret_hora, passou: f !== u} : null;
  }
  return {lerPdf, construir, dtype, service: serviceVer, serviceCb: service, saida, anotar, ST, emComboio};
})();
