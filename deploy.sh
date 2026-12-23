#!/usr/bin/env bash
# Uploads the site to Cloudways over SSH. Only what is listed in FOLDERS and FILES goes up.
# The drawings (uploads/) and the database (private_html/dimyon/) are never sent, changed or deleted;
# the database only gets new migrations, after a backup.
#
#   ./deploy.sh             show what will change, ask, upload, migrate, check
#   ./deploy.sh --dry-run   only show what would change
#   ./deploy.sh --yes       do not ask
#   ./deploy.sh password    set the password of the moderation page
#   ./deploy.sh pull        copy the server's drawings and database here, into backups/
#   ./deploy.sh setup       enter the server's details again
set -euo pipefail
cd "$(dirname "$0")"

FOLDERS=(api assets css fonts js)      # mirrored: a file deleted here is deleted there
FILES=(index.html .htaccess)
QUIET=(README.md dimyon-one-file.html animations-guide.html deploy.sh uploads data backups)   # stays here, no need to mention it

CONF=.deploy.conf
say() { printf '%s\n' "$*"; }
die() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }

setup() {
  say "Server details, from Cloudways: Application > Access Details > Application Credentials."
  say "(SSH access for the application user has to be switched on there. They are kept in $CONF, outside git.)"
  read -r -p "Server IP or host name: " SSH_HOST
  read -r -p "User name: " SSH_USER
  read -r -p "Port [22]: " SSH_PORT
  read -r -p "Folder on the server [public_html]: " REMOTE_DIR
  read -r -p "The site's address (https://...): " SITE_URL
  SSH_PORT=${SSH_PORT:-22}; REMOTE_DIR=${REMOTE_DIR:-public_html}; REMOTE_DIR=${REMOTE_DIR%/}; SITE_URL=${SITE_URL%/}
  ( umask 077; for v in SSH_HOST SSH_USER SSH_PORT REMOTE_DIR SITE_URL; do printf '%s=%q\n' "$v" "${!v}"; done > "$CONF" )
}
MODE=deploy; YES=
for a in "$@"; do case $a in
  --dry-run|-n) MODE=dry;; --yes|-y) YES=1;; password|pull|setup) MODE=$a;;
  *) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 1;;
esac; done
[ "$MODE" = setup ] && { setup; exit; }
[ -f "$CONF" ] || setup
# shellcheck disable=SC1090
. "./$CONF"
case ${SITE_URL:-} in ""|http://*|https://*) ;; *) SITE_URL="https://$SITE_URL";; esac
for v in SSH_HOST SSH_USER SSH_PORT REMOTE_DIR SITE_URL; do [ -n "${!v:-}" ] || die "$v is missing. Run ./deploy.sh setup"; done
# These end up in commands on the server, so nothing unusual is let through
case $REMOTE_DIR in *[!A-Za-z0-9._/-]*|*..*|/|.) die "unexpected folder name: $REMOTE_DIR";; esac
case $SSH_HOST$SSH_USER in -*|*[!A-Za-z0-9._@-]*) die "unexpected host or user name";; esac

# One connection for everything, so a password is typed once
TMP=$(mktemp -d /tmp/dimyon.XXXXXX)
SSH=(ssh -p "$SSH_PORT" -o ControlMaster=auto -o "ControlPath=$TMP/ssh" -o ControlPersist=120 -o ConnectTimeout=15)
TO="$SSH_USER@$SSH_HOST"
cleanup() { "${SSH[@]}" -O exit "$TO" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
remote() { "${SSH[@]}" -n "$TO" "$@"; }          # -n: leaves the keyboard to this script

remote "test -d '$REMOTE_DIR'" || die "could not connect, or there is no folder $REMOTE_DIR on the server. To correct the details: ./deploy.sh setup"

if [ "$MODE" = password ]; then
  read -r -s -p "New password for the moderation page (10 characters or more): " P1; echo
  read -r -s -p "Again: " P2; echo
  [ "$P1" = "$P2" ] || die "the two are not the same."
  printf '%s\n' "$P1" | "${SSH[@]}" "$TO" "cd '$REMOTE_DIR' && php api/cli.php password"
  say "Moderation page: $SITE_URL/api/admin.php"; exit
fi
if [ "$MODE" = pull ]; then
  D="backups/$(date +%Y-%m-%d-%H%M%S)"; mkdir -p "$D"
  remote "cd '$REMOTE_DIR' && php api/cli.php migrate"            # makes a clean copy of the database first
  DATA=$(remote "cd '$REMOTE_DIR' && php api/cli.php where")
  rsync -rltz -e "${SSH[*]}" "$TO:$REMOTE_DIR/uploads" "$D/"
  rsync -rltz -e "${SSH[*]}" "$TO:$DATA/held" "$TO:$DATA/backups" "$D/"
  say "Copied to $D"; exit
fi

# ---------- What goes up ----------
for f in "${FOLDERS[@]}" "${FILES[@]}"; do [ -e "$f" ] || die "$f is missing here."; done
for f in *; do
  known=; for k in "${FOLDERS[@]}" "${FILES[@]}" "${QUIET[@]}"; do [ "$f" = "$k" ] && known=1; done
  [ -n "$known" ] || say "Note: $f is not uploaded. If the site needs it, add it to FOLDERS or FILES in deploy.sh."
done
STAGE="$TMP/site"; mkdir "$STAGE"
cp -Rp "${FOLDERS[@]}" "${FILES[@]}" "$STAGE/"
find "$STAGE" \( -name .DS_Store -o -name '._*' \) -exec rm -f {} +
# Every css and js address gets the version's fingerprint, so returning visitors never mix old and new files
V=$(cat css/*.css js/*.js | cksum | cut -d' ' -f1)
sed -E "s#(href|src)=\"((css|js)/[A-Za-z0-9_-]+\.(css|js))\"#\1=\"\2?v=$V\"#g" index.html > "$STAGE/index.html"
for f in js/*.js; do sed -E "s#from '(\./[A-Za-z0-9_-]+\.js)'#from '\1?v=$V'#g" "$f" > "$STAGE/$f"; touch -r "$f" "$STAGE/$f"; done
find "$STAGE" -type d -exec chmod 775 {} +
find "$STAGE" -type f -exec chmod 664 {} +

# No trailing slashes: --delete works only inside each listed folder and cannot touch uploads/ or anything beside it
SRC=(); for f in "${FOLDERS[@]}" "${FILES[@]}"; do SRC+=("$STAGE/$f"); done
# Compare by content; a very old or trimmed-down rsync that cannot does it by date
HELP=$(rsync --help 2>&1 || true); case $HELP in *checksum*) CMP=-c;; *) CMP=-t;; esac
sync_site() { rsync -rlz "$CMP" --delete "$@" -e "${SSH[*]}" "${SRC[@]}" "$TO:$REMOTE_DIR/"; }

say ""; say "Changes on $SSH_HOST:$REMOTE_DIR"
LIST=$(sync_site --dry-run --itemize-changes) || die "rsync could not compare the files (see above). If it did not understand an option: brew install rsync"
CHANGES=$(printf '%s\n' "$LIST" | grep -E '^([<>*]|c[dL])' || true)
[ -n "$CHANGES" ] && say "$CHANGES" || say "  no files to change"
[ "$MODE" = dry ] && exit 0
if [ -z "$YES" ]; then read -r -p "Continue? [y/N] " OK; case $OK in y|Y|yes) ;; *) die "nothing was changed.";; esac; fi

# ---------- Upload, migrate, check ----------
if [ -n "$CHANGES" ]; then
  sync_site || die "the upload did not finish. If it says 'Permission denied': Cloudways > Application Settings > Reset Permissions, then try again."
fi
remote "cd '$REMOTE_DIR' && php api/cli.php migrate" || die "the files are up, but the database was not migrated (see above)."

say ""; say "Checking $SITE_URL"
if STATUS=$(curl -sSL -m 30 "$SITE_URL/api/status.php?t=$(date +%s)"); then say "  $STATUS"; else STATUS=; fi
case $STATUS in
  '{"ok":true'*) say "Done. The site is up: $SITE_URL";;
  *) die "the files are up, but the site reports a problem (see above).";;
esac
case $STATUS in *'no admin password'*) say "Next: ./deploy.sh password";; esac
