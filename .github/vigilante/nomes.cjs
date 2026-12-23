// Procura nomes usados nos ficheiros js/ que não existem em nenhum deles (ex.: uma constante apagada que ainda era precisa).
// Os ficheiros partilham os nomes entre si, por isso são vistos todos juntos. Precisa de: npm install eslint@9 globals
const fs = require('fs');
const {Linter} = require('eslint');
const globals = require('globals');

const lista = [...fs.readFileSync('index.html', 'utf8').matchAll(/'(js\/[a-z0-9-]+\.js)'/g)].map((m) => m[1]);
const inicio = []; let texto = '', linhas = 0;
for (const f of lista) {
  const t = fs.readFileSync(f, 'utf8').replace(/\n?$/, '\n');
  inicio.push([linhas, f]); texto += t; linhas += t.split('\n').length - 1;
}
const erros = new Linter().verify(texto, {
  languageOptions: {sourceType: 'script', ecmaVersion: 'latest', globals: {...globals.browser, VERSAO: 'readonly', supabase: 'readonly'}},
  rules: {'no-undef': 'error'},
});
for (const e of erros) {
  const [antes, f] = inicio.filter(([n]) => n < e.line).pop();
  const aviso = `- Site: ${f}, linha ${e.line - antes}: ${e.message}`;
  console.log(aviso); fs.appendFileSync('vigilante-problemas.txt', aviso + '\n');
}
if (!erros.length) console.log(`Nomes: certo (${lista.length} ficheiros)`);
process.exit(erros.length ? 1 : 0);
