// Vigilante: abre o site num browser a sério (telemóvel e computador, modo demo e normal)
// e procura erros de JavaScript, ficheiros em falta, página em branco ou lenta.
// Uso: node vigilante/site.js https://h102.pt   (acrescenta os problemas a vigilante-problemas.txt)
const { chromium } = require('playwright');
const base = (process.argv[2] || 'https://h102.pt').replace(/\/$/, '');
(async () => {
  const problemas = [];
  const browser = await chromium.launch();
  for (const modo of ['demo', 'normal']) {
    for (const vp of [{ nome: 'telemóvel', width: 390, height: 844 }, { nome: 'computador', width: 1280, height: 800 }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      if (modo === 'demo') await ctx.addInitScript(() => localStorage.setItem('modo-demo', '1'));
      const page = await ctx.newPage();
      const erros = [];
      page.on('pageerror', e => erros.push('Erro de JavaScript: ' + e.message));
      page.on('console', m => { if (m.type() === 'error') erros.push('Consola: ' + m.text()); });
      page.on('requestfailed', r => { const u = r.url(); if (u.startsWith(base)) erros.push('Ficheiro não carregou: ' + u + ' (' + (r.failure() || {}).errorText + ')'); });
      page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) erros.push('Ficheiro com erro ' + r.status() + ': ' + r.url()); });
      const t = Date.now();
      try {
        await page.goto(base + '/?vig=' + Date.now(), { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(4000);
      } catch (e) { erros.push('A página não abriu: ' + e.message.split('\n')[0]); }
      const seg = ((Date.now() - t) / 1000).toFixed(1);
      const texto = await page.evaluate(() => document.body ? document.body.innerText.length : 0).catch(() => 0);
      if (texto < 50) erros.push('A página abriu em branco');
      if (+seg > 15) erros.push(`A página demorou ${seg} s a abrir`);
      if (modo === 'demo' && vp.nome === 'telemóvel') {
        // Passa por todos os separadores visíveis e vê se algum rebenta
        const botoes = await page.$$('nav button, .tabs button, [role=tab], [data-tab]');
        for (const b of botoes.slice(0, 20)) { try { if (await b.isVisible()) { await b.click({ timeout: 2000 }); await page.waitForTimeout(700); } } catch (e) {} }
      }
      for (const e of [...new Set(erros)]) problemas.push(`[${modo}, ${vp.nome}] ${e}`);
      console.log(`${modo}/${vp.nome}: ${seg} s, ${erros.length} problema(s)`);
      await ctx.close();
    }
  }
  await browser.close();
  if (problemas.length) {
    require('fs').appendFileSync('vigilante-problemas.txt', problemas.map((p) => '- Site: ' + p + '\n').join(''));
    console.log('\nPROBLEMAS:\n- ' + problemas.join('\n- ')); process.exit(1);
  }
  console.log('Site OK');
})();
