# FokusBareng | Audit migrasi dan kesiapan expo

14 Desember 2026 WIB · E-Duel · [main pada 6f9b995](https://github.com/gustisuryaa/fokusbareng/commit/6f9b995fdf2f83b851a435808f6e433171aead4e)

**Keputusan yang disarankan — lanjutkan gladi terbatas. Tunda pernyataan MVP lulus sampai hasil wasit konsisten dan bukti pengujian terkumpul.** Dalam simulasi, pemain yang kembali sesudah jeda 11 detik bisa kalah atau tetap bermain bergantung pada permintaan mana yang diproses lebih dulu. Itu langsung memengaruhi penilaian WBS 4.1.1.

Charter halaman 1–2 menetapkan batas peluncuran dan penutupan **15 Desember 2026**. Runbook menyebut **7 Januari 2027** sebagai hari expo. Pisahkan bukti untuk penutupan proyek dari persiapan operasional stan. Konfirmasi jadwal revisi dengan tim bila sudah berubah.

## 1. Progres yang bisa diverifikasi

| Bagian | Bukti di versi yang diaudit | Batas kesimpulan |
|---|---|---|
| Git | SHA lokal sama dengan GitHub. Lima commit sesudah `b9f8681` hanya menyentuh rencana Google dan runbook. | Remote `fokusbareng` mengarah ke proyek ini. `origin` masih mengarah ke `fokusbareng-web`. |
| Migrasi | Vue 3 dan Vite memanggil PHP lewat satu endpoint. Semua 25 aksi yang terdaftar punya fungsi PHP. MySQL menyimpan room, respons, hasil, poin dan sesi mandiri. Docker memaksa sumber PHP. | Aplikasi web untuk pameran. Aplikasi native di luar Charter. Ketersediaan fungsi belum membuktikan alur HTTP lengkap. |
| Duel | Notes kedua pihak, konfirmasi siap, Check-In acak, hasil dan gelar sudah terhubung di kode. Server menyembunyikan jadwal mendatang, membatasi Notes dan menghitung poin sampai waktu putusan. | Masalah utama ada pada urutan permintaan dan batas waktu. |
| Belajar Mandiri | Tiga teknik, pemulihan sesi, riwayat dan poin. Server mencatat waktu mulai serta membatasi menit. | Sesi lokal belum dipisahkan per pengguna. Menit fokus dan alasan berakhir masih dilaporkan klien. |
| Login Google | Sudah di main. Catatan tim menyebut login Chrome Mac berhasil, tombol Indonesia, pemeriksaan database serta dua aturan Cloudflare. | Persetujuan kelompok masih menunggu. D4–D6 dan D8–D10 terbuka. Hasil lama tidak dihitung sebagai tes ulang. |
| Operasi | Compose memisahkan web, MySQL, volume, dan tunnel opsional. Port host terikat ke localhost. | Docker tidak aktif saat audit. Domain utama, koneksi seluler dan perilaku aplikasi saat layanan berhenti belum diverifikasi ulang. |

### Pengujian yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| Node 24.22.3, Vitest | **109 lolos, 3 dilewati** dari 112. Tiga pengujian yang dilewati mencakup alur API, kesetaraan wasit PHP dan JS, serta login Google dengan database. |
| Build produksi PHP | **2 dari 2 berhasil** dengan ID Google kosong dan ID uji. Tidak memakai akun Google asli. |
| PHP 8.3.36 dan Docker Compose | **10 berkas PHP lolos pemeriksaan sintaks**. Konfigurasi Compose termasuk profil tunnel valid. |
| Simulasi tambahan | Fungsi asli PHP dipanggil dengan hasil query tiruan dan jam terkendali. Fungsi JS diuji langsung. Lima skenario Vue memakai setup komponen, respons jaringan, router dan waktu tiruan pada salinan commit. Temuan di bawah membedakan hasil simulasi dari analisis kode. |
| Cadangan Vercel | Deployment produksi berstatus READY. [Halaman Masuk](https://fokusbareng.vercel.app/masuk) dan bundel layanan merespons HTTP 200. Bundel tersebut memakai Supabase. Belum diuji sampai login atau duel. |

**Batas audit.** MySQL 8.0.46 terpisah dari MAMP berhenti dengan signal 11 ketika inisialisasi. Koneksi ke database demo sengaja tidak digunakan. Catatan 13 Desember di `backend/README.md` menyebut 20 uji API, 10 uji Google dan 2.400 titik waktu cocok di PHP 8.3 + MySQL 8.0. Stack expo menggunakan MySQL 8.4. Belum ada pengujian dua perangkat, pembandingan visual Figma pada 390/1440, atau observasi UAT pada audit ini.

## 2. Temuan yang menentukan hasil duel

### P0 · Detak baru dapat menghapus bukti putus koneksi

**Terulang di simulasi PHP.** A bermain dengan B yang tetap online. Belum ada Check-In aktif. Baca putusan sebelum dan sesudah detak baru A pada waktu server yang sama, tanpa menyimpan putusan pertama. Dua kolom terakhir mewakili dua urutan pemrosesan.

| Jeda dari detak terakhir A | Wasit membaca dahulu | Detak A diperbarui dahulu |
|---|---|---|
| 9.999 ms | Lanjut | Lanjut |
| 10.000 ms | A kalah | Lanjut |
| 10.001 ms | A kalah | Lanjut |
| 11.000 ms | A kalah | Lanjut |

`backend/lib/room.php:188–196` memperbarui waktu terakhir tanpa menilai keadaan sebelumnya. `backend/lib/wasit.php:34–43` hanya membaca penanda terakhir. Masalah muncul bila tidak ada pembacaan yang menyimpan hasil selama jeda, misalnya ketika jaringan kedua pemain terganggu. Hasil yang sudah tersimpan tidak berubah oleh simulasi ini.

**Perbaikan.** Dalam satu transaksi, kunci room, tetapkan satu waktu server, nilai keadaan lama sebelum mengganti detak, dan simpan keputusan yang sudah final. Abaikan detak susulan untuk duel yang selesai. Uji kedua urutan, kedua pemain putus, dan perpindahan Lobi ke Arena. Tentukan juga kapan pengukuran dimulai saat duel baru berjalan agar detak lama di Lobi tidak dianggap sebagai waktu putus di Arena.

**Catatan pengukuran.** Jarak detak 2 detik dan ambang detak basi 6 detik. Jeda sejak detak terakhir bisa melebihi lama gangguan fisik. Saat uji 8 dan 11 detik, catat waktu putus nyata serta waktu detak terakhir di server. Ulangi saat gangguan dimulai tepat sesudah dan menjelang detak berikutnya.

### P0 · Batas tepat 10 dan 20 detik bertentangan dengan aturan tertulis

**Terulang di PHP dan JS.** Aturan bagian 4 memakai tanda lebih besar. Filter putusan memakai kurang dari atau sama dengan waktu evaluasi. Tepat 10.000 ms sudah bisa kalah. Tepat 20.000 ms setelah Check-In dibuka, `canAnswerCheckIn` masih mengizinkan menjawab, sementara `evaluateBattle` sudah memenangkan lawan yang menjawab lebih dahulu.

**Lokasi** — `backend/lib/wasit.php:94`, `backend/lib/room.php:207–208`, `src/domain/referee.js` pada `canAnswerCheckIn` dan `evaluateBattle`. Teks landing juga menjanjikan toleransi sampai 10 detik.

**Kriteria lulus.** Tepat pada batas tetap aman menurut aturan tertulis. Setelah lewat 1 ms baru boleh ada putusan jika tidak ada toleransi lain. Uji batas ±1 ms, waktu akhir battle, serta seri. Jagalah waktu perhitungan poin tetap konsisten. Tes kesetaraan PHP dan JS harus disertai tes terhadap aturan tertulis karena dua implementasi bisa sama-sama keliru.

### P1 · Jawaban yang baru tersimpan berisiko terlewat oleh transaksi lain

**Analisis kode, perlu dua koneksi MySQL.** Di `backend/lib/room.php:88–95`, pengecekan peserta memakai SELECT biasa sebelum `selesaikan` mengunci baris. Riwayat di baris 267–275 juga membaca daftar room lebih dulu. Bila isolasi bawaan InnoDB berlaku, pembacaan biasa berikutnya dapat melihat data lama meski sebelumnya sempat menunggu kunci. Lihat [MySQL 8.4, Consistent Nonlocking Reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html).

**Uji penentu.** Pada database uji, tahan transaksi jawaban sah tepat menjelang batas. Mulai pembacaan room dari koneksi kedua, lalu selesaikan transaksi jawaban. Pastikan hasil tidak mencatat Check-In terlewat. Ulangi lewat riwayat. Susun pembacaan agar keputusan menggunakan data mutakhir setelah penguncian. Hindari perubahan isolasi global tanpa pengujian.

### P1 · Keluar saat hasil baru diputus dapat membatalkan penyimpanan

**Analisis kode.** `aksi_keluar_battle` di `backend/lib/room.php:216–225` memanggil `selesaikan`. Bila fungsi itu baru menulis hasil, aksi kemudian melempar `already-exists`. Penanganan galat di `backend/api/index.php:72–74` membatalkan transaksi. Pembacaan berikutnya bisa memperbaiki keadaan, tetapi pesan sebelumnya menyatakan hasil sudah tercatat.

**Kriteria lulus.** Bedakan hasil lama dan hasil yang baru ditulis. Untuk yang baru, akhiri aksi dengan sukses agar commit terjadi. Uji keluar sesudah batas Check-In tanpa polling lanjutan. Periksa hasil dan poin dari koneksi kedua.

## 3. Pemulihan alur pengguna

| Prioritas dan bukti | Dampak dan sumber | Perbaikan dan uji penerimaan |
|---|---|---|
| P1 · Sesi habis di Arena, simulasi Vue | Saat pengguna menjadi null, router meminta pindah ke Masuk. Penjaga navigasi Arena mengembalikan false dan membuka dialog keluar. `src/router/index.js`, `ArenaView.vue:229`. Pola serupa di `SoloSessionView.vue:193`. | Izinkan pengalihan karena sesi berakhir, hentikan detak dan simpan tujuan. Setelah masuk lagi, server menentukan Arena atau Hasil. Tombol Keluar biasa tetap meminta konfirmasi. |
| P1 · Hasil hilang dari layar, simulasi Vue | Gagal baca pertama dikirim sebagai null oleh `src/services/php/index.js:219–221`. `ResultView.vue:127–132` langsung mengarah ke Dasbor. Pengguna dapat melewatkan Notes pemenang. | Bedakan koneksi gagal, room tidak ada, dan akses ditolak. Tampilkan percobaan ulang. Gagalkan respons pertama dan pulihkan yang kedua. Hasil serta Notes harus tetap muncul. |
| P1 · Lobi ditinggalkan saat memuat, simulasi Vue | Respons `buka_room` yang terlambat 2 detik memasang polling dan detak sesudah komponen dilepas. `LobbyView.vue:210–264`. Pemain dapat tetap tampak aktif. | Batalkan pekerjaan lama ketika ID berganti atau halaman dilepas. Abaikan respons dan percobaan ulang yang sudah kedaluwarsa. Setelah keluar tidak boleh ada polling atau detak online baru. |
| P1 · Perangkat dipakai bergantian, simulasi Vue | Sesudah A meninggalkan sesi lokal, B membuka Mandiri dan diarahkan ke sesi A. Dua kunci di `src/stores/soloStore.js:5–8` berlaku untuk seluruh peramban. `SoloView.vue:110–121` memulihkan tanpa mengecek pemilik. | Pisahkan sesi dan rangkuman berdasarkan UID serta sumber data. Muat ulang saat akun berganti. Uji A → B → A dan dua tab. Backend memeriksa UID saat menyimpan, jadi tidak ada bukti poin berpindah akun. |

Kontrol pembanding berhasil. Di Lobi yang tetap terbuka, kegagalan pembacaan pertama diikuti data valid menampilkan Lobi kembali. Masalah pengalihan ke Dasbor teramati khusus pada layar Hasil.

## 4. Skenario stan dan kesiapan operasional

### Alur demo yang disarankan

1. Siapkan dua profil peramban atau dua perangkat dengan akun email dan sandi terpisah. Gunakan profil tanpa akun Google pribadi untuk layar yang diproyeksikan.
2. Saat layanan utama aktif, host membuka [Dasbor mode demo](https://fokusbareng.my.id/dasbor?mode=demo). Pilih **Buat room**. Pastikan durasinya **3 menit**. Dari Dasbor biasa, durasi awal 25 menit. Alamat demo belum dicantumkan di runbook.
3. Tamu mengikuti tautan host. Masing-masing menyimpan Notes, host meminta mulai, keduanya menekan **Aku siap**. Untuk memperlihatkan konsekuensi, minta satu pemain melewatkan Check-In pertama sementara yang lain menjawab.
4. Tunggu Check-In pertama pada detik **30–50**, lalu beri waktu jawab 20 detik. Siapkan sekitar 50–70 detik sejak duel dimulai sampai putusan pertama, ditambah latensi. Jika keduanya menjawab, duel lanjut. Periksa Notes pemenang di sisi yang kalah.
5. Mode demo tidak menambah poin atau riwayat duel normal. Untuk membuktikan poin, lakukan duel normal terpisah hingga melewati Check-In pertama pada menit 4–8. Cocokkan delta di Hasil dan Dasbor. Gelar hanya berubah bila akumulasi melewati ambang.

### Perbaikan sebelum dipakai di stan

- **P1 · Google.** Jadikan email dan sandi jalur utama sampai kelompok menyetujui Catatan Perubahan 9 dan pengujian selesai. D4 masuk ulang dengan UID sama, D5 akun Google memakai sandi, D6 email sandi dipakai lewat Google, D8 akun luar proyek, D9 Safari iPhone di data seluler, D10 tautan dalam aplikasi. Tambahkan klik nyata Chrome Android. Catat jumlah akun sebelum dan sesudah tanpa menyimpan identitas peserta. Bila Google dinonaktifkan, sediakan akun sandi untuk peserta yang hanya punya Google.
- **P1 · Gangguan infrastruktur.** Uji penghentian database dan web pada salinan khusus latihan. Periksa pengguna baru serta pengguna dengan sesi aktif. Aksi sesi tanpa cookie dapat tetap merespons ketika database mati. Pastikan aplikasi benar-benar bisa memuat profil, membuat room, dan pulih. Uji tunnel di lokasi serta hotspot cadangan. Jangan menghentikan layanan saat sedang digunakan.
- **P1 · Cadangan.** Runbook bagian 5 menggunakan nama berkas berdasarkan tanggal saja. Dua pencadangan pada hari yang sama dapat menimpa salinan pertama. Sertakan waktu hingga detik, tulis ke berkas sementara dan pertahankan cadangan sebelumnya sampai ekspor baru berhasil. Latih pemulihan pada volume kosong terpisah. Periksa jumlah pengguna, duel, hasil dan sesi mandiri. Reset volume di runbook menghapus seluruh data, termasuk akun pengunjung.
- **P1 · Jalur cadangan.** [fokusbareng.vercel.app](https://fokusbareng.vercel.app/masuk) bisa dijadikan kandidat untuk bagian 4 runbook yang masih kosong. Uji dua akun dan satu duel dari awal sampai selesai. Akun dan riwayat Supabase terpisah dari MySQL. Jangan menjanjikan pemindahan riwayat saat berganti layanan.
- **P2 · Beban.** Per pemain aktif, polling tiap 1 detik, detak tiap 2 detik dan sinkronisasi jam tiap 10 detik menghasilkan sekitar 1,6 permintaan/detik dalam kondisi stabil. Sepuluh duel serentak berarti sekitar 32 permintaan/detik sebelum aksi tambahan. Ini perkiraan, bukan kapasitas terukur. Uji bertahap di lingkungan latihan. Pantau waktu respons, keterlambatan Check-In, respons 429 dan putus semu. Hentikan polling setelah hasil final diterima.
- **P2 · Konfigurasi.** `src/services/index.js` memilih mock jika sumber kosong atau salah eja. README menyebut PHP sebagai bawaan. Docker sudah memaksa PHP. Tambahkan validasi saat build produksi agar data tiruan tidak muncul tanpa disadari.
- **P2 · Informasi pengguna.** Dasbor menulis angka poin penuh meski duel singkat bisa menghasilkan nol. Landing belum menjelaskan syarat Check-In untuk poin Mandiri. Selaraskan dengan Hasil. Tombol Google dilaporkan setinggi 40 px pada uji sebelumnya, sedangkan target internal 44 px. Verifikasi bidang yang benar-benar dapat diketuk, rotasi layar, dan tampilan 390 serta 1440 px.

## 5. Bukti penutupan proyek

| Target | Bukti dalam commit | Langkah yang masih diperlukan |
|---|---|---|
| WBS 4.1.1 · 10/10 skenario | Ada tes logika dan daftar kandidat di `docs/pengujian/uji-alpha-uat.md`. | Sahkan daftar, ulangi di PHP + MySQL sesudah perbaikan, tambah kedua urutan detak dan batas tepat. Catat hasil aktual pada tiap skenario. |
| WBS 4.1.2 · minimal 9/10 sesi dengan selisih ≤3 detik | Ada prosedur, belum ditemukan rekap 10 sesi. | Gunakan mode normal karena prosedur mengukur menit 1, menit 5 dan Check-In pertama. Rekam kedua layar bersama. Gunakan selisih terbesar per sesi agar keterlambatan tidak tertutup rata-rata. |
| WBS 4.2 · minimal 10 mahasiswa aktif dan ≥80% kriteria | Daftar masih usulan. Charter juga mencatat perlunya konfirmasi tim. | Sepakati kriteria dan cara agregasi sebelum UAT. Catat hasil per peserta dan per kriteria. Bedakan poin bertambah dari gelar naik. |
| WBS 1.4 dan 1.6 · minimal 25 responden dan kesimpulan | Rekap survei tidak ditemukan di versi repo ini. | Tautkan bukti kelompok tanpa data pribadi. Jangan menyimpulkan survei belum dilakukan hanya dari isi repo. |
| Lingkup dan jadwal | `docs/resmi/` berisi Charter dan README. Charter menyebut Firebase dan menempatkan Mandiri serta pemilihan teknik sebagai desain saja. | Tautkan WBS, jadwal dan Catatan Perubahan terbaru yang disetujui. Catat migrasi ke PHP/MySQL, tampilan desktop, Mandiri, teknik, Landing dan keputusan Google secara terpisah. |

**Dokumen yang perlu diselaraskan.** Di `docs/keputusan-aturan.md`, bagian 4 menyebut duel yang ditinggalkan tidak mendapat poin, sedangkan `aksi_riwayat_saya` menilai ulang. Bagian 5 menyebut seluruh jadwal terbaca sejak awal, sedangkan PHP menyembunyikan jadwal mendatang. Bagian 7 masih menyebut tombol Mandiri tidak tampil. Bagian 8 menyebut detik ke-30 tanpa rentang acak. Perbarui teks sesudah kelompok menegaskan keputusan.

### Urutan kerja tim yang disarankan

1. **Naufal** memperbaiki urutan detak, batas waktu dan transaksi hasil. Jalankan uji PHP pada database terpisah, termasuk dua koneksi bersamaan. Pastikan ketiga tes integrasi benar-benar berjalan.
2. **Gusti** menyesuaikan logika batas waktu JS bersama Naufal, lalu menangani sesi habis, pemulihan Hasil, pembatalan permintaan Lobi dan pemisahan sesi Mandiri. Selaraskan dokumen dengan keputusan kelompok.
3. **Naqa** menyiapkan dua perangkat dan bukti pengujian sambil perbaikan berjalan. Ulangi skenario terdampak pada commit final. Rekam tes sinkronisasi dan UAT secara terpisah.
4. **Tim** mengadakan satu gladi lengkap dari undangan sampai Notes, kemudian mencoba cadangan dan pemulihan. Catat versi yang lolos. Hindari menambah fitur sampai kriteria inti terbukti.

Format satu baris bukti yang bisa disalin ke catatan tim

| Tanggal WIB | Commit dan mode | Skenario | Perangkat dan jaringan | Harapan | Pengamatan atau selisih | Lulus | Bukti dan PIC |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

Acuan lokal — Charter halaman 1–3 di `docs/resmi/`, `docs/keputusan-aturan.md`, `docs/pengujian/uji-alpha-uat.md`, `docs/arsip/rencana-google-login.md`, `docs/operasional/runbook-expo.md`, `backend/README.md`, kode dan tes pada commit di atas. Audit ini tidak mengubah aplikasi, konfigurasi, deployment, data pengguna, atau dokumen persetujuan.
