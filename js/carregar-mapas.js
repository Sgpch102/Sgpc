// Carregar mapas H102 em PDF (só admin).
// ---------- carregar mapas (só admin, dá para fazer no telemóvel) ----------
const PUB = ['data','matricula','nome','escala','ordem','rot_escala','rot_efetiva','codigo','tipo','motivo','horario','ap_local','ret_local','comboios','servico','observacoes','dormida_fora','inicio_fora','folga_trabalhada'];
const HOR = ['data','matricula','minutos','conducao_min','conducao_ok','reserva_min','reserva_ok','supra','reservas'];
const INT = new Set(['ordem','dormida_fora','inicio_fora','folga_trabalhada','minutos','conducao_min','conducao_ok','reserva_min','reserva_ok','supra','reservas']);
// os mesmos limites da base de dados (sgpc-sql, sql/seguranca/16_validar_entradas.sql)
const TXT_MAX = {data: 10, matricula: 10, nome: 120, escala: 40, rot_escala: 20, rot_efetiva: 20, codigo: 40, tipo: 60, motivo: 120, horario: 200, ap_local: 12, ret_local: 12, comboios: 1000, servico: 4000, observacoes: 1000};
const SIM_NAO = new Set(['dormida_fora', 'inicio_fora', 'folga_trabalhada']);
const limpar = (r, campos) => Object.fromEntries(campos.map((c) => [c, SIM_NAO.has(c) ? (num(r[c]) ? 1 : 0) : INT.has(c) ? Math.round(entre(num(r[c]), 0, 9999)) : (r[c] == null ? null : limpo(r[c], TXT_MAX[c]))]));
const linhaOk = (r) => !!r && typeof r === 'object' && dataOk(r.data) && /^\d{3,10}$/.test(r.matricula);
$('b-carregar').addEventListener('click', () => $('f-carregar').click());
$('b-material').addEventListener('click', () => irPara('material'));
async function gravar(dados, extra, b) {
  const blocos = [['servicos', PUB, dados], ['servicos_horas', HOR, dados]]; let feito = 0; const tot = 2 * dados.length || 1;
  for (const [tab, campos, lst] of blocos) {
    for (let i = 0; i < lst.length; i += 500) {
      b.textContent = 'A gravar ' + Math.round(feito / tot * 100) + '%';
      const { error } = await sb.from(tab).upsert(lst.slice(i, i + 500).map((r) => limpar(r, campos)), {onConflict: 'data,matricula', returning: 'minimal'});
      if (error) throw error; feito += Math.min(500, lst.length - i);
    }
  }
  if (extra.length) { const { error } = await sb.from('servicos').upsert(extra, {onConflict: 'data,matricula', returning: 'minimal'}); if (error) throw error; }
}
async function lerPdfs(ficheiros, b) {
  const pdfjs = await carregarPdfjs();
  const lidos = new Map();
  for (const [i, f] of ficheiros.entries()) {
    b.textContent = 'A ler PDF ' + (i + 1) + ' de ' + ficheiros.length;
    await confirmarFicheiro(f, true);
    const r = await H102.lerPdf(pdfjs, new Uint8Array(await f.arrayBuffer()));
    if (!r.data || r.linhas.length < 20) throw new Error('não reconheci um mapa H102 em ' + f.name);
    const [d, m, y] = r.data.split('/'); const iso = y + '-' + m + '-' + d;
    if (!dataOk(iso)) throw new Error('a data do mapa em ' + f.name + ' não é válida (' + limpo(r.data, 20) + ')');
    if (!lidos.has(iso)) lidos.set(iso, r.linhas);
  }
  // por ordem de data: cada dia vê o que a pessoa fez na véspera (no mesmo envio ou já no site)
  const porDia = new Map();
  for (const iso of Array.from(lidos.keys()).sort()) {
    const ontem = new Date(Date.parse(iso + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
    const vespera = new Map((porDia.get(ontem) || (S.dados || []).filter((x) => x.data === ontem)).map((x) => [x.matricula, x]));
    porDia.set(iso, H102.construir(iso, lidos.get(iso), vespera));
  }
  return porDia;
}
// grava dia a dia pela função carregar_dia do Supabase (agentes: só dias novos; admin: também substitui)
async function enviarDias(porDia, b) {
  const dias = Array.from(porDia.keys()).sort(); const feitos = [], falhas = [];
  for (const [i, d] of dias.entries()) {
    b.textContent = 'A gravar ' + d.slice(8, 10) + '/' + d.slice(5, 7) + ' (' + (i + 1) + '/' + dias.length + ')';
    const rows = porDia.get(d);
    const ma = rows.findIndex((r) => !linhaOk(r)); if (ma >= 0) { falhas.push(d.slice(8, 10) + '/' + d.slice(5, 7) + ': a linha ' + (ma + 1) + ' do mapa não tem matrícula ou data válida'); continue; }
    const { error } = await sb.rpc('carregar_dia', {p_dia: d, p_servicos: rows.map((r) => limpar(r, PUB)), p_horas: rows.map((r) => limpar(r, HOR))});
    if (error) falhas.push(d.slice(8, 10) + '/' + d.slice(5, 7) + ': ' + error.message); else feitos.push(d.slice(8, 10) + '/' + d.slice(5, 7));
  }
  return {feitos, falhas};
}
async function carregarFicheiros(fs, b, rotulo) {
  b.disabled = true;
  try {
    const pdfs = fs.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    if (pdfs.length > 62) throw new Error('escolhe no máximo 62 PDFs de cada vez');
    if (pdfs.length) {
      const r = await enviarDias(await lerPdfs(pdfs, b), b);
      alert((r.feitos.length ? 'Mapa carregado: ' + r.feitos.join(', ') + '. Obrigado!' : '') + (r.falhas.length ? (r.feitos.length ? '\n' : '') + r.falhas.join('\n') : ''));
    } else if (S.perfil && S.perfil.admin) {
      await confirmarFicheiro(fs[0]);
      const dados = JSON.parse(await fs[0].text());
      if (!Array.isArray(dados) || !dados.length) throw new Error('o ficheiro não é um servicos.json');
      const ma = dados.findIndex((r) => !linhaOk(r)); if (ma >= 0) throw new Error('o registo ' + (ma + 1) + ' não tem matrícula ou data válida; nada foi gravado');
      await gravar(dados, [], b); alert(dados.length + ' registos carregados.');
    } else throw new Error('escolhe o PDF do mapa H102');
    b.textContent = rotulo; arrancar();
  } catch (e) { b.textContent = rotulo; alert('Não foi possível carregar: ' + (e.message || e)); }
  b.disabled = false;
}
$('f-carregar').addEventListener('change', async () => {
  const fs = Array.from($('f-carregar').files); $('f-carregar').value = ''; if (!fs.length) return;
  await carregarFicheiros(fs, $('b-carregar'), 'Carregar mapas');
});
