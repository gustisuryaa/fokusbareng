# Gladi end-to-end FokusBareng

Tujuan pertama adalah menyelesaikan satu duel demo dari undangan sampai Hasil di dua browser. Setelah itu uji pemulihan, poin normal dan gangguan layanan. Gunakan [aturan yang berlaku](../keputusan-aturan.md) dan [lembar UAT](uji-alpha-uat.md) untuk pencatatan tim.

## Hasil 26 Desember 2026 · E01–E04

Putaran `fbe2e-8c98c8021421c4f8` memakai Chrome 159.0.8154.113 pada satu Mac dan proyek Docker terpisah. Keempat skenario lulus dalam 253 detik sejak skrip browser dimulai. Waktu di bawah dihitung dari awal skrip.

| ID | Hasil | Bukti |
|---|---|---|
| E01 | Lulus · 7 detik | A membuat room, B mendaftar melalui undangan, Notes terpisah dan keduanya masuk demo tiga menit. |
| E02 | Lulus · 188 detik | Kedua pemain menjawab tiga Check-In dan seri setelah timer habis. Notes tidak tampil dan poin tetap nol. |
| E03 | Lulus · 253 detik | Pada detik 232 B melewatkan Check-In, A menjawab. B kalah dan melihat Notes A. Hasil bertahan setelah reload dan poin tetap nol. |
| E04 | Lulus · 188 detik | Timer A berubah dari 172 ke 171 detik saat reload. Setelah selesai, membuka ulang URL Arena menampilkan Hasil seri. |

Selisih terbesar pada sampel log duel pertama adalah satu detik (02:21 dan 02:20). Uji demo ini belum mencakup pengukuran 10 sesi normal pada dua ponsel. Compose menghapus kedua container, kedua volume, jaringan dan image latihan. Bukti lokal di `test-results/fbe2e-8c98c8021421c4f8/` berisi hasil.txt dan sembilan screenshot. Bukti ini diabaikan Git.

## Hasil 26 Desember 2026 · E05 dan E07

Putaran `fbe2e-b7739e4d394bb51c` memakai Chrome 159.0.8154.113 dan Docker di Mac. Skrip browser selesai dalam 76 detik, keseluruhan perintah 1 menit 39 detik.

| ID | Hasil | Pengamatan |
|---|---|---|
| E05 | Lulus · 8 detik | A kembali dari Lobi yang masih memuat ke Dasbor. Selama 5,5 detik setelah balasan dilepas, tidak ada polling atau detak online baru ke room lama. |
| E07 | Lulus · 76 detik | Timer pulih pada detik ke-17. Setelah berganti akun, B tidak mewarisi timer, rangkuman atau riwayat A. Setelah masuk kembali, A tetap memiliki tepat satu sesi. |

Bukti lokal di `test-results/fbe2e-b7739e4d394bb51c/` memuat hasil.txt, dua screenshot E05 dan empat screenshot E07. Compose membersihkan enam sumber daya latihan. Pada tahap ini enam skenario telah lulus.

## Uji otomatis E05 dan E07

Jalankan `sh scripts/e2e-lokal.sh --pemulihan` dari akar repo dengan prasyarat yang sama seperti E01–E04. Biarkan satu jendela Chrome tetap terlihat selama sekitar dua menit setelah build. Gunakan mode ini secara terpisah dari `--auto`. [Skrip pemulihan](../../scripts/e2e-pemulihan.mjs) menggunakan akun latihan baru. Putaran 26 Desember di bawah sudah lulus.

- **E05** memakai A sebagai pembuat room agar tombol Kembali browser tetap berada di aplikasi. Balasan asli buka_room ditahan saat Lobi memuat. Setelah kembali ke Dasbor, skrip melepas balasan dan mengamati selama 5,5 detik. Pembukaan ulang, polling atau detak online baru ke room lama menggagalkan tes. Uji manual B sebagai tamu tetap berguna untuk jalur undangan.
- **E07** memulai Mandiri sebagai A, memuat ulang setelah delapan detik dan menunggu sekitar 65 detik dari awal timer. Sesi singkat di bawah satu menit memang tidak dicatat. Setelah mengakhiri sesi, skrip memeriksa satu entri Diakhiri selama satu menit. Di profil yang sama B mencoba membuka URL sesi dan rangkuman A. Keduanya harus kembali ke Mandiri dengan riwayat kosong. A masuk ulang dan harus tetap memiliki satu entri.
- Periksa dua baris kelulusan di terminal dan `hasil.txt`. Jika salah satu tahap berhenti, tahap berikutnya belum dapat dinyatakan lulus. Lihat screenshot terakhir pada folder proyek yang dicetak.

## Uji otomatis E01–E04

Dari akar repo jalankan `sh scripts/e2e-lokal.sh --auto` dengan Docker Desktop, Node.js, Chrome dan playwright-core. Skrip mencari modul lokal atau NODE_PATH, lalu memakai lokasi runtime Codex di Mac bila NODE_PATH kosong. Jika modul belum tersedia, pasang secara terpisah dengan `npm install --prefix "$HOME/.cache/fb-e2e" playwright-core@1.62.1` dan jalankan `NODE_PATH="$HOME/.cache/fb-e2e/node_modules" sh scripts/e2e-lokal.sh --auto`.

Dua proses Chrome membuka jendela latihan dengan profil sementara. Biarkan kedua jendela terlihat dan jangan tutup atau minimalkan selama tes. Terminal mencatat timer serta visibilitas tiap 15 detik. Jika berhenti, cek baris terakhir hasil.txt untuk membedakan tab tertutup, crash dan koneksi browser terputus. A membuat room dan B mendaftar dari alamat undangan yang tampil. Duel pertama menggabungkan E02 dan E04. A memuat ulang Arena setelah delapan detik. Kedua pemain menjawab semua Check-In sampai timer selesai. A membuka ulang alamat Arena. Pada duel kedua B melewatkan Check-In pertama. Skrip memeriksa hasil, Notes dan poin di Dasbor. Sisihkan sekitar lima menit setelah build dan jaga laptop tetap menyala.

Laporan dan tangkapan layar tersimpan di `test-results/fbe2e-*/`. Folder ini tidak masuk Git atau build Docker. Jika tes berhenti, periksa pesan terminal dan bukti terakhir. Kegagalan sebelum Chrome terbuka bisa terjadi sebelum laporan dibuat. Proyek sementara dibersihkan saat skrip keluar. Uji ini tidak mencakup clipboard, dua perangkat fisik atau jaringan publik.

## Hasil 26 Desember 2026 · E09 dan E10

Proyek Docker terpisah `fbe2e-2e691ce838d83e57` selesai dalam 36 detik, termasuk build dan pembersihan. Bukti lokal ada di `test-results/fbe2e-2e691ce838d83e57/hasil.txt`. Waktu pada berkas memakai UTC, sedangkan tabel memakai WIB.

| ID | Saat layanan dihentikan | Setelah start |
|---|---|---|
| E09 · Lulus 20.39.21 | Health 200, ready 503 dan profil 503 dengan kode database-unavailable. | Health dan ready 200. Sesi dan riwayat kedua akun tetap sama. |
| E10 · Lulus 20.39.28 | Halaman utama dan health tidak dapat dihubungi. MySQL masih membaca dua akun. | Health dan ready 200. Sesi lama, login ulang dan kedua riwayat terverifikasi. |

Dari perintah start hingga ready 200 tercatat 5,77 detik untuk database dan 5,77 detik untuk web pada putaran ini. Skrip yang menyalakan layanan kembali. Pengujian ini belum membuktikan pemulihan mandiri atau perilaku saat duel aktif. Compose membersihkan dua container, dua volume, jaringan dan image latihan.

**Progres E2E 9/10.** E01–E07 dan E09–E10 lulus. E08 menunggu bukti Windows.

**E06 lulus pada 26 Desember 2026.** Duel normal berakhir seri setelah 900 detik. Kedua pemain menjawab satu Check-In. Setelah dua kali muat ulang, tiap akun tetap memiliki 15 poin, gelar Teralihkan dan satu riwayat. Skrip mencatat kelulusan pada detik ke-908. Bukti lokal berupa `hasil.txt` dan delapan PNG di `test-results/fbe2e-6623018f7e82de77/`.

## Uji tampilan E08 di Windows

[Skrip E08](../../scripts/e08-windows.mjs) merender template dan CSS Arena, TimerRing serta font lokal dengan data tetap. Tidak perlu akun, Docker atau duel aktif. Jalankan dari akar repo di PowerShell dengan Node.js 22 atau 24, Chrome dan Edge terpasang.

```powershell
npm ci
npm install --prefix "$env:LOCALAPPDATA\fb-e08" playwright-core@1.62.1
$env:NODE_PATH = "$env:LOCALAPPDATA\fb-e08\node_modules"
node scripts/e08-windows.mjs --check
node scripts/e08-windows.mjs
node scripts/e08-windows.mjs --native
```

- `--check` hanya memeriksa build. Mode standar menyimulasikan 1366×768 dan 1920×1080 pada 100%, 125% dan 150% untuk 15:00, 10:00 dan 09:59. Target Windows 36/36. Di luar Windows hanya Chrome, 18 simulasi.
- Untuk bukti aktual, atur zoom browser 100% dan ulangi `--native` pada setiap resolusi dan skala Windows yang tersedia. Prioritaskan 100% dan 125%. Catat kombinasi yang tidak tersedia. Setiap putaran memeriksa enam tampilan pada pengaturan aktif. Skrip tidak mengubah pengaturan sistem.
- Periksa PNG dan `hasil.json` di `test-results/e08-*/`. Angka harus sesuai, utuh dalam satu baris, terlihat di layar dan memiliki jarak positif ke sisi dalam lingkaran. Catat versi browser, resolusi, skala, DPR dan hasil. Simulasi saja belum menutup E08.

## Uji otomatis E06 · Duel normal 15 menit

Jalankan `sh scripts/e2e-lokal.sh --normal` dengan prasyarat Chrome dan Playwright seperti E01–E04. Pada Mac, gunakan `caffeinate -di sh scripts/e2e-lokal.sh --normal` untuk mencegah tidur otomatis selama perintah berjalan. Pilih satu perintah saja. Biarkan kedua jendela terlihat, jangan tutup laptop dan sisihkan sekitar 17 menit.

1. A membuka Dasbor tanpa mode demo dan memilih 15 menit. Kedua akun baru harus memiliki nol poin dan riwayat kosong.
2. Skrip menjawab Check-In yang muncul di kedua layar. Jumlahnya mengikuti jadwal server. Tes memeriksa waktu penuh 900 detik, alasan timeup, hasil seri dan kecocokan respons kedua pemain.
3. Hasil harus menampilkan +15, semua Check-In terjawab dan Notes lawan tidak terlihat. Setelah dua kali reload per pemain, profil dan riwayat masing-masing harus tetap menunjukkan satu hasil seri dengan lawan yang tepat, 15 menit dan 15 poin.
4. Dasbor harus menampilkan 15 poin dan gelar Teralihkan. Akun baru belum mencapai ambang Terjaga sebesar 90 poin.

Simpan bukti dari `test-results/fbe2e-*/` sesuai nama proyek yang tercetak. Hanya tandai lulus bila terminal menampilkan **E06 lulus**. Satu putaran di Mac tidak menggantikan uji sinkronisasi dua ponsel.

## Uji otomatis E09 dan E10 untuk SJK

Nyalakan Docker Desktop dan jalankan `sh scripts/e2e-lokal.sh --sjk` dari akar repo menggunakan Node 24. Mode ini menguji layanan melalui HTTP dan Docker tanpa membuka Chrome. Skrip memakai proyek latihan acak, port lokal dinamis dan volume baru. Jalankan dari terminal terpisah dari proyek stan. Tidak perlu mengetik stop atau start sendiri.

[Skrip SJK](../../scripts/e2e-sjk.mjs) membuat dua akun sintetis melalui API. B keluar dari duel normal sebelum Check-In pertama sehingga masing-masing punya satu riwayat dan nol poin. Tidak ada duel aktif ketika gangguan dimulai. Ini menguji ketahanan data. E06 memverifikasi poin duel penuh.

| Tahap | Saat dihentikan | Setelah dinyalakan |
|---|---|---|
| E09 · db | Container db berstatus exited. Web tetap menjawab health 200. Ready dan profil mengembalikan 503, profil melaporkan database-unavailable. | Health, ready dan halaman utama kembali 200. Kedua sesi, identitas, poin dan seluruh isi riwayat cocok dengan data awal. |
| E10 · web | Container web berstatus exited. Koneksi ke halaman utama dan health ditolak atau ditutup. Query MySQL masih menemukan dua akun. | Alamat dibaca ulang dari Compose. Halaman dan kedua endpoint kembali 200. Sesi lama dan login baru kedua akun memberikan riwayat yang sama. |

Periksa baris E09 lulus dan E10 lulus serta pembersihan Compose. Log bertanda waktu UTC berada di `test-results/fbe2e-*/hasil.txt`. Jika verifikasi gagal, skrip mencoba menyalakan kembali layanan yang dihentikan sebelum pembersihan. Tes berhenti pada kegagalan pertama. Catat hasil secara terpisah dari simulasi Vitest dan dari demo manual di browser.

## 1. Siapkan laptop untuk uji manual

Nyalakan Docker Desktop. Dari akar repo jalankan `sh scripts/e2e-lokal.sh`. Opsi `--check` hanya memvalidasi konfigurasi. [Skrip](../../scripts/e2e-lokal.sh) memakai proyek acak, volume baru dan port loopback acak. Tidak memuat .env, override laptop, tunnel, Google atau pengirim email. Hanya web dan MySQL yang dinyalakan.

Buka alamat yang dicetak di dua profil browser baru, misalnya Chrome A dan Firefox B. Dua tab dalam profil yang sama bisa berbagi sesi. Gunakan akun dan Notes fiktif. Biarkan terminal terbuka. Ketik `cek` untuk membaca health dan ready. Ketik `selesai` setelah menyimpan bukti. Keluar dari skrip akan membersihkan container dan volume proyek latihan. Jika proses terputus paksa, periksa nama proyek fbe2e yang tercetak melalui Docker Desktop.

## 2. Urutan uji

| ID | Langkah | Hasil yang diperiksa |
|---|---|---|
| E01 | A daftar, buka `/dasbor?mode=demo` di alamat latihan, buat room dan bagikan tautan ke B yang belum login. B daftar atau masuk. | ID room dan mode sama. Peserta berbeda. Notes lawan belum terbaca. |
| E02 | Isi Notes berbeda, mulai demo, jawab semua Check-In di kedua layar sampai 03:00 habis. | Hasil seri sama, Notes tidak tampil, poin kedua akun tetap. Rekam timer dan Hasil. |
| E03 | Buat demo baru. A menjawab, B melewatkan satu Check-In sambil tetap online. | A menang. B melihat Notes A. Muat ulang Hasil, pastikan poin demo tetap nol. |
| E04 | Saat demo berjalan, muat ulang Arena sekali dengan cepat. Buka URL Arena lagi setelah selesai. | Timer tidak kembali ke awal. URL lama menuju Hasil setelah duel selesai. |
| E05 | Perlambat jaringan browser B, buka Lobi lalu kembali ke Dasbor sebelum respons tiba. Pulihkan jaringan. | Tidak berpindah sendiri. Di Network tidak ada polling baru untuk room yang ditinggalkan. |
| E06 | Catat poin awal. Buka `/dasbor` tanpa parameter mode. Main normal 15 menit, jawab semua Check-In sampai selesai dan buka ulang Hasil dua kali. | Seri penuh memberi 15 poin per pemain sekali. Riwayat tidak ganda. Gelar mengikuti ambang poin. |
| E07 | A mulai Mandiri, muat ulang dengan cepat, akhiri dan periksa rangkuman. Keluar lalu masuk sebagai B di profil yang sama. | Satu hasil pada A. B tidak mewarisi timer atau rangkuman A. |
| E08 | Pada Windows Chrome atau Edge, amati angka Arena pada skala OS 100% dan 125%, zoom browser 100%. Catat resolusi. | Angka tetap di dalam lingkaran pada 15:00, 10:00 dan 09:59. Simpan tangkapan layar jika terpotong. |
| E09 | Setelah semua sesi selesai, ketik `stop-db`. Buka /api/health dan /api/ready, lalu `start-db`. Tunggu dan ketik `cek`. | Web hidup, ready mengembalikan HTTP 503 saat MySQL mati. Setelah pulih kedua endpoint berhasil. Riwayat E06 tetap ada. |
| E10 | Ketik `stop-web`, muat ulang situs, lalu `start-web`. Tunggu dan ketik `cek`. Gunakan alamat terbaru. | Situs tidak dapat dimuat saat web mati. Setelah pulih akun dan riwayat tetap ada. |

Perintah gangguan diketik di prompt skrip latihan. Jangan menggunakan perintah Compose proyek stan untuk langkah E09–E10. Jika alamat berubah setelah restart, masuk kembali sebelum membandingkan data.

## 3. Uji lapangan

Alamat loopback hanya untuk laptop host. Gunakan [runbook expo](../operasional/runbook-expo.md) untuk perangkat fisik dan HTTPS. Ulangi E01–E04 pada Android Chrome dan iPhone Safari, termasuk undangan lewat data seluler. Periksa Wake Lock, suara setelah sentuhan, pemulihan jaringan dan login Google bila dikonfigurasi. Jangan hentikan layanan publik saat ada peserta.

Untuk 10 pemain, siapkan lima pasangan dengan room berbeda. Jalankan demo hingga timer habis, catat kedua layar setiap pasangan dan cek apakah ada hasil tertukar. Ini terpisah dari 10 sesi sinkronisasi timer normal pada [lembar UAT](uji-alpha-uat.md). Catat selisih menit 1, menit 5 dan Check-In pertama. Target minimal 9 dari 10 sesi dengan selisih maksimum 3 detik.

## 4. Lembar kosong untuk putaran berikutnya

Salin tabel untuk setiap putaran. Catat SHA, waktu WIB, OS, versi browser, jaringan dan pasangan anonim. Gunakan L, G atau belum diuji. Simpan rekaman privat tanpa token, email, Notes pribadi atau URL undangan aktif.

| ID | Status | Aktual atau selisih | Bukti | PIC dan uji ulang |
|---|---|---|---|---|
| E01 | | | | |
| E02 | | | | |
| E03 | | | | |
| E04 | | | | |
| E05 | | | | |
| E06 | | | | |
| E07 | | | | |
| E08 | | | | |
| E09 | | | | |
| E10 | | | | |

Jika hasil dua pemain berbeda, poin ganda, data antar akun tercampur atau riwayat hilang, simpan bukti sebelum membersihkan proyek. Ulangi kasus pada room baru dan catat langkah terakhir yang konsisten. Tunda perubahan komponen terkait sampai penyebabnya diketahui.
