# Back-end PHP + MySQL FokusBareng

Pengganti Supabase sesuai materi PABW: PHP (PDO) dan MySQL, dijalankan di MAMP. Front-end Vue tidak berubah; hanya sumber datanya yang dipilih lewat `VITE_DATA_SOURCE=php`.

## Struktur

| Berkas | Isi |
|---|---|
| `../database/fokusbareng.sql` | Skema MySQL 8 (10 tabel, trigger maks dua peserta, data tier) |
| `config.php` | Membaca koneksi database dari `.env` (salinan `.env.example`); variabel lingkungan `DB_*` menimpanya |
| `.htaccess` | Menutup `.env`, `config.php`, `lib/`, dan `tests/` dari peramban; hanya `api/` yang terbuka |
| `aturan.json` | Angka aturan main, salinan `src/config/gameRules.js` (dijaga `tests/phpRules.test.js`) |
| `api/index.php` | Satu pintu API: `POST /api/index.php?aksi=<nama>` dengan body JSON |
| `lib/auth.php` | Daftar, masuk, keluar (session PHP + `password_hash`) |
| `lib/wasit.php` | Wasit server: port `evaluateBattle` dari `src/domain/referee.js`, penulis hasil dan poin |
| `lib/room.php` | Aksi Lobi, Arena, riwayat, poin |
| `lib/solo.php` | Belajar Mandiri |
| `tests/` | Uji alur API dan uji kesetaraan wasit PHP dengan `referee.js` |

Nama aksi dan parameternya sama dengan fungsi SQL versi Supabase (`docs/backend-supabase.md` bagian 5), jadi tabel di sana tetap berlaku. Bedanya:

- **Login:** session PHP (cookie `PHPSESSID`), bukan Supabase Auth. Untuk uji dua pemain di satu laptop, pakai dua peramban berbeda atau satu jendela biasa dan satu jendela private.
- **Real-time:** klien membaca ulang room setiap 1 detik (polling). Wasit tetap di server: setiap `ambil_room` menilai battle dan menulis hasil bila sudah bisa diputus.
- **Keamanan:** klien tidak menulis tabel langsung. Semua query memakai prepared statement, setiap aksi berjalan dalam satu transaksi dan mengunci baris room (`FOR UPDATE`).
- **Login:** 5 kali salah sandi per akun dalam 5 menit menghasilkan `429 auth/too-many-requests` (dicatat di berkas sementara container). Cookie session `Secure` bila diakses lewat HTTPS, dan API menolak permintaan yang bukan `Content-Type: application/json`.
- **Jam:** semua waktu memakai jam server PHP (`waktu_server`), disimpan UTC di kolom `DATETIME(3)`.

## Menjalankan di MAMP

1. Buka MAMP, **Start Servers**.
2. Salin `backend/.env.example` menjadi `backend/.env`, lalu isi `DB_PASS` (MAMP: `root`).
3. Buka phpMyAdmin (`http://localhost:8888/phpMyAdmin`), tab **Import**, pilih `database/fokusbareng.sql`. Skema tidak menghapus data: bila tabel sudah ada, impor berhenti dengan galat. Untuk mengulang dari kosong, impor `database/reset.sql` dulu (menghapus semua data).
4. Hubungkan folder `backend/` ke htdocs MAMP (sekali saja, Document Root tidak perlu diubah):
   `ln -s ~/Projects/fokusbareng-migrasi/backend /Applications/MAMP/htdocs/fokusbareng`
   Cek: `http://localhost/fokusbareng/api/index.php` harus membalas JSON `Gunakan metode POST`.
5. Di `.env` (root proyek): `VITE_DATA_SOURCE=php` dan `VITE_PHP_URL=http://localhost/fokusbareng` (atau hapus baris `VITE_PHP_URL`, itu nilai bawaannya). Lalu `npm run dev`. Vite meneruskan `/api` ke MAMP.

Port MAMP di laptop ini: Apache 80, MySQL 3306. Bila MAMP diubah ke 8888/8889, sesuaikan `VITE_PHP_URL` dan `DB_PORT`.

Port atau sandi MySQL berbeda: ubah `backend/.env`. Di Docker, nilainya datang dari variabel lingkungan `DB_*` di `docker-compose.yml`.

Cek keamanan setelah symlink: `http://localhost/fokusbareng/.env`, `/config.php`, `/lib/db.php`, dan `/tests/uji_api.php` harus membalas **403 Forbidden**.

Bila database mati, API membalas `503` dengan kode `unavailable`, dan aplikasi menampilkan galat koneksi.

## Docker (draf, menunggu teknik dari dosen)

Empat container dari `docker-compose.yml`: **web** (Apache + PHP + Vue hasil build, `Dockerfile`), **db** (MySQL 8.4), **phpmyadmin**, dan **tunnel** (Cloudflare Tunnel ke `https://fokusbareng.my.id`, hanya jalan dengan `--profile tunnel`, token di `.env`: `CLOUDFLARE_TUNNEL_TOKEN`). Data MySQL disimpan di volume `db-data` (storage), jadi tidak hilang saat container dihapus.

Port web (`8080`) dan phpMyAdmin (`8081`) hanya terbuka di laptop ini (`127.0.0.1`), bukan di Wi-Fi. Pengunjung expo masuk lewat tunnel. Untuk uji dari ponsel lewat Wi-Fi, ubah `127.0.0.1:8080:80` menjadi `8080:80` di `docker-compose.yml` untuk sementara. Panduan hari H, cadangan data, dan rencana cadangan: `../docs/runbook-expo.md`.

Sebelum pertama kali: isi `DB_PASSWORD` dan `DB_ROOT_PASSWORD` di `.env` root (contoh di `.env.example`, buat sandi dengan `openssl rand -hex 16`). Tanpa itu `docker compose` berhenti dengan pesan galat. Sandi hanya terpasang saat volume `db-data` pertama dibuat; setelah sandi diganti, jalankan `docker compose down -v` (menghapus data).

```bash
docker compose up -d --build                         # http://localhost:8080, phpMyAdmin http://localhost:8081
docker compose --profile tunnel up -d web db tunnel  # web, db, dan tunnel ke internet (expo)
docker compose stop db                               # login, room, riwayat gagal (API 503)
docker compose stop web                              # situs tidak bisa dibuka
docker compose --profile tunnel down                 # berhenti, data tetap ada
docker compose --profile tunnel down -v              # hapus semua termasuk data (volume)
```

Skema `database/fokusbareng.sql` diimpor otomatis hanya saat volume masih kosong. Setelah skema berubah, jalankan `docker compose --profile tunnel down -v` lalu `up` lagi (menghapus data).

## Uji

```bash
php backend/tests/uji_api.php /tmp/kasus-wasit.json   # alur API, 20 uji, data uji dihapus lagi
node backend/tests/uji-wasit.mjs /tmp/kasus-wasit.json # wasit PHP = referee.js
npm test                                               # termasuk tests/phpRules.test.js; tests/phpApi.test.js menjalankan dua uji di atas bila PHP dan MySQL tersedia (data uji dihapus lagi), kalau tidak dilewati
```

Di MAMP pakai PHP bawaan MAMP, misalnya `/Applications/MAMP/bin/php/php8.2.0/bin/php`, dan isi `DB_PORT` bila port MySQL bukan 3306. Hasil 13 Des 2026 (PHP 8.3, MySQL 8.0): 20 uji lolos, wasit sama di 2400 titik waktu.
