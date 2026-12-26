// Perfis dos colegas: foto, sobre mim, denúncias.
// ---------- Perfis (mini rede social) ----------
const RS = {urls: new Map(), filtro: null, perfilId: null, fim: false};
const rsFalta = (e) => e && (e.code === 'PGRST202' || /rs_|function .* does not exist|schema cache/i.test(e.message || ''));
const rsErro = (e) => rsFalta(e) ? 'Os perfis ainda não estão ligados. Falta correr o rede_social.sql no Supabase.' : (e.message || e.code || 'erro desconhecido');
const rsIniciais = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((x) => x[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
const rsCat = (c) => { const p = caminhoCat(c); return p.length ? p[0] + ' · ' + p.slice(1).join(' · ') : ''; };
function rsQuando(iso) {
  const t = new Date(iso), s = (Date.now() - t.getTime()) / 1000;
  if (s < 60) return 'agora'; if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min'; if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
  if (s < 172800) return 'ontem'; return t.toLocaleDateString('pt-PT', {day: '2-digit', month: '2-digit'}) + ' ' + t.toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit'});
}
// links temporários (1 h) para as fotos, que estão numa pasta privada
async function rsLinks(caminhos) {
  const agora = Date.now(); const falta = [...new Set(caminhos.filter((c) => c && !(RS.urls.has(c) && RS.urls.get(c).ate > agora)))];
  if (falta.length && sb.storage) {
    try {
      const r = await sb.storage.from('fotos').createSignedUrls(falta, 3600);
      ((r && r.data) || []).forEach((x) => { if (x && x.signedUrl) RS.urls.set(x.path, {url: x.signedUrl, ate: agora + 3300000}); });
    } catch (e) { /* sem rede */ }
  }
  return (c) => (c && RS.urls.has(c)) ? RS.urls.get(c).url : null;
}
function rsAvatar(nome, url, tam) {
  const a = el('span', {className: 'rs-av', textContent: url ? '' : rsIniciais(nome)}); a.style.setProperty('--t', (tam || 40) + 'px'); a.setAttribute('aria-hidden', 'true');
  if (url) a.append(el('img', {src: url, alt: '', loading: 'lazy'}));
  return a;
}
function rsVerFoto(url) {
  const f = el('div', {className: 'rs-full', role: 'dialog'}, el('img', {src: url, alt: 'Foto'}), el('button', {className: 'btn', type: 'button', textContent: '✕ Fechar'}));
  f.setAttribute('aria-label', 'Foto'); f.addEventListener('click', () => f.remove()); document.body.append(f);
}
// reduz a foto no telemóvel antes de enviar (e tira os dados escondidos da foto, como a localização)
async function rsReduzir(file, max, quadrada) {
  await confirmarFicheiro(file);
  const u = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Este formato de imagem não é suportado. Experimenta uma foto JPG ou PNG.')); i.src = u; });
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (quadrada) { const l = Math.min(sw, sh); sx = (sw - l) / 2; sy = (sh - l) / 2; sw = sh = l; }
    const k = Math.min(1, max / Math.max(sw, sh));
    const c = el('canvas', {width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k))});
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return await new Promise((ok, ko) => c.toBlob((b) => b ? ok(b) : ko(new Error('Não foi possível preparar a foto.')), 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(u); }
}
async function rsEnviar(blob, tipo) {
  const c = S.perfil.id + '/' + tipo + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
  const r = await sb.storage.from('fotos').upload(c, blob, {contentType: 'image/jpeg', upsert: false});
  if (r.error) throw new Error(/bucket|not found/i.test(r.error.message || '') ? 'Falta correr o rede_social.sql no Supabase.' : (r.error.message || 'não foi possível enviar a foto'));
  return c;
}
const rsTirar = async (c) => { if (c && sb.storage && c.startsWith(S.perfil.id + '/')) { try { await sb.storage.from('fotos').remove([c]); } catch (e) { /* fica */ } } };
// botão que pede segunda carga para confirmar (sem janelas do browser)
function rsConfirmar(texto, aoConfirmar, classe) {
  const b = el('button', {className: 'btn ' + (classe || ''), type: 'button', textContent: texto}); let t = null;
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Carrega outra vez para confirmar'; t = setTimeout(() => { delete b.dataset.c; b.textContent = texto; }, 4000); return; }
    clearTimeout(t); b.disabled = true; await aoConfirmar(); b.disabled = false; delete b.dataset.c; b.textContent = texto;
  });
  return b;
}
function rsIrPerfil(id) { RS.perfilId = id && id !== S.perfil.id ? id : null; irPara('perfil'); }

// caixa para denunciar
function rsDenunciar(tipo, alvo, onde) {
  const caixa = el('div', {className: 'rs-den'});
  const inp = el('input', {type: 'text', maxLength: 300, placeholder: 'Porquê? (opcional)'}); inp.setAttribute('aria-label', 'Motivo da denúncia');
  const msg = el('span', {className: 'nota'});
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Enviar denúncia'});
  b.addEventListener('click', async () => {
    b.disabled = true; const r = await sb.rpc('rs_denunciar', {p_tipo: tipo, p_alvo: String(alvo), p_motivo: inp.value});
    if (r.error) { b.disabled = false; msg.textContent = rsErro(r.error); return; }
    caixa.replaceChildren(el('span', {className: 'nota', textContent: 'Obrigado. Um administrador vai ver a denúncia.'}));
  });
  caixa.append(el('div', {className: 'ptroca-l'}, inp, b), msg); onde.replaceChildren(caixa); inp.focus();
}

// denúncias por resolver (só admins)
async function rsDenunciasAdmin(caixa) {
  if (!S.perfil.admin && !S.perfil.admin_geral) return;
  const r = await sb.rpc('rs_denuncias'); if (r.error || !(r.data || []).length) { caixa.replaceChildren(); return; }
  const nomeTipo = {publicacao: 'Publicação', comentario: 'Comentário', perfil: 'Perfil'};
  caixa.replaceChildren(el('section', {className: 'card rs-dens'}, el('h2', {textContent: '🚩 Denúncias por resolver (' + r.data.length + ')'}),
    ...r.data.map((d) => {
      const apagar = rsConfirmar(d.tipo === 'perfil' ? 'Tirar foto e texto' : 'Apagar', async () => {
        const x = d.tipo === 'publicacao' ? await sb.rpc('rs_apagar_publicacao', {p_id: +d.alvo}) : d.tipo === 'comentario' ? await sb.rpc('rs_apagar_comentario', {p_id: +d.alvo}) : await sb.rpc('rs_limpar_perfil', {p_id: d.alvo});
        if (!x.error) { await sb.rpc('rs_resolver_denuncia', {p_id: d.id}); rsDenunciasAdmin(caixa); }
      });
      const ign = el('button', {className: 'btn', type: 'button', textContent: 'Está bem assim'});
      ign.addEventListener('click', async () => { await sb.rpc('rs_resolver_denuncia', {p_id: d.id}); rsDenunciasAdmin(caixa); });
      return el('div', {className: 'rs-den-l'},
        el('div', {}, el('b', {textContent: (nomeTipo[d.tipo] || d.tipo) + ' de ' + (d.autor_nome || '(já apagado)')}), el('small', {className: 'nota', textContent: ' · denunciado por ' + d.quem_nome + ' · ' + rsQuando(d.criada)})),
        d.texto ? el('p', {className: 'rs-txt', textContent: '«' + d.texto + '»'}) : '', d.motivo ? el('p', {className: 'nota', textContent: 'Motivo: ' + d.motivo}) : '',
        el('div', {className: 'rs-esc-b'}, apagar, ign));
    })));
}

// o meu telemóvel, no meu perfil (o mesmo de ⚙︎)
function rsTelProprio() {
  const inp = el('input', {type: 'tel', inputMode: 'tel', autocomplete: 'tel', placeholder: '9xx xxx xxx', value: (S.perfil && S.perfil.telefone) || ''}); inp.setAttribute('aria-label', 'O meu telemóvel');
  const b = el('button', {className: 'btn pri', type: 'button', textContent: 'Guardar'}); const m = el('span', {className: 'nota'});
  b.addEventListener('click', async () => {
    m.textContent = 'A guardar…'; const r = await sb.rpc('guardar_telefone', {p_tel: inp.value});
    if (r.error) { m.textContent = 'Não foi possível guardar (' + (r.error.message || r.error.code) + ').'; return; }
    S.perfil.telefone = inp.value.replace(/[^0-9+]/g, '') || null; m.textContent = inp.value.trim() ? 'Guardado. Aparece no teu perfil.' : 'Tirado do perfil.';
  });
  return el('div', {}, el('label', {className: 'nota', textContent: 'O meu telemóvel (opcional)'}), el('div', {className: 'ptroca-l'}, inp, b), m);
}
async function vistaPerfil(v) {
  const alvo = RS.perfilId; const topo = el('section', {className: 'card rs-perfil'}, el('p', {className: 'nota', textContent: 'A carregar…'}));
  const colegas = el('section', {className: 'card'}); const dens = el('div');
  v.append(topo, colegas, dens);
  const r = await sb.rpc('rs_perfil', {p_id: alvo});
  if (S[admin() ? 'vista' : 'vistaAg'] !== 'perfil') return;
  if (r.error || !(r.data || []).length) { topo.replaceChildren(el('p', {className: 'nota', textContent: r.error ? rsErro(r.error) : (window.DEMO ? 'Os perfis não funcionam no modo demonstração.' : 'Este perfil já não existe.')})); return; }
  const p = r.data[0]; const lk = await rsLinks([p.foto]);
  const av = rsAvatar(p.nome, lk(p.foto), 112); if (lk(p.foto)) av.addEventListener('click', () => rsVerFoto(lk(p.foto)));
  const cab = el('div', {className: 'rs-pcab'}, av, el('div', {}, el('h2', {className: 'rs-pnome', textContent: p.nome}), el('div', {className: 'nota', textContent: rsCat(p.categoria)})));
  topo.replaceChildren(cab);
  if (alvo) { const vb = el('button', {className: 'btn rs-voltar', type: 'button', textContent: '‹ O meu perfil'}); vb.addEventListener('click', () => rsIrPerfil(null)); topo.prepend(vb); }
  if (p.eu) {
    // editar o meu perfil
    let foto = p.foto;
    const fi = el('input', {type: 'file', accept: 'image/*', hidden: true});
    const bF = el('button', {className: 'btn pri', type: 'button', textContent: foto ? '📷 Mudar foto' : '📷 Pôr foto'});
    const msg = el('span', {className: 'nota', role: 'status'});
    const ta = el('textarea', {rows: 3, maxLength: 300, value: p.sobre || '', placeholder: 'Sobre mim (opcional): há quanto tempo estás na CP, onde costumas andar, o que quiseres partilhar.'}); ta.setAttribute('aria-label', 'Sobre mim');
    const bS = el('button', {className: 'btn pri', type: 'button', textContent: 'Guardar'});
    const guardar = async (novaFoto) => { const x = await sb.rpc('rs_guardar_perfil', {p_sobre: ta.value, p_foto: novaFoto}); if (x.error) throw new Error(rsErro(x.error)); };
    bF.addEventListener('click', () => fi.click());
    fi.addEventListener('change', async () => {
      const f = fi.files && fi.files[0]; fi.value = ''; if (!f) return;
      msg.textContent = 'A enviar a foto…'; let cam = null;
      try { const b = await rsReduzir(f, 480, true); cam = await rsEnviar(b, 'perfil'); await guardar(cam); await rsTirar(foto); foto = cam; msg.textContent = 'Foto guardada.'; v.replaceChildren(); vistaPerfil(v); }
      catch (e) { if (cam) await rsTirar(cam); msg.textContent = 'Não foi possível: ' + e.message; }
    });
    const bT = foto ? rsConfirmar('Tirar a foto', async () => { try { await guardar(null); await rsTirar(foto); v.replaceChildren(); vistaPerfil(v); } catch (e) { msg.textContent = e.message; } }) : '';
    bS.addEventListener('click', async () => { bS.disabled = true; msg.textContent = 'A guardar…'; try { await guardar(foto); msg.textContent = 'Guardado.'; } catch (e) { msg.textContent = 'Não foi possível: ' + e.message; } bS.disabled = false; });
    topo.append(el('div', {className: 'rs-esc-b'}, bF, bT), el('label', {className: 'nota', textContent: 'Sobre mim'}), ta, el('div', {className: 'rs-esc-b'}, bS), msg, fi, rsTelProprio(),
      el('p', {className: 'nota', textContent: 'A foto, o "sobre mim" e o telemóvel são opcionais e aparecem a todos os colegas com conta. A matrícula e a escala não aparecem no perfil.'}));
  } else {
    if (p.telefone) topo.append(el('a', {className: 'btn rs-tel', href: hrefTel(p.telefone), textContent: '📞 ' + p.telefone}));
    if (p.sobre) topo.append(el('p', {className: 'rs-txt', textContent: p.sobre}));
    const extra = el('div');
    const bD = el('button', {className: 'btn', type: 'button', textContent: '🚩 Denunciar perfil'}); bD.addEventListener('click', () => rsDenunciar('perfil', p.id, extra));
    const bB = rsConfirmar(p.bloqueado ? 'Desbloquear' : '🚫 Bloquear', async () => { const x = await sb.rpc('rs_bloquear', {p_id: p.id}); if (!x.error) { v.replaceChildren(); vistaPerfil(v); } });
    topo.append(el('div', {className: 'rs-esc-b'}, bD, bB), extra);
    if (p.bloqueado) topo.append(el('p', {className: 'nota', textContent: 'Bloqueaste esta pessoa.'}));
  }
  // procurar colegas (só no meu perfil)
  if (!p.eu) { colegas.remove(); return; }
  const busca = el('input', {type: 'search', placeholder: 'Procurar colega pelo nome'}); busca.setAttribute('aria-label', 'Procurar colega');
  const res = el('div', {className: 'rs-colegas'});
  colegas.append(el('h2', {textContent: 'Colegas'}), busca, res);
  let t = null;
  const procurar = async () => {
    const x = await sb.rpc('rs_colegas', {p_busca: busca.value.trim() || null});
    if (x.error) { res.replaceChildren(el('p', {className: 'nota', textContent: rsErro(x.error)})); return; }
    const cs = (x.data || []).filter((c) => c.id !== S.perfil.id); const lc = await rsLinks(cs.map((c) => c.foto));
    res.replaceChildren(...(cs.length ? cs.map((c) => { const b = el('button', {className: 'rs-colega', type: 'button'}, rsAvatar(c.nome, lc(c.foto), 36), el('span', {}, el('b', {textContent: c.nome}), el('small', {className: 'nota', textContent: rsCat(c.categoria)}))); b.addEventListener('click', () => rsIrPerfil(c.id)); return b; }) : [el('p', {className: 'nota', textContent: 'Ninguém encontrado.'})]));
  };
  busca.addEventListener('input', () => { clearTimeout(t); t = setTimeout(procurar, 300); });
  procurar();
  rsDenunciasAdmin(dens);   // denúncias de perfis por resolver (só admins)
}
