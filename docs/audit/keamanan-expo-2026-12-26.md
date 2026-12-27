# Keamanan expo · 26 Desember 2026

Pemeriksaan defensif pada commit `6d62665`. Gunakan bersama [panduan operator](../operasional/runbook-expo.md).

## Saat membuka stan

1. Pasang QR halaman utama. Bagikan tautan duel langsung kepada lawan yang dituju. Cocokkan nama di lobi sebelum mulai. Jika orang lain masuk, tinggalkan lobi dan buat room baru.
2. Gunakan akun demo pada perangkat bersama. Keluar setelah tiap giliran dan pastikan profil sebelumnya sudah tertutup. Jangan tampilkan terminal, email pemulihan atau phpMyAdmin di proyektor. Kunci Mac saat ditinggal.
3. Jalankan `sh scripts/monitor-expo.sh --split`. Jika beberapa pengunjung sekaligus gagal masuk atau membuat room, hentikan percobaan ulang selama 10 detik. Periksa monitor dan peristiwa Cloudflare sebelum menyimpulkan penyebabnya. Bagi antrean menjadi kelompok kecil.
4. Jika gangguan berat berlanjut dan operator memutuskan menghentikan akses publik, jalankan `docker compose --profile tunnel stop tunnel`. Semua pemain publik akan terputus dan bisa melewatkan Check-In. Jangan hapus volume. Pulihkan dengan `docker compose --profile tunnel up -d --wait tunnel` lalu periksa situs dari ponsel.

## Bukti dan batas pemeriksaan

- Docker aktif di Mac mengikat web, MySQL dan phpMyAdmin hanya ke loopback. Checksum 13 berkas PHP, aturan dan konfigurasi Apache di container web sesuai dengan checkout.
- Cloudflare menunjukkan dua aturan aktif. Daftar, masuk, masuk Google dan buat room berbagi batas 60 permintaan per 10 detik per IP dan pusat data Cloudflare. Masa blokir 10 detik. Wi-Fi bersama bisa menggabungkan banyak pengunjung dalam satu hitungan. Pertahankan ambang sampai ada data dari lokasi. Lihat [parameter Cloudflare](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/).
- Proyek Docker sementara dengan data sintetis lulus 233 tes. Uji HTTP terpisah mencakup 29 aksi, termasuk 21 yang mewajibkan login. Penolakan akses lintas room, aksi khusus host, perubahan sesi Mandiri milik akun lain, sesi lama, permintaan lintas asal dan input tidak valid sesuai harapan.
- Tidak ada simulasi serangan publik. Pengaturan Cloudflare dibaca tanpa memicu blokir. Uji di lokasi dengan dua ponsel sebelum membuka stan. Pastikan pemain melihat lawan yang benar, hasil yang sama dan akun lama tidak muncul setelah keluar.
- Gladi selesai dengan kode keluar 0. Pada 50 pemain lokal, p95 34 ms untuk 1.150 permintaan. Jumlah baris yang diperiksa cocok setelah restore dan setelah container dibuat ulang. Proyek uji sudah dibersihkan.

## Perubahan setelah audit awal

Versi PHP di ruang kerja menambahkan PIN enam digit dan pembatasan per peramban atau akun. Lihat [panduan operator](../operasional/runbook-expo.md) untuk alur baru. Hasil awal di atas tetap mengacu ke commit sebelum perubahan.

- Uji ulang pada Docker terisolasi lulus 233 tes. Skrip otorisasi menggunakan 6 akun sintetis. Ketika satu identitas mencapai batas, identitas lain dari koneksi lokal yang sama masih dapat mendaftar, membuat room dan menjadi tamu.
- Dua profil Chrome menguji PIN salah sebelum PIN benar. Tidak ada kursi yang terisi sampai server menerima PIN benar. Pemain yang sudah tercatat dapat kembali tanpa PIN.
- Simulasi 50 pemain lokal mencatat p95 41 ms dari 1.150 permintaan. Pemulihan data, restart MySQL dan restart web lulus.
- Batas ini mengurangi spam kasual. Hitungan pendaftaran tergantung cookie peramban. Aturan Cloudflare terpisah masih berbasis IP. Pengujian lokal tidak mengukur dampak aturan tersebut di Wi-Fi lokasi.

## Aktivasi publik · 26 Desember 2026, 21.51 WIB

Web dan email dibangun ulang tanpa mengganti MySQL atau tunnel. Tidak ada duel atau lobi aktif saat pergantian. Restore backup terisolasi dan pemeriksaan sesudah deploy menunjukkan 11 akun, 24 room menunggu dan 3 selesai.

Cloudflare mengonfirmasi aturan versi 2 aktif dengan 200 permintaan per 10 detik per IP dan pusat data, naik dari 60. Blokir tetap 10 detik. Asumsi kapasitas antrean adalah 50 orang × 3 aksi dan 50 permintaan cadangan. Angka ini belum diuji dengan beban publik dan tidak menjamin bebas blokir IP bersama.

API health dan ready sehat. Checksum 13 berkas backend cocok dengan sumber. Aset utama dan lobi publik identik dengan Docker. Cookie pendaftaran publik memiliki Secure, HttpOnly dan SameSite=Lax. Pengujian duel dan ambang batas aplikasi dilakukan di lingkungan terpisah.
