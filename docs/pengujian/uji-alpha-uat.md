# Daftar uji alpha dan UAT FokusBareng

## Status per 2 Januari 2027

**Alpha internal (WBS 4.1) selesai** berdasarkan konfirmasi tim. **UAT eksternal (WBS 4.2) belum terverifikasi.** Aktivitas 4.2.1 dan 4.2.2 tidak mendapat tanggal selesai atau persentase dari hasil alpha. Target Charter di bawah tetap menjadi acuan.

### Rekap bukti pengujian

| Lingkungan | Hasil tercatat | Batas bukti |
|---|---|---|
| macOS, Chrome 159 | E01–E07 lulus. Duel normal 900 detik berakhir seri dengan 15 poin per akun. | Dua akun di lingkungan lokal |
| macOS, simulasi layar di Chrome | E08 lulus pada 18 dari 18 kombinasi tampilan timer. | Windows fisik belum diverifikasi |
| Chromium Headless Shell 151 | Uji ulang jaringan selesai dalam 180 detik. Selisih maksimum 0 detik pada 169 sampel. | Satu simulasi setelah Chrome headless berhenti |
| Dua ponsel fisik | Rincian perangkat dan rekaman per sesi belum tersedia di repo. | Capaian 9 dari 10 sesi belum dapat dihitung |

Sumber pengujian lokal dan versi aplikasi ada di [hasil 2 Januari](../audit/pengumpulan-2027-01-02.md). Bagian 1–3 dan 5 memuat prosedur uji ulang. Tabel S01–S10 dan P01–P10 adalah formulir kosong untuk bukti per sesi dan per peserta.

### Cara mengulang alpha

1. Siapkan dua akun uji berbeda pada laptop dan HP tim. Catat OS, browser, jaringan dan versi aplikasi. Jika tersedia, cek juga apakah angka timer muat di lingkaran pada Windows.
2. Jalankan [gladi dua akun](e2e.md) dari Lobi sampai timer selesai dan layar Hasil muncul di kedua perangkat. Bandingkan hasil dan poin. Gunakan sesi berikutnya untuk skenario gangguan agar sesi normal bisa selesai.
3. Bagi skenario bagian 1–3 dan 5 sesuai waktu anggota. Catat kasus yang belum diuji. Rekap temuan setiap selesai sesi, prioritaskan masalah yang menghambat demo, lalu uji ulang setelah perbaikan.

## 1. Pilih 10 skenario wasit (WBS 4.1.1)

Charter meminta 10 dari 10 skenario lolos. `keputusan-aturan.md` bagian 6 punya 16. Usulan: 10 skenario inti wasit untuk Charter, 6 sisanya tetap diuji sebagai uji keamanan tambahan.

| Charter | No. di bagian 6 | Skenario |
|---|---|---|
| 1 | 1 | Kedua pemain menjawab, battle berlanjut |
| 2 | 2 | Satu pemain tidak menjawab, pemain itu kalah |
| 3 | 3 | Kedua pemain tidak menjawab Check-In yang sama, seri |
| 4 | 4 | Jawaban di detik ke-19,9 diterima |
| 5 | 5 | Jawaban setelah batas ditolak |
| 6 | 6 | Putus 8 detik lalu kembali, tidak kalah |
| 7 | 7 | Putus 11 detik, kalah |
| 8 | 8 | Putus di tengah jendela Check-In, kembali lalu menjawab, tidak kalah |
| 9 | 12 | Keluar sengaja, pemain itu kalah (forfeit) |
| 10 | 13 | Poin satu room tidak bisa diklaim dua kali, nilainya cocok dengan hasil |

Uji keamanan tambahan: nomor 9, 10, 11, 14, 15, 16.

Gunakan `npm test` untuk tes lokal dan `sh scripts/gladi.sh` untuk integrasi PHP dengan database sementara serta perbandingan wasit.

## 2. Sinkron timer (WBS 4.1.2): 10 sesi, selisih maksimal 3 detik, minimal 9 lolos

1. Dua ponsel, satu jaringan Wi-Fi. Gunakan mode normal agar sesi mencapai menit kelima. Buka tautan room di keduanya lalu mulai battle.
2. Letakkan ponsel berdampingan dan rekam layar keduanya dengan satu kamera.
3. Catat selisih angka timer di menit ke-1, ke-5, dan saat Check-In pertama.
4. Ulangi 10 sesi. Catat selisih absolut kedua timer pada tiga momen tersebut. Satu sesi lolos bila selisih terbesar maksimal 3 detik.

| Sesi | Perangkat dan jaringan | Menit 1 (d) | Menit 5 (d) | Check-In (d) | Lolos | Rekaman |
|---|---|---:|---:|---:|---|---|
| S01 | | | | | | |
| S02 | | | | | | |
| S03 | | | | | | |
| S04 | | | | | | |
| S05 | | | | | | |
| S06 | | | | | | |
| S07 | | | | | | |
| S08 | | | | | | |
| S09 | | | | | | |
| S10 | | | | | | |

## 3. Uji perangkat dan jaringan

- [ ] Dua ponsel fisik: Android Chrome dan iPhone Safari
- [ ] Desktop: Chrome, Firefox, Safari
- [ ] Layar tetap menyala di Arena (Wake Lock butuh HTTPS; uji lewat `https://fokusbareng.my.id`, bukan lewat IP laptop)
- [ ] Putus sinyal: mode pesawat 8 detik (target pulih), 10 detik (batas), 11 detik (target kalah). Ukur sejak detak terakhir di server. Latensi saat menyambung kembali ikut dihitung
- [ ] Buka tautan room saat Wi-Fi lambat: tampil memuat dan mencoba lagi, bukan "tidak berlaku"
- [ ] Docker di lingkungan latihan terisolasi: `docker compose stop db` lalu `stop web`, nyalakan lagi, catat apa yang tampil
- [ ] Lewat data seluler (bukan Wi-Fi laptop): buka `https://fokusbareng.my.id`, daftar, buat room, ajak lawan lewat tautan

## 4. UAT eksternal — target Charter: minimal 10 mahasiswa aktif, minimal 80% kriteria lolos (WBS 4.2)

Kriteria penerimaan **usulan** (Charter belum merinci; jadikan 10 agar 80% = 8):

1. Daftar dan masuk berhasil tanpa bantuan
2. Membuat room dan membagikan tautan
3. Lawan bergabung lewat tautan
4. Mengisi Notes dan memulai battle
5. Menjawab Check-In sebelum waktu habis
6. Hasil menang, kalah, atau seri tampil benar
7. Notes pemenang tampil ke yang kalah
8. Poin di Dasbor sesuai hasil dan gelar berubah bila melewati ambang
9. Belajar Mandiri bisa dimulai dan disimpan
10. Pengguna paham aturan tanpa dijelaskan (satu pertanyaan: "kenapa dia kalah?")

Isi setiap nomor sesuai daftar di atas dengan L (lolos), G (gagal), atau kosong jika belum diuji. Catat kendala dan hindari memasukkan data akun. Sepakati cara rekap dengan tim sebelum memulai. Gunakan mode normal untuk kriteria 8 karena demo tidak memberi poin.

| Peserta | Perangkat | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Kendala |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P01 | | | | | | | | | | | | |
| P02 | | | | | | | | | | | | |
| P03 | | | | | | | | | | | | |
| P04 | | | | | | | | | | | | |
| P05 | | | | | | | | | | | | |
| P06 | | | | | | | | | | | | |
| P07 | | | | | | | | | | | | |
| P08 | | | | | | | | | | | | |
| P09 | | | | | | | | | | | | |
| P10 | | | | | | | | | | | | |

## 5. Pemulihan sesi dan pergantian akun

Gunakan akun uji A dan B di lingkungan latihan. Catat hasil aktual secara terpisah dari 10 skenario wasit.

| Skenario | Hasil yang diharapkan |
|---|---|
| Buka HTTP dengan www dan tujuan room demo. Masuk lewat email, lalu ulangi dengan Google pada sesi baru. | Alamat akhir HTTPS tanpa www, room dan mode tetap sama. |
| Klik Masuk di beranda, ubah lebar 1366 → 390 → 320 → 845, lalu ganti tab Daftar dan Masuk. | Panel tidak berbingkai kuning, fokus keyboard tetap terlihat dan tombol Google muat di setiap lebar. |
| Masuk, buka menu profil, tekan Escape, buka lagi dan klik Keluar di Safari. | Escape menutup menu. Klik Keluar membuka halaman Masuk dan refresh tidak memulihkan profil. |
| Stop/start web di host latihan saat Dasbor terbuka. Tunggu ready 200 dan refresh di profil yang sama. | Dasbor menampilkan akun yang sama tanpa meminta login. |
| Tekan Kembali saat Arena aktif, lalu batalkan. Setelah itu hapus cookie sesi uji dan tunggu pembacaan berikutnya. | Kembali biasa meminta konfirmasi. Saat sesi habis, Masuk terbuka tanpa dialog Keluar dan detak berhenti. |
| Masuk ulang sebagai A dari Arena demo. Ulangi setelah lawan menyelesaikan duel. | Tujuan dan mode demo tetap sama. Server menentukan apakah Arena masih berjalan atau Hasil sudah tersedia. |
| Putuskan koneksi saat membuka Hasil sebagai pemain yang kalah. Pulihkan jaringan dan ulangi dengan tombol Coba lagi. | Tetap di Hasil. Notes muncul sekali setelah pulih. Pembacaan room berhenti setelah hasil diterima. Room hilang dan akun di luar duel mendapat pesan berbeda. |
| Perlambat jaringan, buka Lobi lalu pindah room atau kembali ke Dasbor sebelum respons pertama diterima. | Respons lama tidak memindahkan halaman. Tidak ada polling atau detak online baru untuk room yang ditinggalkan. |
| Simpan sesi Mandiri di akun A, lalu keluar dan masuk sebagai B pada peramban yang sama. Ulangi dengan rangkuman A yang gagal disimpan. | B tidak melihat sesi atau rangkuman A. Masuk kembali sebagai A untuk memulihkan data miliknya. |
| Buka sesi Mandiri akun yang sama di dua tab, lalu ganti akun PHP di tab kedua. | Hanya tab terakhir yang menjalankan sesi. Tab lama tidak menulis sesi atau rangkuman ke akun baru. |

Data lokal lama tanpa UID tidak dibuka otomatis karena pemiliknya tidak dapat dipastikan. Riwayat yang sudah tersimpan di server tetap mengikuti akun masing-masing.
