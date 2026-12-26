// Limpeza de tudo o que se escreve no site, num só sítio: apanha todos os campos, também os que são criados mais tarde.
// Isto é a primeira barreira (evita enganos e lixo colado); quem manda são as regras da base de dados (sgpc-sql, sql/seguranca/16_validar_entradas.sql).
(() => {
  const TEXTO = /^(text|search|tel|url|email)$/;
  const MAX = {search: 60, tel: 20, text: 120, url: 300, email: 120, password: 128};   // usado só quando o campo não diz o seu
  const eCampo = (t) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
  const boas = new WeakMap();   // campo de data -> última data certa
  const preparar = (t) => {
    if (t.tagName === 'TEXTAREA') { if (t.maxLength < 0) t.maxLength = 4000; return; }
    if (MAX[t.type] && t.maxLength < 0) t.maxLength = t.type === 'text' && t.name === 'username' ? 60 : MAX[t.type];
    if (t.type === 'date') { if (!t.min) t.min = DATA_MIN; if (!t.max) t.max = DATA_MAX; if (dataOk(t.value)) boas.set(t, t.value); }
  };
  // caracteres de controlo e invisíveis (vêm de textos colados): saem logo, sem mexer no sítio onde se está a escrever
  const limparCampo = (t) => {
    const v = t.value, n = limpo(v, t.maxLength > 0 ? t.maxLength : v.length); if (n === v) return;
    let i = null; try { i = t.selectionStart; } catch (e) { /* este tipo de campo não diz onde está */ }
    t.value = n;
    if (i != null) { const p = limpo(v.slice(0, i), i).length; try { t.setSelectionRange(p, p); } catch (e) { /* nada */ } }
  };
  addEventListener('focusin', (e) => { if (eCampo(e.target)) preparar(e.target); }, true);
  for (const ev of ['input', 'change']) addEventListener(ev, (e) => {
    const t = e.target; if (!eCampo(t)) return;
    preparar(t);
    if (t.tagName === 'TEXTAREA' || TEXTO.test(t.type)) { if (!e.isComposing) limparCampo(t); }
    // ano ainda a meio ("0002-12-26") ou fora dos limites: o ecrã não chega a procurar esse dia
    else if (t.type === 'date' && t.value && !dataOk(t.value)) e.stopImmediatePropagation();
  }, true);
  addEventListener('focusout', (e) => { const t = e.target; if (eCampo(t) && t.type === 'date' && t.value && !dataOk(t.value)) t.value = boas.get(t) || hojeIso(); }, true);
})();
