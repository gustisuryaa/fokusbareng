#!/bin/sh
# Semua operasi, termasuk penghapusan volume di akhir, hanya untuk proyek uji acak.
set -eu
cd "$(dirname "$0")/.."
root=$(pwd)
suffix=$(openssl rand -hex 8)
export COMPOSE_PROJECT_NAME="fbtest-$suffix"
export COMPOSE_FILE="$root/docker-compose.yml:$root/docker/compose.test.yml"
case "${1:-}" in
  --expo) export COMPOSE_FILE="$COMPOSE_FILE:$root/docker/compose.turnstile-test.yml:$root/docker/compose.expo-test.yml" ;;
  --turnstile) export COMPOSE_FILE="$COMPOSE_FILE:$root/docker/compose.turnstile-test.yml" ;;
  --activation) export TEST_VERIFY_EMAIL=1 ;;
  ''|--rooms|--demo|--demo-load) ;;
  *) exit 2 ;;
esac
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
sh scripts/akun-runtime.sh "$tmp/runtime.yml"
export COMPOSE_FILE="$COMPOSE_FILE:$tmp/runtime.yml"
compose up -d --no-deps --wait web
compose exec -T web sh -ec 'test "$DB_USER" = fb_web'
url() { echo "http://$(compose port web 80)"; }
base=$(url)
curl -fsS -D "$tmp/headers" "$base/api/ready" -o /dev/null
grep -iq '^Cache-Control: no-store' "$tmp/headers"
grep -iq '^Referrer-Policy: strict-origin[[:space:]]*$' "$tmp/headers"
grep -iq '^Permissions-Policy: camera=(), microphone=(), geolocation=()' "$tmp/headers"
compose exec -T web sh -ec 'grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/1/status'
if [ "${1:-}" = --demo-load ]; then
  node scripts/demo-load.mjs "$base"
  exit 0
elif [ "${1:-}" = --demo ]; then
  export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
  node scripts/demo-ui.mjs "$base"
  # Hanya berkas di container uji. Percepat kedaluwarsa untuk memeriksa pembersihan.
  compose exec -T web php -r '
    $files = glob("/tmp/fb-demo-????????.json");
    if (!$files) exit(1);
    foreach ($files as $file) if (!touch($file, time() - 1)) exit(1);
  '
  curl -fsS "$base/api/health" >/dev/null
  compose exec -T web php -r 'exit(glob("/tmp/fb-demo-????????.json") ? 1 : 0);'
  echo "Berkas tamu kedaluwarsa dibersihkan."
  exit 0
elif [ "${1:-}" = --activation ]; then
  compose up -d --build --wait email
  export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
  node scripts/aktivasi-ui.mjs "$base"
  exit 0
elif [ "${1:-}" = --rooms ]; then
  if ! node scripts/duel.mjs "$base" --rooms; then
    compose logs web | grep -Eo 'SQLSTATE\[[A-Z0-9]+\].{0,95}' | sort | uniq -c | head
    compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -e "SHOW ENGINE INNODB STATUS\G"' | grep -E 'index PRIMARY of table .*peserta_room|INSERT INTO peserta_room|WE ROLL BACK' | cut -c1-150 | head
    exit 1
  fi
  exit 0
elif [ "${1:-}" = --expo ]; then
  node scripts/duel.mjs "$base" --expo
  exit 0
elif [ "${1:-}" = --turnstile ]; then
  compose up -d --build --wait email
  echo "Turnstile lokal $base"
  node scripts/duel.mjs "$base" --turnstile
  export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
  node scripts/turnstile-ui.mjs "$base"
  exit 0
fi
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
curl -fsS --max-time 8 -D "$tmp/headers" -o /dev/null \
  -H 'Host: fokusbareng.my.id' -H 'X-Forwarded-Proto: https' -H 'Connection: keep-alive' \
  -H 'Content-Type: application/json' -d '{}' "$base/api/index.php?aksi=waktu_server"
grep -qi '^Connection: close' "$tmp/headers"
for asset in public/*; do
  curl -fsS "$base/${asset#public/}" -o "$tmp/asset"
  cmp "$asset" "$tmp/asset"
done
curl -fsSI "$base/" > "$tmp/headers"
grep -qi '^Content-Security-Policy: .*frame-ancestors' "$tmp/headers"
if grep -qi 'cloudflareinsights' "$tmp/headers"; then exit 1; fi
if grep -qi '^Strict-Transport-Security:' "$tmp/headers"; then exit 1; fi
curl -fsSI -H 'Host: fokusbareng.my.id' -H 'X-Forwarded-Proto: https' "$base/" > "$tmp/headers"
grep -qi '^Strict-Transport-Security: max-age=86400' "$tmp/headers"
grep -Fiq "script-src 'self' https://accounts.google.com/gsi/client https://challenges.cloudflare.com; script-src-elem 'self' https://accounts.google.com/gsi/client https://challenges.cloudflare.com https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/;" "$tmp/headers"
grep -Fiq "connect-src 'self' https://accounts.google.com/gsi/;" "$tmp/headers"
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
"${PHP_BIN:-php}" backend/tests/uji_demo.php
FB_TEST_DB=1 npm test
compose up -d --build --wait email
compose exec -T email sh -ec 'test "$DB_USER" = fb_email'
node scripts/otorisasi.mjs "$base"
duel=0
node scripts/duel.mjs "$base" || duel=$?
if [ "$duel" -ne 0 ]; then
  echo "Uji duel gagal. Tetap periksa pemulihan dan volume." >&2
  compose ps -a
  compose logs --tail 12 web
fi
sql() { compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -B "$@"' sh "$@"; }
# Akun web hanya boleh memperbarui kolom yang dipakai aplikasi.
test "$(sql fokusbareng -e "SELECT COUNT(*) FROM information_schema.TABLE_PRIVILEGES
  WHERE TABLE_SCHEMA=DATABASE() AND GRANTEE=CONCAT(QUOTE('fb_web'),'@',QUOTE('%')) AND PRIVILEGE_TYPE='UPDATE'")" = 0
counts() {
  sql "$1" -e 'SELECT (SELECT COUNT(*) FROM pengguna), (SELECT COUNT(*) FROM room), (SELECT COUNT(*) FROM notes_peserta), (SELECT COUNT(*) FROM respons_check_in), (SELECT COUNT(*) FROM peserta_room), (SELECT COUNT(*) FROM room WHERE status="selesai");'
}
# Satu cookie yang sama harus tetap bisa membaca profil sesudah MySQL pulih.
curl -fsS -c "$tmp/cookies" -H 'Content-Type: application/json' -d '{}' "$base/api/index.php?aksi=sesi" -o /dev/null
curl --max-time 8 -fsS -b "$tmp/cookies" -c "$tmp/cookies" -H 'Content-Type: application/json' \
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
email_id=$(compose ps -q email)
compose stop email
exit_code=$(docker inspect -f '{{.State.ExitCode}}' "$email_id")
echo "Pengirim berhenti dengan kode $exit_code"
test "$exit_code" = 0
compose exec -T web test ! -e /run/fb/heartbeat
sql fokusbareng -e "INSERT INTO sesi_mandiri SELECT 'gladi-migrasi',uid,'satu_blok',15,NOW() - INTERVAL 15 MINUTE,NOW(),1,1,3,'selesai' FROM pengguna WHERE email='$suffix@example.test';
 DROP TABLE aktivasi_email;
 DROP VIEW status_room;
 ALTER TABLE sesi_mandiri_berjalan DROP PRIMARY KEY, ADD PRIMARY KEY (uid), ADD UNIQUE KEY id_sesi (id_sesi),
   DROP INDEX uq_mandiri_jadwal, DROP COLUMN tanpa_jadwal;
 ALTER TABLE sesi_mandiri_berjalan DROP COLUMN rencana;
 ALTER TABLE pengguna DROP COLUMN reset_coba, DROP COLUMN reset_berikut, DROP COLUMN reset_diminta, DROP COLUMN reset_hash, DROP COLUMN versi_sesi;"
# Bandingkan seluruh kolom lama pada semua tabel, termasuk relasi, tier dan riwayat.
sql fokusbareng -e "SELECT CONCAT('SELECT ',GROUP_CONCAT(column_name ORDER BY ordinal_position),' FROM ',table_name,';')
 FROM information_schema.columns WHERE table_schema=DATABASE() GROUP BY table_name ORDER BY table_name" > "$tmp/legacy.sql"
test "$(wc -l < "$tmp/legacy.sql")" -eq 10
sql fokusbareng < "$tmp/legacy.sql" > "$tmp/before"
check ready 503 unavailable
check health 200 ok
sql fokusbareng < database/migrasi-reset-sandi.sql
check ready 503 unavailable
sql fokusbareng < database/migrasi-keandalan.sql
check ready 503 unavailable
sql fokusbareng < database/migrasi-mandiri-lama.sql
sql fokusbareng < database/migrasi-aktivasi.sql
sql fokusbareng < "$tmp/legacy.sql" > "$tmp/after"
LC_ALL=C sort "$tmp/before" > "$tmp/old"
LC_ALL=C sort "$tmp/after" > "$tmp/new"
cmp "$tmp/old" "$tmp/new"
sql fokusbareng < database/migrasi-status-room.sql
test "$(sql fokusbareng -e 'SELECT COUNT(*) FROM status_room')" = "$(sql fokusbareng -e 'SELECT COUNT(*) FROM room')"
echo "Semua kolom lama 10 tabel cocok setelah migrasi dan status room tersedia."
compose start --wait email
check ready 200 ready
check_profile 200 '"name":"Uji SJK"'
curl -fsS -b "$tmp/cookies" -H 'Content-Type: application/json' -d "{\"email\":\"$suffix@example.test\"}" "$base/api/index.php?aksi=minta_reset"
key=$(printf '%s' "$suffix@example.test" | openssl dgst -sha256 | awk '{print $NF}')
for n in 1 2 3 4 5 6 7 8 9 10; do
  if compose exec -T email cat "/tmp/$key" > "$tmp/link" 2>/dev/null; then break; fi
  sleep 1
done
grep -Eq '#token=[a-f0-9]{64}$' "$tmp/link"
sed 's/^.*#token=\(.*\)$/{"token":"\1","password":"sandi-uji-baru-2026"}/' "$tmp/link" > "$tmp/reset"
curl -fsS -b "$tmp/cookies" -H 'Content-Type: application/json' -d @"$tmp/reset" "$base/api/index.php?aksi=reset_sandi"
check_profile 401 'auth/not-signed-in'
curl -fsS -b "$tmp/cookies" -c "$tmp/cookies" -H 'Content-Type: application/json' -d "{\"email\":\"$suffix@example.test\",\"password\":\"sandi-uji-baru-2026\"}" "$base/api/index.php?aksi=masuk" -o "$tmp/akun"
check_profile 200 '"name":"Uji SJK"'
# Kegagalan final tetap terpantau setelah token kedaluwarsa, tanpa mengirim email.
sql fokusbareng -e "UPDATE pengguna SET reset_diminta=NOW()-INTERVAL 16 MINUTE,reset_coba=5,reset_berikut=NOW()-INTERVAL 10 MINUTE WHERE email='$suffix@example.test'"
for n in 1 2 3 4 5; do
  if compose exec -T email test -f /run/fb/delayed; then break; fi
  sleep 1
done
curl -fsS -b "$tmp/cookies" -H 'Content-Type: application/json' -d '{"email":"tidak-ada@example.test"}' "$base/api/index.php?aksi=minta_reset" > "$tmp/delay"
grep -q '"delayed":true' "$tmp/delay"
sql fokusbareng -e "UPDATE pengguna SET reset_diminta=NULL,reset_coba=0,reset_berikut=NULL WHERE email='$suffix@example.test'"
for n in 1 2 3 4 5; do
  if compose exec -T email test ! -f /run/fb/delayed; then break; fi
  sleep 1
done
compose exec -T email test ! -f /run/fb/delayed
before=$(counts fokusbareng)
test -n "$before"
dump=$(sh scripts/backup.sh)
sql -e 'CREATE DATABASE pemulihan CHARACTER SET utf8mb4'
sql pemulihan < "$dump"
test "$before" = "$(counts pemulihan)"
test "$(sql pemulihan -e 'SELECT COUNT(*) FROM status_room')" = "$(sql pemulihan -e 'SELECT COUNT(*) FROM room')"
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
# Uji pengaturan Mac tanpa memilih profil email atau menyebut layanan pendamping.
unset COMPOSE_PROFILES
export COMPOSE_FILE="$root/docker-compose.yml:$root/docker/compose.mac.yml:$root/docker/compose.test.yml:$tmp/runtime.yml"
compose up -d --wait --wait-timeout 150 web
test "$(compose ps --format '{{.Health}}' email)" = healthy
compose exec -T web test -f /run/fb/heartbeat
check_admin
echo "Startup Mac: web menyalakan email dan phpMyAdmin."
base=$(url)
check health 200 ok
check ready 200 ready
test "$before" = "$(counts fokusbareng)"
echo "Data tetap ada setelah down dan up."
if [ "$duel" -ne 0 ]; then exit "$duel"; fi
export TEST_VERIFY_EMAIL=1
compose up -d --wait web email
base=$(url)
check ready 200 ready
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
node scripts/aktivasi-ui.mjs "$base"
echo "Gladi selesai."
