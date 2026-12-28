// Aviso "Há uma versão nova da app" (só na app Android SGPC; no browser não faz nada).
// A versão mais recente está em app/versao.json. Ao publicar um APK novo em app/sgpc.apk,
// subir aí o versionCode para o mesmo número do android/app/build.gradle.
// O versionCodePlay só sobe depois de a versão estar aprovada na Play Store: quem instalou por lá só é avisado nessa altura.
(function () {
  var C = window.Capacitor;
  if (!C || !(C.isNativePlatform ? C.isNativePlatform() : C.nativePromise)) return;
  if (C.getPlatform && C.getPlatform() !== 'android') return;
  var PLAY = 'market://details?id=pt.h102.sgpc';

  function nativo(metodo, opcoes) {
    try {
      var pl = C.Plugins && C.Plugins.SgpcWidget;
      var r = pl && typeof pl[metodo] === 'function' ? pl[metodo](opcoes || {})
            : C.nativePromise ? C.nativePromise('SgpcWidget', metodo, opcoes || {}) : null;
      return r ? Promise.resolve(r) : Promise.reject(new Error('sem plugin'));
    } catch (e) { return Promise.reject(e); }
  }

  function el(tag, attrs, txt) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (txt) e.textContent = txt;
    return e;
  }

  function mostrar(local, remoto) {
    if (document.getElementById('app-atualizar')) return;
    var daPlay = local.instalador === 'com.android.vending';
    var apk = (remoto.apk || 'https://h102.pt/app/sgpc.apk') + '?v=' + remoto.versionCode;
    var st = el('style', {});
    st.textContent = '#app-atualizar{position:fixed;left:10px;right:10px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:9999;background:#111;color:#fff;border:2px solid #22c55e;border-radius:14px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.45);font:15px/1.35 system-ui,-apple-system,sans-serif}' +
      '#app-atualizar b{display:block;font-size:16px;margin-bottom:2px}#app-atualizar p{margin:0 0 10px;color:#d1d5db}' +
      '#app-atualizar .bts{display:flex;gap:8px;flex-wrap:wrap}#app-atualizar button{font:inherit;border-radius:10px;padding:9px 14px;border:1px solid #444;background:#222;color:#fff}' +
      '#app-atualizar button.pri{background:#22c55e;border-color:#22c55e;color:#000;font-weight:700}';
    var box = el('div', {id: 'app-atualizar', role: 'dialog', 'aria-live': 'polite'});
    box.appendChild(el('b', {}, '📲 Há uma versão nova da app (' + (remoto.versionName || remoto.versionCode) + ')'));
    var p = el('p', {}, daPlay ? 'Atualiza na Play Store para teres as últimas novidades.'
      : 'Carrega em Atualizar: o APK novo descarrega no Chrome. Depois abre-o e carrega em Atualizar. Não perdes a sessão.');
    box.appendChild(p);
    var bts = el('div', {class: 'bts'});
    var ok = el('button', {type: 'button', class: 'pri'}, 'Atualizar');
    var nao = el('button', {type: 'button'}, 'Agora não');
    bts.appendChild(ok); bts.appendChild(nao); box.appendChild(bts);
    ok.addEventListener('click', function () {
      nativo('abrirFora', {url: daPlay ? PLAY : apk}).catch(function () {
        // app antiga (até à 1.2): não consegue abrir o browser sozinha
        var url = 'h102.pt/aplicacoes.html';
        try { navigator.clipboard && navigator.clipboard.writeText('https://' + url); } catch (e) {}
        p.textContent = 'Abre o Chrome, vai a ' + url + ' (o endereço já está copiado) e carrega em Descarregar. Se instalaste pela Play Store, atualiza lá.';
        ok.remove();
      });
    });
    nao.addEventListener('click', function () {
      try { localStorage.setItem('app-atualizar-adiado', remoto.versionCode + '|' + Date.now()); } catch (e) {}
      box.remove();
    });
    document.head.appendChild(st);
    document.body.appendChild(box);
  }

  function verificar() {
    var info = nativo('info').catch(function () { return {}; });
    var rem = fetch('app/versao.json?t=' + Date.now(), {cache: 'no-store'}).then(function (r) { return r.ok ? r.json() : null; });
    Promise.all([info, rem]).then(function (v) {
      var local = v[0] || {}, remoto = v[1];
      if (!remoto || !remoto.versionCode) return;
      var instalada = Number(local.versionCode) || 3;   // as apps até à 1.2 (versionCode 3) não sabem dizer a versão
      if (local.instalador === 'com.android.vending' && remoto.versionCodePlay) { remoto.versionCode = remoto.versionCodePlay; remoto.versionName = remoto.versionNamePlay; }
      if (instalada >= remoto.versionCode) return;
      try {
        var a = (localStorage.getItem('app-atualizar-adiado') || '').split('|');
        if (Number(a[0]) === remoto.versionCode && Date.now() - Number(a[1]) < 3 * 864e5) return;   // "Agora não": volta a lembrar 3 dias depois
      } catch (e) {}
      mostrar(local, remoto);
    }).catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(verificar, 2500); });
  else setTimeout(verificar, 2500);
})();
