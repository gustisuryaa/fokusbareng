# Back-end PHP + MySQL FokusBareng

FokusBareng memakai PHP 8.3 dengan PDO dan MySQL 8.4 di Docker untuk Expo dan SJK. MAMP juga bisa digunakan untuk pengembangan lokal. Pilih `VITE_DATA_SOURCE=php` saat menjalankan Vue di luar Docker.

## Struktur

| Berkas | Isi |
|---|---|
| `../database/fokusbareng.sql` | Skema MySQL 8.4 (11 tabel termasuk `aktivasi_email`, view `status_room`, trigger maks dua peserta, data tier) |
| `config.php` | Membaca koneksi database dan `GOOGLE_CLIENT_ID` dari `.env` (salinan `.env.example`); variabel lingkungan dengan nama sama menimpanya |
| `.htaccess` | Menutup `.env`, `config.php`, `lib/`, dan `tests/` dari peramban; hanya `api/` yang terbuka |
| `aturan.json` | Angka aturan main, salinan `src/config/gameRules.js` (dijaga `tests/phpRules.test.js`) |
| `api/index.php` | Satu pintu API: `POST /api/index.php?aksi=<nama>` dengan body JSON |
| `lib/auth.php` | Daftar, masuk, masuk Google, keluar (session PHP + `password_hash`) |
| `lib/reset.php` | Permintaan pemulihan, pembatasan laju dan penggantian sandi |
| `lib/kirim-reset.php` | Pengiriman email aktivasi dan pemulihan di luar proses web |
| `lib/google.php` | Memeriksa ID token Google: tanda tangan RS256 dengan kunci publik Google, `iss`, `aud`, `exp`, email terverifikasi |
| `lib/wasit.php` | Wasit server: port `evaluateBattle` dari `src/domain/referee.js`, penulis hasil dan poin |
| `lib/room.php` | Aksi Lobi, Arena, riwayat, poin dan peringkat |
| `lib/demo.php` | Sesi tamu sementara di luar MySQL |
| `lib/solo.php` | Belajar Mandiri |
| `tests/` | Uji alur API, uji kesetaraan wasit PHP dengan `referee.js`, dan uji masuk Google |

Lihat [matriks 31 aksi dan bukti pengujian PHP](../docs/pengujian/otorisasi-backend.md) untuk hak akses setiap peran. Ada 9 aksi publik dan 22 aksi yang memerlukan login. Endpoint status `/api/health` dan `/api/ready` dihitung terpisah.

- **Login:** session PHP (cookie `PHPSESSID`), bukan Supabase Auth. Untuk uji dua pemain di satu laptop, pakai dua peramban berbeda atau satu jendela biasa dan satu jendela private.
- **Real-time.** Klien membaca ulang room setiap 1 detik. Server mengunci room dan menilai keadaan sebelum memperbarui detak. Setelah hasil tersimpan, detak berikutnya diabaikan. Jika pemain menekan Keluar saat putusan sudah bisa dibuat, server menyimpan putusan itu bersama poin kedua pemain.
- **Batas waktu.** Toleransi putus dihitung paling awal sejak Arena dimulai. Jeda tepat 10.000 ms masih aman dan jawaban tepat 20.000 ms setelah Check-In dibuka masih sah. Putusan kalah baru berlaku setelah batas terlewati. Poin dihitung sampai batas tersebut meski server baru membaca room jauh setelahnya. Jika batas toleransi bertepatan dengan akhir timer dan tidak ada pelanggaran lain, hasilnya seri karena waktu habis.
- **Riwayat.** Untuk transaksi `daftar`, `riwayat_saya` dan `profil_saya`, server memakai `READ COMMITTED` agar pembacaan setelah mendapat kunci room melihat jawaban yang baru tersimpan. Transaksi `buat_room` dan `buka_room` juga memakai `READ COMMITTED` agar trigger jumlah peserta tidak saling mengunci rentang indeks lintas room. Proses bergabung tetap mengunci baris room dengan `FOR UPDATE`. Transaksi lain memakai isolasi bawaan.
- **Keamanan:** klien tidak menulis tabel langsung. Server memeriksa sesi sebelum mengakses data privat. Aksi yang mengubah room mengunci barisnya dengan `FOR UPDATE` di dalam transaksi.
- **Batas login.** Setelah 5 kali salah sandi per akun dalam 5 menit, percobaan berikutnya menghasilkan `429 auth/too-many-requests` (dicatat di berkas sementara container). Cookie session `Secure` bila diakses lewat HTTPS, dan API menolak permintaan yang bukan `Content-Type: application/json`.
- **Jam:** semua waktu memakai jam server PHP (`waktu_server`), disimpan UTC di kolom `DATETIME(3)`.

## Menjalankan di MAMP

1. Buka MAMP, **Start Servers**.
2. Salin `backend/.env.example` menjadi `backend/.env`, lalu isi `DB_PASS` (MAMP: `root`).
3. Untuk database baru, buka phpMyAdmin (`http://localhost:8888/phpMyAdmin`), tab **Import**, pilih `database/fokusbareng.sql`. Database berisi data mengikuti prosedur migrasi di bawah.
4. Hubungkan folder `backend/` ke htdocs MAMP (sekali saja, Document Root tidak perlu diubah):
   `ln -s ~/Projects/fokusbareng-migrasi/backend /Applications/MAMP/htdocs/fokusbareng`
   Cek: `http://localhost/fokusbareng/api/index.php` harus membalas JSON `Gunakan metode POST`.
5. Di `.env` (root proyek): `VITE_DATA_SOURCE=php` dan `VITE_PHP_URL=http://localhost/fokusbareng` (atau hapus baris `VITE_PHP_URL`, itu nilai bawaannya). Lalu `npm run dev`. Vite meneruskan `/api` ke MAMP.

Port MAMP di laptop ini: Apache 80, MySQL 3306. Bila MAMP diubah ke 8888/8889, sesuaikan `VITE_PHP_URL` dan `DB_PORT`.

Port atau sandi MySQL berbeda: ubah `backend/.env`. Di Docker, nilainya datang dari variabel lingkungan `DB_*` di `docker-compose.yml`.

Cek keamanan setelah symlink: `http://localhost/fokusbareng/.env`, `/config.php`, `/lib/db.php`, dan `/tests/uji_api.php` harus membalas **403 Forbidden**.

Bila database mati, API membalas `503` dengan kode `database-unavailable`, dan aplikasi menampilkan galat koneksi.

## Docker untuk SJK dan expo

Empat container dari `docker-compose.yml`: **web** (Apache + PHP + Vue hasil build, `Dockerfile`), **db** (MySQL 8.4), **phpmyadmin**, dan **tunnel** (Cloudflare Tunnel ke `https://fokusbareng.my.id`, hanya jalan dengan `--profile tunnel`, token di `.env`: `CLOUDFLARE_TUNNEL_TOKEN`). Data MySQL disimpan di volume `db-data` (storage), jadi tidak hilang saat container dihapus.

Port web (`8080`) dan phpMyAdmin (`8081`) hanya terbuka di laptop ini (`127.0.0.1`), bukan di Wi-Fi. Pengunjung expo masuk lewat tunnel. Untuk uji dari ponsel lewat Wi-Fi, ubah `127.0.0.1:8080:80` menjadi `8080:80` di `docker-compose.yml` untuk sementara. Panduan hari H, cadangan data, dan rencana cadangan: `../docs/operasional/runbook-expo.md`.

Sebelum pertama kali: isi `DB_PASSWORD` dan `DB_ROOT_PASSWORD` di `.env` root (contoh di `.env.example`, buat sandi dengan `openssl rand -hex 16`). Tanpa itu `docker compose` berhenti dengan pesan galat. Sandi hanya terpasang saat volume `db-data` pertama dibuat; untuk perubahan berikutnya, sesuaikan sandi akun MySQL dan konfigurasi aplikasi tanpa menghapus volume.

```bash
docker compose up -d --build --wait web db phpmyadmin  # instalasi lokal baru
docker compose --profile tunnel ps -a                 # periksa layanan yang berjalan
```

### Volume aktif dan perubahan skema

Docker mengimpor `database/fokusbareng.sql` hanya saat volume kosong. Perubahan tampilan tidak memerlukan migrasi. Untuk uji stop/start, ikuti [panduan SJK](../docs/operasional/runbook-expo.md#uji-sjk-dan-laptop-windows).

1. Selesaikan duel dan hentikan penulisan. Catat versi Git dan periksa skema terpasang. Bila perlu migrasi, pilih SQL yang sesuai selisih versi.
2. Buat cadangan privat sesuai [runbook bagian 5](../docs/operasional/runbook-expo.md#5-gladi-docker-dan-cadangan). Uji impor ke database kosong terpisah, bandingkan jumlah akun, room, hasil dan sesi Mandiri. Uji migrasi di salinan itu dahulu.
3. Setelah tim menyetujui perubahan, terapkan migrasi sekali pada database tujuan. Periksa `/api/ready`, login, profil dan riwayat sebelum membuka akses kembali. Jika gagal, hentikan perubahan dan gunakan salinan yang sudah terverifikasi.

### Reset khusus database uji sekali pakai

`database/reset.sql` menghapus database. Opsi `down -v` [menghapus volume Compose](https://docs.docker.com/reference/cli/docker/compose/down/). Jangan gunakan keduanya pada data stan. Untuk latihan, `sh scripts/gladi.sh` membuat dan membersihkan proyek uji sendiri.

## Login Google (opsional, usulan 13 Des 2026)

Tambahan di samping email dan kata sandi, bukan pengganti. Rencana, keputusan, dan daftar tugasnya ada di `../docs/arsip/rencana-google-login.md`. Mati selama `GOOGLE_CLIENT_ID` kosong: tombol tidak muncul dan aksi `masuk_google` membalas `503 auth/google-unavailable`.

- **Nyalakan:** isi `GOOGLE_CLIENT_ID` (Client ID jenis Web application, bukan rahasia) di `.env` root untuk Docker, atau di `backend/.env` untuk MAMP. Front end membaca `VITE_GOOGLE_CLIENT_ID` (Docker mengisinya dari `GOOGLE_CLIENT_ID` saat build, jadi pakai `docker compose up -d --build`).
- **Akun:** dikunci oleh `sub` dari Google, bukan email. Email yang sudah punya kata sandi tidak ditautkan ke Google (`400 auth/account-exists-with-different-credential`). Akun buatan Google tidak punya sandi (`kata_sandi` NULL); login dengan sandi mengembalikan `auth/invalid-credential` dan pendaftaran duplikat mengembalikan `auth/email-already-in-use` untuk kedua jenis akun.
- **Kunci Google:** server mengambil sertifikat dari `https://www.googleapis.com/oauth2/v1/certs` dan menyimpannya satu jam di berkas sementara. Container web perlu akses internet keluar; bila Google tidak terjangkau dan cache kosong, balasannya `503 auth/google-unavailable`.
- **Skema:** kolom `google_sub` dan `kata_sandi` boleh NULL. Volume baru sudah mendapatkannya dari `fokusbareng.sql`. Volume yang sudah berisi data dimigrasi sekali, **sebelum** image web yang baru dipasang (jalankan setelah cadangan, lihat `../docs/operasional/runbook-expo.md` bagian 5):

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng' < database/migrasi-google-login.sql
```

Menjalankannya dua kali menghasilkan galat `Duplicate check constraint name` dan tidak mengubah data. Di MAMP, impor `database/migrasi-google-login.sql` lewat phpMyAdmin (tab **Import**) pada database `fokusbareng`.

## Uji

Utamakan `sh scripts/gladi.sh`. Untuk menjalankan skrip PHP langsung, ekspor DB_HOST, DB_PORT, DB_NAME, DB_USER dan DB_PASS khusus database uji yang sudah memiliki skema dan belum memiliki akun. Skrip menolak berjalan bila variabel belum lengkap atau tabel pengguna sudah berisi data. Uji API membuka dua koneksi PDO dan menyimpan jawaban pada batas Check-In tepat sebelum pembaca mengunci room. Uji ini memeriksa `ambil_room` dan `riwayat_saya`. Uji kesetaraan membandingkan putusan PHP dan JavaScript beserta waktu selesai yang menentukan poin.

```bash
FB_TEST_DB=1 php backend/tests/uji_api.php /tmp/kasus-wasit.json   # alur API, data uji dihapus lagi
node backend/tests/uji-wasit.mjs /tmp/kasus-wasit.json # wasit PHP = referee.js
FB_TEST_DB=1 php backend/tests/uji_google.php                       # masuk Google, 10 uji tanpa internet (token ditandatangani kunci uji), perlu kolom google_sub
npm test  # tanpa database
sh scripts/gladi.sh  # termasuk tiga tes PHP di database Docker sementara
```

Di MAMP pakai PHP bawaan MAMP, misalnya `/Applications/MAMP/bin/php/php8.2.0/bin/php`, dan isi `DB_PORT` bila port MySQL bukan 3306. Hasil 13 Des 2026 (PHP 8.3, MySQL 8.0): 20 uji lolos, wasit sama di 2400 titik waktu, 10 uji masuk Google lolos.

## Pemantauan Docker

`GET /api/health` memeriksa Apache dan PHP tanpa sesi. `GET /api/ready` memeriksa koneksi dan akses tabel, termasuk kolom google_sub. Jika pemeriksaan database gagal, ready mengembalikan HTTP 503. Kedua rute dipasang lewat konfigurasi Apache Docker.

`profil_saya` menghitung poin duel normal, menang, seri, kalah, waktu fokus, sesi mandiri dan duel terakhir untuk pemilik sesi. Layar room mengambil nama pemain melalui `nama_pengguna`. Lobi kosong dibaca tiap 2,5 detik. Lobi berdua dan duel aktif dibaca setiap detik selama server merespons tepat waktu. Gunakan `FB_TEST_DB=1` hanya dengan DB_HOST, DB_PORT, DB_NAME, DB_USER dan DB_PASS yang diarahkan ke database uji kosong. Koneksi gagal akan menggagalkan rangkaian tes.

## Pemulihan kata sandi

Pendaftaran dan reset memerlukan sedikitnya 15 karakter dan maksimal 72 byte. Akun lama dengan sandi 6–14 karakter masih dapat masuk. Login menampilkan anjuran memperbarui sandi. Batas percobaan berlaku untuk satu container web. Pindahkan pencatatan ke penyimpanan bersama sebelum menambah replika.

Jika heartbeat berhenti lebih dari 40 detik, web menolak permintaan pemulihan sementara. Bila antrean terlambat atau percobaan habis, respons berisi `delayed: true` untuk semua alamat. Permintaan tetap diproses untuk menghindari satu alamat memblokir pengguna lain. Setelah lima kegagalan worker mencatat jumlah permintaan yang kehabisan percobaan tanpa identitas. Status bermasalah bertahan sampai permintaan diganti atau berumur satu jam.

Untuk volume lama, cadangkan data lalu jalankan migrasi sekali sebelum mengganti web. Lewati migrasi jika kolom `versi_sesi`, `reset_hash` dan `reset_diminta` sudah ada. Jangan mengimpor ulang skema penuh ke volume lama.

```sh
sh scripts/backup.sh
docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrasi-reset-sandi.sql
```

Aktifkan domain pengirim `fokusbareng.my.id` di [Resend](https://resend.com/domains), nonaktifkan pelacakan klik untuk tautan pemulihan, lalu simpan kunci khusus pengiriman domain tersebut sebagai `RESEND_API_KEY` di `.env` root. Jangan gunakan awalan VITE atau memasukkan kunci ke Git. Jalankan kedua layanan bersama setiap kali memperbarui versi atau kunci.

```sh
# Selesaikan migrasi keandalan di bawah terlebih dahulu.
docker compose --profile email up -d --build --wait web email
docker compose --profile email ps web email
```

Tanpa kunci, permintaan pemulihan memberi tahu pengguna bahwa pengiriman belum tersedia. Dengan kunci, web hanya mengantrekan permintaan. Layanan email mengirim dari `noreply@fokusbareng.my.id` ke alamat yang tersimpan di akun. Tautan selalu membuka situs HTTPS publik. Periksa log layanan email dan status pengiriman Resend bila email tidak diterima. Uji dengan alamat milik sendiri sebelum dipakai umum. Pastikan tautan kedua kali ditolak dan sesi lama berakhir. Akun Google tetap dipulihkan melalui Google.

## Keandalan sesi dan email

Volume baru langsung memakai skema lengkap. Pada volume lama, sesudah migrasi Google dan reset sandi, buat backup privat dengan `sh scripts/backup.sh`. Pulihkan dan uji di MySQL 8.4 terpisah. Bandingkan seluruh nilai lama, termasuk riwayat, poin, akun, sesi dan tier. Sebelum mengganti image, periksa apakah kolom berikut sudah tersedia.

```sh
docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' <<'SQL'
SHOW COLUMNS FROM pengguna LIKE 'reset%';
SHOW CREATE TABLE sesi_mandiri_berjalan;
SQL
```

Jika reset_coba, reset_berikut dan rencana belum ada, jalankan migrasi berikut sekali pada jendela pemeliharaan. Bila hanya sebagian sudah ada, periksa hasil tiap ALTER dan jalankan hanya pernyataan yang masih diperlukan. Jangan mengimpor ulang skema penuh.

```sh
docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrasi-keandalan.sql
# Sesudah rencana tersedia, hanya jika tanpa_jadwal belum ada dan PK masih uid
docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrasi-mandiri-lama.sql
docker compose --profile email --profile tunnel up -d --build --wait web db email tunnel
curl -fsS http://127.0.0.1:8080/api/ready
```

Periksa profil, riwayat dan pemulihan akun uji sebelum membuka akses. Jangan menjalankan backend lama setelah satu akun memiliki dua baris sesi. Jika perlu mundur, hentikan penulisan dan periksa data yang baru masuk sebelum memulihkan versi dan backup yang cocok di volume terpisah. Jangan rotasi kunci Resend ketika antrean aktif karena percobaan ulang memakai kunci yang sama untuk menghasilkan tautan stabil.

Untuk volume lama, ikuti [migrasi Mandiri](../database/README.md) sebelum menjalankan web baru. Sesi tanpa jadwal tidak menghalangi timer baru dan tetap bisa disimpan dari perangkat asal. Satu akun hanya boleh memiliki satu timer berjadwal.

Jadwal sesi baru disimpan di server. Sesi pra-migrasi dengan `rencana` NULL hanya bisa disimpan dari perangkat asal yang masih menyimpan jadwal. Jika jadwal ada di server dan waktu sesi atau batas Check-In sudah lewat, pilih **Buka hasil sesi**. Untuk melanjutkan sesi aktif di perangkat lain, mulai sesi lalu pilih **Lanjutkan di sini**. Server mempertahankan waktu mulai, jawaban dan jeda yang sudah dicatat, lalu mengganti ID sesi dalam satu transaksi. Perangkat lama berhenti saat sinkronisasi berikutnya berhasil. Tindakan yang belum sampai ke server tetap tunduk pada batas waktu. Penggantian memerlukan persetujuan untuk ID sesi tersebut. Room kedaluwarsa tetap ditolak saat bergabung dan catatan historis dipertahankan.

### Check-In Mandiri

Dialog menerima jawaban selama 20 detik. Untuk mengimbangi latensi, server menerima jawaban dari 1 detik sebelum jadwal sampai 1,5 detik setelah batas dialog, termasuk kedua ujungnya. Nilai `solo.serverGraceMs` di `aturan.json` mengikuti `SOLO_RULES.serverGraceMs`. Toleransi khusus penerimaan jawaban ini tidak menambah menit fokus atau durasi dialog dan tidak berlaku di Arena.

Saat pengguna kembali ke tab, klien mencatat akhir ketidakhadiran meskipun konfirmasi belum tiba. Setelah tindakan selesai, klien menghitung waktu di luar tab sesuai jadwal yang dikonfirmasi. Waktu menunggu di tab yang terlihat tidak dihitung sebagai waktu pergi.

Setiap periode keluar tab dihitung terpisah, termasuk selama sinkronisasi awal. Tombol Kembali membuka konfirmasi selama sesi aktif. Pengguna bisa membatalkan dialog, tetapi harus menunggu sinkronisasi selesai sebelum mengakhiri sesi.

### Status lobi di phpMyAdmin

Buka `status_room` untuk melihat status saat ini. Lobi yang melewati batas waktu tampil sebagai `kedaluwarsa`. API mengembalikan `null` saat peserta mencoba memuat ulang lobi itu. Tabel `room` tetap menyimpan status historis dan relasinya.

Untuk volume lama yang belum memiliki view ini, ikuti prosedur cadangan dan pemulihan di atas. Jalankan satu kali setelah memilih database FokusBareng.

```sh
docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrasi-status-room.sql
```

### Tujuan setelah pemulihan

Respons sukses `minta_reset` dan `reset_sandi` memuat `serverNow` dalam milidetik. Browser menyimpan tujuan room yang valid selama maksimal 15 menit sejak permintaan awal. Meminta ulang dari halaman tautan tidak berlaku tidak memperpanjang batas itu. Saat masuk, server tetap memeriksa masa berlaku room. Di perangkat lain, buka ulang undangan asli.

## Aktivasi akun baru

Dengan kunci Resend, Compose mengaktifkan `VERIFY_EMAIL=1` pada web dan pengirim. Jalankan kedua layanan dengan versi yang sama. Periksa [migrasi volume lama](../database/README.md#volume-lama) sebelum memperbarui container. Lingkungan lokal tanpa pengirim tetap mendukung pendaftaran latihan langsung. Pemeriksaan rilis publik mensyaratkan aktivasi di kedua layanan.

Pada mode aktivasi, respons sesi menyertakan header `X-Verify-Email: 1`. Permintaan `daftar` pertama hanya membutuhkan email dan verifikasi Turnstile jika dikonfigurasi. Respons `pending` belum memberikan sesi pengguna. Pengirim lokal dalam gladi menyimpan tautan uji di container sementara. Pengirim publik mengirim tautan ke domain FokusBareng. Pemilik email membuka tautan lalu memilih nama dan kata sandi. Server mengambil alamat dari antrean, memeriksa umur tautan, dan membuat akun dalam transaksi yang sama dengan konsumsi token. Permintaan berulang dalam 15 menit memakai tautan pertama. Entri kedaluwarsa dibersihkan saat permintaan pendaftaran berikutnya. Akun yang sudah ada tetap memakai metode masuk semula.

Aksi `masuk_google` memerlukan `mode: register` untuk membuat akun. Mode masuk dengan identitas baru menghasilkan `auth/google-new`. Mode daftar dengan identitas lama menghasilkan `auth/google-existing`. Keduanya menunggu pilihan pengguna sebelum permintaan berikutnya. Kredensial Google tidak disalin ke penyimpanan browser.

Uji terpisah dengan `sh scripts/gladi.sh --activation` atau jalankan keseluruhan gladi. Keduanya memerlukan Chrome dan Playwright Core. Pada browser yang berbeda, buka ulang undangan setelah aktivasi.
