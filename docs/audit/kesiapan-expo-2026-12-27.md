# Kesiapan expo FokusBareng · 27 Desember 2026

Versi aplikasi `d9121eb` lulus simulasi 50 pemain di fokusbareng.my.id. Tidak ditemukan penghambat pada aplikasi selama pemeriksaan. Sebelum membuka stan, pastikan Mac mendapat daya stabil, tutup layar tetap terbuka, Docker berjalan dan `caffeinate -dims` aktif. Saat audit, Mac memakai baterai, waktu tidur otomatis satu menit dan `caffeinate` tidak berjalan. Ikuti [panduan operator](../operasional/runbook-expo.md) untuk monitoring dan koneksi cadangan.

## Hasil simulasi dan batas pengujian

Pada 15.23–15.27 WIB, satu Mac menjalankan 50 sesi API independen melalui Wi-Fi dengan satu IP publik. Semua akun berhasil mendaftar. Sebanyak 25 duel demo dimulai dalam rentang 846 ms dan berakhir seri setelah 180 detik. Server mencatat 132 jawaban Check-In dan nol poin demo.

Seluruh 13.955 respons API simulasi berstatus HTTP 200. Latensi p95 sebesar 104 ms dan maksimum 847 ms. Cloudflare Analytics hanya menampilkan HTTP 200 pada 15.23.30–15.30 WIB. Agregat zona mencakup lalu lintas di luar skrip. Log Docker sejak awal simulasi hingga pemeriksaan sekitar 15.31 WIB tidak menunjukkan 4xx, 5xx, peringatan atau error. Hasil ini terbatas pada pola beban tersebut. Kapasitas Wi-Fi lokasi dengan 50 perangkat fisik belum diuji.

## Pemeriksaan setelah pembersihan

- Docker menjalankan kelima layanan. Web, email, MySQL dan phpMyAdmin berstatus sehat. Semua penghitung restart nol dan tidak ada container yang dihentikan karena kehabisan memori. Port MySQL dan phpMyAdmin hanya terikat ke localhost.
- Cloudflare Tunnel sehat dengan empat koneksi. Domain utama dan www menggunakan tunnel yang sama. Full (Strict) dan minimum TLS 1.2 aktif. Koneksi lokal dari tunnel ke web tetap menggunakan HTTP di jaringan Docker.
- Batas 200 permintaan per 10 detik per IP dan pusat data berlaku untuk pendaftaran, masuk, masuk Google dan pembuatan room. Polling dan detak kehadiran tidak termasuk. Pengguna satu IP masih bisa terkena blokir 10 detik bila ambang itu terlampaui.
- Sertifikat valid dan `/api/ready` mengembalikan HTTP 200 pada TLS 1.2 dan 1.3. `/api/health` mengembalikan `ok`. HTTP dan www menuju HTTPS domain utama dalam satu pengalihan. Sebanyak 13 berkas backend sesuai sumber dan empat aset publik yang diperiksa identik dengan Docker.
- Backup sebelum pembersihan berhasil dipulihkan secara terisolasi dan checksum kembali cocok setelah pembersihan. Penghapusan 50 akun dan 25 room uji mempertahankan isi semua baris lain. Tersisa 11 akun, 3 room selesai dan 2 sesi Mandiri lama tanpa jadwal. Tidak ditemukan akun berdomain example.test, sesi aktif, relasi yatim atau transaksi yang menunggu kunci.
