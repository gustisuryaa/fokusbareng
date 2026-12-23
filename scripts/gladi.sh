#!/bin/sh
# Semua operasi, termasuk penghapusan volume di akhir, hanya untuk proyek uji acak.
set -eu
cd "$(dirname "$0")/.."
root=$(pwd)
suffix=$(openssl rand -hex 8)
export COMPOSE_PROJECT_NAME="fbtest-$suffix"
export COMPOSE_FILE="$root/docker-compose.yml:$root/docker/compose.test.yml"
export RESEND_API_KEY=local-test COMPOSE_PROFILES=email COMPOSE_DISABLE_ENV_FILE=1 COMPOSE_PATH_SEPARATOR=:
export DB_PASSWORD="$(openssl rand -hex 16)" DB_ROOT_PASSWORD="$(openssl rand -hex 16)"
export GOOGLE_CLIENT_ID='' VITE_GOOGLE_CLIENT_ID='' VITE_DATA_SOURCE=php CLOUDFLARE_TUNNEL_TOKEN=''
compose() { docker compose --env-file /dev/null -p "$COMPOSE_PROJECT_NAME" "$@"; }
compose config --quiet
docker info >/dev/null
tmp=$(mktemp -d)
export FB_BACKUP_DIR="$tmp"
cleanup() {
  compose down --volumes --rmi local || echo "Periksa proyek uji $COMPOSE_PROJECT_NAME" >&2
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
echo "Gladi $COMPOSE_PROJECT_NAME"
compose up -d --build --wait --wait-timeout 180 web db phpmyadmin
check_admin() {
  curl --max-time 8 -fsS "http://$(compose port phpmyadmin 80)/" -o "$tmp/admin"
  grep -q 'name="pma_username"' "$tmp/admin"
  compose exec -T -e MYSQL_PWD="$DB_PASSWORD" phpmyadmin php -r '
    $db = new mysqli(getenv("PMA_HOST"), "fokusbareng", getenv("MYSQL_PWD"), "fokusbareng");
    $db->query("SELECT 1 FROM pengguna LIMIT 0");
  '
  echo "phpMyAdmin: halaman masuk dan koneksi ke db siap."
}
check_admin
url() { echo "http://$(compose port web 80)"; }
base=$(url)
check() {
  code=$(curl --max-time 8 -sS -o "$tmp/status" -w '%{http_code}' "$base/api/$1")
  test "$code" = "$2" && grep -qx "{\"status\":\"$3\"}" "$tmp/status" || {
    echo "Gagal /api/$1 HTTP $code" >&2
    exit 1
  }
  echo "/api/$1 $code $3"
}
check health 200 ok
check ready 200 ready
for host in fokusbareng.my.id www.fokusbareng.my.id; do
  for proto in http https; do
    route='/room/latihan?mode=demo&asal=expo'
    result=$(curl --max-time 8 -sS -o /dev/null -w '%{http_code} %{redirect_url}' \
      -H "Host: $host" -H "X-Forwarded-Proto: $proto" "$base$route")
    if [ "$proto://$host" = 'https://fokusbareng.my.id' ]; then
      expected='200 '
    else
      expected="308 https://fokusbareng.my.id$route"
    fi
    test "$result" = "$expected" || { echo "$proto://$host gagal: $result" >&2; exit 1; }
  done
done
echo "Pengalihan HTTPS dan tautan room cocok."
export DB_HOST=127.0.0.1 DB_NAME=fokusbareng DB_USER=fokusbareng DB_PASS="$DB_PASSWORD"
port=$(compose port db 3306)
export DB_PORT=${port##*:}
test "$DB_PORT" -gt 1024 && test "$DB_PORT" != 3307 && test "$DB_PORT" != 3306 || exit 1
if [ -z "${PHP_BIN:-}" ] && ! command -v php >/dev/null; then
  for php in /Applications/MAMP/bin/php/php8.*/bin/php; do
    if [ -x "$php" ]; then export PHP_BIN="$php"; fi
  done
fi
FB_TEST_DB=1 npm test
compose up -d --build --wait email
node scripts/otorisasi.mjs "$base"
duel=0
node scripts/duel.mjs "$base" || duel=$?
if [ "$duel" -ne 0 ]; then
  echo "Uji duel gagal. Tetap periksa pemulihan dan volume." >&2
  compose ps -a
  compose logs --tail 12 web
fi
sql() { compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -B "$@"' sh "$@"; }
counts() {
  sql "$1" -e 'SELECT (SELECT COUNT(*) FROM pengguna), (SELECT COUNT(*) FROM room), (SELECT COUNT(*) FROM notes_peserta), (SELECT COUNT(*) FROM respons_check_in), (SELECT COUNT(*) FROM peserta_room), (SELECT COUNT(*) FROM room WHERE status="selesai");'
}
# Satu cookie yang sama harus tetap bisa membaca profil sesudah MySQL pulih.
curl --max-time 8 -fsS -c "$tmp/cookies" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Uji SJK\",\"email\":\"$suffix@example.test\",\"password\":\"$suffix\"}" \
  "$base/api/index.php?aksi=daftar" -o "$tmp/akun"
check_profile() {
  code=$(curl --max-time 8 -sS -b "$tmp/cookies" -H 'Content-Type: application/json' \
    -d '{}' "$base/api/index.php?aksi=profil_saya" -o "$tmp/profile" -w '%{http_code}')
  test "$code" = "$1" && grep -Fq "$2" "$tmp/profile" || {
    echo "Gagal profil_saya HTTP $code" >&2
    exit 1
  }
  echo "profil_saya HTTP $code"
}
check_profile 200 '"name":"Uji SJK"'
# Hanya database uji acak. Simulasikan skema lama, verifikasi data dan jalur email HTTP.
sql fokusbareng -e 'ALTER TABLE sesi_mandiri_berjalan DROP COLUMN rencana; ALTER TABLE pengguna DROP COLUMN reset_coba, DROP COLUMN reset_berikut;'
check ready 503 unavailable
check health 200 ok
sql fokusbareng < database/migrasi-keandalan.sql
check ready 200 ready
check_profile 200 '"name":"Uji SJK"'
curl -fsS -H 'Content-Type: application/json' -d "{\"email\":\"$suffix@example.test\"}" "$base/api/index.php?aksi=minta_reset"
key=$(printf '%s' "$suffix@example.test" | openssl dgst -sha256 | awk '{print $NF}')
for n in 1 2 3 4 5 6 7 8 9 10; do
  if compose exec -T email cat "/tmp/$key" > "$tmp/link" 2>/dev/null; then break; fi
  sleep 1
done
grep -Eq '#token=[a-f0-9]{64}$' "$tmp/link"
sed 's/^.*#token=\(.*\)$/{"token":"\1","password":"sandi-uji-baru"}/' "$tmp/link" > "$tmp/reset"
curl -fsS -H 'Content-Type: application/json' -d @"$tmp/reset" "$base/api/index.php?aksi=reset_sandi"
check_profile 401 'auth/not-signed-in'
curl -fsS -c "$tmp/cookies" -H 'Content-Type: application/json' -d "{\"email\":\"$suffix@example.test\",\"password\":\"sandi-uji-baru\"}" "$base/api/index.php?aksi=masuk" -o "$tmp/akun"
check_profile 200 '"name":"Uji SJK"'
before=$(counts fokusbareng)
test -n "$before"
dump=$(sh scripts/backup.sh)
sql -e 'CREATE DATABASE pemulihan CHARACTER SET utf8mb4'
sql pemulihan < "$dump"
test "$before" = "$(counts pemulihan)"
echo "Restore ke database uji cocok ($before)"
compose stop db
check health 200 ok
check ready 503 unavailable
check_profile 503 '"code":"database-unavailable"'
compose start --wait db
check ready 200 ready
check_profile 200 '"name":"Uji SJK"'
check_admin
compose stop web
if curl --max-time 5 -s "$base/api/health" >/dev/null; then exit 1; fi
compose start --wait web
base=$(url)
check ready 200 ready
check_profile 200 '"name":"Uji SJK"'
compose down
compose up -d --wait --wait-timeout 150 web db phpmyadmin email
check_admin
base=$(url)
check health 200 ok
check ready 200 ready
test "$before" = "$(counts fokusbareng)"
echo "Data tetap ada setelah down dan up."
if [ "$duel" -ne 0 ]; then exit "$duel"; fi
echo "Gladi selesai."
