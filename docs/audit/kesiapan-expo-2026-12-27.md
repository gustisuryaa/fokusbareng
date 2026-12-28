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

## Pemeriksaan ulang malam hari · da0879a

Sekitar 21.45 WIB, API publik mengembalikan `ready`. Kelima container berjalan dengan nol restart dan tanpa tanda OOM. Dalam 306 baris log web selama 25 menit terakhir, tidak terlihat respons 5xx atau PHP Warning/Fatal. Sampel ini hanya menunjukkan kondisi saat pemeriksaan.

### Prioritas operator

1. **Sebelum membuka stan**, sambungkan Mac ke listrik, biarkan layar terbuka dan jalankan `caffeinate -dims`. Mac masih memakai baterai dan PreventSystemSleep bernilai 0. Pastikan `pmset -g assertions` menampilkan caffeinate, lalu cek /api/ready dari ponsel melalui data seluler.
2. **Saat rombongan datang**, pantau HTTP 429 per aksi. Jika beberapa pengguna Wi-Fi yang sama gagal mendaftar bersamaan, beri jeda dan periksa peristiwa Cloudflare serta log web sebelum mengubah aturan. Pertahankan akses polling dan Check-In. Angka batas Cloudflare di atas berasal dari audit sore.
3. **Jika API melambat**, cek /api/health dan /api/ready dari localhost dan domain publik. Bila lokal sehat tapi publik gagal, cek koneksi dan tunnel. Bila ready lokal gagal, cek MySQL dan log web sesuai runbook. Siapkan hotspot cadangan.

### Kontrol yang ditinjau

- SQL Injection. Di backend/lib/db.php, q() memakai prepare dan execute dengan emulasi PDO dimatikan. Contoh nama, email dan ID room dikirim sebagai parameter. Di wasit.php, pilihan FOR UPDATE berasal dari kondisi internal. Pertahankan [parameterisasi SQL sesuai OWASP](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) untuk setiap aksi baru.
- API memeriksa asal permintaan browser, tipe dan ukuran JSON serta sesi untuk aksi privat. Pembuatan room dibatasi per akun. Pendaftaran memakai cookie sehingga hitungannya tidak mewakili jumlah orang unik. Jangan mengandalkan satu lapisan pembatasan.
- Pencarian di src tidak menemukan v-html atau innerHTML. Apache menetapkan CSP dan menolak framing. Pemeriksaan ini tidak mencakup semua cara browser merender data.

Tidak ada percobaan serangan pada domain publik. Uji regresi lokal tidak mengukur kemampuan menghadapi banjir trafik atau kondisi Wi-Fi gedung.

Gladi Docker terisolasi lulus 234/234 tes, termasuk integrasi PHP. Pemeriksaan otorisasi mencakup 29 aksi dengan 6 akun uji, 21 aksi wajib login. Simulasi singkat 50 pemain lokal mencatat 1.150 permintaan dengan p95 41 ms dan maksimum 54 ms. Migrasi 10 tabel, restore backup dan pemeriksaan data setelah layanan uji dinyalakan ulang lulus.

### Setelah perubahan anti-spam lokal

Gladi ulang dari build terbaru lulus 235/235 tes dan pemeriksaan HTTP 29 aksi. Dua peramban sintetis pada alamat lokal yang sama memiliki kuota terpisah. Setelah satu peramban dibatasi, permintaan pemulihan dari peramban lain berhasil. Setelah kuota mulai Mandiri habis, sesi yang ada tetap bisa dilanjutkan. Permintaan lanjut dan ganti sekaligus ditolak. Lihat [batas per aksi](../operasional/runbook-expo.md).

Pada 50 pemain lokal, 1.150 permintaan mencatat p95 43 ms dan maksimum 50 ms. Restore dan restart lulus. Perubahan hanya di ruang kerja. Aturan publik Cloudflare masih menghitung per IP sehingga pengujian lokal tidak menjamin akses melalui Wi-Fi Expo.

### Turnstile dan simulasi Wi-Fi bersama · lokal

Kedua perintah berikut membuat proyek Docker sementara dengan port loopback acak, tanpa tunnel. Setelah selesai, skrip menghapus proyek uji dan volume uji. Compose biasa tidak mengaktifkan Turnstile.

- `sh scripts/gladi.sh --turnstile` membutuhkan Chrome, Playwright Core dan internet. Menggunakan [kunci uji resmi](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) untuk widget dan Siteverify. Pengujian Chrome berhasil memuat widget lupa sandi pada lebar 1280 px, lalu mendaftar pada 375 px. Kunci uji selalu meloloskan token dummy dan tidak mengukur deteksi bot.
- `sh scripts/gladi.sh --expo` mengganti transport Siteverify dengan fixture lokal khusus proyek uji. Server menolak token kosong, tidak valid dan salah aksi. Gangguan verifikasi menghasilkan HTTP 503. Login Google mencapai pemeriksaan Google tanpa tantangan. Google dinonaktifkan di proyek uji.
- Pendaftaran email dan permintaan tautan pemulihan membutuhkan verifikasi. Login email mulai permintaan keempat dalam 60 detik per peramban juga membutuhkannya, termasuk bila percobaan sebelumnya berhasil. Server memeriksa hostname dan aksi untuk token biasa. Kunci dummy hanya untuk pengujian lokal.

Sebanyak 100 peserta sintetis dari satu host dengan cookie terpisah mendaftar dalam 5 kelompok, lalu menjalankan 50 duel bersamaan selama sekitar 12 detik. Satu peserta mencapai kuota 5 room dan menerima HTTP 429 pada 40 permintaan tambahan. Peserta lain berhasil membuat room ketika pembatasan aktif. Seluruh duel mencapai hasil yang diharapkan setelah salah satu pemain keluar. Pada fase duel, 2.305 permintaan berhasil dengan p95 109 ms dan maksimum 137 ms. Angka ini tidak memasukkan pendaftaran, persiapan lobi atau penolakan 429.

Simulasi tidak melewati WAF, Wi-Fi fisik atau Siteverify publik. Aturan IP Cloudflare produksi tetap berlaku. Hasil ini tidak mengukur kapasitas jaringan stan, beban satu duel penuh 100 pemain atau ketahanan terhadap perubahan identitas peramban.

Chrome juga mengonfirmasi tantangan pada login keempat, pemeriksaan kredensial setelah verifikasi, tombol kirim nonaktif saat skrip gagal dimuat dan pemulihan lewat Coba lagi. Gladi standar tanpa Turnstile lulus 235/235 tes, otorisasi 29 aksi, simulasi hingga 50 pemain, restore dan restart.

### Uji lanjutan 180 detik dengan spam · 27 Desember malam

`sh scripts/gladi.sh --expo` kini menjalankan 50 duel penuh menggantikan simulasi singkat di atas. Sebanyak 100 klien API dengan cookie terpisah memakai satu alamat lokal. Setiap klien membaca room tiap detik, mengirim kehadiran tiap 2 detik dan menyinkronkan jam tiap 10 detik. Klien menggunakan getRemainingMs dan getActiveCheckIn milik Arena. Turnstile memakai fixture lokal.

- Semua 50 duel selesai seri karena waktu habis, tepat 180.000 ms menurut server. Kedua pemain menerima hasil yang sama dan tidak memperoleh poin. Tidak ada timer yang bertambah antar sampel.
- Dari 9.050 perbandingan timer dalam pasangan pada saat yang sama, p95 selisih 4 ms dan maksimum 14 ms. Kedua hasil tersedia pada klien dalam estimasi maksimum 172 ms setelah waktu akhir.
- Server mencatat 280/280 jawaban otomatis dalam jendela 20 detik. Sejak jadwal dibuka hingga jawaban tercatat, p95 996 ms dan maksimum 1.083 ms. Waktu pulang-pergi API jawaban p95 55 ms dan maksimum 69 ms.
- Satu pemain mengirim 360 permintaan tambahan membuat room (2/detik). Server menerima 15 saat kuota tersedia dan menolak 345 dengan HTTP 429. Akun lain berhasil membuat room pada ketiga pemeriksaan selama pembatasan. Tidak ada penolakan yang tak diharapkan.
- Fase duel mencatat 29.698 respons berhasil dengan p95 60 ms dan maksimum 121 ms, di luar persiapan dan 345 penolakan. Proyek uji dibersihkan. Hasil hanya mengukur simulasi API pada satu mesin, tidak mencakup tampilan layar, waktu reaksi manusia, Wi-Fi fisik atau aturan IP Cloudflare publik.

### Browser desktop dan emulasi ponsel pada koneksi lambat · 27 Desember malam

Uji melalui `PLAYWRIGHT_BROWSERS_PATH=/private/tmp/fb-wifi-chrome sh scripts/e2e-lokal.sh --jaringan` dengan Chromium Headless Shell 151 terpasang di direktori sementara tersebut. Chrome Mac 159 sempat berhenti dua kali sekitar detik 30–32, penyebab belum dipastikan. Hasil berikut dari satu proses Chromium dengan dua profil terisolasi. Docker uji tanpa tunnel sudah dibersihkan. Bukti lokal ada di `test-results/fbe2e-08a38e2ca69ec2a8/`.

- Desktop 1280 × 800 dan emulasi sentuh 390 × 844. Latensi CDP masing-masing 400 dan 650 ms, unduh 1 Mbps dan unggah 0,5 Mbps. Gangguan hanya pada tab uji. Tidak ada beban 100 pemain bersamaan.
- Ponsel putus dua kali sekitar 2,2 detik di Arena. Pada Check-In pertama ponsel dan kedua desktop, koneksi diputus sekitar 3 detik dan tombol ditekan saat offline. Permintaan gagal. Setelah tersambung dan menunggu 1,4 detik, tombol masih tampil dan skrip menekan ulang. Server mencatat jawaban pada 5,577 dan 5,838 detik sejak pembukaan masing-masing, dalam batas 20 detik.
- Dua layar seri pada 180 detik dengan 6/6 jawaban tercatat. Selisih maksimum dalam 175 sampel timer satu detik, tanpa kenaikan waktu tersisa. Duel berikutnya memutus ponsel 14 detik. Desktop menang dan ponsel kalah dengan alasan disconnect yang sama setelah kembali.
- Temuan tampilan ponsel pada offline-B.png. Pesan koneksi sementara menutupi sebagian keterangan di bawah angka hitung mundur. Angka dan tombol tetap terlihat. Jawaban yang gagal saat offline perlu ditekan ulang. Belum diuji di perangkat fisik atau Wi-Fi gedung.

### Perbaikan Check-In Arena dan uji ulang lokal

Satu ketukan pada Masih fokus disimpan di memori halaman selama jendela yang sama. Saat offline, Arena menunggu sambungan. Bila jaringan gagal meski peramban masih online, Arena mencoba lagi setelah 1,5 detik atau sesuai Retry-After. Status tampil di dalam dialog di bawah keterangan waktu. Jawaban tertunda dibatalkan bila sudah tercatat, waktu habis, akun atau room berganti, atau halaman ditutup. Server tetap menentukan penerimaan. Pada tahap ini muat ulang masih menghapus jawaban tertunda. Perbaikan berikutnya dijelaskan di bawah.

Uji ulang dengan konfigurasi jaringan di atas lulus. Pada build terakhir, ketukan tunggal saat offline sekitar 3 detik berhasil dikirim otomatis dari ponsel dan desktop. Permintaan desktop yang sengaja digagalkan saat online juga pulih. Posisi pesan, keterangan dan tombol tidak bertumpuk. Duel berakhir seri setelah 180 detik, 6/6 jawaban tercatat dalam waktu maksimum 4,181 detik sejak jendela dibuka. Selisih maksimum 1 detik dari 175 sampel. Pada duel kedua, putus 14 detik menghasilkan keputusan disconnect yang sama. Bukti lokal di `test-results/fbe2e-87598f6655653ff1/`. Gladi Docker lulus 241/241 tes, termasuk enam kasus baru untuk pengiriman ulang. Produksi tidak berubah.

### Pemulihan Check-In setelah refresh di tab yang sama

Saat Masih fokus ditekan, Arena menyimpan satu penanda di sessionStorage. Backend PHP membentuk penanda untuk sesi login, peserta, room, waktu mulai duel, indeks dan waktu buka Check-In. Penanda hanya tersedia selama jendela terbuka dan pemain tersebut belum menjawab. Saat pembacaan pertama setelah refresh, Arena mencocokkan nilai tersimpan dengan data terbaru server. Nilai yang tidak cocok dibuang.

Server tetap memeriksa keanggotaan, status duel, batas waktu 20 detik dan jawaban ganda. Waktu yang dipakai adalah waktu penerimaan server. Penanda membantu memulihkan ketukan tanpa memberi tambahan waktu atau hak akses. Penanda tidak membuktikan bahwa manusia benar-benar menekan tombol. Pemulihan membutuhkan penyimpanan tab yang diizinkan serta halaman dan koneksi yang pulih tepat waktu.

Gladi Docker terisolasi lulus 248/248 tes. Uji browser memblokir pengiriman dari dokumen lama setelah satu ketukan offline sampai dokumen baru mulai dimuat. Skrip memastikan belum ada jawaban di server sebelum membuka kembali jalur pengiriman, lalu memeriksa respons HTTP 200, catatan jawaban server dan penghapusan penanda. Ponsel berhasil memulihkan Check-In pertama dan desktop Check-In kedua tanpa ketukan tambahan.

Bukti lokal di `test-results/fbe2e-ec44e28262b7d3b0/hasil.txt`. Duel seri 180 detik, 6/6 jawaban tercatat. Setelah refresh, waktu dari pembukaan sampai server mencatat jawaban adalah 4.975 ms pada desktop dan 7.698 ms pada emulasi ponsel. Selisih timer maksimum 1 detik pada 165 sampel serentak. Dua pembacaan yang menunggu halaman dimuat dikeluarkan dari perbandingan. Putus 14 detik pada duel berikutnya tetap menghasilkan keputusan disconnect yang sama pada kedua layar.
