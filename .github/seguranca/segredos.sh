#!/usr/bin/env bash
# Segurança (ponto 3): nada do que vai para o browser pode ter chaves secretas.
# A única chave permitida na página é a "publishable" do Supabase (sb_publishable_...), que é pública por natureza.
# Uso: bash .github/seguranca/segredos.sh   (sai com erro se encontrar alguma coisa)
set -uo pipefail
cd "$(dirname "$0")/../.."
PADROES='sb_secret_[A-Za-z0-9_-]{10,}|service_role|eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|re_[A-Za-z0-9]{8}_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(ql)?://[^ /:]+:[^ @]+@'
achou=0
# ficheiros servidos pelo site (tudo menos .git e .github)
while IFS= read -r f; do
  if grep -aEq "$PADROES" "$f"; then echo "SEGREDO? $f: $(grep -aEo "$PADROES" "$f" | head -1 | cut -c1-12)…"; achou=1; fi
done < <(git ls-files | grep -vE '^\.github/')
# dentro do APK (a app Android leva uma cópia da página)
if [ -f app/sgpc.apk ] && command -v unzip >/dev/null; then
  t=$(mktemp -d); unzip -qq -o app/sgpc.apk -d "$t" 2>/dev/null
  if grep -raEq "$PADROES" "$t"; then echo "SEGREDO? dentro de app/sgpc.apk"; achou=1; fi
  rm -rf "$t"
fi
# a chave do Supabase na página tem de ser a publishable
grep -Eq "SUPABASE_KEY = 'sb_publishable_" index.html js/*.js 2>/dev/null || { echo "A SUPABASE_KEY da página não é uma chave publishable"; achou=1; }
[ $achou -eq 0 ] && echo "OK: nenhum segredo no que vai para o browser."
exit $achou
