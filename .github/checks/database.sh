#!/usr/bin/env bash
# Builds the database from nothing, and also brings one made by the previous version up to date, as deploy.sh will
#   .github/checks/database.sh <commit of the previous version>
set -euo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir "$T/new" "$T/old"
git archive HEAD | tar xf - -C "$T/new"
(cd "$T/new" && php api/cli.php migrate)
echo "✓ new database"

if git cat-file -e "${1:-none}:api/cli.php" 2>/dev/null; then
  git archive "$1" | tar xf - -C "$T/old"
  (cd "$T/old" && php api/cli.php migrate)
  rm -rf "$T/old/api" "$T/old/assets"
  git archive HEAD api assets | tar xf - -C "$T/old"
  (cd "$T/old" && php api/cli.php migrate)
  shape() { php -r '$d = new PDO("sqlite:$argv[1]/data/dimyon.sqlite"); echo $d->query("PRAGMA user_version")->fetchColumn(), "\n"; foreach ($d->query("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name") as $r) echo $r[0], "\n";' "$1"; }
  diff <(shape "$T/old") <(shape "$T/new") || { echo "✗ an existing database ends up different from a new one. Was an old step in api/migrations.php edited? Add a step at the end instead."; exit 1; }
  echo "✓ existing database"
else
  echo "– the previous version has no database, nothing to update"
fi
