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
- **Jam:** semua waktu memakai jam server PHP (`waktu_server`), disimpan UTC di kolom `DATETIME(3)`.

## Menjalankan di MAMP

1. Buka MAMP, **Start Servers**.
2. Salin `backend/.env.example` menjadi `backend/.env`, lalu isi `DB_PASS` (MAMP: `root`).
3. Buka phpMyAdmin (`http://localhost:8888/phpMyAdmin`), tab **Import**, pilih `database/fokusbareng.sql`. Database `fokusbareng` dibuat ulang dari kosong.
4. Hubungkan folder `backend/` ke htdocs MAMP (sekali saja, Document Root tidak perlu diubah):
   `ln -s ~/Projects/fokusbareng-migrasi/backend /Applications/MAMP/htdocs/fokusbareng`
   Cek: `http://localhost/fokusbareng/api/index.php` harus membalas JSON `Gunakan metode POST`.
5. Di `.env` (root proyek): `VITE_DATA_SOURCE=php` dan `VITE_PHP_URL=http://localhost/fokusbareng` (atau hapus baris `VITE_PHP_URL`, itu nilai bawaannya). Lalu `npm run dev`. Vite meneruskan `/api` ke MAMP.

Port MAMP di laptop ini: Apache 80, MySQL 3306. Bila MAMP diubah ke 8888/8889, sesuaikan `VITE_PHP_URL` dan `DB_PORT`.

Port atau sandi MySQL berbeda: ubah `backend/.env`. Di Docker, nilainya datang dari variabel lingkungan `DB_*` di `docker-compose.yml`.

Cek keamanan setelah symlink: `http://localhost/fokusbareng/.env`, `/config.php`, `/lib/db.php`, dan `/tests/uji_api.php` harus membalas **403 Forbidden**.

Bila database mati, API membalas `503` dengan kode `unavailable`, dan aplikasi menampilkan galat koneksi.

## Docker (draf, menunggu teknik dari dosen)

Tiga container dari `docker-compose.yml`: **web** (Apache + PHP + Vue hasil build, `Dockerfile`), **db** (MySQL 8.4), **phpmyadmin**. Data MySQL disimpan di volume `db-data` (storage), jadi tidak hilang saat container dihapus.

```bash
docker compose up -d --build   # http://localhost:8080, phpMyAdmin http://localhost:8081
docker compose stop db         # login, room, riwayat gagal (API 503)
docker compose stop web        # situs tidak bisa dibuka
docker compose down -v         # hapus semua termasuk data (volume)
```

Skema `database/fokusbareng.sql` diimpor otomatis hanya saat volume masih kosong. Setelah skema berubah, jalankan `docker compose down -v` lalu `up` lagi.

## Uji

```bash
php backend/tests/uji_api.php /tmp/kasus-wasit.json   # alur API, 17 uji, data uji dihapus lagi
node backend/tests/uji-wasit.mjs /tmp/kasus-wasit.json # wasit PHP = referee.js
npm test                                               # termasuk tests/phpRules.test.js
```

Di MAMP pakai PHP bawaan MAMP, misalnya `/Applications/MAMP/bin/php/php8.2.0/bin/php`, dan isi `DB_PORT` bila port MySQL bukan 3306. Hasil 4 Des 2026 (PHP 8.3, MariaDB 10.11): 17 uji lolos, wasit sama di 2400 titik waktu.
