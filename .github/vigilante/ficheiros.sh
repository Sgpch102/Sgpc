#!/usr/bin/env bash
# Verifica a lista de ficheiros e a versão do site, sem abrir o browser.
# Uso: bash .github/vigilante/ficheiros.sh [commit com que comparar]
set -uo pipefail
falhou=0; falha() { echo "- Site: $1" | tee -a vigilante-problemas.txt; falhou=1; }
versao() { grep -o 'versão [^ <]*' | head -1 | cut -d' ' -f2; }

lista=$(grep -oE "'js/[a-z0-9-]+\.js'" index.html | tr -d "'")
for f in $lista; do [ -f "$f" ] || falha "o index.html pede $f, que não existe"; done
for f in js/*.js; do grep -qx "$f" <<< "$lista" || falha "$f existe mas não está na lista do index.html"; done
[ "$(tail -1 <<< "$lista")" = js/iniciar.js ] || falha "js/iniciar.js tem de ser o último da lista"
for f in js/*.js sw.js; do node --check "$f" || falha "$f tem um erro de escrita"; done

# os telemóveis guardam os ficheiros por versão: mudar um ficheiro sem mudar a versão deixava-os na antiga
base=${1:-}
if [ -n "$base" ] && git cat-file -e "$base:index.html" 2>/dev/null && ! git diff --quiet "$base" HEAD -- js css; then
  [ "$(git show "$base:index.html" | versao)" != "$(versao < index.html)" ] || falha "mudaram ficheiros em js/ ou css/ mas a versão no topo do index.html é a mesma"
fi
[ $falhou -eq 0 ] && echo "Ficheiros e versão: certo ($(versao < index.html))"
exit $falhou
