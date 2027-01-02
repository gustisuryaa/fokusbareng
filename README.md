<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/fokusbareng-horizontal-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="src/assets/brand/fokusbareng-horizontal-light.png">
    <img src="src/assets/brand/fokusbareng-horizontal-light.png" alt="FokusBareng" width="440">
  </picture>
</h1>

<p align="center">Adu fokus 1v1 dengan teman atau belajar mandiri dengan timer pilihanmu.</p>

<p align="center">
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3-42b883?style=flat-square">
  <img alt="PHP 8.3" src="https://img.shields.io/badge/PHP-8.3-777bb4?style=flat-square">
  <img alt="MySQL 8.4" src="https://img.shields.io/badge/MySQL-8.4-00758f?style=flat-square">
  <img alt="Docker Compose" src="https://img.shields.io/badge/Docker-Compose-1479d9?style=flat-square">
</p>

<p align="center">
  <a href="https://fokusbareng.my.id"><strong>Buka aplikasi</strong></a> ·
  <a href="https://fokusbareng.my.id/demo">Coba demo</a> ·
  <a href="#menjalankan">Instalasi</a> ·
  <a href="docs/README.md">Dokumentasi</a>
</p>

[![Beranda FokusBareng dengan pratinjau Arena dan Check-In di ponsel](docs/screenshots/landing.png)](https://fokusbareng.my.id)

## Latar belakang

Belajar mandiri sering terkendala distraksi digital dan sulitnya menjaga konsistensi fokus. FokusBareng dikembangkan untuk membantu mahasiswa membangun kebiasaan belajar melalui sesi fokus mandiri dan duel 1v1 bersama teman, dengan Check-In acak dan sistem poin sebagai motivasi.

## Cara bermain

1. **Buat room** dan bagikan tautan undangan beserta PIN enam digit kepada teman.
2. **Tulis tantangan di Notes.** Setelah kedua pemain siap, timer berjalan serentak. Jawab setiap Check-In acak sebelum waktunya habis.
3. **Lihat hasil duel.** Pemain yang melewatkan Check-In, terputus terlalu lama, atau keluar lebih dulu kalah dan menjalankan tantangan pemenang. Jika keduanya bertahan, hasilnya seri.

Untuk belajar sendiri, buka **Belajar Mandiri** dan pilih Pomodoro, Fokus panjang, atau Satu blok.

## Tampilan aplikasi

| Dasbor | Arena |
|---|---|
| [![Dasbor dengan progres gelar dan rekor duel](docs/screenshots/dasbor.png)](docs/screenshots/dasbor.png) | [![Arena dengan timer dan status dua pemain](docs/screenshots/arena.png)](docs/screenshots/arena.png) |

## Lencana dan leaderboard

Gelar mengikuti total poin dari duel normal dan sesi Mandiri. Demo tidak menambah poin. Berikut [ambang poin setiap gelar](src/config/gameRules.js).

| Lencana | Gelar | Poin minimum |
|:---:|---|---:|
| <img src="src/assets/tiers/teralihkan.png" width="44" alt=""> | Teralihkan | 0 |
| <img src="src/assets/tiers/terjaga.png" width="44" alt=""> | Terjaga | 90 |
| <img src="src/assets/tiers/teguh.png" width="44" alt=""> | Teguh | 240 |
| <img src="src/assets/tiers/tajam.png" width="44" alt=""> | Tajam | 480 |
| <img src="src/assets/tiers/jawara.png" width="44" alt=""> | Jawara | 900 |

Setelah masuk, buka [Peringkat](https://fokusbareng.my.id/peringkat) untuk melihat podium, daftar 50 besar, dan posisimu. Pilih **Minggu ini** atau **Sepanjang waktu**. Jika poin sama, pemain dengan waktu fokus lebih lama berada di atas.

<p align="center">
  <a href="docs/screenshots/peringkat.png"><img src="docs/screenshots/peringkat.png" width="620" alt="Podium tiga besar dan posisi pemain di peringkat sepanjang waktu"></a><br>
  <em>Semua tangkapan layar menggunakan data contoh.</em>
</p>

## Panduan penilaian

**Tamu Expo** bisa membuka [Coba demo](https://fokusbareng.my.id/demo) dari beranda, Dasbor, atau [QR untuk dicetak](public/demo-expo.png). Pilih Buat room, Gabung atau Mandiri. Gunakan nama panggilan dan pilih 1, 3 atau 5 menit. Bagikan kode delapan karakter atau tautan untuk duel. Data tamu kedaluwarsa otomatis di server web dan tidak masuk ke MySQL. Cek dengan `sh scripts/gladi.sh --demo` di lingkungan uji.

Untuk mencoba duel akun pribadi dalam tiga menit, gunakan dua akun di dua browser. Setelah masuk, pembuat room membuka [dasbor mode demo](https://fokusbareng.my.id/dasbor?mode=demo), memilih **Buat room**, lalu membagikan tautan dan PIN enam digit kepada lawan. Kedua pemain mengisi Notes, menyatakan siap dan menjawab Check-In hingga waktu habis. Jika keduanya bertahan, hasilnya seri. Mode demo tidak menambah poin.

| Aspek | Bahan yang bisa diperiksa |
|---|---|
| Aplikasi web | [Alur pengguna](docs/arsitektur/alur-aplikasi.md), [antarmuka Vue](src/views/), [API PHP](backend/README.md) dan [ERD MySQL](docs/erd/README.md) |
| Jaringan dan deployment | [Arsitektur](docs/arsitektur/README.md), [Docker Compose](docker-compose.yml) dan [panduan demonstrasi SJK](docs/operasional/sjk.md) |
| Keamanan | [Rilis produksi 3 Januari](docs/audit/rilis-2027-01-03.md), [audit aplikasi](docs/audit/keamanan-2027-01-02.md), [hak akses API](docs/pengujian/otorisasi-backend.md) dan [izin MySQL](database/README.md#hak-tulis-akun-web) |
| Manajemen proyek | [Dokumen resmi](docs/resmi/README.md), [skenario penerimaan](docs/pengujian/uji-alpha-uat.md) dan [hasil pengujian expo](docs/audit/pengumpulan-2027-01-02.md) |

[Panduan pengujian](scripts/README.md) · [Simulasi 50 dan 100 pemain](docs/audit/pengumpulan-2027-01-02.md)

## Stack

- Front-end: Vue 3, Vite, Vue Router, CSS biasa.
- Back-end: PHP 8 (PDO) dengan satu pintu API `backend/api/index.php`, login memakai session PHP.
- Database: MySQL 8.4 dengan [11 tabel aplikasi](database/fokusbareng.sql).
- Expo dan SJK memakai Docker Compose dengan web, MySQL, phpMyAdmin lokal dan volume `db-data`. [Panduan demonstrasi dan laptop cadangan](docs/operasional/runbook-expo.md#uji-sjk-dan-laptop-windows).

Alur data: Vue → `fetch` ke PHP → MySQL. Klien tidak menulis tabel langsung; wasit battle (menang, kalah, seri, poin) dihitung di PHP.

Versi Supabase (PostgreSQL, Auth, Realtime) masih ada sebagai alternatif di `src/services/supabase/` dan `supabase/`.

[Arsitektur](docs/arsitektur/README.md) · [Alur pengguna](docs/arsitektur/alur-aplikasi.md) · [ERD MySQL](docs/erd/README.md) · [Migrasi volume lama](database/README.md)

> Untuk expo gunakan `database/fokusbareng.sql`. SQL di `docs/erd/akademik/` hanya untuk latihan terpisah.

## Menjalankan

**Server publik Expo** sudah memiliki konfigurasi privat tersendiri. Ikuti [prosedur rilis publik](docs/operasional/runbook-expo.md#rilis-publik) sebelum membangun ulang atau mengganti container. Pertahankan override publik. Panduan instalasi di bawah ditujukan untuk laptop lokal.

### Presentasi SJK · dari clone sampai login phpMyAdmin

#### 1. Siapkan laptop

| Sistem operasi | Persiapan |
|---|---|
| Windows | Pasang Git for Windows dan Docker Desktop. Gunakan Linux containers. Buka **Git Bash** dari menu Start. |
| Mac | Pastikan Git dan Docker Desktop terpasang. Buka **Terminal** lewat Spotlight. |

Nyalakan Docker Desktop dan tunggu sampai siap. Sambungkan internet untuk build pertama dan pastikan port 8080 serta 8081 kosong. Jalur Docker ini tidak memerlukan instalasi Node.js, PHP, atau MySQL di laptop.

#### 2. Clone dan jalankan FokusBareng

Di Git Bash atau Terminal, buka folder tempat kamu ingin menyimpan proyek. Salin blok ini sekali untuk instalasi baru.

```sh
git clone https://github.com/gustisuryaa/fokusbareng.git
cd fokusbareng
sh scripts/sjk.sh
```

Skrip memakai OpenSSL untuk membuat dua sandi acak di `.env` lokal. Docker menyiapkan web, MySQL, volume, tabel, dan phpMyAdmin. Kamu tidak perlu menyalin atau mengedit `.env` secara manual.

Tunggu sampai muncul `{"status":"ready"}`. Buka [FokusBareng](http://127.0.0.1:8080) dan daftar dengan email latihan. Biarkan terminal tetap di folder `fokusbareng`.

#### 3. Lihat username dan password phpMyAdmin

**Username selalu `fokusbareng`.** Kamu juga bisa melihatnya pada baris `MYSQL_USER` di [docker-compose.yml](docker-compose.yml). Password tiap laptop berbeda.

> Jalankan perintah berikut secara privat sebelum berbagi layar. Jangan kirim isi `.env` ke grup atau unggah ke GitHub.

**Windows (Git Bash) dan Mac (Terminal)** — Gunakan terminal yang sama dengan langkah 2.

```sh
grep '^DB_PASSWORD=' .env
```

**Windows (PowerShell)** — Jika sudah beralih ke PowerShell, buka folder `fokusbareng` lalu jalankan perintah ini.

```powershell
Select-String -Path .env -Pattern '^DB_PASSWORD='
```

Salin hanya bagian setelah `DB_PASSWORD=` sampai akhir baris. Jangan sertakan awalan `DB_PASSWORD=`. Biarkan `DB_ROOT_PASSWORD` untuk akun administrator MySQL.

#### 4. Masuk ke phpMyAdmin

1. Buka [phpMyAdmin lokal](http://127.0.0.1:8081).
2. Isi **Username** dengan `fokusbareng` dan **Password** dengan sandi dari langkah 3.
3. Klik **Log in** atau **Masuk**. Pilih database `fokusbareng` di panel kiri.
4. Pastikan tabel `pengguna` dan `room` terlihat. Akun email yang kamu daftarkan di web hanya untuk masuk ke aplikasi.

**Untuk menjalankan lagi**, nyalakan Docker Desktop, buka Git Bash atau Terminal di folder proyek, lalu jalankan `sh scripts/sjk.sh`. Skrip mempertahankan `.env` yang sudah ada. Jika file hilang tetapi volume lama masih ada, pulihkan `.env` asli. Membuat sandi baru di file tidak mengubah sandi MySQL pada volume lama.

Setiap laptop punya database sendiri. Untuk duel bersama, kedua pemain harus memakai server yang sama. Panduan Docker SJK selesai di sini. Bagian Node.js dan Docker manual di bawah merupakan pilihan lain.

[Checklist anggota dan audit SJK](docs/operasional/sjk.md) · [Uji gangguan dan monitoring](docs/operasional/runbook-expo.md#uji-sjk-dan-laptop-windows)

### Pengembangan lokal dengan Node.js

Bagian ini opsional untuk mengedit antarmuka dengan Vite. Untuk mencoba aplikasi, cukup ikuti panduan Docker di atas dan buka http://127.0.0.1:8080.

Gunakan Node.js 24. Setelah `sh scripts/sjk.sh` menampilkan `{"status":"ready"}`, biarkan Docker berjalan. Dari folder proyek yang sama, jalankan di Git Bash atau Terminal Mac.

```bash
npm ci
VITE_PHP_URL=http://127.0.0.1:8080 npm run dev
```

Buka alamat yang dicetak Vite. Variabel `VITE_PHP_URL` mengarahkan permintaan API ke Docker selama proses ini berjalan. Jangan menimpa `.env` buatan skrip dengan `.env.example` karena sandi database lokal akan hilang. Contoh konfigurasi mengarah ke MAMP dan dapat menyebabkan galat 502 jika backend tersebut belum berjalan.

Untuk konfigurasi lain, pilih sumber data lewat `VITE_DATA_SOURCE` di `.env`.

- `php` untuk expo dan SJK. Docker selalu memilih PHP + MySQL. Untuk pengembangan dengan MAMP, ikuti [panduan backend](backend/README.md).
- `mock` untuk uji antarmuka dengan data tiruan di peramban. Gunakan sandi fiktif karena mock menyimpan sandi apa adanya di localStorage.
- `supabase` untuk [versi alternatif](supabase/README.md). Akun dan riwayat terpisah. Uji login dan duel sebelum mengandalkannya sebagai cadangan.

### Docker manual

**Database lama** perlu diperiksa mengikuti [enam tahap migrasi bersyarat](database/README.md#volume-lama), termasuk login Google, status room, Mandiri lama dan aktivasi email. Cadangkan dan uji pemulihan dahulu. Database baru sudah memakai skema lengkap.

Menjalankan dengan Docker (web di `http://localhost:8080`, phpMyAdmin di `http://localhost:8081`). Isi `DB_PASSWORD` dan `DB_ROOT_PASSWORD` di `.env` dulu (lihat `.env.example`):

```bash
docker compose up -d --build --wait web db phpmyadmin
```

Jika RESEND_API_KEY terisi, gunakan `sh scripts/sjk.sh` agar layanan email juga aktif.

#### Startup otomatis di Mac dengan Resend

Untuk Mac pengembangan lokal yang sudah memiliki `RESEND_API_KEY`, aktifkan [konfigurasi Mac](docker/compose.mac.yml) sekali per clone dengan `ln -s docker/compose.mac.yml docker-compose.override.yml` dari folder proyek. Jika sudah ada berkas override, periksa isinya dahulu. Git mengabaikan tautan lokal ini.

Setelah itu, pilih salah satu perintah berikut.

```sh
docker compose up -d --wait                    # web, MySQL, email dan phpMyAdmin
docker compose --profile tunnel up -d --wait   # termasuk tunnel publik
```

Memilih `up -d --wait web` juga menyalakan ketiga layanan pendamping. Di Docker Desktop, gunakan tombol Start pada grup proyek jika semua container sudah dibuat. Tombol Start satu container hanya menjalankan container itu. phpMyAdmin tetap di [127.0.0.1:8081](http://127.0.0.1:8081).

Untuk kembali ke konfigurasi standar tanpa Resend, hentikan pengirim dengan `docker compose stop email`. Jika override adalah tautan yang dibuat di atas, lepaskan dengan `test "$(readlink docker-compose.override.yml)" = docker/compose.mac.yml && unlink docker-compose.override.yml` sebelum mengosongkan kunci. Jika target berbeda, berhenti dan pertahankan konfigurasi yang ada. Setelah tautan lokal dilepas, jalankan kembali `sh scripts/sjk.sh`.

Untuk expo (tunnel ke `https://fokusbareng.my.id`, cadangan data, rencana cadangan): lihat `docs/operasional/runbook-expo.md`.

Login Google (opsional, mati selama `GOOGLE_CLIENT_ID` kosong): `backend/README.md` bagian Login Google dan `docs/operasional/runbook-expo.md` bagian 9.

```bash
VITE_DATA_SOURCE=php npm run build   # pilih sumber secara eksplisit
npm test        # tes tanpa database
sh scripts/gladi.sh  # integrasi MySQL 8.4 di Docker terpisah, lihat docs/operasional/runbook-expo.md bagian 5
```

Hasil pengujian lokal dan batas cakupannya ada di [hasil gladi Docker](docs/pengujian/hasil-gladi-docker.md). GitHub Actions menjalankan build dan gladi pada push dan pull request melalui workflow Stabilitas FokusBareng.

## Tim E-Duel

Proyek kelompok **E-Duel** untuk mata kuliah Pengembangan Aplikasi Berbasis Web (SIF302), expo Manajemen Pengembangan Teknologi Informasi (MPTI) dan Sistem Jaringan Komputer (SJK), Informatika FTI UII, semester gasal 2026/2027.

| Nama | Peran |
|---|---|
| Gusti Surya Aditama | Manajer Proyek, UI/UX, Front-End |
| Naufal Allaam Najib | Back-End |
| Dzaikra Naqa | Front-End, QA |

Informatika, Fakultas Teknologi Industri, Universitas Islam Indonesia.
