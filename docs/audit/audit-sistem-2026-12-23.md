# Audit keamanan dan stabilitas FokusBareng · 23 Desember 2026

> **Tindak lanjut lokal** · Bagian audit di bawah merekam versi awal. Lihat [hasil pengujian revisi](#hasil-pengujian-revisi) untuk perubahan setelah audit.

**Layak untuk demo terpantau dengan akun latihan. Tunda penggunaan umum yang mengandalkan keutuhan riwayat dan poin.** Risiko terbesar ada saat koneksi putus tepat setelah jawaban Check-In diterima server. Untuk akun publik, perkuat juga kebijakan sandi dan privasi informasi akun.

Versi lokal `main` di `d7d8e77`. Peninjauan mencakup Vue, API PHP, MySQL, Docker, monitor, pemulihan akun dan jalur publik. Enam commit sejak `df0cac6` ditinjau terhadap aturan proyek dan [audit sebelumnya](audit-sistem-2026-12-22.md). Pemeriksaan layanan utama hanya baca. Pengujian yang mengubah data memakai proyek Docker acak terpisah, akun sintetis dan pengirim tiruan.

## Revisi sebelum penggunaan umum

### 1. Pulihkan jawaban Mandiri saat respons hilang

**Terulang pada fungsi domain JS dan PHP.** Untuk satu blok 15 menit, jadwal pertama pada 240.000 ms dan batas pada 260.000 ms, simulasi mengasumsikan server sudah menyimpan jawaban 0-0. Klien yang belum menerima respons memasuki detik ke-261 dengan catatan kosong. [getStopPoint](../../src/domain/solo.js#L176) menghasilkan missed_checkin dengan akhir di detik 240. Dengan jawaban tercatat di klien, hasilnya null. Untuk waktu akhir yang sama, [posisi_mandiri](../../backend/lib/solo.php#L66) menghasilkan terlewat=false jika jawaban sudah ada dan true jika belum. Maka [validasi simpan](../../backend/lib/solo.php#L137) menolak rangkuman klien pada kasus pertama.

[Halaman sesi](../../src/views/SoloSessionView.vue#L125) mencatat jawaban setelah menerima balasan. Saat respons hilang, mengirim ulang [rangkuman yang sama](../../src/views/SoloSummaryView.vue#L109) tidak menyelesaikan konflik. Melewati jeda juga menunggu respons untuk mengubah jadwal. Risiko pada jeda berasal dari tinjauan kode. Gangguan jaringan di browser belum disimulasikan.

**Revisi dan uji penerimaan** — Simpan identitas tindakan yang belum terkonfirmasi sebelum mengirimnya. Saat tersambung lagi atau memuat ulang, ulangi tindakan yang sama untuk sesi yang sama sebelum menetapkan hasil. [API](../../backend/lib/solo.php#L91) sudah mengenali tindakan berulang. Bedakan kegagalan jaringan dari penolakan waktu yang sah. Uji balasan hilang setelah transaksi berhasil, permintaan yang sama sekali tidak sampai, muat ulang dan dua tab. Setelah pulih, jadwal, jawaban, menit dan poin harus konsisten dengan server dan tercatat tepat sekali. Pertahankan validasi server.

### 2. Pisahkan aturan sandi baru dan login lama

[PHP](../../backend/lib/auth.php#L28) dan [Vue](../../src/lib/validation.js#L3) menerima enam karakter. Untuk akun lokal tanpa MFA, tetapkan minimal 15 karakter saat daftar dan ganti sandi sesuai [panduan OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html). [Form login](../../src/views/AuthView.vue#L90) memakai validator yang sama dengan pendaftaran. Menaikkan satu konstanta akan menghalangi pengguna lama. Pertahankan login akun lama, arahkan pembaruan setelah masuk, dan uji batas Unicode serta batas 72 byte yang berlaku saat ini.

[Daftar dan masuk](../../backend/lib/auth.php#L51) membedakan akun Google, email terdaftar, dan kredensial salah. Tentukan apakah informasi metode masuk boleh terlihat sebelum verifikasi. Untuk layanan umum, pakai pesan generik dan tampilkan pilihan Google secara konsisten bila tersedia. Pertahankan larangan menautkan otomatis email yang belum terverifikasi. Uji jalur akun Google, sandi dan alamat baru tanpa mengungkap metode akun melalui respons galat.

### 3. Bedakan pengirim aktif dari pengiriman lancar

**Terulang di PHP dengan query tiruan.** Saat heartbeat baru dan penanda delayed ada, [API](../../backend/lib/reset.php#L10) masih menerima permintaan, sementara [Docker](../../docker-compose.yml#L33) menganggap pengirim bermasalah setelah ambang healthcheck. Heartbeat berumur 60 detik menghasilkan reset-unavailable. [Worker](../../backend/lib/kirim-reset.php#L69) menandai antrean berumur 2–15 menit, termasuk permintaan yang sudah menghabiskan lima percobaan. Setelah 15 menit penanda dapat hilang walaupun pengiriman gagal.

Pertahankan antrean untuk alamat lain. Catat jumlah percobaan yang habis secara agregat, beri alarm tersendiri dan informasikan kemungkinan keterlambatan tanpa mengungkap status akun. Uji satu alamat gagal sampai batas, alamat kedua sukses, worker mati dan pulih. Alarm kegagalan akhir harus tetap bisa dilacak setelah permintaan kedaluwarsa. Jangan mencatat token, alamat atau isi email.

## Operasional dan pemulihan

- Saat diperiksa, health dan ready lokal serta publik masing-masing HTTP 200. Web, MySQL, phpMyAdmin dan pengirim healthy, tunnel berjalan. Port host hanya pada loopback. Tiga berkas PHP yang dicocokkan dengan container web identik, yaitu api/index.php, lib/solo.php dan lib/kirim-reset.php.
- Dalam sampel log 24 jam ada 31 pesan pemulihan pengirim di sekitar 07.08–07.10, 07.33 dan 07.48 WIB. Waktunya berdekatan dengan startup atau shutdown MySQL. Handler menangkap semua Throwable sehingga penyebab pastinya belum diketahui. Tidak ditemukan pesan gagal kirim eksplisit, fatal PHP atau HTTP 5xx di sampel web dan email. Saat dihitung, nol reset aktif menunggu hash dan dua sesi Mandiri berumur lebih dari 24 jam. Jangan hapus sesi berdasarkan umur saja.
- Ada 64 baris ERR tunnel, termasuk timeout dan pembatalan koneksi. Jumlah baris tidak menunjukkan jumlah gangguan pengguna. [Monitor terpisah](../../scripts/monitor-expo.sh#L35) dapat tetap hijau saat ready gagal atau domain putus. Tambahkan pemeriksaan HTTPS dari luar laptop terhadap /api/ready, cocokkan kode dan isi JSON, serta pantau email tersendiri. Uji alarm dengan layanan uji. Untuk operasi harian, sediakan host yang tetap aktif dan cadangan terpisah dari laptop.
- Halaman utama publik mengirim nosniff, DENY dan strict-origin-when-cross-origin. Header CSP dan HSTS tidak terlihat pada sampel. Uji CSP dalam mode laporan bersama login Google, aset dan rute Vue. Verifikasi cakupan HTTPS sebelum mengaktifkan HSTS. Berkas .env lokal berizin 600 dan Git hanya melacak .env.example untuk pola .env* di root.
- Batas percobaan login dan pemulihan disimpan dalam berkas sementara per container. Sebelum menambah replika, gunakan penyimpanan bersama dan uji batas di jaringan kampus tanpa menghambat polling duel. Konfigurasi aturan Cloudflare aktif belum diperiksa.

## Standards

Satu risiko stabilitas pada pencatatan lokal setelah respons dibahas di temuan 1. Lima kelompok perbedaan dengan catatan kerja lokal saat audit berikut berprioritas lebih rendah.

1. [Durasi teknik dan toleransi](../../backend/lib/solo.php#L27) ditulis langsung di PHP. [Tes kesetaraan](../../tests/phpRules.test.js#L31) hanya memeriksa poin dan batas menit Mandiri. Sertakan durasi, jeda dan putaran dalam pemeriksaan. Dokumentasikan toleransi khusus server.
2. [Ukuran huruf 32px](../../src/views/AuthView.vue#L543) berada di luar token.
3. [Auth](../../src/views/AuthView.vue#L447) dan [dasbor](../../src/views/DashboardView.vue#L754) memakai max-width 639px meski standar meminta mobile-first.
4. [Status koneksi](../../src/views/SoloSessionView.vue#L297) perlu ikon pendamping teks.
5. Nama fungsi PHP baru seperti kirim_reset dan posisi_mandiri mengikuti berkas PHP lama. Perjelas pengecualian untuk PHP pada aturan penamaan Inggris sebelum mengganti nama lintas berkas.

## Spec

Empat hasil terhadap [target audit 22 Desember](audit-sistem-2026-12-22.md). Konflik hasil Mandiri pada temuan 1 paling berdampak. Tiga target lain baru terpenuhi sebagian.

- [Jam sesi](../../src/composables/useServerClock.js#L32) mempertahankan ready saat sinkronisasi berikutnya gagal. Tampilkan status gangguan dan coba lagi setelah sinkronisasi awal tanpa menghentikan timer yang masih valid.
- [Perangkat kedua](../../src/views/SoloView.vue#L85) bisa membatalkan atau mengganti sesi. Melanjutkan lintas perangkat masih perlu pemulihan jadwal, jawaban dan jeda dari server.
- [Gladi migrasi](../../scripts/gladi.sh#L99) menguji tiga kolom terakhir dan nama profil. Tambahkan pembandingan poin, gelar, riwayat dan relasi sebelum serta sesudah migrasi, termasuk dari skema sebelum reset sandi.

## Bukti pengujian

Build Vue mode PHP dengan ID Google uji, lint PHP 8.3, simulasi monitor dan 161 tes di 16 berkas lulus. npm audit melaporkan nol advisori pada dependensi yang diperiksa. Gladi menguji 29 aksi API, 21 wajib login, dengan tiga akun uji. Reset simulasi membatalkan sesi lama (401), kemudian login baru berhasil. Skema lama menghasilkan ready 503 dan health 200, kembali ready 200 setelah migrasi. Restore cocok pada enam hitungan tabel atau status yang dibandingkan.

| Pemain simulasi | Permintaan | p95 | Maksimum |
|---:|---:|---:|---:|
| 2 | 207 | 19 ms | 23 ms |
| 10 | 230 | 33 ms | 45 ms |
| 20 | 460 | 44 ms | 70 ms |
| 50 | 1.150 | 46 ms | 54 ms |

[Simulasi](../../scripts/duel.mjs) memakai HTTP lokal. Dua pemain mencapai hasil Check-In demo. Kelompok lain melakukan 12 putaran polling sebelum menyerah. Angka ini tidak menetapkan kapasitas publik. Sebelum rilis, uji dua ponsel fisik di Wi-Fi dan seluler sampai duel penuh selesai, pindah jaringan saat Check-In, login Google asli dan penerimaan email nyata. Audit ini tidak menguji penetrasi, memindai image container, atau memulihkan backup utama.

Saat MySQL uji dihentikan, health tetap 200, ready dan profil menjadi 503. Setelah MySQL hidup kembali, profil kembali 200 dengan cookie yang sama. Hasil serupa setelah stop dan start web. Enam hitungan tetap cocok setelah down dan up dengan volume yang sama. Gladi selesai dengan kode 0 dan sumber daya proyek uji dibersihkan.

## Hasil pengujian revisi

Perubahan ini berlaku pada kode lokal. Situs publik dan database utama tetap memakai versi yang berjalan saat audit. Tidak ada migrasi baru untuk instalasi yang sudah memakai skema d7d8e77.

| Temuan | Perubahan dan bukti |
|---|---|
| P1 · Check-In dan jeda | Tindakan disimpan sebelum pengiriman. Setelah respons hilang, aplikasi mengulang tindakan yang sama dan menunggu kepastian sebelum mengakhiri sesi. Tes membedakan transaksi berhasil dari jawaban yang benar-benar terlambat. |
| P1 · Sandi | Daftar dan reset menerapkan 15 karakter hingga 72 byte. Login lama tetap diuji. Kesalahan login dan pendaftaran duplikat tidak menyebut metode akun. Pendaftaran tetap memberi hasil berbeda untuk alamat baru dan duplikat. |
| P1 · Email | API memberi status keterlambatan umum. Uji meliputi lima kegagalan, alamat kedua, proses yang terhenti dan sesi yang dicabut. Peringatan agregat tersimpan di log. |
| P2 · Pemantauan | Mode publik memeriksa kode HTTP dan JSON. Simulasi mencakup HTML keliru dengan HTTP 200, putus jaringan dan pengirim bermasalah. Satu pemeriksaan domain aktual berhasil dari laptop. [Petunjuk menjalankan monitor](../operasional/runbook-expo.md#pantauan-domain-dan-email). |
| P2 · Perangkat | Dua profil Chrome dengan ukuran 1440 × 900 dan 390 × 844 berhasil melanjutkan sesi. Perangkat sebelumnya mendapat 409 saat sinkronisasi, lalu kembali ke halaman Mandiri. Memuat ulang pada perangkat baru mempertahankan sesi. |
| P2 · Header | Docker mengirim CSP dan HSTS satu hari untuk domain utama lewat HTTPS. HTTP lokal tetap tanpa HSTS. Aset publik dibandingkan dengan sumber setelah izin baca Apache diperbaiki di image. |
| P2 · Migrasi | Gladi memakai skema sebelum reset sandi, menjalankan dua migrasi, lalu membandingkan data kolom lama pada 10 tabel. DB uji memuat riwayat duel dan sesi dengan poin. |

Build mode PHP, mock, Supabase, sintaks PHP 8.3, sintaks shell dan simulasi monitor lulus. Uji integrasi berjalan pada PHP dan MySQL. Pengiriman email memakai pengirim tiruan. Untuk produksi, jalankan monitor publik pada mesin terpisah dan verifikasi notifikasi ke operator. Uji Google asli, kotak masuk, serta dua ponsel fisik pada jaringan berbeda tetap diperlukan.

**Regresi Check-In di Chrome** — Di proyek Docker sementara, waktu mulai dan jadwal akun sintetis diatur agar Check-In muncul pada menit kelima. Setelah perpindahan perangkat, browser mengirim jawaban dan penguji memastikan server membalas 200. Balasan sengaja diputus sebelum mencapai aplikasi. Percobaan ulang diblokir sampai lewat jendela 20 detik. Setelah koneksi dipulihkan dan halaman dimuat ulang, pengguna dapat mengakhiri sesi, API simpan membalas 200 dan rangkuman menampilkan 1 poin. Uji ini memakai Chrome dengan dua profil terpisah dan jadwal dipercepat. Tes regresi otomatis untuk tindakan tertunda ada di [recovery.test.js](../../tests/recovery.test.js).

**Gladi akhir** — 167/167 tes pada 16 berkas dan pemeriksaan otorisasi 29 aksi lulus. Simulasi lokal 2, 10, 20 dan 50 pemain mencatat p95 berurutan 19, 30, 138 dan 45 ms. Pada 20 pemain hasil lebih lambat daripada putaran sebelumnya (26–31 ms). Penyebab variasi belum dipastikan. Tidak ada kegagalan duel pada putaran akhir. Restore cocok pada enam hitungan, sesi login kembali berfungsi setelah MySQL dan web dinyalakan ulang, dan data tetap ada setelah container dibuat ulang. Gladi keluar dengan kode 0 dan membersihkan proyek sementara.
