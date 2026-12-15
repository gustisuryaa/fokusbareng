#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
dir=${FB_BACKUP_DIR:-"$HOME/Cadangan-FokusBareng"}
mkdir -p "$dir"
temp=$(mktemp "$dir/dump.XXXXXXXX")
trap 'rm -f "$temp"' EXIT
docker compose exec -T db sh -ec '
  MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction \
    --no-tablespaces --set-gtid-purged=OFF --triggers "$MYSQL_DATABASE"
' > "$temp"
grep -q 'CREATE TABLE .*pengguna' "$temp"
grep -q 'CREATE TABLE .*room' "$temp"
file="$dir/fokusbareng-$(date +%Y%m%d-%H%M%S)-${temp##*.}.sql"
ln "$temp" "$file"
printf '%s\n' "$file"
