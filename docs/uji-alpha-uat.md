# Daftar uji alpha dan UAT FokusBareng

**Status: [USULAN]** untuk diputuskan kelompok. Angka target dari Project Charter (WBS 4.1 dan 4.2).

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

Otomatis: `npm test`, `node backend/tests/uji-wasit.mjs`, `php backend/tests/uji_api.php`.

## 2. Sinkron timer (WBS 4.1.2): 10 sesi, selisih maksimal 3 detik, minimal 9 lolos

1. Dua ponsel, satu jaringan Wi-Fi. Buka tautan room di keduanya lalu mulai battle.
2. Letakkan ponsel berdampingan dan rekam layar keduanya dengan satu kamera.
3. Catat selisih angka timer di menit ke-1, ke-5, dan saat Check-In pertama.
4. Ulangi 10 sesi. Lolos bila selisih 3 detik atau kurang.

## 3. Uji perangkat dan jaringan

- [ ] Dua ponsel fisik: Android Chrome dan iPhone Safari
- [ ] Desktop: Chrome, Firefox, Safari
- [ ] Layar tetap menyala di Arena (Wake Lock butuh HTTPS; uji lewat `https://fokusbareng.my.id`, bukan lewat IP laptop)
- [ ] Putus sinyal: mode pesawat 8 detik (tidak kalah), 11 detik (kalah)
- [ ] Buka tautan room saat Wi-Fi lambat: tampil memuat dan mencoba lagi, bukan "tidak berlaku"
- [ ] Docker: `docker compose stop db` lalu `stop web`, nyalakan lagi, catat apa yang tampil
- [ ] Lewat data seluler (bukan Wi-Fi laptop): buka `https://fokusbareng.my.id`, daftar, buat room, ajak lawan lewat tautan

## 4. UAT: minimal 10 mahasiswa aktif, minimal 80% kriteria lolos (WBS 4.2)

Kriteria penerimaan **usulan** (Charter belum merinci; jadikan 10 agar 80% = 8):

1. Daftar dan masuk berhasil tanpa bantuan
2. Membuat room dan membagikan tautan
3. Lawan bergabung lewat tautan
4. Mengisi Notes dan memulai battle
5. Menjawab Check-In sebelum waktu habis
6. Hasil menang, kalah, atau seri tampil benar
7. Notes pemenang tampil ke yang kalah
8. Poin dan gelar di Dasbor bertambah
9. Belajar Mandiri bisa dimulai dan disimpan
10. Pengguna paham aturan tanpa dijelaskan (satu pertanyaan: "kenapa dia kalah?")

Catat per peserta: lolos atau tidak per kriteria, kendala, dan perangkat.
