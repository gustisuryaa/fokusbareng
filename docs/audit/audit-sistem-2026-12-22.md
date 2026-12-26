# Audit sistem FokusBareng · 22 Desember 2026

Versi main `99df716` · Vue, PHP, MySQL, Docker, Cloudflare dan Resend

**Keputusan yang disarankan** — Prioritaskan empat revisi sebelum demo berikutnya atau peluncuran ulang. Layanan aktif saat diperiksa. Dua masalah dapat langsung membingungkan pengguna, yaitu Check-In yang dianggap terlewat dan email pemulihan yang bisa tertahan. Dua lainnya bisa membuat operator mengira instalasi siap.

Pemeriksaan layanan utama hanya baca. Reproduksi gangguan menggunakan proyek Docker terpisah dengan data sintetis, tanpa tunnel dan tanpa pengiriman email keluar. Lingkungan sementara sudah dihapus. Temuan ini berlaku untuk versi yang diperiksa.

## P1 · Revisi sebelum demo atau peluncuran ulang

### 1. Sesi mandiri bisa langsung menampilkan “Waktu habis”

**Terulang di Chrome.** Buka /mandiri, atur jam browser 15 menit lebih cepat, tunda hanya respons waktu_server selama 850 ms, lalu mulai Pomodoro bawaan dengan Check-In aktif. Dalam 2,2 detik, dialog Check-In pertama tidak dijawab muncul pada dua dari dua percobaan. Selisih +120 menit juga memicu dialog saat timer menunjukkan 24:58. Kontrol 0 dan +60 detik berjalan normal. Tidak ada bukti bahwa pengguna kehilangan poin permanen.

[Jam server](../../src/composables/useServerClock.js#L6) memakai waktu perangkat dengan koreksi awal nol. [Pemantau sesi](../../src/views/SoloSessionView.vue#L179) dapat [mengevaluasi batas waktu](../../src/domain/solo.js#L175) sebelum sinkronisasi selesai.

**Perbaikan dan syarat lulus** — Gunakan waktu mulai dari server dan durasi monoton sejak respons diterima untuk sesi baru. Saat melanjutkan sesi, pastikan acuan waktu valid sebelum menetapkan kegagalan. Tampilkan status sinkronisasi dan opsi coba lagi jika jaringan putus. Uji jam maju, mundur, respons lambat, muat ulang dan kembali dari latar belakang. Check-In yang benar-benar terlewat tetap harus dihitung satu kali.

### 2. Permintaan reset dapat tertahan setelah pengirim berhenti

**Terulang di pengujian PHP terisolasi.** [Pengirim](../../backend/lib/kirim-reset.php#L7) mengisi reset_hash sebelum pengiriman. Simulasi menghentikan proses lewat exception tepat sebelum email dikirim. Pada pemrosesan berikutnya akun kedua dilayani, sementara permintaan pertama tidak diambil kembali. Pengguna dapat harus menunggu jendela 15 menit untuk meminta ulang.

**Risiko tambahan dari kode** — Bila pengiriman mengembalikan false, permintaan terlama kembali menjadi kandidat pertama dan pengirim tunggal menunggu 30 detik. Kegagalan berulang pada satu alamat berpotensi menunda alamat lain. Ini belum diukur pada Resend.

**Kondisi layanan utama** — Dalam 24 jam sebelum pemeriksaan ada 17 galat fatal PDO pada pengirim, terdiri dari 12 kegagalan resolusi nama db, 4 koneksi ditolak dan 1 penghentian server. Docker mencatat 7 restart. Pengirim aktif dan tidak ada galat baru selama lima menit terakhir yang diperiksa. Log ini tidak membuktikan email hilang atau penyebab gangguan tertentu.

**Perbaikan dan syarat lulus** — Bedakan permintaan yang sedang diproses dari yang berhasil dikirim. Pulihkan pekerjaan yang macet setelah batas waktu, cegah pengiriman ganda, jadwalkan percobaan ulang terbatas per permintaan dan sambungkan ulang database. Pantau waktu pemrosesan terakhir dan umur antrean tanpa mencatat token. Uji dua akun dengan pengirim simulasi, putus koneksi database, hentikan proses sebelum dan sesudah pengiriman, lalu pastikan akun kedua tetap dilayani dan hanya tautan yang sah bisa dipakai sekali.

### 3. Pemeriksaan kesiapan melewatkan migrasi wajib

**Terulang di database uji.** Ganti sementara nama kolom versi_sesi, reset_hash dan reset_diminta. GET /api/ready tetap memberi HTTP 200 seperti setelah kolom dipulihkan. Database utama sudah memiliki ketiganya.

[Pemeriksaan kesiapan](../../backend/api/status.php#L9) belum mencakup kolom yang digunakan [API](../../backend/api/index.php#L85), [autentikasi](../../backend/lib/auth.php#L111) dan [pemulihan](../../backend/lib/reset.php).

**Perbaikan dan syarat lulus** — Periksa semua kolom wajib. Kembalikan 503 bila skema tertinggal, sementara /api/health tetap memeriksa proses secara terpisah. Tambahkan uji CI untuk instalasi baru, salinan skema lama sebelum migrasi dan sesudah migrasi. Bandingkan akun, poin, gelar serta riwayat sebelum dan sesudah pada salinan. Tidak perlu mengulang migrasi pada layanan utama untuk temuan ini.

### 4. Panduan startup bisa meninggalkan layanan email dalam keadaan mati

**Ditemukan lewat peninjauan konfigurasi.** [Runbook](../operasional/runbook-expo.md#L57) dan [skrip SJK](../../scripts/sjk.sh#L18) dapat menyalakan web tanpa pengirim. [Compose](../../docker-compose.yml#L31) mengaktifkan fitur web berdasarkan konfigurasi kunci. Setelah startup dari keadaan kosong, pengguna bisa diminta memeriksa email walau tidak ada pengirim. [Bagian pemulihan lama](../operasional/runbook-expo.md#L225) masih menyatakan fitur belum ada dan memuat prosedur sandi manual yang berisiko meninggalkan sandi di riwayat shell serta tidak membatalkan sesi dan token lama.

**Perbaikan dan syarat lulus** — Selaraskan runbook dengan [panduan backend](../../backend/README.md), hapus prosedur lama untuk pengguna nyata dan tambahkan pemeriksaan pengirim di [monitor](../../scripts/monitor-expo.sh). Untuk instalasi publik dengan kedua profil aktif, contoh startup terencana setelah backup dan verifikasi skema adalah sebagai berikut. Jangan lakukan saat duel berjalan.

```sh
docker compose --profile tunnel --profile email up -d --build --wait web db email tunnel
```

Status running saja belum membuktikan pengiriman. Uji startup bersih di lingkungan uji, pastikan pengirim memproses pesan uji dan alarm muncul bila pengirim berhenti. [Gladi](../../scripts/gladi.sh) dan [uji otorisasi](../../scripts/otorisasi.mjs#L46) perlu mencakup jalur HTTP sukses hingga pengiriman simulasi, melengkapi [uji PHP langsung](../../backend/tests/uji_api.php#L119).

## P2 · Revisi berikutnya dan keputusan produk

| Area | Bukti dan dampak potensial | Perubahan dan uji penerimaan |
|---|---|---|
| Mandiri lintas perangkat | [Backend](../../backend/lib/solo.php#L8) mengganti sesi aktif akun ketika sesi baru dimulai. [Koordinasi tab](../../src/stores/soloStore.js) terbatas pada penyimpanan browser yang sama. Hasil lama berisiko ditolak. | Tawarkan lanjutkan atau ambil alih secara eksplisit. Uji dua perangkat, pergantian sesi dan [coba simpan ulang](../../src/views/SoloSummaryView.vue#L109). |
| Data sesi lama | [Berhenti sebelum satu menit](../../src/views/SoloSessionView.vue#L134) dapat melewati penyimpanan. Terlihat dua baris sesi berjalan berumur lebih dari 24 jam dan 18 room menunggu yang kedaluwarsa. Penyebab tiap baris belum diketahui. [Room kedaluwarsa](../../backend/lib/room.php#L63) sudah diperiksa saat bergabung. | Tentukan kapan sesi dianggap ditinggalkan. Pisahkan status aktif dari arsip, uji jumlah poin dan riwayat tetap sama. Jangan hapus data berdasarkan umur saja. |
| Poin mandiri | [Perhitungan klien](../../src/domain/solo.js#L58) menentukan fokus dan jeda. Server membatasi durasi tetapi tidak merekonstruksi seluruh jadwal. | Putuskan tingkat verifikasi untuk peringkat. Uji konsistensi durasi fokus, jeda, Check-In dan poin saat muat ulang atau simpan ulang. |
| Duel yang ditinggalkan | [Aturan](../keputusan-aturan.md#L86) menyebut tanpa poin. [Backend](../../backend/lib/room.php#L302) bisa mengevaluasi duel ketika dasbor atau riwayat dibuka. | Tetapkan satu aturan lalu uji dua pemain keluar, kembali dengan urutan berbeda dan membuka riwayat berkali-kali. Poin harus konsisten dan dicatat sekali. |
| Pemulihan dari undangan | [Halaman pemulihan](../../src/views/RecoveryView.vue#L9) membersihkan token dari URL. Muat ulang kehilangan token dan sesudah sukses pengguna diarahkan ke /masuk tanpa tujuan room. | Pertahankan pembersihan token. Beri petunjuk membuka ulang email dan undangan. Jika tujuan disimpan, validasi rute internal dan tangani room kedaluwarsa. |
| Validasi dan Google | [Validasi browser](../../src/lib/validation.js) menghitung panjang sandi berbeda dari PHP untuk sebagian Unicode dan belum menyamakan batas 72 byte serta email 100 karakter. [Form](../../src/views/AuthView.vue#L75) bisa menyarankan Google saat [tombol](../../src/components/auth/GoogleSignInButton.vue#L41) tidak tersedia. | Samakan validasi, tampilkan galat dekat kolom dan uji emoji, batas panjang, Google nonaktif serta skrip gagal dimuat. |
| Pembatasan reset | [Backend](../../backend/lib/reset.php) membatasi permintaan akun lokal per 15 menit. Aturan Cloudflare yang diperiksa tidak menyebut kedua aksi reset secara eksplisit. Cakupan aturan umum belum dipastikan. | Verifikasi cakupan, alarm volume dan batas per aksi di lingkungan uji. Pastikan satu Wi-Fi kampus tetap bisa dipakai bersama dan polling duel tidak ikut terhambat. |

## Bukti yang sudah lulus

- [GitHub Actions #12](https://github.com/gustisuryaa/fokusbareng/actions/runs/51058331279) berhasil. Log mencatat 158/158 tes, pemeriksaan otorisasi 28 aksi, gladi PHP/MySQL, backup dan pemulihan data uji serta stop/start. Audit dependensi npm lokal dan CI melaporkan nol kerentanan yang diketahui.
- Simulasi CI dengan 50 pemain dan 1.150 permintaan mencatat p95 289 ms dan maksimum 582 ms. Kapasitas domain publik melalui tunnel dan jaringan kampus belum terukur.
- HTTP dan HTTPS www untuk /masuk mengarah ke HTTPS domain utama dengan 308. /api/ready dan /lupa-sandi merespons 200. HTML publik cocok dengan Docker lokal, nama berkas JavaScript sama dan berkas PHP API serta pustaka di container cocok dengan kode lokal.
- Web, database dan phpMyAdmin sehat saat diperiksa. Tunnel dan pengirim aktif. Kunci Resend tersedia pada pengirim dan web menerima penanda aktivasi.
- Chrome headless pada Docker uji memeriksa beranda, masuk, daftar, lupa sandi, atur sandi tanpa token, dasbor, mandiri dan lobi. Lebar 320, 360, 390, 430, 640, 768, 1024 dan 1440 piksel dengan tinggi 800, termasuk nama tampilan 55 karakter. Tidak ditemukan luapan horizontal halaman, tepi kanan header/main yang melewati layar atau galat JavaScript tak tertangani dalam 64 kombinasi. Pemeriksaan ini belum menilai seluruh interaksi visual.

## Daftar uji akhir sebelum demo

- [ ] Login email dan Google pada perangkat fisik Android Chrome dan iPhone Safari. Periksa pembatalan Google, keluar, muat ulang dan kembali ke undangan.
- [ ] Gunakan akun uji lokal khusus untuk pengiriman nyata. Periksa inbox dan spam, kedaluwarsa, tautan kedua, penggunaan ulang, sesi lama, sandi lama serta login baru. Jangan gunakan akun peserta.
- [ ] Jalankan duel normal dan demo pada dua perangkat di Wi-Fi yang sama lalu jaringan berbeda. Uji putus koneksi 8, 10 dan 11 detik, pindah jaringan, kunci layar, Check-In, Notes dan hasil kedua pemain.
- [ ] Jalankan mandiri minimal lima menit dengan dan tanpa Check-In. Uji selisih jam, pergantian perangkat, pemulihan koneksi dan kesesuaian poin di dasbor serta riwayat.
- [ ] Uji keyboard, fokus dialog, pembaca layar, zoom 200%, gerakan dikurangi, layar pendek dan keyboard virtual saat mengisi formulir.
- [ ] Pulihkan backup terkini ke database terpisah, bandingkan data sebelum dan sesudah migrasi, lalu uji startup lengkap beserta pengirim. Catat waktu pemulihan. Jangan timpa volume utama.

## Tindak lanjut implementasi dan pengujian lokal

Perubahan sesudah audit ini diuji terpisah dari layanan publik. Temuan di atas menggambarkan kondisi sebelum revisi. Untuk mengaktifkan perubahan pada instalasi lama, ikuti [urutan migrasi, backup dan startup](../../backend/README.md#keandalan-sesi-dan-email).

| Cakupan | Hasil setelah revisi |
|---|---|
| Migrasi MySQL 8.4 | Snapshot konsisten dari database utama dipulihkan ke database khusus di Docker QA. Perbandingan seluruh nilai lama pada 10 tabel dan 59 kolom sebelum dan sesudah migrasi identik. Tiga kolom baru hanya menyimpan status percobaan pengiriman dan jadwal mandiri. |
| Kesiapan dan pemulihan | Skema tertinggal menghasilkan ready 503 dan health 200. Sesudah migrasi, ready 200 dan profil dapat dibaca. Gladi berhasil memulihkan backup sintetis dan mempertahankan data setelah stop/start dan down/up. |
| Tes otomatis | Build PHP/Vue lulus. Suite akhir 161/161 termasuk PHP/MySQL, wasit dan Google dengan kunci uji. Gladi menguji 29 aksi HTTP, 21 wajib login, dan 50 pemain sintetis dengan 1.150 permintaan. |
| Desktop dan emulasi ponsel | Chrome 1440×900 dan 390×844. Daftar, keluar, tautan undangan, lupa sandi, konfirmasi berbeda, simpan sandi, penolakan sandi lama, login baru dan kembali ke room berhasil. Satu percobaan paralel desktop menunggu room melewati batas waktu. Pengulangan terpisah setelah dasbor dan font siap berhasil. |
| Duel | Dua konteks browser dengan akun berbeda, Notes, siap, Arena, Check-In, menyerah dan hasil. Mode demo dan normal diuji. Jadwal Check-In dipercepat pada data sintetis setelah browser tertutup ketika menunggu waktu penuh. |
| Mandiri | Jam maju 15 menit dan 2 jam serta mundur 15 menit, dengan sinkronisasi tertunda 850 ms, tidak menyebabkan kegagalan awal. Batal dan setujui penggantian dari perangkat lain, muat ulang, putus dan pulihkan sinkronisasi berhasil. Waktu sintetis lima menit menghasilkan satu poin dengan Check-In dan nol tanpa Check-In. Sesi singkat kembali tanpa riwayat kosong. |
| Tampilan | Delapan halaman pada delapan lebar 320–1440 piksel. Tidak ditemukan luapan horizontal atau galat JavaScript yang tidak tertangani. |
| Pengiriman | Pengirim uji memakai penampung lokal, tanpa menghubungi Resend. Diuji kegagalan, klaim kedaluwarsa, percobaan ulang, pemrosesan akun lain, penolakan sesi lama, pemakaian ulang token dan kedaluwarsa. |
| Pembatasan | Aturan Cloudflare yang terbaca mencakup daftar, masuk, masuk Google dan buat room. Batas dua aksi pemulihan diterapkan di PHP dan tidak menghitung polling duel. Konfigurasi publik tidak diubah. |

Masih perlu pengujian pada perangkat fisik Android dan iPhone, Google dan Resend nyata, pembaca layar, jaringan kampus lintas perangkat dan durasi sesi penuh. Periksa juga status pengirim email sesudah pembaruan publik. Pada tahap lokal ini belum ada perubahan pada volume utama.

## Penerapan Docker utama dan uji domain publik · 23 Desember 2026 WIB

Bagian ini memperbarui status setelah pengujian lokal di atas. Backup privat dibuat sebelum migrasi dan dipulihkan ke MySQL terpisah. Perbandingan semua nilai dari 59 kolom lama pada 10 tabel cocok sebelum dan sesudah migrasi salinan serta setelah migrasi utama. Migrasi menambahkan tiga kolom. Hanya container web dan email yang diganti. Database dan tunnel tetap berjalan. Pengguna yang sebelumnya masuk mungkin perlu masuk kembali karena sesi PHP tersimpan di container web.

Pengujian memakai akun khusus pada https://fokusbareng.my.id di Chrome desktop 1440 × 900 dan emulasi sentuh 390 × 844. Aset utama cocok dengan Docker dan endpoint kesiapan lokal maupun publik mengembalikan ready.

- Daftar, login, logout, validasi, visibilitas sandi, pengalihan HTTPS, tujuan setelah login, dasbor, tampilan riwayat dan pembatalan penggantian sesi berhasil. Tombol Google dimuat di kedua ukuran. Autentikasi Google nyata belum diuji.
- Pemulihan lintas perangkat berhasil. Permintaan dari emulasi ponsel sampai ke Inbox Gmail melalui Resend. Chrome desktop menolak konfirmasi yang berbeda, menerima sandi baru dan membuka dasbor. Sandi lama dan penggunaan ulang tautan ditolak. Resend mencatat pengiriman kedua sebagai Delivered. Setelah akses Chrome ke Gmail terputus dan tautan lama kedaluwarsa, pengujian diulang dari desktop ke viewport 390 × 844 menggunakan tautan dari pratinjau email baru di Resend. Reset, login, dasbor tanpa luapan dan logout berhasil. Hanya pengiriman pertama yang diperiksa langsung di Inbox Gmail. Kedua ukuran menolak tautan tidak berlaku dan menyediakan jalur untuk meminta tautan baru.
- Duel normal dan demo mencakup pembuatan room, bergabung, Notes, konfirmasi siap, Arena, menyerah dan hasil. Saat percobaan menunggu Check-In terputus, uji diulang dengan API yang mempertahankan kehadiran dua peserta uji. Chrome desktop dan emulasi ponsel membuka Arena saat jadwal server tiba dan berhasil mengirim kedua jawaban. Pemeriksaan hasil dan Notes pemenang berhasil.
- Setelah koneksi pengujian terputus semalam, dua sesi solo uji diganti melalui konfirmasi. Sesi desktop selesai dalam 5 menit tanpa Check-In (0 poin). Sesi emulasi ponsel selesai dalam 7 menit dengan Check-In terjawab (1 poin). Ringkasan dan total progres sesuai.
- Setelah tiga akun dan empat room uji dibersihkan, semua nilai pada 59 kolom lama di 10 tabel tetap sama dengan backup awal. Backup akhir berhasil dipulihkan di MySQL terpisah. Seluruh nilai pada 62 kolom cocok dengan database utama. Lingkungan uji sudah dihapus, lima layanan utama berjalan dan endpoint publik kembali memberi status ready.
- Tidak dilakukan simulasi beban, penghentian database oleh penguji, atau percepatan waktu pada layanan publik. Uji fisik lintas jaringan dan duel sampai durasi penuh belum dilakukan.
