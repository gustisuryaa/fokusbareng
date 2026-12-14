# Rencana lanjutan: Google login dan reset sandi

Dibuat 13 Des 2026 (WIB). Berkas ini adalah catatan kerja, bukan dokumen resmi.
Sesi berikutnya cukup membaca berkas ini, lalu lanjut dari tugas pertama yang belum dicentang.
Perbarui centang dan bagian "Status" setiap kali satu tugas selesai.

## Status

- Perbaikan audit 13 Des sudah di-commit (4 commit, terakhir `6b4e6af`). Pohon kerja bersih saat rencana ini ditulis, cabang `main`.
- Keputusan Gusti (13 Des 2026, 18.31 WIB): progres pengerjaan dijadikan ke `main` di GitHub supaya terlacak. PR #1 (`google-login` ke `main`) sudah digabung pukul 14.27 (`bf9d234`), jadi kode Google tetap di `main`. Progres berikutnya masuk ke `main`. Jangan memakai `git push --force` ke `main`: itu menghapus riwayat PR #1.
- **Diperbarui 13 Des 2026 (sore):** tugas A1 sampai A3 dan B1 sampai B10 selesai dan lolos uji otomatis. **B11 selesai (13 Des 2026, sore):** tombol Google tampil di situs hidup di lebar 390 dan 1440, tidak meluap, tanpa kotak putih. Tinggi yang terlihat **40 px**, 4 px di bawah aturan 13 (butir 2 di "Keputusan yang menunggu Gusti"). Client ID sudah ada di image hasil build. Klik Google asli: lihat butir "Uji nyata" di bawah.
- Gusti sudah membuat cabang `google-login`, commit `992fb48`, dan push ke remote `fokusbareng` (13 Des 2026 sore). Dua perubahan doc sesudahnya (langkah cek kunci di runbook, catatan ini) juga sudah di-commit (pohon kerja bersih, 13 Des 2026 sore).
- **Uji nyata, 13 Des 2026 malam (19.01 WIB, Gusti melapor lewat foto):**
  - Chrome Mac, akun Google kedua milik Gusti: masuk lewat Google sampai Dasbor (nama tampil dari akun Google, 0 poin, 0 menang, 0 kalah, 0 seri). Setelah keluar, `/masuk` menampilkan tombol personal ("Sign in as <nama>", berbahasa Inggris). Menurut dokumen Google, tombol personal hanya tampil untuk akun yang sudah pernah masuk ke situs lewat Google, jadi ini bukti kedua bahwa login terjadi.
  - Android, data seluler 4G+: `/daftar` terbuka di domain publik. Tombol personal tampil (juga berbahasa Inggris), catatan Google dan catatan data tampil, tidak terlihat meluap. Klik di Android belum dilaporkan. Peramban tidak terlihat di foto.
  - GitHub `main` sama dengan lokal (`5882b6d`), pohon kerja bersih (dicek 13 Des 2026 malam).
  - **Belum:** angka database (perintah di bagian "Uji"), masuk ulang dengan akun yang sama (tidak boleh membuat akun kedua), uji penolakan (`auth/use-google` dan `auth/account-exists-with-different-credential`), apakah akun penguji ada di Test users, foto layar Google saat klik pertama, Safari iPhone, peramban dalam aplikasi, aturan rate limit Cloudflare ("berisi" `aksi=masuk`).
  - Gusti mematikan Docker 13 Des 2026 sekitar 19.17 (keluar rumah). Cek `docker compose --profile tunnel ps` sebelum menguji, lalu nyalakan lagi dengan runbook bagian 2.

## Tujuan

- Pengunjung expo boleh masuk dengan **email dan sandi** atau dengan **Google**. Jalur sandi tidak berubah.
- Pengelola bisa mereset sandi akun yang lupa sandi dengan satu perintah.
- Alasan menambah Google: daftar lebih cepat di ponsel. Google **bukan** solusi lupa sandi. Pengunjung yang daftar dengan sandi lalu lupa tetap perlu reset oleh pengelola.

## Aturan kerja untuk bagian ini

- Folder ini dipakai untuk build Docker. `docker compose up --build` membaca berkas yang belum di-commit. Karena itu semua perubahan Google dibuat **tidak aktif** sampai `GOOGLE_CLIENT_ID` diisi. Tanpa ID itu, tombol tidak muncul dan aksi `masuk_google` menolak.
- Kode untuk jalur sandi tidak boleh memakai kolom `google_sub`. Hanya `masuk_google` yang memakainya. Dengan begitu image baru tetap jalan di database lama sebelum migrasi.
- Gusti yang commit dan push. Jangan menyentuh `.env`.
- Teks UI baru berstatus **[USULAN]** dan disimpan di satu objek pesan, karena belum ada frame Figma (aturan 8). Jangan mengubah Figma tanpa izin.
- Aturan 11 CLAUDE.md melarang fitur baru. Google login berjalan atas perintah Gusti (13 Des 2026), tetapi persetujuan kelompok ada di Catatan Perubahan 9 (tabel persetujuan masih "Menunggu" saat terakhir dibaca). `CLAUDE.md` tidak ikut Git (ada di `.git/info/exclude`), jadi catatan pengecualian yang ditambahkan di sana hanya berlaku di laptop ini.

## Keputusan yang sudah diambil

| Hal | Keputusan | Alasan |
|---|---|---|
| Bentuk | Sandi tetap, Google tambahan | Google bisa gagal (browser dalam aplikasi, jaringan stan). Plan C (Vercel + Supabase) hanya punya jalur sandi. |
| Kunci akun Google | `sub` dari token, bukan email | Email bisa berubah. `sub` tetap. |
| Email sudah punya sandi (kebijakan B) | Tolak. Pengguna masuk dengan sandi. | Email di jalur sandi tidak diverifikasi. Menautkan akun membuka pembajakan akun. |
| Kebijakan A (tautkan akun lama) | Tidak dikerjakan | Hanya aman untuk Gmail atau akun dengan `hd`, dan menghapus sandi lama. |
| Verifikasi token | Tanpa pustaka. `openssl_verify` RS256 dengan kunci publik Google | Tanpa dependensi baru. Pendek dan bisa diuji dengan token palsu. |
| Tombol | Muncul hanya bila `VITE_GOOGLE_CLIENT_ID` terisi dan `VITE_DATA_SOURCE=php` | Mock dan Supabase tidak punya aksi Google. |
| Skrip Google gagal dimuat | Tombol hilang, form sandi tetap jalan | Hari H tidak boleh bergantung pada Google. |
| Teks UI baru | [USULAN], satu objek pesan | Belum ada frame Figma. |
| Cookie sesi lebih lama | Tidak dikerjakan | Perangkat bersama di stan tetap masuk untuk orang berikutnya. |
| Daftar akun demo | Tanpa sandi di repo | Repo bisa dilihat orang lain. Sandi dicatat di kertas atau catatan pribadi. |
| Cabang | `google-login`, dibuat Gusti sebelum commit pertama Google. Digabung ke `main` lewat PR #1 (13 Des 2026, 14.27) | Gusti memutuskan progres dijadikan ke `main` (13 Des 2026, 18.31). Usulan tanggal batas 28 Des 2026 tidak berlaku lagi. Bila Google gagal diuji, matikan dengan mengosongkan `GOOGLE_CLIENT_ID`. |
| Kunci publik Google | Sertifikat dari `https://www.googleapis.com/oauth2/v1/certs`, cache satu jam di berkas sementara. `kid` yang belum dikenal memicu ambil ulang, paling cepat tiap 60 detik. Google tidak terjangkau: cache lama dipakai. | Format sudah dicek (objek `kid` ke sertifikat PEM). Tanpa pustaka. |
| Bahasa tombol | `hl=id` di URL skrip | Dokumen Google: bahasa diatur lewat `hl` dan `locale`. Teramati 13 Des 2026 malam: `hl` saja belum cukup (tombol berbahasa Inggris di peramban berbahasa Inggris). Usulan `locale: 'id'` ada di butir 8 keputusan. Dokumen yang sama bilang ukuran tombol bisa berbeda tiap bahasa. |
| Penjaga skema | `CHECK chk_pengguna_masuk`: akun harus punya sandi atau `google_sub` | Mencegah baris tanpa cara masuk. |
| Kode galat baru | `auth/account-exists-with-different-credential`, `auth/use-google`, `auth/invalid-google-token`, `auth/google-unavailable` | Ada di `backend/lib/` dan `ERROR_CODES` (`src/services/errors.js`). |

## Keputusan yang menunggu Gusti

1. **Teks UI Google.** Buat frame Figma, atau setujui teks [USULAN] di `AuthView.vue`.
2. **Tinggi tombol Google.** Tombol resmi dirender Google dan tidak mengikuti token. Halaman referensi Google tidak menyebut tingginya dalam piksel. **Terukur 13 Des 2026 di situs hidup: tombol terlihat setinggi 40 px** (iframe 44 px dengan tepi kosong 2 px di atas dan bawah; lebar 350 px di layar 390, 400 px di layar 1440). Wadah tombol sudah `min-height: 44px`, tetapi area yang bisa diketuk tetap iframe Google. Jadi aturan 13 terlanggar sebesar 4 px: terima sebagai pengecualian, atau pakai tombol sendiri (butuh client secret dan alur kode, lebih besar).
3. **Persetujuan Catatan Perubahan 9, dan satu beda dengan kode.** Teks butir 9 (bagian "Penautan akun") menulis bahwa akun sandi dengan email yang sama **ditautkan** ke Google (kebijakan A). Kode memakai kebijakan B: akun itu **ditolak** dan pemain masuk dengan sandinya. Satu saran perbaikan teks sudah diletakkan di Doc (kartu `sg_mos8b52vms`, belum diterima). Kelompok perlu tahu beda ini sebelum menyetujui. Teks "belum dikodekan" di Doc sengaja belum diubah (lihat bagian "Sinkron dokumen").
4. **Baris 86 `docs/keputusan-aturan.md`.** Tertulis: room `berjalan` yang tidak pernah dibuka lagi dibiarkan tanpa poin. Kode (`aksi_riwayat_saya`) menyelesaikan room itu. Usulan: ubah dokumen mengikuti kode. Belum diubah.
5. **Teks di halaman Landing bagian `#data`** (daftar data yang disimpan). Akun Google menyimpan juga ID akun Google. Teks itu dari Figma, jadi belum diubah. Halaman Daftar sudah punya catatan [USULAN] sendiri di bawah tombol Google.
6. **Aturan 11 CLAUDE.md.** Catatan pengecualian sementara sudah ditambahkan di laptop ini. Setelah kelompok setuju, ubah aturannya dengan benar atau hapus catatannya.
7. **Publish app (status Google Auth Platform).** Saat ini Testing. Dokumen Google: aplikasi Testing yang hanya meminta scope dasar (`openid`, `email`, `profile`) bisa dimasuki siapa saja, tetapi pengguna melihat layar peringatan bahwa aplikasi sedang diuji. Aplikasi Published tanpa verifikasi merek: siapa saja bisa masuk, nama dan logo tidak tampil, dan peringatan serta batas 100 pengguna berlaku untuk scope sensitif atau terbatas. Kita tidak memakai scope itu, tetapi itu kesimpulan dari tabel Google, belum diuji. Usulan: Publish setelah uji dengan akun penguji lolos. Isi homepage `https://fokusbareng.my.id` dan privacy `https://fokusbareng.my.id/#data` (belum pasti diterima Console), tambahkan `fokusbareng.my.id` di Authorized domains bila diminta, lalu uji sekali dengan akun di luar daftar Test users. Verifikasi merek (2 sampai 3 hari kerja) opsional dan memunculkan nama dan logo.
8. **Bahasa tombol Google.** `hl=id` di URL skrip belum cukup: tombol tampil berbahasa Inggris di peramban berbahasa Inggris (teramati 13 Des 2026 malam, Mac dan Android). Dokumen Google meminta `locale` di `renderButton` juga. Usulan: tambah `locale: 'id',` di `src/components/auth/GoogleSignInButton.vue` (objek `gsi.renderButton`, di bawah `text: props.text,`) dan perbaiki komentar di atas berkas itu (tertulis hanya tema, bentuk, dan lebar yang bisa diatur). Tidak ada tes yang menyentuh opsi ini. Perlu build ulang image `web`. Belum dipasang, menunggu persetujuan Gusti. Belum terbukti bahwa tombol personal ikut jadi Indonesia.

## Daftar tugas

### A. Reset sandi dan akun demo

- [x] A1. Resep reset di `docs/runbook-expo.md` bagian 8: satu perintah `docker compose exec -T web php -r '...'` memakai `backend/lib/db.php`, prepared statement, dan `--` sebelum argumen. Hash tidak perlu disalin. Ikut menghapus berkas pembatas masuk.
- [x] A2. Resep diuji verbatim (jalur `/var/www/backend` diganti jalur uji) di PHP 8.3 + MySQL 8.0: akun terkunci 5 salah, reset dengan email campur huruf besar dan spasi, sandi baru masuk, sandi lama ditolak, email tak dikenal `0 akun diubah.`, sandi pendek ditolak tanpa mengubah apa pun, sandi berawalan `-` dan berisi `$` jalan. **Belum dijalankan lewat Docker asli.**
- [x] A3. Tabel akun demo di runbook, tanpa sandi.

### B. Google login

- [x] B1. `database/fokusbareng.sql` (`google_sub` unik, `kata_sandi` NULL, `CHECK chk_pengguna_masuk`) dan `database/migrasi-google-login.sql`. Diuji: data lama utuh, akun Google tanpa sandi bisa dibuat, baris tanpa cara masuk ditolak, `google_sub` ganda ditolak, banyak akun sandi (`google_sub` NULL) boleh, migrasi dua kali berhenti dengan galat tanpa mengubah data. Skema hasil migrasi sama persis dengan skema segar.
- [x] B2. `backend/lib/google.php`: `verifikasi_token_google` (hanya RS256, `kid`, tanda tangan, `iss`, `aud`, `exp`, `nbf`, `email_verified`, `sub`, batas 4096 byte) dan `kunci_google` (cache dan ambil ulang). Logika ambil ulang dan cache diuji 11 skenario dengan server lokal (tidak diuji ke Google asli).
- [x] B3. `aksi_masuk_google` di `backend/lib/auth.php`; `masuk_google` ada di `DAFTAR_AKSI` **dan** `AKSI_AKUN` (`backend/api/index.php`); `GOOGLE_CLIENT_ID` di `backend/config.php`. Diuji lewat HTTP sungguhan (`php -S`): cookie sesi terbit dan bertahan di `aksi=sesi`, keluar mengosongkan sesi.
- [x] B4. `aksi_masuk` dan `aksi_daftar` membalas `auth/use-google` untuk akun tanpa sandi (tidak membaca `google_sub`).
- [x] B5. `backend/tests/uji_google.php`: 10 uji lolos, 18 token palsu atau rusak ditolak. 15 mutasi sengaja (cek `aud`, `iss`, `exp`, tanda tangan, kebijakan B, penjaga sandi NULL, daftar aksi, dan lainnya) semuanya tertangkap. Ikut dijalankan `tests/phpApi.test.js`.
- [x] B6. Front end: `signInWithGoogle` (`src/services/php/index.js`, `src/services/index.js`), kode galat baru di `src/services/errors.js`, pemuat skrip `src/lib/googleIdentity.js` (rencana awal: composable `useGoogleSignIn.js`, diganti modul biasa).
- [x] B7. `src/components/auth/GoogleSignInButton.vue` (pemisah "atau", tombol, catatan data di halaman Daftar) dan sambungan di `src/views/AuthView.vue`. Teks [USULAN] ada di objek `MESSAGES` dan di komponen tombol.
- [x] B8. `tests/googleIdentity.test.js` (6 uji; 5 mutasi tertangkap). `npm test`: 109 lolos, 3 uji PHP dilewati di VM tanpa PHP (lolos di cloud). `npm run build` lolos tanpa dan dengan Client ID. Tanpa Client ID, kode Google tidak masuk ke bundel sama sekali.
- [x] B9. `Dockerfile` (ARG `VITE_GOOGLE_CLIENT_ID`), `docker-compose.yml` (build arg dan `GOOGLE_CLIENT_ID` ke `web`; YAML dicek), `.env.example`, `backend/.env.example`.
- [x] B10. `docs/runbook-expo.md` bagian 9, `backend/README.md` (bagian Login Google dan uji), catatan di CLAUDE.md (hanya lokal).
- [x] B11. Cek tampilan di lebar 390 dan 1440 dan **ukur tinggi tombol Google**. Selesai 13 Des 2026 (sore) di situs hidup dengan Client ID asli, tema gelap, tanpa klik Google. Hasil: satu tombol, tinggi terlihat **40 px** (iframe 44 px), lebar 350 px di layar 390 dan 400 px di layar 1440, tanpa kotak putih, tidak meluap (lebar dokumen sama dengan lebar layar), konsol kosong. Fokus keyboard (diperiksa di layar 390, halaman Daftar): Tab dari kolom sandi sampai ke tombol Google dalam 3 langkah, dan cincin fokus biru terlihat. Teks tombol: "Login dengan Google" di tab Masuk, "Daftar dengan Google" di tab Daftar. Belum diperiksa: galat dari server di `formError` (butuh klik Google asli).

### C. Selesai

- [x] Rencana ini ditulis (13 Des 2026).
- [x] A1 sampai B10 dikerjakan dan diuji (13 Des 2026).

## Berkas yang berubah (sudah di-commit dan digabung ke `main`)

Baru: `backend/lib/google.php`, `backend/tests/uji_google.php`, `database/migrasi-google-login.sql`, `src/lib/googleIdentity.js`, `src/components/auth/GoogleSignInButton.vue`, `tests/googleIdentity.test.js`, `docs/rencana-google-login.md`.
Diubah: `backend/api/index.php`, `backend/config.php`, `backend/lib/auth.php`, `backend/.env.example`, `backend/README.md`, `database/fokusbareng.sql`, `docs/runbook-expo.md`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`, `src/services/errors.js`, `src/services/index.js`, `src/services/php/index.js`, `src/views/AuthView.vue`, `tests/phpApi.test.js`.
Hanya lokal (tidak ikut Git): `CLAUDE.md`.

## Bagian Gusti (Claude tidak bisa mengerjakan)

1. Sudah: cabang `google-login`, commit `992fb48`, push ke `fokusbareng` (13 Des 2026).
2. Google Cloud: **sudah** (13 Des 2026). Project `fokusbareng`, Branding (nama FokusBareng, domain `fokusbareng.my.id`), Audience External dengan status **Testing**, client Web application `FokusBareng Web`. Authorized JavaScript origins: `https://fokusbareng.my.id`, `https://www.fokusbareng.my.id`, `http://localhost`, `http://localhost:5173`. Sisa: tombol **Publish app** terkunci sampai URL homepage dan URL privacy policy diisi di Branding. Dokumen Google berbeda soal apakah Testing sudah cukup, jadi uji dulu dengan akun yang bukan pemilik project (runbook bagian 9). Publish hanya bila uji gagal atau peringatannya mengganggu. Google bisa butuh 5 menit sampai beberapa jam untuk menerima origin baru.
3. Isi `.env` milikmu sendiri: `GOOGLE_CLIENT_ID=<Client ID>`. Client ID bukan rahasia. Tidak ada secret yang dipakai.
4. Uji manual di 4 browser: Chrome desktop, Safari iPhone, Chrome Android, dan satu browser dalam aplikasi (misalnya dari WhatsApp atau Instagram).
5. Tambah `aksi=masuk_google` ke aturan rate limit Cloudflare.
6. Bila CSP ditambah nanti: izinkan domain Google, atau tombol hilang diam-diam.

## Urutan deploy (setelah semua tugas B selesai)

1. Commit dan push ke `main` (keputusan 13 Des 2026: progres dijadikan ke `main`).
2. Cadangkan database (runbook bagian 5).
3. Jalankan `database/migrasi-google-login.sql` pada volume yang berjalan (perintahnya di `docs/runbook-expo.md` bagian 9). Cukup sekali. Menjalankannya dua kali menghasilkan galat "Duplicate check constraint name" dan tidak mengubah data. Selama `GOOGLE_CLIENT_ID` kosong, urutan migrasi dan image tidak penting: kode lama dan baru sama-sama jalan di skema lama maupun baru. Bila ID sudah diisi tetapi migrasi belum jalan, `masuk_google` membalas 503 `unavailable`.
4. Isi `GOOGLE_CLIENT_ID` di `.env`.
5. `docker compose --profile tunnel up -d --build web db tunnel`.
6. Uji di 4 browser.
7. Tambah `aksi=masuk_google` ke aturan Cloudflare.
8. Bila ada masalah: kosongkan `GOOGLE_CLIENT_ID` dan build ulang. Tombol hilang, jalur sandi tetap jalan.

## Sinkron dokumen setelah gabung ke `main`

Teks "belum dikodekan" sudah salah sejak cabang `google-login` digabung ke `main` (PR #1, 13 Des 2026, 14.27). Ubah lewat saran di Doc Catatan Perubahan:

- Judul butir 9: "... belum dikodekan".
- Paragraf Ringkasan: "Perubahan ke-9 ... belum dikodekan".
- Baris 9 di tabel Daftar perubahan: "Disetujui kelompok, belum dikodekan".
- Butir 9, "Status": "Belum ada kode untuk fitur ini."
- Butir 9, "Syarat sebelum dikodekan": maksudnya sebelum dinyalakan. Migrasi skema dan OAuth client masih berlaku.
- `CLAUDE.md` (lokal): ganti catatan pengecualian di aturan 11 dengan aturan yang benar, atau hapus catatannya.

Bila Google dibatalkan (kodenya sudah di `main`): tulis di butir 9 bahwa fitur ditunda, tolak saran `sg_mos8b52vms`, dan hapus catatan pengecualian di `CLAUDE.md`.

## Uji

- PHP: lihat `backend/README.md` bagian uji. `backend/tests/uji_api.php` (20 lolos), `backend/tests/uji_google.php` (10 lolos), `backend/tests/uji-wasit.mjs` (sama di 2400 titik waktu). Hasil 13 Des 2026 di PHP 8.3 dan MySQL 8.0. Uji Google butuh kolom `google_sub`; tanpa itu ia berhenti dengan pesan yang menyebut skrip migrasi.
- JS: `npm test` dan `npm run build`.
- Manual: 4 browser di atas, di `https://fokusbareng.my.id`.
- Cek database sebelum dan sesudah tiap uji Google (dari folder proyek, container `db` harus jalan): `docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng -e "SELECT COUNT(*) AS akun, SUM(google_sub IS NOT NULL) AS akun_google, SUM(kata_sandi IS NULL) AS tanpa_sandi FROM pengguna"'`. Pada 13 Des 2026 pukul 17.17 ada 3 akun. Bila tak ada akun lain sejak itu, hasil setelah uji pertama adalah `4 / 1 / 1`, dan tidak berubah setelah masuk ulang.

## Risiko dan batas

- Google memblokir permintaan OAuth di webview tertanam. Tautan undangan sering dibuka dari chat. Belum diuji.
- Tanpa `nonce`: token yang bocor bisa dipakai ulang sampai kedaluwarsa (sekitar 1 jam). `shortcut: tanpa nonce, naik ke nonce dari server bila ada ancaman nyata.`
- Kunci publik Google diambil dari container lewat HTTPS keluar. Bila gagal, `masuk_google` menolak. Jalur sandi tetap jalan.
- Kebijakan B: akun sandi lama tidak pulih lewat Google. Hanya reset oleh pengelola.
- Email di jalur sandi tidak diverifikasi. Orang yang mendaftar dengan email milik orang lain (belum terdaftar) membuat pemilik aslinya ditolak saat menekan Google (`account-exists-with-different-credential`). Itu gangguan, bukan pembajakan. Pengelola bisa mereset atau menghapus akunnya.
- Plan C (Vercel + Supabase) tidak punya Google.
- Tampilan tombol dilihat 13 Des 2026 di situs hidup (hasil di B11) dan lewat satu login asli di Chrome Mac (lihat Status). Yang belum terverifikasi: ada tidaknya layar peringatan Testing (tidak ada fotonya), waktu tombol muncul di jaringan biasa, Safari iPhone, dan klik di Chrome Android. Bahasa tombol mengikuti peramban pengunjung (teramati: Inggris) sampai `locale` dipasang (butir 8).
- Tombol personal menampilkan nama dan email pemilik sesi Google di peramban itu. Di expo, laptop demo yang masuk ke akun Google pribadi menampilkannya ke pengunjung. Pakai profil Chrome khusus demo atau jendela Tamu.
- Di ponsel, jarak baris paragraf kedua di halaman Daftar lebih longgar karena `.auth__data-link` memakai `min-height: var(--tap-min)` (aturan 13). Bukan bug Google. Cocokkan dengan Figma bila mengganggu.
- Lebar tombol dihitung sekali saat digambar (`shortcut:` di komponen). Memutar layar di ponsel tidak menggambar ulang.
- Dua permintaan pertama yang bersamaan untuk akun Google baru yang sama bisa memicu galat unik sekali (400 `invalid-argument`). Pengguna menekan lagi. Ada `shortcut:` di `aksi_masuk_google`.
- Bila Google tidak terjangkau dan ada token dengan `kid` asing berulang, tiap permintaan mencoba ambil ulang kunci (batas waktu 3 detik). Aturan rate limit Cloudflare menahan ini.
- Skrip `accounts.google.com/gsi/client` dimuat di peramban hanya saat Client ID terisi. Itu dependensi runtime dari luar (bukan paket npm). CLAUDE.md meminta persetujuan untuk dependensi baru.
- Uji PHP memakai `openssl_pkey_new`. Bila PHP bawaan MAMP gagal membuat kunci (tidak menemukan `openssl.cnf`), `uji_google.php` berhenti dengan pesan galat OpenSSL.
- Resep reset sandi dan daftar akun demo (runbook bagian 7 dan 8) tidak bergantung pada Google, tetapi masuk ke `main` bersama kode Google (PR #1). Cara paling murah mematikan Google: kosongkan `GOOGLE_CLIENT_ID` dan build ulang. Tombol hilang, jalur sandi tetap jalan. Menghapus kodenya dari `main` perlu commit baru yang membuang kode Google, dan bagian 7 dan 8 runbook harus tetap ada.

## Cara melanjutkan

1. Baca `CLAUDE.md` dan berkas ini.
2. Jalankan `git status`. Cocokkan dengan centang di sini.
3. Lanjut dari tugas pertama yang belum dicentang. Satu tugas, satu langkah. Perbarui centang.
4. Sebelum menyatakan selesai: `npm run build`, `npm test`, tes PHP, dan ringkasan 3 sampai 5 kalimat.
