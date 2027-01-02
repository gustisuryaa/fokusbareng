#!/bin/sh
# Jalankan sekali per database. Simpan override privat di luar direktori proyek.
set -eu
umask 077
output=${1:?Berikan path absolut baru di luar repo}
case "$output" in
  /*) ;;
  *) exit 2 ;;
esac
root=$(cd "$(dirname "$0")/.." && pwd -P)
dir=$(cd "$(dirname "$output")" && pwd -P)
cd "$root"
case "$dir/" in
  "$root/"*) echo "Simpan di luar repo." >&2; exit 2 ;;
esac
if [ -e "$output" ] || [ -L "$output" ]; then
  echo "Target sudah ada. Pertahankan kredensial lama." >&2
  exit 1
fi
web=$(openssl rand -hex 24)
email=$(openssl rand -hex 24)
(set -C; cat > "$output" <<YAML
services:
  web:
    environment:
      DB_USER: fb_web
      DB_PASS: "$web"
  email:
    environment:
      DB_USER: fb_email
      DB_PASS: "$email"
YAML
)
# CREATE USER tanpa IF NOT EXISTS mencegah penggantian akun lama.
docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot' <<SQL
CREATE USER 'fb_web'@'%' IDENTIFIED BY '$web', 'fb_email'@'%' IDENTIFIED BY '$email';
GRANT SELECT, INSERT, UPDATE (kata_sandi, versi_sesi, reset_diminta, reset_coba, reset_hash, reset_berikut) ON fokusbareng.pengguna TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (durasi_menit, mulai_diminta, status, waktu_mulai, waktu_selesai, alasan_hasil, urutan_check_in_hasil) ON fokusbareng.room TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (siap, hasil, poin_didapat) ON fokusbareng.peserta_room TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (isi) ON fokusbareng.notes_peserta TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (online, terakhir) ON fokusbareng.kehadiran TO 'fb_web'@'%';
GRANT SELECT, INSERT ON fokusbareng.check_in TO 'fb_web'@'%';
GRANT SELECT, INSERT ON fokusbareng.respons_check_in TO 'fb_web'@'%';
GRANT SELECT, INSERT ON fokusbareng.sesi_mandiri TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (id_sesi, rencana), DELETE ON fokusbareng.sesi_mandiri_berjalan TO 'fb_web'@'%';
GRANT SELECT, INSERT, UPDATE (uid), DELETE ON fokusbareng.aktivasi_email TO 'fb_web'@'%';
GRANT SELECT, UPDATE (reset_berikut, reset_coba, reset_hash) ON fokusbareng.aktivasi_email TO 'fb_email'@'%';
GRANT SELECT ON fokusbareng.tier TO 'fb_web'@'%';
GRANT SELECT (uid, email, reset_diminta, reset_coba, reset_hash, reset_berikut, kata_sandi),
      UPDATE (reset_berikut, reset_coba, reset_hash)
      ON fokusbareng.pengguna TO 'fb_email'@'%';
SQL
