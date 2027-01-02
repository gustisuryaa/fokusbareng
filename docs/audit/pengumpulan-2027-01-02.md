# Pemeriksaan pengumpulan 4 Januari 2027

Pengujian lokal pada 2 Januari 2027 memakai kode aplikasi dari `5a74159` di macOS, Node.js 24, PHP 8.3 dan MySQL 8.4. Perubahan pengumpulan menyentuh dokumentasi, pengecualian berkas dan alat uji. Setiap gladi menggunakan proyek Docker sementara dengan port lokal dan volume tersendiri.

## Verifikasi skema produksi pada 2 Januari 2027

Pemeriksaan baca-saja pada MySQL 8.4.13 di Docker mencatat 11 tabel dasar, 69 kolom, 10 FK, view `status_room` dan trigger `trg_peserta_maks_dua`. Nama, tipe dan aturan NULL untuk 69 kolom cocok dengan [kamus data](../erd/kamus-data.md). Keempat FK gabungan menggunakan pasangan kolom yang sama dengan DDL. Kunci unik `(uid, tanpa_jadwal)` membedakan sesi Mandiri berjadwal dan sesi lama. Pemeriksaan ini hanya membaca metadata.

## Hasil gladi lokal

| Pemeriksaan | Hasil pengamatan |
|---|---|
| Instalasi dan build | `npm ci --offline` dari cache berhasil. Build Vite dengan sumber PHP berhasil. `npm audit --package-lock-only` melaporkan 0 kerentanan pada saat diperiksa. |
| Tes otomatis | 253 tes tanpa database lulus. Dengan database uji, seluruh 256 tes dari 24 berkas lulus, termasuk API, kesetaraan wasit PHP dan JS, serta simulasi Google. |
| PHP dan SQL | 20 berkas PHP lolos pemeriksaan sintaks. Latihan P19–P22 lulus dengan 8 kueri. |
| Hak akses | Pengujian mencakup 31 aksi API, 22 memerlukan login, dengan 6 akun uji. |
| Penyimpanan | Kolom lama di 10 tabel cocok setelah migrasi. [Skema terkini](../erd/README.md) mencakup tabel ke-11, `aktivasi_email`. Jumlah baris yang diperiksa cocok sesudah pemulihan cadangan dan setelah layanan dibuat ulang. |
| E01–E05 dan E07 | Undangan, Notes, seri, Check-In terlewat, muat ulang, navigasi keluar Lobi dan pemulihan Mandiri lintas akun lulus di Chrome 159. |
| E06 | Duel normal berlangsung 900 detik dengan dua Check-In per pemain. Setelah seri dan dua kali muat ulang, masing-masing akun tetap memiliki 15 poin dan satu entri riwayat. |
| E08 | Simulasi Chrome di macOS lulus 18/18 kombinasi ukuran, skala dan angka timer. Windows fisik belum diuji. |
| E09–E10 | Setelah MySQL dan web dihentikan lalu dinyalakan kembali, sesi dan riwayat kedua pemain terverifikasi. |
| Demo tamu | Pembuatan room, coba ulang saat offline, pemulihan, hasil duel, Mandiri dan pembersihan sesi kedaluwarsa lulus. Data MySQL uji tetap sama. |
| Jaringan | Chrome headless 159 menutup sesi sekitar detik ke-30. Uji ulang di Chromium Headless Shell 151 selesai seri dalam 180 detik. Semua jawaban cocok dan selisih timer maksimum 0 detik pada 169 sampel. |
| Aktivasi dan Turnstile | Aktivasi serta token sekali pakai lulus. Setelah Chrome headless berhenti, pengujian ulang Turnstile simulasi di Chromium lulus untuk daftar, masuk dan lupa sandi pada lebar 375 dan 1280 piksel. |
| Rekaman | Skrip kini menunggu halaman Mandiri setelah klip di bawah satu menit. Rekaman uji selesai dan ffprobe dapat membaca ketiga berkas MOV. |

## Beban lokal

- Demo tamu menyelesaikan 25 duel seri dengan 50 pemain dan 100 jawaban. Dari 3.575 permintaan, persentil ke-95 tercatat 23 ms.
- Simulasi Expo 100 pemain mencatat 29.696 permintaan dengan persentil ke-95 sebesar 173 ms. Pengujian pembuatan room menghasilkan 250 kode unik. Saat 49 tamu mencoba bergabung serentak, satu orang mendapat kursi.
- Dalam putaran terpisah, dua profil browser bermain bersama 98 pemain simulasi. Duel browser seri dengan jawaban yang cocok. Pada skenario putus 14 detik, kedua layar sepakat tentang hasil putus koneksi. Beberapa pengujian berbagi mesin dan berjalan bersamaan sehingga angka latensi dapat berubah.

## Batas pengujian

Hasil simulasi lokal tidak mengukur kapasitas tunnel publik atau koneksi di lokasi Expo. Login Google dan pengiriman email nyata, pengujian dua perangkat fisik serta UAT mahasiswa belum diverifikasi dalam putaran ini. Lihat [status alpha dan UAT](../pengujian/uji-alpha-uat.md) dan [cara menjalankan ulang](../../scripts/README.md).
