# Hasil gladi Docker FokusBareng

Pengujian menggunakan proyek Compose sementara, MySQL 8.4, Apache dan PHP 8.3. Port dipilih Docker di 127.0.0.1. Database, jaringan dan volume uji terpisah dari proyek stan. Tunnel, jaringan seluler dan akun Google nyata berada di luar cakupan skrip.

## Putaran ketiga dan keempat · 15 Desember 2026 WIB

**Kedua gladi lokal lulus.** Log Terminal yang dikirim Gusti mencatat dua kali `Gladi selesai.` dan pembersihan kedua proyek sementara. Waktu berikut adalah waktu mulai dan durasi Vitest, di luar tahap build, uji HTTP, beban dan pemulihan.

| Mulai WIB | Proyek sementara | Tes lulus | Durasi Vitest | Permintaan fase duel |
|---|---|---:|---:|---:|
| 11:31:52 | `fbtest-c69ae96e57daa6c4` | 156/156 | 37,13 detik | 2.059 |
| 11:36:57 | `fbtest-c7a168c0eb884240` | 156/156 | 36,14 detik | 2.047 |

Kedua putaran menjalankan 15 berkas tes, termasuk tiga tes integrasi PHP dengan MySQL. Setelah Vitest, uji HTTP mencakup [26 aksi](otorisasi-backend.md) dengan tiga akun sintetis. Seluruh 20 aksi yang mewajibkan login menolak permintaan tanpa sesi. Pengujian ini terpisah dari hitungan 156 tes. Kedua build memakai image aplikasi berbeda. Gunakan putaran pukul 11:36:57 sebagai hasil terbaru.

| Pemain | Permintaan per putaran ketiga / keempat | p95 ketiga | p95 keempat | Maksimum ketiga | Maksimum keempat |
|---:|---:|---:|---:|---:|---:|
| 2 | 219 / 207 | 18 ms | 18 ms | 19 ms | 20 ms |
| 10 | 230 / 230 | 25 ms | 23 ms | 33 ms | 28 ms |
| 20 | 460 / 460 | 27 ms | 185 ms | 34 ms | 224 ms |
| 50 | 1.150 / 1.150 | 44 ms | 697 ms | 54 ms | 824 ms |

**Waktu respons berubah saat beban naik.** Pada putaran keempat dengan 50 pemain, 95% permintaan selesai dalam 697 ms atau kurang. Maksimum 824 ms masih di bawah batas permintaan 5 detik, tetapi mendekati jeda pembacaan room 1 detik. Skenario 10–50 pemain hanya berjalan 12 putaran per room. Log tidak memisahkan waktu per aksi atau mencatat penggunaan sumber daya. Penyebab perbedaan dan kapasitas berkelanjutan lewat tunnel belum dapat disimpulkan. Untuk mengukurnya, ulangi pada build yang sama sambil mencatat CPU dan memori web serta DB selama fase 20–50 pemain.

**Pemulihan lulus di kedua putaran.** Saat MySQL berhenti, health tetap 200 dan ready menjadi 503. Setelah database menyala lagi, ready kembali 200. Web juga berhasil dimulai ulang. Sesudah pemulihan SQL dan pembuatan ulang container, enam jumlah data tetap cocok, yaitu 85 akun, 42 room, 84 Notes, 1 respons Check-In, 84 keanggotaan dan 42 room selesai. Pemeriksaan hanya membandingkan jumlah baris.

**Status stan.** Pada awal log, web dan DB utama berstatus healthy dan proses tunnel berstatus Up. Perintah awal `docker compose --profile tunnel up -d web db tunnel` tidak menyertakan `--build`. Build berikutnya hanya untuk proyek sementara. Versi yang aktif di domain publik dan akses melalui jaringan seluler masih perlu dikonfirmasi sesuai [runbook](runbook-expo.md#5-gladi-docker-dan-cadangan).

## Putaran kedua, 15 Desember 2026 WIB

**Lulus di Docker lokal.** Rangkaian tes mulai pukul 00.06.47 WIB. Seluruh 154 tes dalam 15 berkas lulus dalam 37,17 detik. Ini mencakup pengujian API PHP dengan MySQL 8.4, perbandingan wasit PHP dan JavaScript, serta login Google dengan token uji. Ambang waktu permintaan HTTP tetap 5 detik.

| Pemain | Room | Permintaan terukur | p95 | Maksimum |
|---:|---:|---:|---:|---:|
| 2 | 1 | 183 | 20 ms | 21 ms |
| 10 | 5 | 230 | 25 ms | 32 ms |
| 20 | 10 | 460 | 30 ms | 34 ms |
| 50 | 25 | 1.150 | 41 ms | 52 ms |

Skrip membuat dua sesi login terpisah per room. Duel pertama selesai setelah satu pemain menjawab Check-In dan lawannya melewatkan batas waktu. Kedua pemain menerima hasil sama, Notes baru terbuka untuk pihak yang kalah dan poin demo tetap nol. Untuk kelompok 10, 20 dan 50 pemain, setiap room dipantau selama 12 putaran dengan jadwal satu detik lalu host keluar dan hasil lawan diperiksa. Waktu p95 dihitung per kelompok, selama fase duel.

| Skenario | Bukti dari pengujian |
|---|---|
| Kedua layanan berjalan | Health dan ready masing-masing 200 |
| Database berhenti | Health 200, ready 503 |
| Database aktif kembali | Ready 200 |
| Web berhenti dan menyala kembali | Permintaan ke health gagal saat web berhenti, ready 200 sesudah web aktif |
| Impor cadangan SQL ke database kosong | Jumlah akun, room, Notes, respons, peserta dan room selesai cocok |
| Container dihapus dan dibuat ulang | Health dan ready 200, enam jumlah data tetap sama |

Pembandingan menghitung 82 akun, 41 room, 82 Notes, 1 respons Check-In, 82 baris peserta dan 41 room selesai. Pengujian tidak memeriksa kesamaan isi setiap kolom. Proyek sementara dibersihkan setelah pengujian. Cadangan yang dipakai berasal dari data uji.

Hasil ini berlaku untuk uji singkat di laptop. Kapasitas melalui tunnel atau Wi-Fi stan belum diukur. Tes perubahan lebar memeriksa pilihan mode Lobi dan draft Notes. Perbandingan visual dan uji perangkat tetap diperlukan.

## Putaran pertama, 14–15 Desember 2026 WIB

Mulai pukul 23.59.51 WIB. Kedua endpoint merespons HTTP 200 ketika web dan database siap. Seluruh 151 tes dalam 15 berkas lulus, termasuk tiga tes dengan MySQL. Tes Google menggunakan token yang ditandatangani dengan kunci uji.

| Pemain | Permintaan terukur | p95 | Maksimum | Hasil |
|---:|---:|---:|---:|---|
| 2 | 227 | 23 ms | 653 ms | Hasil duel sama, Notes pemenang terbaca oleh pihak yang kalah, poin demo tetap nol |
| 10 | 230 | 2.240 ms | 3.252 ms | Selesai |
| 20 | 460 | 33 ms | 3.280 ms | Selesai |
| 50 | — | — | — | Terhenti karena batas waktu 5 detik sebelum ringkasan tersedia |

Pengujian pertama tidak mencatat nama aksi yang gagal. Belum dapat dipastikan apakah kegagalan terjadi ketika menyiapkan akun atau ketika duel berlangsung. Angka p95 mengukur waktu yang mencakup 95% permintaan selama fase duel. Persiapan akun dan lobi tidak masuk perhitungan. Perbedaan antara hasil 10 dan 20 pemain perlu diperiksa kembali. Satu putaran singkat belum menetapkan kapasitas stan.

Skrip membersihkan proyek uji setelah kegagalan. Pemeriksaan pemulihan cadangan, simulasi matinya database dan web, serta ketahanan volume belum dijalankan pada putaran ini.

## Perubahan setelah putaran pertama

- PHP membaca jadwal, respons dan kehadiran sekali untuk kedua pemain serta tampilan room dalam satu permintaan. Data tetap dibaca sesudah penguncian room. Aturan hasil dan poin tetap sama.
- Apache menyiapkan lebih banyak proses saat mulai dan membatasi waktu tunggu koneksi yang menganggur.
- Skrip mencatat fase, aksi yang gagal dan durasi permintaan. Pemeriksaan pemulihan tetap dilanjutkan bila uji beban gagal. Kegagalan itu tetap menghasilkan kode keluar gagal.
- Simulasi terpisah memakai salinan PHP dengan adaptor SQLite. Sebanyak 26 pemeriksaan API lulus, putusan PHP dan JavaScript cocok pada 2.400 titik waktu, dan batas 10 serta 20 detik diuji hingga selisih 1 ms. Pengujian dua koneksi dijalankan kembali dengan MySQL dalam putaran kedua.

## Bukti yang perlu dicatat di stan

Gunakan [runbook bagian 5](runbook-expo.md#5-gladi-docker-dan-cadangan). Catat waktu lokal, perangkat, jaringan, hasil di kedua layar dan status tiap layanan. Jalankan pengujian layanan setelah semua peserta selesai bermain.

| Pemeriksaan | Kriteria lulus |
|---|---|
| Koneksi perangkat | Buka domain lewat data seluler dan mainkan satu duel dengan perangkat lain |
| Putus sementara | Uji jeda 8 dan 11 detik, catat waktu sejak detak terakhir, periksa putusan akhir di kedua layar |
| Pergantian akun | Setelah keluar dari akun A, akun B tidak membuka sesi atau rangkuman Mandiri milik A |
| Tampilan | Bandingkan dengan Figma pada 390 dan 1440 piksel, periksa juga 360, 430, 768 dan 1024 piksel |
| Tunnel | Ketika tunnel dihentikan, kedua endpoint lokal tetap siap. Saat dinyalakan lagi, domain kembali dapat dibuka |
