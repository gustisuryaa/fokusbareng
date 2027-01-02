# FokusBareng · Presentasi SJK 21 Desember 2026

## Latihan gangguan terisolasi

Jalankan `sh scripts/e2e-lokal.sh --sjk` dari akar repo. [Panduan E09 dan E10](../pengujian/e2e.md) merinci bukti HTTP dan pemeriksaan riwayat. Saat db mati, Apache masih menjawab health tetapi ready gagal karena MySQL tidak tersedia. Saat web mati, browser tidak menerima respons HTTP meskipun MySQL masih melayani query. Gunakan latihan otomatis sebelum demonstrasi manual.

Gladi terisolasi 26 Desember 2026 pukul 20.39 WIB lulus untuk E09 dan E10. Skrip memulai ulang setiap layanan dan memastikan riwayat kedua akun tetap sama. Hasil ini tidak menguji pemulihan otomatis tanpa perintah start.

## Sebelum masuk kelas

Pesan Pak Andri meminta tiap anggota membawa salinan kode yang sama dan duduk bersama kelompoknya. Cocokkan juga dengan instruksi kelas sebelumnya. Daftar berikut adalah rekomendasi teknis tim.

1. Setelah perubahan dibagikan, setiap anggota mengikuti [petunjuk clone](../../README.md#menjalankan). Pakai Git Bash di Windows atau Terminal di Mac. Siapkan Git, OpenSSL, curl dan Docker Desktop dengan Compose yang mendukung `--wait`. Build pertama perlu internet. Jangan menunggu Wi-Fi kelas.
2. Di clone lama, periksa `git status -sb`. Jika bersih, jalankan `git pull --ff-only` pada main lalu `sh scripts/sjk.sh`. Bila ada pekerjaan lokal, simpan dan gunakan clone baru terpisah. Jangan menimpa `.env` atau memakai nama proyek Compose yang sama untuk dua salinan.
3. Bandingkan `git rev-parse HEAD` setiap anggota dengan ketua. Pastikan `git status --short` kosong. SHA sama saja belum menjamin file kerja sama. Catat nama anggota, SHA, OS, hasil ready dan login.
4. Pastikan `docker compose ps -a` menunjukkan tiga layanan sehat. Buka [web](http://127.0.0.1:8080), daftar akun latihan, keluar, lalu masuk lagi. Buka [phpMyAdmin](http://127.0.0.1:8081) secara privat dengan pengguna `fokusbareng` dan nilai lokal `DB_PASSWORD`. Tampilkan struktur tabel saja.
5. Setelah build berhasil, latih `docker compose stop web db phpmyadmin` lalu `docker compose start --wait db web phpmyadmin`. Gunakan start saat offline jika container masih ada. Jika sebelumnya memakai down, gunakan `docker compose up -d --no-build --pull never --wait web db phpmyadmin` dengan image lokal.
6. Tentukan satu laptop demo terpisah dari host publik. Matikan tunnel cadangan. Siapkan charger dan lakukan [uji manual](runbook-expo.md#uji-sjk-dan-laptop-windows) tanpa duel aktif.

## Jawaban singkat saat diuji

- **Kenapa web tetap merespons saat DB mati?** Apache menyajikan Vue dan PHP. Halaman statis masih bisa muncul. Health menguji PHP tanpa DB. Ready memeriksa koneksi dan akses kolom pada 10 tabel dengan LIMIT 0 serta tabel ke-11, `aktivasi_email`, saat `VERIFY_EMAIL` aktif. Tunjukkan profil yang gagal, lalu muat ulang setelah DB pulih.
- **Bagaimana paket mencapai DB?** Browser mengakses 127.0.0.1 port 8080 yang dipetakan ke web port 80. PHP memakai DNS internal Compose untuk mencapai db port 3306. Port 3307 untuk akses dari host. phpMyAdmin memakai port host 8081 dan terhubung langsung ke db. Ketiga port host hanya terikat ke loopback.
- **Kenapa laptop teman tidak bisa bergabung lewat localhost?** Loopback menunjuk komputer masing-masing. Untuk demonstrasi dua akun lokal, gunakan dua profil browser pada laptop yang sama. Untuk dua perangkat, gunakan satu situs publik yang sudah disiapkan. Jangan menghentikan host publik saat uji gangguan.
- **Apa yang bertahan?** Volume bernama db-data menyimpan MySQL di /var/lib/mysql. Skema SQL diimpor ketika volume kosong. Bandingkan jumlah akun sebelum dan sesudah down/up. Sesi PHP dapat hilang saat container web dibuat ulang. Login lagi untuk membuktikan akun tetap ada. Jangan hapus volume.
- **Apa yang memulihkan layanan?** Operator menjalankan start setelah stop manual. Kebijakan unless-stopped tidak otomatis memperbaiki status unhealthy. Monitor hanya mendeteksi. Email memberi tahu operator. Verifikasi akhir memakai profil dan login.
- **Kenapa tidak menyalin secret GitHub?** [Secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) dan [Variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables) tersedia untuk workflow. Clone mengambil file Git. Workflow stabilitas memakai sandi uji sementara. Laptop lokal membuat sandinya sendiri.

## Bila gagal

- Jika port 8080, 8081 atau 3307 terpakai, cek `docker ps`. Gunakan laptop cadangan bila ada host aktif. Jangan menghentikan proyek orang lain.
- Jika `.env` sudah ada tetapi belum lengkap, skrip tidak mengubahnya. Untuk volume lama, pulihkan sandi semula. Mengedit file tidak mengubah akun MySQL. Hindari variabel DB yang sudah diekspor di shell karena dapat menimpa nilai file.
- Gunakan `docker compose config --quiet` untuk validasi. Jangan proyeksikan output config lengkap, inspect lengkap, cookie, data akun atau isi `.env`. Token tunnel hanya di host resmi. Google login opsional. URL ping hanya untuk operator.
- Jika cloud gagal, lanjutkan dengan terminal lokal. Jangan menunggu email untuk memulihkan layanan.

## Catatan gladi Mac, 20 Desember 2026

Basis kode df0cac6 sama dengan main di GitHub saat diperiksa. Pengujian memakai proyek Docker terpisah. Salinan file Git tanpa .env berhasil build, membuat sandi lokal dan mencapai ready. Pengulangan mempertahankan isi .env. Saat .env disisihkan dan volume masih ada, skrip berhenti.

| Kondisi | Health | Ready |
|---|---|---|
| Awal | 200 | 200 |
| DB berhenti | 200 | 503 |
| DB pulih | 200 | 200 |
| Web berhenti | 000 | 000 |
| Web pulih | 200 | 200 |

000 berarti curl tidak memperoleh respons HTTP. Halaman masuk phpMyAdmin tetap tersedia saat web mati. Simulasi `sh scripts/test-monitor.sh` menguji respons cloud, jeda, kegagalan dan pemulihan tanpa ping nyata. Windows, email, akun Healthchecks, laptop anggota dan demo lintas perangkat belum diverifikasi.

Gladi terpisah lewat `sh scripts/gladi.sh` meluluskan 158 dari 158 tes. Uji otorisasi mencakup 26 aksi, 20 memerlukan login. Cookie latihan yang sama berhasil membaca profil setelah DB dan web dipulihkan lewat start. Jumlah baris enam tabel cocok setelah restore serta down/up. Pada salinan bersih, start dan up dengan `--no-build --pull never` juga berhasil menggunakan image lokal.

| Pemain simulasi | Permintaan saat duel | p95 |
|---|---|---|
| 2 | 187 | 18 ms |
| 10 | 230 | 28 ms |
| 20 | 460 | 36 ms |
| 50 | 1.150 | 47 ms |

Dua pemain menyelesaikan demo Check-In. Kelompok lain menjalani 12 putaran polling lalu keluar. Angka lokal ini tidak mengukur kapasitas publik atau kestabilan Wi-Fi kelas.
