# FokusBareng · audit Safari dan kesiapan 7 Januari 2027

19 Desember 2026 WIB · sumber lokal `2f69506` · situs publik melalui Cloudflare Tunnel · gladi terpisah dengan database baru.

## Hasil sesudah perbaikan

**Siap untuk gladi lintas perangkat.** Akses HTTP publik sudah beralih ke HTTPS. Sebelum membuka booth, tuntaskan login akun Google nyata dan duel dari dua jaringan, lalu lengkapi [bukti penerimaan](../pengujian/uji-alpha-uat.md).

| Pemeriksaan 19 Desember | Hasil terukur |
|---|---|
| Domain publik | HTTP utama, HTTP www dan HTTPS www memberi 308 ke https://fokusbareng.my.id/dasbor?mode=demo. HTTPS utama menjawab 200. Parameter redirect terenkode tetap utuh. /api/ready memberi status ready. |
| Login Google | WebKit dari HTTP www mencapai halaman login accounts.google.com untuk fokusbareng.my.id tanpa origin_mismatch. Tidak memilih akun. Tombol Google asli semula menyebabkan lebar halaman 370 pada layar 320 setelah resize dari 1366. Sesudah perbaikan lebar halaman 320 dan 390 sesuai viewport. |
| Chrome dan WebKit | Masuk, Daftar, Dasbor di 12 ukuran per mesin dari 320 hingga 1470 px tanpa luapan horizontal. Fokus navigasi tidak membingkai main. Fokus Tab tetap tampak. Menu dapat ditutup dengan Escape dan tombol profil. Klik Keluar lalu login ulang berhasil pada akun sintetis. |
| Dasbor | Dua kolom mulai 640 px. Tinggi dokumen pada 845×722 turun dari 939 menjadi 722, pada 1470×816 dari 870 menjadi 816. Pada 1093×614 konten tetap dapat digulir vertikal. |
| Duel lokal | Chromium desktop melawan WebKit 390 px. Undangan membawa tamu melalui Daftar ke room yang sama. Timer sama pada 02:53, 02:46, dan 02:39. Satu Check-In dijawab, satu terlewat. Menang, kalah, Notes dan nol poin sesuai. |
| Putus jaringan | Tiga duel Chromium terpisah. Setelah detak sukses, satu browser diatur offline 8.004 ms, 10.002 ms dan 11.003 ms. Yang pertama pulih, dua lainnya kalah. Tes logika memeriksa 10.000 ms masih sah dan 10.001 ms sudah melampaui toleransi. |
| Refresh setelah stop/start | WebKit 845×722, proyek latihan dengan host dan port tetap. Login, buka /dasbor?mode=demo, stop web, start --wait web, refresh tab. Akun dan URL tetap sama tanpa login ulang. |
| Gladi Docker | 158/158 tes lulus. Redirect, cookie setelah stop/start web dan database, pemulihan dump serta persistensi volume lolos. Simulasi 50 pemain lokal mencatat 1.150 permintaan dengan p95 50 ms dan maksimum 66 ms. |

Image web dibangun ulang. Backend PHP dalam image dan container aktif memiliki checksum yang sama. Aset baru, konfigurasi Apache dan index diterapkan pada container berjalan dengan graceful reload agar sesi tidak terhapus. Dua berkas sesi aktif tetap ada. Halaman publik cocok dengan hasil build. Jika Compose mengganti container pada perintah up berikutnya, pengguna mungkin perlu login ulang. Lakukan sebelum peserta datang. Konfigurasi akun Cloudflare dan Google Cloud tidak diubah.

Batas uji mencakup Firefox Playwright yang gagal diluncurkan di macOS, Windows dengan skala 125%, Safari asli, perangkat fisik, UAT dan kapasitas publik. Pengujian otomatis tidak menggantikan bukti tersebut.

## Catatan awal sebelum perbaikan

### Apa yang terjadi di Safari

| Waktu WIB | Bukti dari log web dan lima tangkapan layar | Makna |
|---|---|---|
| 16.50.49 | Referer HTTPS, masuk_google 200 dan profil_saya 200 | Login Google pernah berhasil pada domain ini. |
| 17.10.13 | sesi dan profil_saya berhasil lewat HTTPS | Akun masih dikenali setelah layanan dinyalakan. |
| 17.10.38 dan 17.10.41 | Dua pemuatan /dasbor, sesi lalu profil_saya 200 lewat HTTPS | Refresh normal mempertahankan dasbor. |
| 17.11.21 | Referer HTTP /dasbor, sesi 200 dengan ukuran seperti tamu, lalu aset AuthView | UI masuk sesuai dengan sesi anonim. Status 200 hanya menunjukkan API berhasil menjawab. |
| 17.11.30 dan 17.11.55 | “Not Secure”, lalu Google 400 origin_mismatch | Skema yang berbeda mengubah origin. Google menolak sebelum login di PHP. |

GET publik ke `http://fokusbareng.my.id/dasbor?mode=demo` menghasilkan 200 tanpa Location. HTTPS untuk rute sama, /api/health dan /api/ready juga 200. Log mencatat Referer, tanpa nilai cookie atau riwayat navigasi Safari. Belum diketahui apa yang membuat Safari membuka HTTP. Tidak ada bukti bahwa Docker memerintahkan perpindahan protokol.

Di backend/api/index.php, HTTPS atau X-Forwarded-Proto=https mengaktifkan cookie Secure, HttpOnly dan SameSite=Lax. [Cookie Secure](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) tidak ikut di HTTP publik. Tanpa cookie, pemeriksaan sesi bisa sah mengembalikan tamu. Router menyimpan tujuan di parameter redirect. Buka kembali **https://fokusbareng.my.id/dasbor** di tab dan profil yang sama sebelum mencoba login ulang. Pertahankan Secure dan pemeriksaan origin.

### Prioritas 0 · akses publik

1. Validasi sertifikat semua host yang terpengaruh, lalu aktifkan [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) di Cloudflare, SSL/TLS → Edge Certificates. Jika ada host lain yang belum siap, gunakan aturan pengalihan khusus fokusbareng.my.id dengan path dan query utuh. Pertahankan HTTP internal tunnel ke web:80 dan localhost untuk latihan.
2. Uji dari luar laptop. GET tanpa mengikuti redirect harus memberi 301 atau 308 ke URL HTTPS yang sama, lalu 200 setelah diikuti. Cek juga tautan undangan asli dari akun latihan, termasuk saat tamu perlu login dulu. Perbarui QR, bookmark dan materi presentasi agar mencantumkan https:// secara eksplisit.
3. Di [Google Auth Platform](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), cocokkan klien Web yang dipakai build dengan Authorized JavaScript origins `https://fokusbareng.my.id`, tanpa path. Jangan daftarkan HTTP publik. Jika masih gagal, catat origin dari detail galat tanpa data akun. Perubahan daftar origin saja tidak memerlukan rebuild. Jika ID berubah, samakan konfigurasi build dan PHP lalu rebuild di luar sesi demo.
4. Di Safari dan Chrome, uji Google serta email secara terpisah. Sesudah login coba refresh, stop/start pada host latihan, buka tautan HTTP, lalu logout dan refresh. Harus kembali ke akun yang sama sampai logout, kemudian Masuk. Jika halaman sudah terbuka di HTTP, tutup tab itu dan buka HTTPS.

```sh
curl -sS -D - -o /dev/null 'http://fokusbareng.my.id/dasbor?mode=demo'
curl -sS -L --max-redirs 3 -o /dev/null -w '%{http_code} %{url_effective}\n' 'http://fokusbareng.my.id/dasbor?mode=demo'
```

### Tampilan dan akses keyboard sebelum perbaikan

Chrome terpasang dan Playwright WebKit, build Docker lokal, API dicegat dengan profil sintetis, skrip eksternal diblokir. Pengukuran dalam piksel CSS. WebKit membantu mengisolasi perbedaan mesin peramban. Screenshot pengguna menjadi bukti Safari asli.

| Lebar | Dasbor di kedua mesin | Login |
|---|---|---|
| 1470 | Panel kiri 540, halaman setinggi 870 pada viewport 816 | Setelah klik Masuk, WebKit menggambar outline kuning 2 px pada main, Chrome tidak. Reload langsung tidak memunculkannya. |
| 1024 | Panel kiri 416, tinggi halaman 931 | WebKit menggulir isi panel kiri 800 dalam ruang 768. Chrome memperpanjang halaman ke 848. Tombol Masuk masih terlihat. |
| 1023 dan 845 | Wadah 480, panel 440, satu kolom | Formulir satu kolom. |
| 390 dan 320 | Panel 350 dan 280 | Tidak terdeteksi luapan horizontal. |

**Prioritas 1.** src/App.vue memindahkan fokus setelah navigasi ke main dengan tabindex=-1. src/styles/base.css menerapkan :focus-visible secara global. WebKit mencocokkannya setelah klik. Pertahankan pemindahan fokus untuk pembaca layar, kecualikan hanya wadah navigasi pasif dari outline, lalu periksa Tab dan Shift+Tab pada tautan, tab formulir, input, tombol mata dan Masuk. Jangan menghapus indikator fokus semua elemen.

Di src/views/AuthView.vue, uji melepas overflow-y:auto pada panel identitas desktop agar halaman pendek cukup digulir di satu tempat. Periksa juga Daftar dan pesan gagal. Di DashboardView.vue dan useMediaQuery.js, batas desktop sama-sama 1024. Jendela split sekitar 845 memang memuat desain ponsel terpusat. Ruang kosong tablet dan bagian bawah yang perlu digulir di laptop layak dirapikan sesudah masalah login selesai. Uji ulang pada 1366×768 dan Windows skala 125% dengan zoom browser 100%.

### Gladi awal dan batas hasil

15 berkas, 158 tes lulus termasuk MySQL, kesesuaian wasit JS/PHP, login Google dengan data uji, sesi kedaluwarsa dan percobaan ulang koneksi. Pemeriksaan otorisasi mencakup 26 aksi, 20 mensyaratkan login. phpMyAdmin dapat terhubung ke database latihan.

| Pemain simulasi | Permintaan saat bermain | p95 lokal | Maksimum |
|---:|---:|---:|---:|
| 2 | 183 | 18 ms | 23 ms |
| 10 | 230 | 29 ms | 33 ms |
| 20 | 460 | 30 ms | 36 ms |
| 50 | 1.150 | 46 ms | 86 ms |

Dua pemain mencapai hasil lewat Check-In yang terlewat, Notes dan nol poin terverifikasi. Kelompok lebih besar bermain 12 putaran polling lalu keluar sengaja. Pendaftaran dilakukan sebelum pengukuran. Angka ini tidak mengukur akses serentak dari QR, kecepatan Google, tunnel, atau kapasitas Wi-Fi. Uji gelombang kecil di lokasi sebelum mengajak seluruh pengunjung.

### Pemulihan yang terukur

Gladi awal memakai salinan sementara scripts/gladi.sh. Pemeriksaan profil setelah web pulih sudah dimasukkan ke skrip utama dan diuji kembali.

| Operasi di proyek uji | Hasil |
|---|---|
| Stop db | Health 200, ready dan profil 503. Setelah start --wait db, profil yang sama kembali 200. |
| Stop web | Health lokal tidak dapat diakses. Setelah start --wait web dan ready 200, cookie lama mengembalikan profil akun latihan yang sama tanpa login ulang. |
| Restore dump | Jumlah baris cocok di enam tabel, termasuk 86 pengguna dan 42 room. Isi tiap baris tidak dibandingkan. |
| Down lalu up | Jumlah baris tetap sama dengan volume lama. Login ulang dapat diperlukan. |

PHP aktif menyimpan sesi sebagai berkas di /tmp container web. Stop/start mempertahankan container yang sama. Pembuatan ulang web dapat menghilangkan sesi meski akun, poin dan riwayat tetap di volume MySQL. Nilai gc_maxlifetime 28.800 detik adalah ambang pembersihan, bukan jaminan sesi tepat delapan jam. Jangan gunakan down -v pada host expo. Tunggu ready 200 sebelum refresh. Jika aplikasi sudah termuat dan API gagal sementara, klien mencoba lagi. Bila dokumen awal gagal dimuat, perlu refresh setelah pulih.

## Bukti yang perlu disiapkan

Target mengacu pada [Project Charter](../resmi/Project%20Charter%20FokusBareng%20Kelompok%206.docx.pdf). Jadwal berikut usulan. Simpan bukti tanpa email, sandi, cookie atau token di layar.

- **19–22 Desember** · Tutup HTTP dan ulangi matriks login. Siapkan dua akun latihan email berbeda di dua profil. Tab biasa pada profil yang sama berbagi cookie. Cek juga tautan room saat tamu, saat login dan setelah sesi habis.
- **23–29 Desember** · Petakan 10/10 skenario wasit ke [daftar uji](../pengujian/uji-alpha-uat.md). Ukur 10 sesi normal Android Chrome dan iPhone Safari, minimal 9 dengan selisih maksimal 3 detik. Rekam kedua layar dalam satu frame pada menit 1, menit 5 dan Check-In pertama. Mode demo 3 menit tidak mencapai menit 5.
- **Uji jaringan** · Putus 8, 10 dan 11 detik di luar jendela Check-In. Rekam detak terakhir dan waktu tersambung. Wasit memakai waktu terakhir yang diterima server, detak setiap 2 detik. Putus fisik 8 detik ditambah jeda sebelum detak dan latensi bisa melampaui 10 detik. Uji juga layar terkunci, pindah tab, izin suara, bangun layar, dan berbagi tautan lewat aplikasi chat.
- **Sebelum 3 Januari** · UAT minimal 10 mahasiswa aktif, minimal 80% kriteria lolos. Sepakati kriteria dan cara menghitungnya dulu. Catat kode peserta, perangkat, jaringan, skenario, hasil, durasi dan hambatan. Sertakan Belajar Mandiri, penggantian akun, hasil dan poin sesi normal. Bukti UAT dan pengukuran fisik belum tersedia di dokumen yang diperiksa.
- **4–6 Januari** · Gladi satu kali dari data seluler, satu kali dengan hotspot cadangan. Periksa Firefox, Safari asli dan laptop Windows. Sediakan charger, cegah host tidur, verifikasi cadangan terbaru di DB terpisah, simpan rekaman duel sebagai cadangan. Hanya satu host tunnel aktif jika database terpisah. Lihat [runbook](../operasional/runbook-expo.md).
- **7 Januari** · Periksa /api/ready lokal dan publik, pindai QR dari ponsel lain, lakukan satu duel. Untuk presentasi buka [mode demo](https://fokusbareng.my.id/dasbor?mode=demo) sebelum membuat room. Check-In pertama dijadwalkan antara detik ke-30 dan 50, batas jawab 20 detik. Satu pemain menjawab dan lawan melewatkan untuk memperlihatkan hasil serta Notes. Demo tidak memberi poin. Siapkan riwayat normal untuk memperlihatkan kenaikan gelar. Pisahkan demonstrasi mematikan container dari duel pengunjung.
