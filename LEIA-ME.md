# Site SGPC (h102.pt)

Não há compilação: o que está no ramo `main` é o que fica publicado.

- `index.html`: a página (ecrãs de entrada, topo e menus) e a lista dos ficheiros a carregar.
- `css/app.css`: o aspeto, com o modo dia e o modo noite.
- `js/`: o código, um ficheiro por tema. A primeira linha de cada ficheiro diz para que serve.
- `sw.js`: a cópia do site no telemóvel, para abrir sem internet.
- `demo-dados.js`: os dados fictícios do modo demonstração (utilizador `demo`, password `demo`).

## Ao publicar

1. Mudar a versão e a nota no topo do `index.html` (`<meta name="versao" …>`). É o único sítio. Os telemóveis guardam os ficheiros por versão: sem mudar a versão, ficam com os antigos.
2. Um ficheiro novo em `js/` entra na lista no fim do `index.html`. Ao carregar, cada ficheiro só pode usar os que estão antes; dentro das funções pode usar todos. O `js/iniciar.js` é sempre o último.

O teste "Testar site" confirma estes dois pontos, procura nomes que não existem em nenhum ficheiro e abre o site num browser, no telemóvel e no computador.

## Onde está cada coisa

- Dia de uma pessoa (escala prevista, H102, trocas, situações): `js/escala.js`.
- Diferenças entre depósitos: `CATS` e `N_ROTACOES` em `js/base.js`, `SEM_REPOUSOS_CAT` em `js/navegacao.js`.
- Menus e a página que cada um abre: `js/navegacao.js`.
- Mosaicos, tabelas, datas e outras ajudas comuns: `js/base.js`. Ver aí antes de escrever uma nova.
