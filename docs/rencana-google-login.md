# Rencana lanjutan: Google login dan reset sandi

Dibuat 13 Des 2026 (WIB). Berkas ini adalah catatan kerja, bukan dokumen resmi.
Sesi berikutnya cukup membaca berkas ini, lalu lanjut dari tugas pertama yang belum dicentang.
Perbarui centang dan bagian "Status" setiap kali satu tugas selesai.

## Status

- Perbaikan audit 13 Des sudah di-commit (4 commit, terakhir `6b4e6af`). Pohon kerja bersih saat rencana ini ditulis, cabang `main`.
- Dicek 13 Des 2026 (sore): 4 commit perbaikan audit ada di `fokusbareng/google-login` (sebagai induk commit Google) tetapi **belum** di `fokusbareng/main` (remote `main` masih `a60fb70`). Untuk menaruhnya di `main` tanpa Google: `git push fokusbareng main` (maju biasa, tanpa `--force`).
- **Diperbarui 13 Des 2026 (sore):** tugas A1 sampai A3 dan B1 sampai B10 selesai dan lolos uji otomatis. **B11 (cek tampilan, tinggi tombol Google) belum.** Belum ada Client ID, jadi tombol Google belum pernah tampil.
- Gusti sudah membuat cabang `google-login`, commit `992fb48`, dan push ke remote `fokusbareng` (13 Des 2026 sore). Perubahan sesudahnya (langkah cek kunci di runbook, catatan ini) belum di-commit.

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
| Cabang | `google-login`, dibuat Gusti sebelum commit pertama Google | Bila lewat tanggal batas (usulan 28 Des 2026), cabang tidak digabung ke `main`. |
| Kunci publik Google | Sertifikat dari `https://www.googleapis.com/oauth2/v1/certs`, cache satu jam di berkas sementara. `kid` yang belum dikenal memicu ambil ulang, paling cepat tiap 60 detik. Google tidak terjangkau: cache lama dipakai. | Format sudah dicek (objek `kid` ke sertifikat PEM). Tanpa pustaka. |
| Bahasa tombol | `hl=id` di URL skrip | Dokumen Google: bahasa diatur lewat `hl`. Dokumen yang sama bilang ukuran tombol bisa berbeda tiap bahasa. |
| Penjaga skema | `CHECK chk_pengguna_masuk`: akun harus punya sandi atau `google_sub` | Mencegah baris tanpa cara masuk. |
| Kode galat baru | `auth/account-exists-with-different-credential`, `auth/use-google`, `auth/invalid-google-token`, `auth/google-unavailable` | Ada di `backend/lib/` dan `ERROR_CODES` (`src/services/errors.js`). |

## Keputusan yang menunggu Gusti

1. **Teks UI Google.** Buat frame Figma, atau setujui teks [USULAN] di `AuthView.vue`.
2. **Tinggi tombol Google.** Tombol resmi dirender Google dan tidak mengikuti token. Halaman referensi Google tidak menyebut tingginya dalam piksel, jadi harus diukur di peramban (jangan menganggap 40 px). Wadah tombol sudah `min-height: 44px`, tetapi area yang bisa diketuk tetap iframe Google. Bila di bawah 44 px, aturan 13 terlanggar: terima sebagai pengecualian, atau pakai tombol sendiri (butuh client secret dan alur kode, lebih besar).
3. **Persetujuan Catatan Perubahan 9, dan satu beda dengan kode.** Teks butir 9 (bagian "Penautan akun") menulis bahwa akun sandi dengan email yang sama **ditautkan** ke Google (kebijakan A). Kode memakai kebijakan B: akun itu **ditolak** dan pemain masuk dengan sandinya. Satu saran perbaikan teks sudah diletakkan di Doc (kartu `sg_mos8b52vms`, belum diterima). Kelompok perlu tahu beda ini sebelum menyetujui. Teks "belum dikodekan" di Doc sengaja belum diubah (lihat bagian "Sinkron dokumen").
4. **Baris 86 `docs/keputusan-aturan.md`.** Tertulis: room `berjalan` yang tidak pernah dibuka lagi dibiarkan tanpa poin. Kode (`aksi_riwayat_saya`) menyelesaikan room itu. Usulan: ubah dokumen mengikuti kode. Belum diubah.
5. **Tanggal batas cabang.** Usulan 28 Des 2026.
6. **Teks di halaman Landing bagian `#data`** (daftar data yang disimpan). Akun Google menyimpan juga ID akun Google. Teks itu dari Figma, jadi belum diubah. Halaman Daftar sudah punya catatan [USULAN] sendiri di bawah tombol Google.
7. **Aturan 11 CLAUDE.md.** Catatan pengecualian sementara sudah ditambahkan di laptop ini. Setelah kelompok setuju, ubah aturannya dengan benar atau hapus catatannya.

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
- [ ] B11. Cek tampilan di lebar 390 dan 1440 dan **ukur tinggi tombol Google**. Butuh Client ID asli: tombol dirender Google dari `accounts.google.com`, tidak bisa ditiru di cloud. Dicoba 13 Des 2026 tanpa Client ID asli: dengan ID palsu Google tidak menggambar tombol (iframe tetap 0x0), halaman konfigurator Google tidak membuka iframe-nya untuk diukur, dan dokumentasi Google tidak menyebut tinggi tombol dalam piksel. Jadi pengukuran butuh Client ID asli. Periksa juga: tidak ada kotak putih di sekitar tombol pada tema gelap (`color-scheme: light` dipasang di wadahnya, belum dilihat), tombol tidak meluap di 390 px, dan galat dari server tampil di `formError`.

### C. Selesai

- [x] Rencana ini ditulis (13 Des 2026).
- [x] A1 sampai B10 dikerjakan dan diuji (13 Des 2026).

## Berkas yang berubah (belum di-commit)

Baru: `backend/lib/google.php`, `backend/tests/uji_google.php`, `database/migrasi-google-login.sql`, `src/lib/googleIdentity.js`, `src/components/auth/GoogleSignInButton.vue`, `tests/googleIdentity.test.js`, `docs/rencana-google-login.md`.
Diubah: `backend/api/index.php`, `backend/config.php`, `backend/lib/auth.php`, `backend/.env.example`, `backend/README.md`, `database/fokusbareng.sql`, `docs/runbook-expo.md`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`, `src/services/errors.js`, `src/services/index.js`, `src/services/php/index.js`, `src/views/AuthView.vue`, `tests/phpApi.test.js`.
Hanya lokal (tidak ikut Git): `CLAUDE.md`.

## Bagian Gusti (Claude tidak bisa mengerjakan)

1. Sudah: cabang `google-login`, commit `992fb48`, push ke `fokusbareng` (13 Des 2026).
2. Google Cloud (sekitar 15 menit): Google Auth Platform, isi Branding dan Audience (External), buat OAuth client tipe Web application. Authorized JavaScript origins: `https://fokusbareng.my.id`, `https://www.fokusbareng.my.id`, `http://localhost`, `http://localhost:5173`. Ubah Audience ke In production sebelum hari H.
3. Isi `.env` milikmu sendiri: `GOOGLE_CLIENT_ID=<Client ID>`. Client ID bukan rahasia. Tidak ada secret yang dipakai.
4. Uji manual di 4 browser: Chrome desktop, Safari iPhone, Chrome Android, dan satu browser dalam aplikasi (misalnya dari WhatsApp atau Instagram).
5. Tambah `aksi=masuk_google` ke aturan rate limit Cloudflare.
6. Bila CSP ditambah nanti: izinkan domain Google, atau tombol hilang diam-diam.

## Urutan deploy (setelah semua tugas B selesai)

1. Commit di cabang `google-login`.
2. Cadangkan database (runbook bagian 5).
3. Jalankan `database/migrasi-google-login.sql` pada volume yang berjalan (perintahnya di `docs/runbook-expo.md` bagian 9). Cukup sekali. Menjalankannya dua kali menghasilkan galat "Duplicate check constraint name" dan tidak mengubah data. Selama `GOOGLE_CLIENT_ID` kosong, urutan migrasi dan image tidak penting: kode lama dan baru sama-sama jalan di skema lama maupun baru. Bila ID sudah diisi tetapi migrasi belum jalan, `masuk_google` membalas 503 `unavailable`.
4. Isi `GOOGLE_CLIENT_ID` di `.env`.
5. `docker compose --profile tunnel up -d --build web db tunnel`.
6. Uji di 4 browser.
7. Tambah `aksi=masuk_google` ke aturan Cloudflare.
8. Bila ada masalah: kosongkan `GOOGLE_CLIENT_ID` dan build ulang. Tombol hilang, jalur sandi tetap jalan.

## Sinkron dokumen setelah gabung ke `main`

Teks "belum dikodekan" menjadi salah setelah cabang `google-login` digabung. Sebelum itu teks tersebut masih benar untuk repo resmi, jadi jangan diubah dulu. Ubah lewat saran di Doc Catatan Perubahan:

- Judul butir 9: "... belum dikodekan".
- Paragraf Ringkasan: "Perubahan ke-9 ... belum dikodekan".
- Baris 9 di tabel Daftar perubahan: "Disetujui kelompok, belum dikodekan".
- Butir 9, "Status": "Belum ada kode untuk fitur ini."
- Butir 9, "Syarat sebelum dikodekan": maksudnya sebelum dinyalakan. Migrasi skema dan OAuth client masih berlaku.
- `CLAUDE.md` (lokal): ganti catatan pengecualian di aturan 11 dengan aturan yang benar, atau hapus catatannya.

Bila cabang dibatalkan: tulis di butir 9 bahwa fitur ditunda, tolak saran `sg_mos8b52vms`, dan hapus catatan pengecualian di `CLAUDE.md`.

## Uji

- PHP: lihat `backend/README.md` bagian uji. `backend/tests/uji_api.php` (20 lolos), `backend/tests/uji_google.php` (10 lolos), `backend/tests/uji-wasit.mjs` (sama di 2400 titik waktu). Hasil 13 Des 2026 di PHP 8.3 dan MySQL 8.0. Uji Google butuh kolom `google_sub`; tanpa itu ia berhenti dengan pesan yang menyebut skrip migrasi.
- JS: `npm test` dan `npm run build`.
- Manual: 4 browser di atas, di `https://fokusbareng.my.id`.

## Risiko dan batas

- Google memblokir permintaan OAuth di webview tertanam. Tautan undangan sering dibuka dari chat. Belum diuji.
- Tanpa `nonce`: token yang bocor bisa dipakai ulang sampai kedaluwarsa (sekitar 1 jam). `shortcut: tanpa nonce, naik ke nonce dari server bila ada ancaman nyata.`
- Kunci publik Google diambil dari container lewat HTTPS keluar. Bila gagal, `masuk_google` menolak. Jalur sandi tetap jalan.
- Kebijakan B: akun sandi lama tidak pulih lewat Google. Hanya reset oleh pengelola.
- Email di jalur sandi tidak diverifikasi. Orang yang mendaftar dengan email milik orang lain (belum terdaftar) membuat pemilik aslinya ditolak saat menekan Google (`account-exists-with-different-credential`). Itu gangguan, bukan pembajakan. Pengelola bisa mereset atau menghapus akunnya.
- Plan C (Vercel + Supabase) tidak punya Google.
- Tampilan tombol belum pernah dilihat (tidak ada Client ID). Yang belum terverifikasi: tinggi, lebar, bahasa (`hl=id`), dan kotak putih di tema gelap.
- Lebar tombol dihitung sekali saat digambar (`shortcut:` di komponen). Memutar layar di ponsel tidak menggambar ulang.
- Dua permintaan pertama yang bersamaan untuk akun Google baru yang sama bisa memicu galat unik sekali (400 `invalid-argument`). Pengguna menekan lagi. Ada `shortcut:` di `aksi_masuk_google`.
- Bila Google tidak terjangkau dan ada token dengan `kid` asing berulang, tiap permintaan mencoba ambil ulang kunci (batas waktu 3 detik). Aturan rate limit Cloudflare menahan ini.
- Skrip `accounts.google.com/gsi/client` dimuat di peramban hanya saat Client ID terisi. Itu dependensi runtime dari luar (bukan paket npm). CLAUDE.md meminta persetujuan untuk dependensi baru.
- Uji PHP memakai `openssl_pkey_new`. Bila PHP bawaan MAMP gagal membuat kunci (tidak menemukan `openssl.cnf`), `uji_google.php` berhenti dengan pesan galat OpenSSL.
- Resep reset sandi dan daftar akun demo (runbook bagian 7 dan 8) tidak bergantung pada Google, tetapi ikut berada di cabang `google-login`. Bila cabang dibatalkan: di `main` jalankan `git checkout google-login -- docs/runbook-expo.md`, lalu hapus bagian 9 dan semua sebutan Google di bagian lain (`grep -n -i google docs/runbook-expo.md`).

## Cara melanjutkan

1. Baca `CLAUDE.md` dan berkas ini.
2. Jalankan `git status`. Cocokkan dengan centang di sini.
3. Lanjut dari tugas pertama yang belum dicentang. Satu tugas, satu langkah. Perbarui centang.
4. Sebelum menyatakan selesai: `npm run build`, `npm test`, tes PHP, dan ringkasan 3 sampai 5 kalimat.
