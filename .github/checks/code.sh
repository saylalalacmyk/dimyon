#!/usr/bin/env bash
# Mistakes that can be found without running the site
set -uo pipefail
cd "$(dirname "$0")/../.."
bad=0; fail() { echo "✗ $*"; bad=1; }

if git grep -nE '^(<{7}|>{7}) ' -- '*.html' '*.css' '*.js' '*.php' '*.sh' '*.md'; then fail "a merge was left unfinished (see the lines above)"; fi
while IFS= read -r f; do php -l "$f" >/dev/null || fail "$f"; done < <(git ls-files '*.php')
while IFS= read -r f; do node --input-type=module --check < "$f" || fail "$f"; done < <(git ls-files 'js/*.js')
bash -n deploy.sh || fail deploy.sh
if git ls-files | grep -E '^(uploads|data|backups)/|^\.deploy\.conf$'; then fail "private files must not be in git (see above)"; fi
[ $bad = 0 ] && echo "✓ code"
exit $bad
