#!/bin/sh
# Pemeriksaan baca saja untuk Mac publik, tepat sebelum mengganti web.
set -eu
cd "$(dirname "$0")/.."
if [ "$(readlink docker-compose.override.yml || true)" != "$HOME/.config/fokusbareng/compose-public.yml" ]; then
  echo "Override publik tidak sesuai." >&2
  exit 1
fi
docker compose config --quiet
docker compose config --format json | node -e '
const { web, email } = JSON.parse(require("fs").readFileSync(0)).services
if (web.environment.VERIFY_EMAIL !== "1" || email.environment.VERIFY_EMAIL !== "1")
  throw Error("Aktivasi email wajib aktif pada web dan pengirim publik.")
if (!web.build.args.VITE_TURNSTILE_SITE_KEY || !web.environment.TURNSTILE_SECRET_KEY ||
    web.environment.TURNSTILE_HOSTNAME !== "fokusbareng.my.id" ||
    web.environment.DB_USER !== "fb_web" || email.environment.DB_USER !== "fb_email" ||
    !web.environment.DB_PASS || !email.environment.DB_PASS || web.environment.DB_PASS === email.environment.DB_PASS)
  throw Error("Periksa Turnstile dan akun layanan sebelum rilis.")
'
docker compose exec -T web php <<'PHP'
<?php
require '/var/www/backend/lib/db.php';
$room = db()->query("SELECT COUNT(*) FROM room WHERE status = 'berjalan'
    OR (status = 'menunggu' AND kedaluwarsa_pada >= UTC_TIMESTAMP(3))")->fetchColumn();
$solo = db()->query('SELECT COUNT(*) FROM sesi_mandiri_berjalan WHERE rencana IS NOT NULL')->fetchColumn();
$reset = db()->query('SELECT COUNT(*) FROM pengguna WHERE reset_diminta > UTC_TIMESTAMP(3) - INTERVAL 15 MINUTE AND reset_hash IS NULL AND reset_coba < 5')->fetchColumn();
$aktivasi = db()->query('SELECT COUNT(*) FROM aktivasi_email WHERE reset_diminta > UTC_TIMESTAMP(3) - INTERVAL 15 MINUTE AND reset_hash IS NULL AND reset_coba < 5')->fetchColumn();
echo "Antrean aktivasi $aktivasi\n";
echo "Lobi atau duel aktif $room, Mandiri terjadwal $solo, antrean reset $reset\n";
if ($room || $solo || $reset || $aktivasi) exit(1);
PHP
