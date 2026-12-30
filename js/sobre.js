// Aplicações, Paga um café e Sobre.
// ---------- Aplicações: instalar no iPhone (ecrã principal) ou no Android (APK), com vídeos ----------
const APPS = ['aplicacoes', '📱 Aplicações'];
function vistaAplicacoes(v) {
  const tel = (cor) => '<svg viewBox="0 0 24 24" fill="none" stroke="' + cor + '" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10.5 19h3"/></svg>';
  const c = el('section', {className: 'card apl'});
  c.innerHTML = '<h2>Aplicações</h2><p class="nota">Escolher o telemóvel para ver como instalar a SGPC.</p>' +
    '<div class="apl-esc"><button type="button" class="apl-op" data-k="iphone" aria-pressed="false">' + tel('currentColor') + 'iPhone</button><button type="button" class="apl-op" data-k="android" aria-pressed="false">' + tel('#16a34a') + 'Android</button></div>' +
    '<div class="apl-p" data-k="iphone" hidden><h3>iPhone</h3><video src="imagens/iphone.mp4?v=3" poster="imagens/iphone.jpg?v=2" controls playsinline preload="metadata"></video>' +
    '<ol><li>Abrir <b>h102.pt</b> no Safari.</li><li>Selecionar o botão <b>•••</b> em baixo (nos iPhones mais antigos, o botão Partilhar).</li><li><b>Partilhar</b> › <b>Adicionar ao ecrã principal</b>.</li><li>Manter ativo <b>Abrir como app web</b> e selecionar <b>Adicionar</b>.</li></ol></div>' +
    '<div class="apl-p" data-k="android" hidden><h3>Android</h3><video src="imagens/android.mp4?v=3" poster="imagens/android.jpg?v=2" controls playsinline preload="metadata"></video>' +
    '<a class="apl-dl" href="app/sgpc.apk" download="sgpc.apk">⬇ Descarregar a app (APK)</a>' +
    '<ol><li>Selecionar <b>Descarregar a app</b> e abrir o ficheiro.</li><li>Se for pedida autorização: <b>Definições</b> › ativar <b>Permitir desta fonte</b> › voltar ao ecrã anterior.</li><li>Selecionar <b>Instalar</b>. Se surgir um aviso do Play Protect: <b>Mais detalhes</b> › <b>Instalar mesmo assim</b>.</li><li>Abrir a app e iniciar sessão com o utilizador e a password.</li><li>Widget: manter o dedo premido no ecrã inicial › <b>Widgets</b> › <b>SGPC</b> › escolher o tamanho e arrastar para o ecrã.</li></ol></div>';
  const mostrar = (k, tocar) => {
    c.querySelectorAll('.apl-op').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    c.querySelectorAll('.apl-p').forEach((p) => { const on = p.dataset.k === k; p.hidden = !on; if (!on) p.querySelector('video').pause(); else if (tocar) p.querySelector('video').play().catch(() => { /* nada */ }); });
  };
  c.querySelectorAll('.apl-op').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.k, true)));
  const ua = navigator.userAgent; if (/iPhone|iPad/.test(ua)) mostrar('iphone', false); else if (/Android/.test(ua)) mostrar('android', false);
  v.append(c);
}
// ---------- Paga um café (doações, sem prestador de pagamentos: a pessoa paga na app do banco) ----------
// Preencher com os dados do Gustavo. Um campo vazio esconde esse método.
const CAFE_DADOS = {mbway: '924017184', iban: 'PT50356000019001824086608', titular: '', revolut: 'gustavg6g9'};
const CAFE = ['cafe', '☕ Paga um café'];
const CAFE_EST = {valor: '2', mensal: false, metodo: null};
function cafeCopiar(texto, rotulo) {
  const b = el('button', {className: 'btn cafe-cp', type: 'button', textContent: 'Copiar'}); b.setAttribute('aria-label', 'Copiar ' + rotulo);
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(texto); b.textContent = 'Copiado ✓'; } catch (e) { b.textContent = 'Não deu'; }
    setTimeout(() => { b.textContent = 'Copiar'; }, 2000);
  });
  return b;
}
const cafeLinha = (rotulo, valor, copiar) => el('span', {className: 'cafe-l'}, rotulo ? el('span', {className: 'nota', textContent: rotulo}) : '', el('b', {textContent: valor}), copiar ? cafeCopiar(copiar, rotulo) : '');
// lembrete mensal no calendário do telemóvel (ficheiro .ics), para quem paga à mão todos os meses
function cafeLembrete(valorTxt) {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  const dia = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SGPC//Cafe//PT', 'BEGIN:VEVENT', 'UID:cafe-' + Date.now() + '@h102.pt', 'DTSTAMP:' + dia + 'T090000Z',
    'DTSTART;VALUE=DATE:' + dia, 'RRULE:FREQ=MONTHLY', 'SUMMARY:☕ Paga um café (SGPC) ' + valorTxt, 'DESCRIPTION:Abre h102.pt → ☰ → Paga um café e segue os passos.',
    'BEGIN:VALARM', 'TRIGGER:PT10H', 'ACTION:DISPLAY', 'DESCRIPTION:Paga um café (SGPC)', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = el('a', {className: 'btn pri', textContent: '📅 Pôr lembrete todos os meses', download: 'lembrete-cafe.ics', href: URL.createObjectURL(new Blob([ics], {type: 'text/calendar'}))});
  return a;
}
function vistaCafe(v) {
  if (naAppIphone()) { setTimeout(() => irPara('inicio'), 0); return; }   // na app do iPhone não há Paga um café
  const D = CAFE_DADOS; const E = CAFE_EST;
  const valorN = () => { const x = parseFloat(String(E.valor).replace(',', '.')); return x > 0 ? x : 0; };
  const virg = (x) => Number.isInteger(x) ? String(x) : x.toFixed(2).replace('.', ',');
  const fmtEur = (x) => virg(x) + ' €';
  const ibanBonito = D.iban.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
  const telBonito = D.mbway.replace(/\D/g, '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');

  const inp = el('input', {type: 'text', inputMode: 'decimal', value: E.valor, placeholder: '2', className: 'cafe-v'}); inp.setAttribute('aria-label', 'Valor em euros');
  const rapidos = el('div', {className: 'pmd-os cafe-r'}, ...[1, 2, 3, 5].map((n) => {
    const b = el('button', {type: 'button', className: 'pmd-o', textContent: n + '€'}); b.dataset.n = n;
    b.addEventListener('click', () => { E.valor = String(n); inp.value = E.valor; pintar(); });
    return b;
  }));
  const chk = el('input', {type: 'checkbox', checked: E.mensal});
  const mensal = el('label', {className: 'cafe-m'}, chk, el('span', {textContent: 'Quero oferecer meio café por mês'}));
  const metodos = [['mbway', '📱 MB Way', !!D.mbway], ['transf', '🏦 Transferência', !!D.iban], ['revolut', '💳 Revolut', !!D.revolut]].filter((x) => x[2]);
  const bm = el('div', {className: 'pmd-os cafe-r'}, ...metodos.map(([id, nome]) => {
    const b = el('button', {type: 'button', className: 'pmd-o', textContent: nome}); b.dataset.m = id;
    b.addEventListener('click', () => { E.metodo = id; pintar(); });
    return b;
  }));
  const passos = el('div', {className: 'cafe-p', role: 'status'});
  const li = (...f) => el('li', {}, ...f);
  const t = (x) => el('li', {textContent: x});
  const irTransf = () => { const b = el('button', {className: 'btn', type: 'button', textContent: '🏦 Ver os passos da transferência mensal'}); b.addEventListener('click', () => { E.metodo = 'transf'; pintar(); }); return b; };

  function pintar() {
    const x = valorN(); const txt = x ? fmtEur(x) : '—'; const cp = x ? virg(x) : '';
    rapidos.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.n === x));
    bm.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === E.metodo));
    if (!metodos.length) { passos.replaceChildren(el('p', {className: 'nota', textContent: 'Os dados para pagar ainda não foram postos.'})); return; }
    if (!E.metodo) { passos.replaceChildren(el('p', {className: 'nota', textContent: 'Escolhe como queres pagar.'})); return; }
    const desc = 'Café H102'; const mes = E.mensal;
    const tit = el('h3', {className: 'cafe-h'}); const fim = [];
    let ol;
    if (E.metodo === 'mbway') {
      tit.textContent = mes ? 'MB Way: ' + txt + ' todos os meses' : 'MB Way: enviar ' + txt;
      const base = [
        t('Abre a app MB WAY no telemóvel e entra com o teu PIN.'),
        t('No ecrã inicial, carrega em «Enviar».'),
        li('Escreve o número ', cafeLinha('', telBonito, D.mbway.replace(/\D/g, ''))),
        D.titular ? t('Confirma que aparece o nome ' + D.titular + '.') : '',
        li('Escreve o valor ', cafeLinha('', txt, cp)),
        li('Na mensagem escreve ', cafeLinha('', desc)),
        t('Carrega em «Continuar», confirma os dados e carrega em «Enviar».'),
        t('Confirma com o teu PIN MB WAY. Pronto, obrigado! ☕')];
      if (mes) {
        ol = el('ol', {}, ...base, t('O MB Way não repete o envio sozinho. Carrega no botão de baixo para pôr um lembrete no calendário do telemóvel, todos os meses.'),
          t('Quando o lembrete tocar, volta aqui e repete estes passos.'));
        fim.push(el('div', {className: 'cafe-bts'}, cafeLembrete(txt)), el('p', {className: 'cafe-x', textContent: '🔁 Preferes que saia sozinho todos os meses, sem lembrete? Faz uma transferência periódica na app do banco.'}), irTransf());
      } else ol = el('ol', {}, ...base);
    } else if (E.metodo === 'transf') {
      tit.textContent = mes ? 'Transferência automática: ' + txt + ' todos os meses' : 'Transferência: enviar ' + txt;
      ol = el('ol', {},
        t('Abre a app (ou o site) do teu banco e entra na tua conta.'),
        t(mes ? 'Vai a «Transferências» e escolhe «Transferência periódica» (em alguns bancos chama-se «Agendar transferência» ou «Ordem permanente»).' : 'Vai a «Transferências» e escolhe «Transferência nacional» (ou «para IBAN»).'),
        li('No IBAN do destinatário, cola ', cafeLinha('', ibanBonito, D.iban.replace(/\s+/g, ''))),
        D.titular ? li('No nome do destinatário escreve ', cafeLinha('', D.titular)) : '',
        li('Escreve o valor ', cafeLinha('', txt, cp)),
        li('No descritivo escreve ', cafeLinha('', desc)),
        mes ? t('Na periodicidade escolhe «Mensal».') : '',
        mes ? t('Na data de início põe hoje (ou o dia do mês que preferires). Na data de fim deixa em branco, ou escolhe «sem fim».') : '',
        t('Confirma com o código que o banco te enviar (SMS ou app). Pronto, obrigado! ☕'));
      if (mes) fim.push(el('p', {className: 'cafe-x', textContent: '🔁 A partir daqui sai sozinho todos os meses. Para parar, na app do banco vai a «Transferências agendadas» (ou «periódicas») e cancela.'}));
    } else {
      const tag = '@' + D.revolut; const link = 'https://revolut.me/' + D.revolut;
      const abrir = el('a', {className: 'btn pri', href: link, target: '_blank', rel: 'noopener', textContent: '💳 Abrir o Revolut'});
      const qr = el('figure', {className: 'cafe-qr'}, el('img', {src: 'imagens/revolut-qr.jpg', alt: 'Código QR do Revolut ' + tag, loading: 'lazy'}), el('figcaption', {className: 'nota', textContent: 'Noutro telemóvel ou no computador? Aponta a câmara do telemóvel a este código.'}));
      if (mes) {
        tit.textContent = 'Revolut: ' + txt + ' todos os meses';
        ol = el('ol', {},
          t('Abre a app Revolut no telemóvel.'),
          t('Carrega em «Pagamentos» (em baixo) e depois em «Enviar» (ou «Transferir»).'),
          li('Procura ', cafeLinha('', tag, tag), ' e escolhe ' + (D.titular || 'o contacto') + '.'),
          li('Escreve o valor ', cafeLinha('', txt, cp)),
          li('Na nota escreve ', cafeLinha('', desc)),
          t('Antes de enviar, carrega em «Agendar» (o ícone do calendário) e escolhe repetir «Todos os meses».'),
          t('Escolhe o dia de início e confirma. Pronto, obrigado! ☕'));
        fim.push(el('p', {className: 'cafe-x', textContent: '🔁 A partir daqui sai sozinho todos os meses. Para parar, no Revolut vai a «Pagamentos» → «Pagamentos agendados» e cancela.'}));
      } else {
        tit.textContent = 'Revolut: enviar ' + txt;
        ol = el('ol', {},
          li('Carrega no botão ', abrir, ' (abre a app Revolut ou, se não a tiveres, a página no browser).'),
          li('Escreve o valor ', cafeLinha('', txt, cp)),
          li('Na nota escreve ', cafeLinha('', desc)),
          t('Carrega em «Enviar» (ou «Pagar») e confirma. Quem não tem Revolut pode pagar com o cartão na mesma página. Pronto, obrigado! ☕'));
        fim.push(el('p', {className: 'nota'}, 'Também podes, na app Revolut, ir a «Pagamentos» → «Enviar» e procurar ', el('b', {textContent: tag}), '.'));
      }
      fim.push(qr);
    }
    passos.replaceChildren(tit, ol, ...fim);
  }
  inp.addEventListener('input', () => { E.valor = inp.value; pintar(); });
  chk.addEventListener('change', () => { E.mensal = chk.checked; E.valor = chk.checked ? '0,50' : '2'; inp.value = E.valor; pintar(); });

  const ren = licCaixaRenovar(); if (ren) v.append(ren);
  v.append(el('section', {className: 'card cafe'},
    el('h2', {textContent: '☕ Paga um café'}),
    el('p', {textContent: 'A app é feita por um colega, nas horas livres. Se quiseres ajudar a mantê-la, podes oferecer um café.'}),
    el('label', {className: 'cafe-t', textContent: 'Quanto queres dar?'}), el('div', {className: 'cafe-vw'}, inp, el('span', {textContent: '€'})),
    rapidos, mensal,
    el('div', {className: 'cafe-t', textContent: 'Como queres pagar?'}), bm, passos,
    el('p', {className: 'nota', textContent: 'O pagamento é feito por ti, na app do teu banco, no MB Way ou no Revolut. A app não guarda nem vê os teus dados bancários. Obrigado! ❤️'})));
  pintar();
}
// ---------- Sobre, privacidade, termos e apagar conta ----------
function sobreConteudo(comApagar) {
  const f = $('tpl-sobre').content.cloneNode(true);
  const a = f.querySelector('.sobre-apagar');
  if (!comApagar) { a.replaceChildren(el('p', {className: 'nota', textContent: 'Para apagar a conta dentro da app, entra primeiro com o teu utilizador e vai a ☰ → Sobre.'})); return f; }
  const inp = a.querySelector('input'), b = a.querySelector('button'), msg = a.querySelector('span.nota');
  b.addEventListener('click', async () => {
    if (inp.value.trim().toUpperCase() !== 'APAGAR') { msg.textContent = 'Escreve APAGAR para confirmar.'; inp.focus(); return; }
    b.disabled = true; msg.textContent = 'A apagar…';
    try { const uid = S.perfil.id; const l = await sb.storage.from('fotos').list(uid, {limit: 1000}); if (l && l.data && l.data.length) await sb.storage.from('fotos').remove(l.data.map((f) => uid + '/' + f.name)); } catch (e) { /* sem fotos */ }
    const r = await sb.rpc('apagar_conta');
    if (r.error) { b.disabled = false; msg.textContent = 'Não foi possível apagar (' + (r.error.message || r.error.code) + '). Pede por email para gustavo.carvalhomd@gmail.com.'; return; }
    if (ACESSO.t) clearInterval(ACESSO.t); ACESSO.t = null; ACESSO.id = null;
    if (S.canal) { try { await sb.removeChannel(S.canal); } catch (e) { /* nada */ } S.canal = null; }
    try { await sb.auth.signOut({scope: 'local'}); } catch (e) { /* a conta já não existe */ }
    try { localStorage.removeItem('sgpc-sessao'); localStorage.removeItem('sgpc-lembrar'); } catch (e) { /* nada */ }
    S.perfil = null; S.dados = []; $('b-online').hidden = true; $('lista-online').hidden = true;
    ecra('ecra-login'); $('l-erro').textContent = 'A tua conta foi apagada. Obrigado por teres usado a H102.';
  });
  return f;
}
function vistaSobre(v) { v.append(sobreConteudo(true)); }
$('b-sobre').addEventListener('click', () => { fecharDefs(); irPara('sobre'); });
$('b-perfil').addEventListener('click', () => { fecharDefs(); rsIrPerfil(null); });
$('l-sobre').addEventListener('click', () => {
  const c = $('l-sobre-c'), ab = c.hidden;
  if (ab && !c.childElementCount) c.append(sobreConteudo(false));
  c.hidden = !ab; $('l-sobre').setAttribute('aria-expanded', String(ab));
});
