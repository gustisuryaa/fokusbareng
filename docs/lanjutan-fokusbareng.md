# Catatan lanjutan FokusBareng · 15 Desember 2026

Gusti ingin melanjutkan dari **pemeriksaan otorisasi backend PHP** untuk persiapan stan mata kuliah Sistem Jaringan Komputer. Percakapan dijeda setelah meninjau pertanyaan tentang kepemilikan data. Belum ada perubahan kode khusus dari pembahasan keamanan terakhir.

## Posisi kerja

- Folder proyek di Mac adalah `~/Projects/fokusbareng-migrasi`. Repositori tujuan [gustisuryaa/fokusbareng](https://github.com/gustisuryaa/fokusbareng), branch `main` melacak `fokusbareng/main`. Saat catatan dibuat, HEAD lokal `fdc6391`. Revisi stabilitas berikutnya masih lokal, belum di-commit atau di-push. Cek `git status -sb` dan diff terbaru sebelum melanjutkan. Pertahankan pekerjaan pengguna dan pisahkan berkas yang tidak terkait.
- Stack stan menggunakan Vue 3, Vite, PHP 8.3, MySQL 8.4, Apache dan Docker Compose dengan tunnel Cloudflare opsional. Supabase dan mock tersedia sebagai alternatif. Jangan menyentuh isi .env atau menyalin kredensial.
- Keputusan Gusti tetap berlaku. Pertahankan aturan hasil dan poin ketika server terganggu. Gunakan alat yang ada tanpa dependensi baru. Jangan mengubah data stan untuk pengujian. Gunakan bahasa Indonesia yang mudah dijelaskan kembali kepada dosen.

## Yang sudah selesai

- Konsistensi wasit, batas waktu, pemulihan Arena, Lobi dan Hasil, pemisahan sesi Mandiri per akun, pencegahan jawaban ganda, status penyimpanan Notes, pengurangan query dan polling, penanganan gangguan server, serta validasi sumber data saat build.
- Docker memiliki /api/health untuk web dan /api/ready untuk kesiapan database, rotasi log, skrip cadangan dan gladi terpisah. Workflow GitHub Actions sudah ditulis lokal. Belum ada bukti eksekusi workflow di GitHub.
- Putaran pertama mengalami timeout sebelum hasil 50 pemain. Setelah optimasi PHP dan Apache, **154 dari 154 tes lulus** pada gladi kedua dengan MySQL 8.4. Wasit PHP dan JavaScript dibandingkan di 2.400 titik waktu. Pada 50 pemain, 1.150 permintaan terukur selesai dengan p95 41 ms dan maksimum 52 ms. Saat DB mati, health 200 dan ready 503. Setelah layanan pulih, ready 200. Enam jumlah data cocok setelah pemulihan SQL dan pembuatan ulang container.
- Detail ada di [hasil gladi](hasil-gladi-docker.md), [runbook bagian 5](runbook-expo.md#5-gladi-docker-dan-cadangan) dan [aturan](keputusan-aturan.md). Perintah `npm test` biasa melewati tiga tes integrasi. Gunakan `sh scripts/gladi.sh` untuk rangkaian lengkap yang membuat dan membersihkan proyek Docker sementara. Sesi sebelumnya tidak punya akses langsung ke socket Docker Desktop. Gusti menjalankan gladi dari Terminal dan hasilnya diverifikasi dari log.
- Masih perlu uji dua perangkat lewat Cloudflare dan jaringan seluler, pemeriksaan visual terhadap Figma terutama 390 dan 1440 piksel, serta verifikasi login Google nyata bila dipakai. Hasil uji beban singkat berlaku di localhost.

## Titik lanjut yang disarankan

Pertanyaan terakhir membahas perbedaan antara sudah login dan berhak membaca atau mengubah suatu data. Identitas pengguna diambil dari sesi PHP. Beberapa kontrol sudah diuji di fungsi backend, antara lain pembatasan host, peserta room, Notes, Check-In dan kepemilikan sesi Mandiri. Skrip HTTP menguji alur dua akun. Belum ada verifikasi otorisasi HTTP menyeluruh untuk seluruh 26 aksi.

Jika Gusti meminta lanjut, mulai dengan mendokumentasikan hak akses yang diharapkan per aksi di `backend/api/index.php`, `backend/lib/auth.php`, `room.php`, `wasit.php` dan `solo.php`. Cocokkan dengan `backend/tests/uji_api.php` dan `scripts/duel.mjs`. Prioritaskan batas akses data antar akun, kebijakan visibilitas nama dan metadata room, logout dan pergantian akun, cookie, CSRF, validasi data dan pembatasan permintaan. Gunakan akun sintetis di lingkungan uji terisolasi untuk regresi defensif. Pisahkan temuan yang terbukti dari hal yang belum diuji.


## Pembaruan otorisasi · 15 Desember 2026, setelah catatan awal

Lihat [matriks dan hasil audit](otorisasi-backend.md). Pembatasan peserta, nama, poin, sesi, pergantian akun, permintaan JSON dan penghitung login sudah diterapkan secara lokal. Pengujian 26 aksi sudah masuk ke `scripts/gladi.sh`. Simulasi PHP-CGI terisolasi lulus.

Gusti mengirim [dua hasil gladi Docker dengan MySQL 8.4](hasil-gladi-docker.md) pukul 11:31:52 dan 11:36:57 WIB. Keduanya lulus 156/156 tes, otorisasi 26 aksi, pemulihan dan ketahanan volume. Pada 50 pemain p95 berubah dari 44 menjadi 697 ms. Ukur ulang dengan build yang sama dan pantau sumber daya. Web utama dinyalakan tanpa `--build` di awal log. Pastikan versi terbaru terpasang saat tidak ada duel aktif sebelum uji dua perangkat via seluler dan tunnel. Pertahankan aturan hasil dan poin.
