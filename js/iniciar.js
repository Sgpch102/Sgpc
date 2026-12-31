// Arranque: tem de ser o último ficheiro, porque precisa de todos os outros.
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { OFF.apagar(); ecra('ecra-login'); } });
arrancar().catch((e) => { window.repararSite(e && e.message); throw e; });

// Só o botão dos tracinhos acompanha o ecrã: segue o topo e, ao descer, fica preso em cima.
(() => {
  const w = document.querySelector('.menu-w'), t = document.querySelector('#ecra-app .topo'); if (!w || !t) return;
  w.classList.add('flutua');
  const pos = () => { const r = t.getBoundingClientRect(); w.style.setProperty('--mw-t', (r.top + 10) + 'px'); w.style.setProperty('--mw-l', (r.left + 10) + 'px'); };
  addEventListener('scroll', pos, { passive: true }); addEventListener('resize', pos);
  new ResizeObserver(pos).observe(t); pos();
})();
