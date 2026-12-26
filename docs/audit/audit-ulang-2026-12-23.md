# Audit ulang FokusBareng • 23 Desember 2026 malam
## Hasil revisi P1–P3

**Build baru sudah aktif pada Docker utama.** Pada 22.34 WIB, web, MySQL, pengirim dan phpMyAdmin sehat. Tunnel berjalan. Monitor lokal mencatat `email=ok` dan `public=ok`. Koneksi phpMyAdmin ke MySQL berhasil. Halaman utama lokal dan publik memuat aset JavaScript yang sama. Cadangan privat dibuat sebelum mengganti web dan email. Database utama dan tunnel tetap berjalan.

| Prioritas | Perbaikan | Pemeriksaan |
|---|---|---|
| P1 | Pengirim dan phpMyAdmin dinyalakan kembali. Runbook menjelaskan cara memeriksa email secara terpisah. | Heartbeat terbaca dari web. Simulasi monitor mencakup layanan hilang, tidak sehat dan pulih. Investigasi lanjutan menemukan penghentian paksa sesudah SIGWINCH. Lihat [diagnosis dan pemulihan](../operasional/runbook-expo.md#bila-pengirim-berhenti-dengan-kode-137). |
| P1 | Mandiri mencatat saat pengguna kembali ke tab dan menilai durasi fokus setelah konfirmasi server. | Sesi berlanjut setelah pergi 2 atau 10 detik dan terputus setelah 11 detik. Muat ulang ketika jawaban tertunda juga lulus. |
| P2 | Tujuan room tetap tersedia saat meminta ulang dari tautan yang tidak berlaku, tanpa memperpanjang batas asli. | Chrome dengan pengirim uji menyelesaikan alur sampai tautan masuk kembali ke room. Tes komponen mencakup kedaluwarsa, tujuan eksternal dan penyimpanan kosong. |
| P2 | Login dan pemulihan memakai pemeriksaan penulisan penghitung yang sama. Matriks dan panduan demo diperbarui. | Uji PHP menolak penyimpanan hanya baca. Gladi menguji 29 aksi, 21 wajib login. |
| P3 | Waktu undangan mengikuti server. Toleransi jawaban Mandiri masuk konfigurasi. Nama fungsi internal dan spasi tampilan disesuaikan. Atribut stale dihapus. | Uji batas awal dan akhir PHP serta kesetaraan konfigurasi lulus. Chrome tidak menemukan luapan horizontal di dasbor dan enam alur tamu pada lebar 320, 390 dan 1440 piksel. |

**Tes setelah revisi.** Sebanyak 175/175 tes lulus pada 16 berkas termasuk tiga integrasi MySQL. Build PHP, mock dan Supabase, sintaks PHP 8.3 dan shell serta simulasi monitor lulus. Dua migrasi mempertahankan kolom lama pada sepuluh tabel. Restore ke database kosong menghasilkan enam hitungan yang cocok. Profil kembali 200 setelah MySQL dan web dinyalakan ulang. Data tetap ada sesudah container dibuat ulang. Gladi selesai dengan kode 0.

| Pemain lokal | Permintaan | p95 | Maksimum |
|---:|---:|---:|---:|
| 2 | 219 | 20 ms | 31 ms |
| 10 | 230 | 27 ms | 33 ms |
| 20 | 460 | 32 ms | 36 ms |
| 50 | 1.150 | 38 ms | 45 ms |

Uji memakai akun sintetis di dua proyek Docker sementara. Belum ada pengiriman ke kotak masuk asli, pengujian notifikasi eksternal, login Google asli atau duel dua ponsel pada jaringan berbeda. Performa lokal belum mengukur kapasitas di lokasi expo.

---

## Catatan sebelum revisi

**Demo duel dengan akun latihan bisa dilanjutkan.** Sebelum mengandalkan pemulihan akun, pulihkan pengirim email. Sebelum menilai sesi Mandiri berdasarkan riwayat dan poin, perbaiki penghitungan waktu saat pengguna kembali ke tab.

Versi lokal `369e6df`, delapan commit sejak `df0cac6`. Pemeriksaan aplikasi utama hanya baca. Gladi memakai proyek Compose sementara dengan akun sintetis, volume tersendiri dan pengirim tiruan. Temuan berikut melengkapi [audit sebelumnya](audit-sistem-2026-12-23.md).

## Kondisi Docker utama

**P1 · Lupa sandi tidak tersedia.** Sekitar 22.17 WIB, web dan MySQL sehat, tunnel berjalan. Health dan ready lokal serta publik menjawab 200 dengan JSON yang sesuai. Domain utama mengirim CSP dan HSTS satu hari. Namun layanan email berhenti dengan kode 137, OOMKilled=false. Penyebabnya belum diketahui. Pengiriman dikonfigurasi aktif tetapi heartbeat berumur 34.407 detik. [API reset](../../backend/lib/reset.php#L10) menolak permintaan setelah 40 detik tanpa heartbeat. Tidak ada permintaan aktif menunggu hash saat diperiksa.

Untuk pemulihan terarah, jalankan dari direktori proyek saat siap mengaktifkan pengiriman asli.

```sh
docker compose --profile email up -d --no-deps --wait email
docker compose --profile email ps -a email
sh scripts/monitor-expo.sh --email
```

Monitor berjalan sampai Ctrl+C. Pastikan status healthy dan email=ok, lalu uji satu alamat latihan yang dikuasai tim hingga pesan diterima dan tautannya dapat dipakai. Pantau email terpisah dari ready. [Mode --split](../../scripts/monitor-expo.sh#L84) hanya memeriksa web dan MySQL.

phpMyAdmin berhenti dengan kode 0. Bila diperlukan untuk presentasi, jalankan `docker compose start --wait phpmyadmin`. Aplikasi tetap dapat mengakses MySQL tanpa phpMyAdmin.

## Perilaku aplikasi

### P1 · Sesi Mandiri salah menghitung lama keluar tab

**Terulang dalam uji komponen Vue sementara.** Menggunakan renderer dan jam simulasi dari [recovery.test.js](../../tests/recovery.test.js#L349), mulai blok 15 menit pada detik ke-241 dengan Check-In pada detik ke-240. Tahan respons sukses untuk jawaban pertama. Sembunyikan tab selama dua detik, tampilkan kembali, lalu selesaikan respons.

| Waktu tunggu setelah kembali | Hasil aktual | Seharusnya |
|---|---|---|
| 1 detik | Sesi lanjut | Lanjut |
| 10 detik | Sesi berakhir dengan `left_tab` | Lanjut |

[onReturn](../../src/views/SoloSessionView.vue#L268) mempertahankan hiddenAt saat jawaban tertunda. [Pemeriksaan waktu](../../src/views/SoloSessionView.vue#L219) menunggu konfirmasi selesai. Akibatnya [durasi keluar](../../src/domain/solo.js#L162) mencakup waktu yang dihabiskan menunggu di tab aktif. [Aturan](../keputusan-aturan.md#L181) memberi toleransi 10 detik saat fokus.

Catat waktu kembali saat tab terlihat. Setelah sinkronisasi, evaluasi durasi pergi dengan waktu kembali dan evaluasi Check-In dengan waktu server terkini. Pertahankan batas untuk pengguna yang benar-benar pergi lebih dari 10 detik. Tambahkan regresi untuk 2, 10 dan 11 detik, termasuk muat ulang, respons hilang dan penolakan jawaban.

### P2 · Meminta ulang tautan reset bisa menghilangkan tujuan room

Dari tinjauan kode, [Minta tautan baru](../../src/views/RecoveryView.vue#L91) membuka formulir tanpa redirect. Setelah permintaan berikutnya sukses, [rememberInvite](../../src/views/RecoveryView.vue#L45) menghapus tujuan sebelumnya. Pengguna perlu membuka ulang undangan. Pertahankan hanya tujuan room valid yang masih berlaku pada alur minta ulang. Uji tautan tidak lengkap, undangan kedaluwarsa dan perangkat berbeda.

## Standar kode dan panduan

- **P2 · Penanganan galat.** [Pembatas permintaan reset](../../backend/lib/reset.php#L49) mengabaikan hasil operasi berkas. [Login](../../backend/lib/auth.php#L94) memeriksa kegagalan penulisan. Samakan penanganannya dan uji dengan penyimpanan tiruan yang gagal menulis.
- **P2 · Panduan demo.** [Matriks](../pengujian/otorisasi-backend.md#L18), [README backend](../../backend/README.md#L21) dan [runbook](../operasional/runbook-expo.md#L181) perlu mencerminkan 29 aksi, 8 publik dan 21 wajib login, termasuk update_mandiri. Daftar dan reset memakai minimal 15 karakter, login lama tetap menerima 6. Hapus klaim umum bahwa aplikasi tidak mengirim email dan petunjuk reset data massal untuk membersihkan akun latihan di [bagian akun demo](../operasional/runbook-expo.md#L244).
- **P3 · Toleransi waktu.** [Server Mandiri](../../backend/lib/solo.php#L79) mengizinkan jawaban 1 detik lebih awal dan 1,5 detik setelah batas tampilan untuk latensi. Pindahkan angka ke aturan, dokumentasikan perbedaannya dan uji tepat sebelum serta sesudah batas. Belum ada bukti salah poin akibat toleransi ini.
- **P3 · Konsistensi.** Tinjau masa berlaku tujuan undangan yang memakai jam perangkat, spasi responsif di [Dasbor](../../src/views/DashboardView.vue#L642), konvensi nama fungsi PHP dan atribut stale yang belum dipakai di UI. Dampaknya lebih kecil daripada masalah sesi.

## Bukti pengujian

- Build PHP, mock dan Supabase berhasil. Sintaks 15 berkas PHP dan skrip shell lulus. Simulasi monitor lulus.
- Chrome headless di 320 × 568, 390 × 844 dan 1440 × 900 menampilkan beranda, masuk, daftar, lupa sandi, reset tanpa token dan undangan room tamu tanpa luapan horizontal. Undangan mengarah ke “Masuk untuk bergabung”. Pemeriksaan ini mengukur lebar halaman dan judul.
- Gladi terisolasi meluluskan 167 tes dalam 16 berkas dan pemeriksaan otorisasi 29 aksi dengan tiga akun. Uji tambahan yang menemukan bug tab berjalan terpisah dari 167 tes.
- Setelah dua migrasi, seluruh kolom lama pada 10 tabel uji cocok. Reset dengan pengirim tiruan membatalkan sesi lama (401) dan login baru berhasil (200).
- Restore ke database kosong cocok pada enam hitungan. Profil kembali 200 setelah MySQL dan web dinyalakan ulang. Hitungan tetap cocok setelah container dibuat ulang. Gladi keluar dengan kode 0 dan proyek sementara dibersihkan.

| Pemain simulasi | Permintaan | p95 | Maksimum |
|---:|---:|---:|---:|
| 2 | 239 | 18 ms | 22 ms |
| 10 | 230 | 30 ms | 35 ms |
| 20 | 460 | 32 ms | 39 ms |
| 50 | 1.150 | 46 ms | 76 ms |

Dua pemain menyelesaikan duel demo hingga hasil. Kelompok lain menjalankan polling singkat lalu satu pemain per pasangan keluar. Pada 50 pemain, 95% permintaan lokal selesai dalam 46 ms atau kurang. Uji ini belum mengukur kapasitas lewat tunnel atau Wi-Fi expo.

**Belum diuji langsung** — Login Google dengan akun asli, penerimaan email di kotak masuk, notifikasi operator dan duel di dua ponsel fisik pada jaringan berbeda.
