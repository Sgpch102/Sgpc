// Ferroviário: assistente de regulamentos.
/* ===== Ferroviário: assistente de regulamentos (função "ferroviario" no Supabase) ===== */
(() => {
  const F = {hist: [], ocupado: false};
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const formatar = (t) => {
    const linhas = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n'); let html = '', lista = false;
    linhas.forEach((l) => {
      const m = /^\s*[-•*]\s+(.*)/.exec(l);
      if (m) { if (!lista) { html += '<ul>'; lista = true; } html += '<li>' + m[1] + '</li>'; return; }
      if (lista) { html += '</ul>'; lista = false; }
      if (l.trim()) html += '<p>' + l + '</p>';
    });
    return html + (lista ? '</ul>' : '');
  };
  // a conversa aparece na bolha ou na página "Dúvidas", conforme a que estiver aberta
  const naPagina = () => !$('fer-pg').hidden;
  const caixa = () => naPagina() ? $('fer-pg-m') : $('fer-m');
  const campo = () => naPagina() ? $('fer-pg-q') : $('fer-q');
  // 🚩 denunciar uma resposta (pergunta + resposta ficam guardadas para um administrador ver)
  const denunciar = (pergunta, resposta) => {
    const w = document.createElement('div'); w.className = 'fer-den';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fer-den-b'; b.textContent = '🚩 Denunciar resposta';
    b.title = 'Assinalar uma resposta ofensiva, perigosa ou errada';
    b.addEventListener('click', () => {
      const l = document.createElement('div'); l.className = 'fer-den-l';
      const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 300; inp.placeholder = 'Porquê? (opcional)'; inp.setAttribute('aria-label', 'Motivo da denúncia');
      const env = document.createElement('button'); env.type = 'button'; env.className = 'btn pri'; env.textContent = 'Enviar';
      const nota = document.createElement('span'); nota.className = 'nota';
      env.addEventListener('click', async () => {
        env.disabled = true;
        let erro = null;
        if (!window.DEMO) { try { const r = await sb.rpc('ferroviario_denunciar', {p_pergunta: pergunta, p_resposta: resposta, p_motivo: inp.value}); erro = r.error; } catch (e) { erro = e; } }
        if (erro) { env.disabled = false; nota.textContent = 'Não consegui enviar a denúncia. Tenta outra vez.'; return; }
        w.replaceChildren(Object.assign(document.createElement('span'), {className: 'nota', textContent: 'Obrigado. A denúncia foi enviada e vai ser analisada.'}));
      });
      l.append(inp, env); w.replaceChildren(l, nota); inp.focus();
    });
    w.appendChild(b); return w;
  };
  const msg = (quem, texto, extra, cx) => {
    cx = cx || caixa();
    const d = document.createElement('div'); d.className = 'fer-msg ' + quem + (extra && extra.erro ? ' erro' : '');
    if (quem === 'eu') d.textContent = texto; else d.innerHTML = formatar(texto);
    if (extra && extra.fontes && extra.fontes.length) {
      const f = document.createElement('div'); f.className = 'fer-fontes';
      f.appendChild(document.createTextNode('Onde está nos regulamentos:'));
      extra.fontes.forEach((x) => {
        const nome = '📄 ' + x.documento + (x.pagina ? ', pág. ' + x.pagina : '');
        const l = document.createElement(x.url ? 'a' : 'span'); l.className = 'fer-doc'; l.textContent = nome;
        if (x.url) { l.href = hrefSeguro(x.url); l.target = '_blank'; l.rel = 'noopener'; l.title = 'Abrir o documento nesta página'; }
        f.appendChild(l);
      });
      d.appendChild(f);
    }
    if (extra && extra.denunciar) d.appendChild(denunciar(extra.denunciar, texto));
    cx.appendChild(d);
    // resposta: mostra o INÍCIO da resposta; pergunta/espera: vai para o fim
    if (extra && extra.inicio) cx.scrollTop = Math.max(0, d.offsetTop - cx.offsetTop - 8); else cx.scrollTop = cx.scrollHeight;
    return d;
  };
  const SUGESTOES = ['O que faço se o CONVEL avariar?', 'Como se faz a partida de um comboio numa estação?', 'O que diz o regulamento sobre bicicletas?'];
  const boasVindas = (cx) => {
    msg('ele', 'Olá, sou o **Ferroviário**! Em que posso ajudar?\nPergunta-me sobre regulamentos, instruções e manuais.', null, cx);
    const s = document.createElement('div'); s.className = 'fer-sug';
    SUGESTOES.forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = q; b.onclick = () => { s.remove(); perguntar(q); }; s.appendChild(b); });
    cx.appendChild(s);
  };
  const abrir = (sim) => {
    $('fer-p').hidden = !sim; $('fer-b').setAttribute('aria-expanded', String(sim)); $('fer-dica').hidden = true;
    try { localStorage.setItem('fer-visto', '1'); } catch (e) { /* nada */ }
    if (sim) { if (!$('fer-m').childElementCount) boasVindas($('fer-m')); setTimeout(() => $('fer-q').focus(), 50); }
  };
  // página dedicada "Dúvidas"
  const abrirPagina = (sim) => {
    pararMic();
    $('fer-pg').hidden = !sim; document.body.classList.toggle('fer-pg-aberta', sim);
    try { if (S.perfil) botaoVoltar(); } catch (e) { /* nada */ }
    if (sim) { abrir(false); if (!$('fer-pg-m').childElementCount) boasVindas($('fer-pg-m')); window.scrollTo(0, 0); }
  };
  window.ferAberta = () => !$('fer-pg').hidden;
  window.ferFechar = () => abrirPagina(false);
  const abrirComHist = () => { const ja = naPagina(); abrirPagina(true); if (!ja) { try { navMarcar(); } catch (e) { /* nada */ } } };
  window.ferAbrir = () => { try { fecharDefs(); } catch (e) { /* nada */ } abrirComHist(); };
  window.ferBotao = () => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn fer-tab'; b.textContent = '▶ Como funciona';
    b.setAttribute('aria-label', 'Como funciona: vídeo de explicação da app'); b.addEventListener('click', () => { try { fecharDefs(); } catch (e) { /* nada */ } comoFunciona(false); });
    return b;
  };
  async function perguntar(q) {
    q = limpo(q, 1000).trim(); if (!q || F.ocupado) return;
    const cx = caixa(), cp = campo();
    F.ocupado = true; $('fer-env').disabled = true; $('fer-pg-env').disabled = true; cp.value = ''; cx.querySelectorAll('.fer-sug').forEach((x) => x.remove());
    msg('eu', q, null, cx);
    const espera = msg('ele', '', null, cx); espera.innerHTML = '<span class="fer-pts">A procurar nos regulamentos</span>';
    let d = null;
    try {
      if (window.DEMO) d = {ok: true, resposta: 'Isto é o modo demonstração. No site a sério, eu procuro a resposta nos regulamentos e digo-te o documento e a página.', fontes: [{documento: 'Exemplo: IET 50', pagina: 112, url: null}]};
      else { const corpo = {body: {pergunta: q, historico: F.hist.slice(-6)}}; let r = await sb.functions.invoke('ferroviario', corpo); if (r.error) r = await sb.functions.invoke('Ferrovi-rio', corpo); d = r.error ? {ok: false, erro: OFF.st.semRede ? 'Sem ligação. O Ferroviário volta a responder quando houver internet.' : 'O Ferroviário ainda não está ligado no servidor.'} : r.data; }
    } catch (e) { d = {ok: false, erro: 'Sem ligação. Tenta outra vez.'}; }
    espera.remove();
    if (d && d.ok) {
      msg('ele', d.resposta, {fontes: d.fontes, inicio: true, denunciar: q}, cx);
      F.hist.push({role: 'user', content: q}, {role: 'assistant', content: d.resposta});
      if (typeof d.restantes === 'number') $('fer-n').textContent = 'Hoje ainda podes fazer ' + d.restantes + ' pergunta' + (d.restantes === 1 ? '' : 's') + '. Confirma sempre no documento oficial.';
    } else msg('ele', (d && d.erro) || 'Não consegui responder.', {erro: true, inicio: true}, cx);
    F.ocupado = false; $('fer-env').disabled = false; $('fer-pg-env').disabled = false;
  }
  // microfone: grava o áudio e a Groq (Whisper) passa a texto
  const M = {rec: null, stream: null, partes: [], tempo: null, cancelar: false};
  const micT = (t) => { $('fer-mic-t').textContent = t; };
  const MIC_DICA = 'Carrega no microfone e fala. Carrega outra vez quando acabares.';
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) { $('fer-mic').hidden = true; }
  function pararMic(cancelar) {
    if (!M.rec) return;
    M.cancelar = cancelar !== false; clearTimeout(M.tempo);
    try { if (M.rec.state !== 'inactive') M.rec.stop(); } catch (e) { /* nada */ }
  }
  async function transcrever(blob, tipo) {
    const b64 = await new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = falha; r.readAsDataURL(blob); });
    if (window.DEMO) return {ok: true, texto: 'O que faço se o CONVEL avariar?'};
    const corpo = {body: {acao: 'transcrever', audio: b64, tipo}};
    let r = await sb.functions.invoke('ferroviario', corpo); if (r.error) r = await sb.functions.invoke('Ferrovi-rio', corpo);
    return r.error ? {ok: false, erro: OFF.st.semRede ? 'Sem ligação. O Ferroviário volta a responder quando houver internet.' : 'Não consegui perceber o áudio. Tenta outra vez ou escreve.'} : r.data;
  }
  async function ligarMic() {
    if (M.rec) { pararMic(false); return; }
    if (F.ocupado) return;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}); }
    catch (e) { micT('O microfone está bloqueado. Autoriza o microfone nas definições do navegador.'); return; }
    const tipos = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const tipo = tipos.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    let rec; try { rec = tipo ? new MediaRecorder(stream, {mimeType: tipo}) : new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach((t) => t.stop()); micT('Este telemóvel não deixa gravar aqui. Escreve a dúvida.'); return; }
    Object.assign(M, {rec, stream, partes: [], cancelar: false});
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) M.partes.push(ev.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const cancelado = M.cancelar, partes = M.partes, mt = rec.mimeType || tipo || 'audio/webm';
      Object.assign(M, {rec: null, stream: null, partes: []});
      $('fer-mic').classList.remove('on'); $('fer-mic').setAttribute('aria-label', 'Falar a dúvida');
      if (cancelado) { micT(MIC_DICA); return; }
      const blob = new Blob(partes, {type: mt});
      if (blob.size < 1500) { micT('Não ouvi nada. Carrega e fala mais perto do telemóvel.'); return; }
      micT('A passar a tua voz para texto…'); $('fer-mic').disabled = true;
      let d; try { d = await transcrever(blob, mt); } catch (e) { d = {ok: false, erro: 'Sem ligação. Tenta outra vez.'}; }
      $('fer-mic').disabled = false;
      if (d && d.ok && d.texto && d.texto.trim()) { micT(MIC_DICA); const dito = limpo(d.texto, 1000).trim(); $('fer-pg-q').value = dito; perguntar(dito); }
      else micT((d && d.erro) || 'Não percebi. Tenta outra vez ou escreve.');
    };
    rec.start(); $('fer-mic').classList.add('on'); $('fer-mic').setAttribute('aria-label', 'Parar e enviar');
    micT('🔴 A ouvir… fala a tua dúvida e carrega outra vez para enviar.');
    M.tempo = setTimeout(() => pararMic(false), 60000);
  }
  $('fer-mic').addEventListener('click', ligarMic);
  $('fer-b').addEventListener('click', () => abrir($('fer-p').hidden));
  $('fer-dica').addEventListener('click', () => abrir(true));
  $('fer-x').addEventListener('click', () => abrir(false));
  $('fer-pg-x').addEventListener('click', () => navVoltar(() => abrirPagina(false)));
  $('fer-f').addEventListener('submit', (ev) => { ev.preventDefault(); perguntar($('fer-q').value); });
  $('fer-pg-f').addEventListener('submit', (ev) => { ev.preventDefault(); perguntar($('fer-pg-q').value); });
  ['fer-q', 'fer-pg-q'].forEach((id) => $(id).addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); perguntar($(id).value); } }));
  document.addEventListener('keydown', (ev) => { if (ev.key !== 'Escape') return; if (!$('fer-pg').hidden) abrirPagina(false); else if (!$('fer-p').hidden) abrir(false); });
  try { if (localStorage.getItem('fer-visto') !== '1') { $('fer-dica').hidden = false; setTimeout(() => { $('fer-dica').hidden = true; }, 12000); } } catch (e) { /* nada */ }
})();
