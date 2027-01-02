#!/bin/sh
# Uji manual dua profil browser. Hanya proyek acak ini yang boleh dibersihkan.
set -eu
cd "$(dirname "$0")/.."
case "${1:-}" in
  ''|--check|--auto|--pemulihan|--normal|--jaringan|--gabungan|--rekam|--sjk) ;;
  *) echo 'Gunakan sh scripts/e2e-lokal.sh [--check|--auto|--pemulihan|--normal|--jaringan|--gabungan|--rekam|--sjk]' >&2; exit 2 ;;
esac
project="fbe2e-$(openssl rand -hex 8)"
export COMPOSE_DISABLE_ENV_FILE=1 COMPOSE_PROFILES='' COMPOSE_PROJECT_NAME="$project"
export GOOGLE_CLIENT_ID='' RESEND_API_KEY='' CLOUDFLARE_TUNNEL_TOKEN=''
DB_PASSWORD=$(openssl rand -hex 16)
DB_ROOT_PASSWORD=$(openssl rand -hex 16)
export DB_PASSWORD DB_ROOT_PASSWORD
compose() {
  docker compose --env-file /dev/null -p "$project" -f docker-compose.yml -f docker/compose.test.yml "$@"
}
compose config --quiet
compose config --format json | node -e '
  const assert = require("node:assert/strict")
  const {name,services,volumes} = JSON.parse(require("node:fs").readFileSync(0,"utf8"))
  assert.match(name, /^fbe2e-[a-f0-9]{16}$/)
  assert.deepEqual(Object.keys(services).sort(), ["db","phpmyadmin","web"])
  for (const key of ["web","db"]) {
    const service = services[key]
    assert.equal(service.ports.length,1)
    assert.equal(service.ports[0].host_ip,"127.0.0.1")
    assert(!service.ports[0].published)
    for (const mount of service.volumes) {
      if (mount.type === "bind") assert(mount.read_only)
      else {
        assert.equal(mount.type,"volume")
        assert(!volumes[mount.source].external)
        assert.equal(volumes[mount.source].name,name+"_"+mount.source)
      }
    }
  }
  assert(!services.web.environment.RESET_ENABLED && !services.web.environment.GOOGLE_CLIENT_ID)
'
echo "Konfigurasi terisolasi valid. Proyek $project"
if [ "${1:-}" = --check ]; then exit 0; fi
case "${1:-}" in
  '') test -t 0 || { echo 'Jalankan dari terminal interaktif.' >&2; exit 1; } ;;
  --sjk) ;;
  *)
    export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
    node scripts/e2e-duel.mjs --check ;;
esac
docker info >/dev/null
cleanup() {
  compose down --volumes --rmi local || echo "Periksa sisa proyek $project" >&2
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP
compose up -d --build --wait --wait-timeout 180 web db
check() {
  address=$(compose port web 80) || return 1
  base="http://$address"
  curl -fsS --max-time 8 "$base/api/health" | grep -qx '{"status":"ok"}' || return 1
  curl -fsS --max-time 8 "$base/api/ready" | grep -qx '{"status":"ready"}' || return 1
  echo "Web dan database siap di $base"
}
check
case "${1:-}" in
  '') ;;
  --rekam) node scripts/rekam-expo.cjs "$base"; exit 0 ;;
  --sjk) node scripts/e2e-sjk.mjs; exit 0 ;;
  *)
    if ! node scripts/e2e-duel.mjs "$base" "$1"; then
      compose logs web | grep -Eo 'SQLSTATE\[[A-Z0-9]+\].{0,95}' | tail -10
      exit 1
    fi
    exit 0 ;;
esac
echo 'Gunakan dua profil browser terpisah. Simpan bukti sebelum selesai.'
echo 'Perintah: cek, stop-db, start-db, stop-web, start-web, selesai'
while IFS= read -r action; do
  case "$action" in
    cek) check || echo 'Belum siap' ;;
    stop-db) compose stop db || echo "Gagal menghentikan db" ;;
    start-db) compose start db || echo "Gagal menyalakan db" ;;
    stop-web) compose stop web || echo "Gagal menghentikan web" ;;
    start-web) compose start web || echo "Gagal menyalakan web" ;;
    selesai) break ;;
    *) echo 'Pilih cek, stop-db, start-db, stop-web, start-web atau selesai.' ;;
  esac
done
