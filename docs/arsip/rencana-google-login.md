> **Arsip perencanaan.** Untuk konfigurasi aktif, lihat [panduan backend](../../backend/README.md).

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
  - **Belum:** semuanya ada di bagian D di bawah (D4 sampai D6 dan D8 sampai D10; D1 sampai D3 dan D11 terbukti, D7 sudah dicek), dengan cara uji dan hasil yang benar.
  - Gusti mematikan Docker 13 Des 2026 sekitar 19.17 (keluar rumah). Cek `docker compose --profile tunnel ps` sebelum menguji, lalu nyalakan lagi dengan runbook bagian 2.
- **Diperbarui 14 Des 2026:** butir 8 dipasang: `locale: 'id'` di `src/components/auth/GoogleSignInButton.vue` (commit `b9f8681`). `npm test` 109 lolos dan 3 dilewati (PHP). Dua build lolos, dan opsi `locale` masuk bundel hanya bila Client ID terisi. Jalur galat penolakan dilacak di kode (D5 dan D6). Uji nyata yang tersisa butuh Docker, akun, dan perangkat Gusti: lihat bagian D.
- **Diperbarui 14 Des 2026 (siang):** Gusti menyalakan Docker. Claude membuktikan lewat peramban bawaan: image `web` sudah dibangun ulang (D1), `masuk_google` aktif di server, dan `locale` dipatuhi tombol non-personal. D3 terbukti sesudahnya lewat Claude in Chrome di Chrome Mac Gusti: tombol personal tampil "Login sebagai Gusti" (bahasa utama Chrome `en-US`, iframe `hl=id`). D2 dijalankan Gusti sekitar pukul 14.11: hasil `5 / 2 / 2`, satu akun Google lebih banyak dari perkiraan `4 / 1 / 1` (asalnya jelas: dua akun Google milik Gusti sendiri, lihat D2). D7 dan D11 dicek sesudahnya lewat Claude in Chrome (hanya baca): Audience berstatus Testing dengan Test users kosong, dan aturan rate limit Cloudflare belum ada (lihat D7 dan D11). Gusti lalu mengizinkan satu aturan rate limit. Cloudflare menolak ekspresi `aksi` di aturan rate limit paket Free, jadi Claude memakai dua aturan, dan Gusti menyetujuinya. Keduanya sudah dibuat, dibaca ulang, dan diuji sekitar pukul 15.15 WIB lewat peramban bawaan: URL Rewrite `Cap rl untuk aksi sensitif` dan rate limit `Batas laju aksi sensitif` (lihat D11). D11 selesai. Tersisa: D4 sampai D6 dan D8 sampai D10 (akun dan perangkat Gusti).
- **Diperbarui 14 Des 2026 (sore):** Gusti menjawab pertanyaan di Doc Catatan Perubahan. Login Google adalah keputusannya sendiri, dan kelompok belum menyetujui. Catatan lama bahwa kelompok sudah setuju diganti. Saran untuk butir 9 sudah diletakkan di Doc: status "sudah dikodekan", syarat sebelum dipakai di expo, tanggal di bawah judul, dan alasan fitur. Ada juga saran untuk alasan perubahan 1 dan 2, daftar pertanyaan terbuka, dan baris klien di tabel persetujuan. Semuanya menunggu diterima di Doc, bersama saran `sg_mos8b52vms`. Lihat "Sinkron dokumen".

## Tujuan

- Pengunjung expo boleh masuk dengan **email dan sandi** atau dengan **Google**. Jalur sandi tidak berubah.
- Pengelola bisa mereset sandi akun yang lupa sandi dengan satu perintah.
- Alasan menambah Google: daftar lebih cepat di ponsel. Google **bukan** solusi lupa sandi. Pengunjung yang daftar dengan sandi lalu lupa tetap perlu reset oleh pengelola.

## Aturan kerja untuk bagian ini

- Folder ini dipakai untuk build Docker. `docker compose up --build` membaca berkas yang belum di-commit. Karena itu semua perubahan Google dibuat **tidak aktif** sampai `GOOGLE_CLIENT_ID` diisi. Tanpa ID itu, tombol tidak muncul dan aksi `masuk_google` menolak.
- Kode untuk jalur sandi tidak boleh memakai kolom `google_sub`. Hanya `masuk_google` yang memakainya. Dengan begitu image baru tetap jalan di database lama sebelum migrasi.
- Gusti yang commit dan push. Jangan menyentuh `.env`.
- Teks UI baru berstatus **[USULAN]** dan disimpan di satu objek pesan, karena belum ada frame Figma (aturan 8). Jangan mengubah Figma tanpa izin.
- Aturan 11 CLAUDE.md melarang fitur baru. Google login berjalan atas perintah Gusti (13 Des 2026), tetapi kelompok belum menyetujui (menurut Gusti, 14 Des 2026), dan tabel persetujuan di Catatan Perubahan 9 masih "Menunggu". `CLAUDE.md` tidak ikut Git (ada di `.git/info/exclude`), jadi catatan pengecualian yang ditambahkan di sana hanya berlaku di laptop ini.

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
| Bahasa tombol | `hl=id` di URL skrip dan `locale: 'id'` di `renderButton` | Dokumen Google: bahasa diatur lewat `hl` dan `locale`. Teramati 13 Des 2026 malam: `hl` saja belum cukup (tombol berbahasa Inggris di peramban berbahasa Inggris). `locale` dipasang 14 Des 2026 (butir 8) dan terbukti meneruskan `hl` ke iframe tombol; `hl` di URL skrip saja tidak diteruskan. Dokumen yang sama bilang ukuran tombol bisa berbeda tiap bahasa. Lebar tombol sudah kita tetapkan lewat `width`. |
| Penjaga skema | `CHECK chk_pengguna_masuk`: akun harus punya sandi atau `google_sub` | Mencegah baris tanpa cara masuk. |
| Kode galat baru | `auth/account-exists-with-different-credential`, `auth/use-google`, `auth/invalid-google-token`, `auth/google-unavailable` | Ada di `backend/lib/` dan `ERROR_CODES` (`src/services/errors.js`). |

## Keputusan yang menunggu Gusti

1. **Teks UI Google.** Buat frame Figma, atau setujui teks [USULAN] di `AuthView.vue`.
2. **Tinggi tombol Google.** Tombol resmi dirender Google dan tidak mengikuti token. Halaman referensi Google tidak menyebut tingginya dalam piksel. **Terukur 13 Des 2026 di situs hidup: tombol terlihat setinggi 40 px** (iframe 44 px dengan tepi kosong 2 px di atas dan bawah; lebar 350 px di layar 390, 400 px di layar 1440). Wadah tombol sudah `min-height: 44px`, tetapi area yang bisa diketuk tetap iframe Google. Jadi aturan 13 terlanggar sebesar 4 px: terima sebagai pengecualian, atau pakai tombol sendiri (butuh client secret dan alur kode, lebih besar).
3. **Persetujuan Catatan Perubahan 9, dan satu beda dengan kode.** Teks butir 9 (bagian "Penautan akun") menulis bahwa akun sandi dengan email yang sama **ditautkan** ke Google (kebijakan A). Kode memakai kebijakan B: akun itu **ditolak** dan pemain masuk dengan sandinya. Satu saran perbaikan teks sudah diletakkan di Doc (kartu `sg_mos8b52vms`, belum diterima). Kelompok perlu tahu beda ini sebelum menyetujui. Menurut Gusti (14 Des 2026), login Google keputusannya sendiri dan kelompok belum menyetujui. Jadi ada dua jalan: minta persetujuan kelompok sebelum expo, atau cabut fitur (lihat "Bila Google dibatalkan"). Teks "belum dikodekan" dan "disetujui kelompok" di Doc sudah diganti lewat saran 14 Des 2026, menunggu diterima (lihat bagian "Sinkron dokumen").
4. **Baris 86 `docs/keputusan-aturan.md`.** Tertulis: room `berjalan` yang tidak pernah dibuka lagi dibiarkan tanpa poin. Kode (`aksi_riwayat_saya`) menyelesaikan room itu. Usulan: ubah dokumen mengikuti kode. Belum diubah.
5. **Teks di halaman Landing bagian `#data`** (daftar data yang disimpan). Akun Google menyimpan juga ID akun Google. Teks itu dari Figma, jadi belum diubah. Halaman Daftar sudah punya catatan [USULAN] sendiri di bawah tombol Google.
6. **Aturan 11 CLAUDE.md.** Catatan pengecualian sementara sudah ditambahkan di laptop ini. Setelah kelompok setuju, ubah aturannya dengan benar atau hapus catatannya.
7. **Publish app (status Google Auth Platform).** Saat ini Testing (dicek 14 Des 2026: Test users kosong, dan teks konsol menulis bahwa selama Testing hanya test users yang bisa mengakses; dua akun Gusti tetap bisa masuk, lihat D7 dan D8). Dokumen Google: aplikasi Testing yang hanya meminta scope dasar (`openid`, `email`, `profile`) bisa dimasuki siapa saja, tetapi pengguna melihat layar peringatan bahwa aplikasi sedang diuji. Aplikasi Published tanpa verifikasi merek: siapa saja bisa masuk, nama dan logo tidak tampil, dan peringatan serta batas 100 pengguna berlaku untuk scope sensitif atau terbatas. Kita tidak memakai scope itu, tetapi itu kesimpulan dari tabel Google, belum diuji. Usulan: Publish setelah uji dengan akun penguji lolos. Isi homepage `https://fokusbareng.my.id` dan privacy `https://fokusbareng.my.id/#data` (belum pasti diterima Console), tambahkan `fokusbareng.my.id` di Authorized domains bila diminta, lalu uji sekali dengan akun di luar daftar Test users. Verifikasi merek (2 sampai 3 hari kerja) opsional dan memunculkan nama dan logo.
8. **Bahasa tombol Google.** Dipasang 14 Des 2026 (commit `b9f8681`). `hl=id` di URL skrip belum cukup: tombol tampil berbahasa Inggris di peramban berbahasa Inggris (teramati 13 Des 2026 malam, Mac dan Android). Dokumen Google menyebut `locale` sebagai opsi `renderButton`, jadi `locale: 'id',` sekarang ada di objek `gsi.renderButton` di `src/components/auth/GoogleSignInButton.vue` (di bawah `text: props.text,`), dan komentar di atas berkas itu dibetulkan. Tidak ada tes baru: ini opsi konfigurasi, dan uji komponen butuh dependensi baru yang belum disetujui. Dicek lewat bundel: opsi ada di build dengan Client ID dan tidak ada di build tanpa Client ID. Image `web` sudah dibangun ulang (D1 terbukti). **Terbukti 14 Des 2026** di `https://fokusbareng.my.id`: `locale` diteruskan ke iframe tombol sebagai `hl` (tanpa `locale`, iframe tidak menerima `hl`, jadi `hl=id` di URL skrip tidak sampai ke tombol), dan teks tombol non-personal ikut berubah (`id`, `en`, `ja` diuji). **Terbukti juga untuk tombol personal** (14 Des 2026, Claude in Chrome di Chrome Mac Gusti, bahasa utama Chrome `en-US`): teks tombol "Login sebagai Gusti" dan iframe memakai `hl=id`. Sebelum perbaikan, tombol personal tampil "Sign in as <nama>" (lihat Status, uji 13 Des 2026 malam). Butir 8 selesai untuk Chrome Mac. Chrome Android dan Safari iPhone belum dilihat ulang (D9).

## Daftar tugas

### A. Reset sandi dan akun demo

- [x] A1. Resep reset di `docs/operasional/runbook-expo.md` bagian 8: satu perintah `docker compose exec -T web php -r '...'` memakai `backend/lib/db.php`, prepared statement, dan `--` sebelum argumen. Hash tidak perlu disalin. Ikut menghapus berkas pembatas masuk.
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
- [x] B10. `docs/operasional/runbook-expo.md` bagian 9, `backend/README.md` (bagian Login Google dan uji), catatan di CLAUDE.md (hanya lokal).
- [x] B11. Cek tampilan di lebar 390 dan 1440 dan **ukur tinggi tombol Google**. Selesai 13 Des 2026 (sore) di situs hidup dengan Client ID asli, tema gelap, tanpa klik Google. Hasil: satu tombol, tinggi terlihat **40 px** (iframe 44 px), lebar 350 px di layar 390 dan 400 px di layar 1440, tanpa kotak putih, tidak meluap (lebar dokumen sama dengan lebar layar), konsol kosong. Fokus keyboard (diperiksa di layar 390, halaman Daftar): Tab dari kolom sandi sampai ke tombol Google dalam 3 langkah, dan cincin fokus biru terlihat. Teks tombol: "Login dengan Google" di tab Masuk, "Daftar dengan Google" di tab Daftar. Belum diperiksa: galat dari server di `formError` (butuh klik Google asli).
- [x] B12. Butir 8: `locale: 'id'` di `renderButton` (14 Des 2026, commit `b9f8681`). Uji: `npm test` (109 lolos, 3 dilewati karena tanpa PHP), `npm run build` tanpa dan dengan Client ID, dan isi bundel (opsi ada hanya di build dengan Client ID). Tidak ada tes komponen: dependensi baru belum disetujui. Hasil di peramban berbahasa Inggris: D3.

### C. Selesai

- [x] Rencana ini ditulis (13 Des 2026).
- [x] A1 sampai B10 dikerjakan dan diuji (13 Des 2026).

### D. Uji nyata (Gusti, di akun dan perangkat sendiri)

Claude tidak bisa mengerjakan D2, D4 sampai D6, dan D8 sampai D10 sendiri: VM Claude tidak punya Docker, PHP, atau MySQL, computer use hanya boleh klik di Terminal (tidak boleh mengetik), dan uji lain butuh akun Google dan perangkat Gusti. D1 sudah Claude buktikan lewat peramban bawaan. Jalur galat untuk D5 dan D6 sudah dilacak di kode (14 Des 2026): `aksi_masuk` membalas `auth/use-google`, `aksi_masuk_google` membalas `auth/account-exists-with-different-credential`, klien meneruskan `code` apa adanya, dan `AuthView.vue` mengubahnya jadi pesan di bawah. `backend/tests/uji_google.php` sudah menguji kedua kode itu di sisi server. Yang belum terlihat: pesan itu di layar asli.

Sudah dicek Claude (14 Des 2026 siang, di Mac Gusti, lewat peramban bawaan dan Chrome):

- Bundel `AuthView-*.js` yang disajikan `http://127.0.0.1:8080` dan `https://fokusbareng.my.id` memuat `locale:'id'` (D1).
- `masuk_google` aktif di server: token palsu dibalas 400 `auth/invalid-google-token` lewat tunnel dan Cloudflare. Bukan 503 `auth/google-unavailable`, jadi `GOOGLE_CLIENT_ID` terisi di container.
- `locale` dipatuhi tombol non-personal di `https://fokusbareng.my.id`: `id` menampilkan "Login dengan Google", `en` menampilkan "Sign in with Google", `ja` menampilkan teks Jepang. Tanpa `locale`, iframe tombol tidak menerima `hl` sama sekali.
- Di `http://127.0.0.1:8080` semua tombol tampil Indonesia apa pun `locale`-nya, karena origin itu tidak ada di Authorized JavaScript origins. Uji bahasa hanya di origin yang sah.
- Tombol personal (D3), di Chrome Mac Gusti lewat Claude in Chrome, `https://fokusbareng.my.id/masuk`, bahasa utama Chrome `en-US`: tampil "Login sebagai Gusti", dan iframe tombol memakai `hl=id`. Claude hanya membuka halaman dan membaca tombol, tanpa klik login.

Cara membaca angka database (`akun / akun_google / tanpa_sandi`): akun sandi baru menambah 1 ke `akun`. Akun Google baru menambah 1 ke ketiganya. Masuk ulang dan semua penolakan tidak mengubah angka.

- [x] D1. Nyalakan Docker dan bangun ulang image `web`. Terbukti 14 Des 2026 (Claude, peramban bawaan): `web` jalan di `http://127.0.0.1:8080` dan lewat tunnel di `https://fokusbareng.my.id`, dan bundel `AuthView-*.js` di keduanya memuat `locale:'id'`. Untuk lain kali: `open -a Docker`, lalu di folder proyek `docker compose --profile tunnel up -d --build web db tunnel` dan `docker compose --profile tunnel ps`. Jangan pakai `-v` (menghapus database).
- [x] D2. Angka database awal. Hasil Gusti, 14 Des 2026 sekitar pukul 14.11 WIB: `5 / 2 / 2`, yaitu 3 akun sandi dan 2 akun Google. Perkiraan `4 / 1 / 1` meleset karena ada 1 akun Google lebih banyak. Itu bukan galat: perkiraan itu hanya menghitung 1 login Google sejak 13 Des pukul 17.17. Asalnya sudah jelas. Gusti mengakui kedua akun, dan kueri `SELECT nama, email, dibuat_pada FROM pengguna WHERE google_sub IS NOT NULL` (14 Des 2026) menunjukkan `Narcviaga` dibuat 13 Des pukul 18.57 WIB (uji malam) dan `Gusti` dibuat 14 Des pukul 09.16 WIB (login pagi). Tabel `pengguna` menyimpan UTC (`gmdate` di `backend/lib/db.php`), jadi jam di hasil kueri 7 jam lebih awal dari WIB. Angka pembanding untuk D4 sampai D6 sekarang `5 / 2 / 2`. Claude tidak bisa menjalankan perintah ini sendiri: VM tidak menjangkau Docker di Mac, dan computer use hanya boleh klik di Terminal.
- [x] D3. Bahasa tombol (butir 8). Terbukti 14 Des 2026 (Claude in Chrome, Chrome Mac Gusti, bahasa utama `en-US`): tombol personal tampil "Login sebagai Gusti" dan iframe memakai `hl=id`. Tombol non-personal sudah terbukti sebelumnya (lihat butir 8). Claude hanya membuka `/masuk` dan membaca tombol, tanpa klik login. Belum dilihat ulang sesudah perbaikan: Chrome Android (13 Des masih Inggris) dan Safari iPhone (D9).
- [ ] D4. Masuk ulang dengan akun yang sama. Cara: dari D3, ketuk tombol personal. Benar bila: masuk ke Dasbor dengan nama dan statistik yang sama, dan angka tidak berubah.
- [ ] D5. Penolakan `auth/use-google`. Cara: keluar, tab Masuk, isi email akun Google tadi dan sandi apa saja (minimal 6 karakter). Benar bila: muncul "Email ini terdaftar lewat Google. Masuk dengan tombol Google." Angka tidak berubah.
- [ ] D6. Penolakan `auth/account-exists-with-different-credential`. Cara: pilih akun Google yang belum pernah masuk ke situs, tetapi emailnya sudah terdaftar dengan sandi. Boleh memakai salah satu akun sandi lama, atau daftar dulu dengan sandi memakai email itu lalu keluar. Dua akun Google Gusti (`Narcviaga` dan `Gusti`) sudah terdaftar lewat Google, jadi D6 butuh akun Google ketiga. Lalu ketuk Google dan pilih akun itu. Benar bila: muncul "Email ini sudah terdaftar dengan kata sandi. Masuk dengan email dan kata sandi." Angka: tidak berubah, atau `akun` +1 bila kamu mendaftar dulu.
- [x] D7. Test users. Dicek 14 Des 2026 (Claude, Chrome Gusti, hanya baca): Audience project `fokusbareng` berstatus **Testing**, tipe External, tombol Publish app nonaktif (konsol meminta Branding dilengkapi dulu). Test users: **kosong**. User cap: 0 users (0 test, 0 other) / 100. Teks konsol: selama Testing, hanya test users yang bisa mengakses aplikasi. Namun dua akun Google Gusti sudah masuk dengan daftar kosong. Data ini cocok dengan dua dugaan: Testing tidak membatasi scope dasar (seperti di keputusan 7), atau kedua akun adalah anggota project Google Cloud. Yang membedakan: D8 dengan akun yang bukan anggota project.
- [ ] D8. Layar Google saat klik pertama (keputusan 7). Cara: jendela Tamu Chrome, akun Google yang belum pernah masuk ke situs, bukan anggota project Google Cloud, dan tidak ada di Test users (daftar itu kosong). Boleh akun teman tim, karena dua akun Gusti sudah dipakai. D7 menaikkan prioritas D8: konsol menulis bahwa selama Testing hanya test users yang bisa mengakses. Foto layar tiap langkah sampai Dasbor. Benar bila: masuk berhasil. Catat apakah ada layar peringatan "aplikasi belum diverifikasi". Angka: ketiga kolom +1.
- [ ] D9. Safari iPhone, data seluler. Cara: buka `/masuk`, ketuk Google. Benar bila: masuk ke Dasbor. Catat bila popup diblokir. Bila akunnya baru, ketiga kolom +1.
- [ ] D10. Peramban dalam aplikasi. Cara: kirim tautan situs ke dirimu lewat WhatsApp atau Instagram, lalu buka dari sana. Benar bila: form email dan sandi tetap bisa dipakai, walau tombol Google gagal atau Google menolak. Foto layarnya.
- [x] D11. Aturan rate limit Cloudflare. **Selesai.** Dua aturan dibuat, dibaca ulang, dan diuji 14 Des 2026 (Claude lewat Chrome Gusti dan peramban bawaan, sekitar pukul 15.15 WIB).
  - Alasan dua aturan: paket Free hanya mengizinkan Path dan Verified Bot di ekspresi rate limit. Cloudflare menolak `http.request.uri.query` dan `http.request.uri` (`not entitled: the use of field http.request.uri.query is not allowed, an higher Advanced Rate Limiting plan is required`). Semua aksi API lewat satu path, `/api/index.php`. Aturan Path polos ikut menghitung polling `ambil_room` (tiap 1 detik), `detak_kehadiran` (tiap 2 detik), dan `waktu_server` (tiap 10 detik): sekitar 16 permintaan per 10 detik per pemain menurut kode. Pengunjung expo berbagi satu IP, jadi batas 60 memblokir semua orang pada sekitar 4 pemain. **Jangan buat aturan Path polos.**
  - Aturan 1, Rules > Transform Rules > URL Rewrite, nama `Cap rl untuk aksi sensitif`, Active, urutan 1. Ekspresi: `http.request.uri.path eq "/api/index.php" and any(http.request.uri.args["aksi"][*] in {"daftar" "masuk" "masuk_google" "buat_room"})`. Tindakan: tulis ulang path menjadi `/api/index.php/rl`, query dibiarkan. Fungsinya memberi "cap" pada empat aksi sensitif. Aksi lain, termasuk polling, tidak diubah. Di kolom path, isi `api/index.php/rl` tanpa garis miring awal: kolomnya sudah menampilkan `/`. Daftar aturan menampilkan `Rewrite path to /api/index.php/rl`, jadi nilai tersimpannya benar.
  - Aturan 2, Security > Security rules > Rate limiting rules, nama `Batas laju aksi sensitif`, Active. Ekspresi: `http.request.uri.path eq "/api/index.php/rl"`. Karakteristik IP, 60 permintaan per 10 detik, Block 10 detik (satu-satunya pilihan di Free). URL Rewrite berjalan lebih dulu, jadi aturan ini hanya melihat permintaan yang sudah diberi cap.
  - Diuji dari peramban bawaan di `https://fokusbareng.my.id`, tanpa membuat akun atau room. Sebelum burst: `waktu_server` 200 dan `masuk_google` dengan token palsu 400 `auth/invalid-google-token`. Burst 70 `masuk_google` palsu dalam 1,1 detik: 60 pertama dijawab 400 oleh PHP, 10 sisanya 429 (halaman HTML Cloudflare). Saat terblokir: `masuk` 429, 20 `waktu_server` tetap 200, dan nama yang hanya mirip (`daftar_x`, `masuk_x`, `buat_room_x`, `masuk_googlex`, `Masuk`) tetap 404 dari PHP. Setelah 11 detik `masuk_google` kembali 400.
  - Belum diuji: `daftar` dan `buat_room` satu per satu. Ekspresinya sama, dan `masuk` serta `masuk_google` terbukti.
  - Ketergantungan: aturan 1 hanya jalan bila Apache menerima path tambahan setelah `index.php`. Bila `docker/apache.conf` diubah dan daftar atau masuk gagal, hapus aturan 1 dulu (aturan 2 sendirian tidak berbuat apa-apa).
  - Batas aturan ini: per IP, bukan per akun. Memperlambat, tidak menghentikan spam (perkiraan sekitar 180 permintaan per menit per IP yang lolos). Bila banyak pengunjung expo mendaftar dari satu IP dalam 10 detik, kelebihan 60 diblokir 10 detik dan pengguna melihat galat koneksi. Naikkan angka 60 di aturan 2 bila itu terjadi.

## Berkas yang berubah (sudah di-commit dan digabung ke `main`)

Baru: `backend/lib/google.php`, `backend/tests/uji_google.php`, `database/migrasi-google-login.sql`, `src/lib/googleIdentity.js`, `src/components/auth/GoogleSignInButton.vue`, `tests/googleIdentity.test.js`, `docs/arsip/rencana-google-login.md`.
Diubah: `backend/api/index.php`, `backend/config.php`, `backend/lib/auth.php`, `backend/.env.example`, `backend/README.md`, `database/fokusbareng.sql`, `docs/operasional/runbook-expo.md`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`, `src/services/errors.js`, `src/services/index.js`, `src/services/php/index.js`, `src/views/AuthView.vue`, `tests/phpApi.test.js`.
Hanya lokal (tidak ikut Git): `CLAUDE.md`.
Diubah lagi di commit `b9f8681` (14 Des 2026): `src/components/auth/GoogleSignInButton.vue` (butir 8) dan `docs/arsip/rencana-google-login.md`.

## Bagian Gusti (Claude tidak bisa mengerjakan)

1. Sudah: cabang `google-login`, commit `992fb48`, push ke `fokusbareng` (13 Des 2026).
2. Google Cloud: **sudah** (13 Des 2026). Project `fokusbareng`, Branding (nama FokusBareng, domain `fokusbareng.my.id`), Audience External dengan status **Testing**, client Web application `FokusBareng Web`. Authorized JavaScript origins: `https://fokusbareng.my.id`, `https://www.fokusbareng.my.id`, `http://localhost`, `http://localhost:5173`. Sisa: tombol **Publish app** terkunci sampai URL homepage dan URL privacy policy diisi di Branding. Dokumen Google berbeda soal apakah Testing sudah cukup, jadi uji dulu dengan akun yang bukan pemilik project (runbook bagian 9). Publish hanya bila uji gagal atau peringatannya mengganggu. Google bisa butuh 5 menit sampai beberapa jam untuk menerima origin baru.
3. Isi `.env` milikmu sendiri: `GOOGLE_CLIENT_ID=<Client ID>`. Client ID bukan rahasia. Tidak ada secret yang dipakai.
4. Uji manual di 4 browser: Chrome desktop, Safari iPhone, Chrome Android, dan satu browser dalam aplikasi (misalnya dari WhatsApp atau Instagram).
5. Aturan rate limit Cloudflare (D11): sudah dibuat dan diuji (14 Des 2026). Tidak ada tugas untuk Gusti. Bila pengunjung expo sering melihat galat koneksi saat daftar atau masuk, naikkan angka 60 di aturan 2.
6. Bila CSP ditambah nanti: izinkan domain Google, atau tombol hilang diam-diam.

## Urutan deploy (setelah semua tugas B selesai)

1. Commit dan push ke `main` (keputusan 13 Des 2026: progres dijadikan ke `main`).
2. Cadangkan database (runbook bagian 5).
3. Jalankan `database/migrasi-google-login.sql` pada volume yang berjalan (perintahnya di `docs/operasional/runbook-expo.md` bagian 9). Cukup sekali. Menjalankannya dua kali menghasilkan galat "Duplicate check constraint name" dan tidak mengubah data. Selama `GOOGLE_CLIENT_ID` kosong, urutan migrasi dan image tidak penting: kode lama dan baru sama-sama jalan di skema lama maupun baru. Bila ID sudah diisi tetapi migrasi belum jalan, `masuk_google` membalas 503 `unavailable`.
4. Isi `GOOGLE_CLIENT_ID` di `.env`.
5. `docker compose --profile tunnel up -d --build web db tunnel`.
6. Uji di 4 browser.
7. Aturan rate limit Cloudflare: sudah dibuat dan diuji 14 Des 2026 (D11). Aturan ada di Cloudflare, bukan di image, jadi tidak perlu diulang saat deploy ulang.
8. Bila ada masalah: kosongkan `GOOGLE_CLIENT_ID` dan build ulang. Tombol hilang, jalur sandi tetap jalan.

## Sinkron dokumen setelah gabung ke `main`

Teks "belum dikodekan" sudah salah sejak cabang `google-login` digabung ke `main` (PR #1, 13 Des 2026, 14.27). Pada 14 Des 2026 (sore) Claude meletakkan saran di Doc Catatan Perubahan. Setelah jawaban Gusti, dua saran (`sg_agurzo9kp2` dan `sg_f4kf2n6maw`) ditarik dan diganti, dan ada saran baru. Semuanya menunggu diterima di Doc:

- Saran `sg_fl75jzb9dy` (menggantikan `sg_agurzo9kp2`): status butir 9 menjadi "diputuskan Gusti, sudah dikodekan, belum disetujui kelompok" di paragraf Ringkasan dan baris 9 tabel Daftar perubahan. Judul butir 9: "belum dikodekan" menjadi "sudah dikodekan". Label "Rencana:" menjadi "Sekarang:". Di "Status", kalimat tentang persetujuan kelompok dan "Belum ada kode untuk fitur ini." diganti keterangan Gusti (14 Des 2026) serta keadaan kode dan uji. Di "Sumber", "keputusan kelompok yang disampaikan Gusti" menjadi "keterangan Gusti (14 Des 2026)".
- Saran `sg_4pbkqq3zem`: "Syarat sebelum dikodekan" menjadi "Syarat sebelum dipakai di expo". Ditambah catatan: dua syarat sudah terpenuhi, uji dengan akun Google milik orang lain masih terbuka (keputusan 7 dan D8).
- Saran `sg_sxizjx9b7b`: tanggal di bawah judul, 13 Des menjadi 14 Des 2026.
- Saran `sg_2emgjnpmck` (menggantikan `sg_f4kf2n6maw`): butir 9, "Alasan": ditambah alasan dari Gusti (14 Des 2026), yaitu demo lebih praktis dan membuktikan bahwa data yang didemokan bukan data dummy.
- Saran `sg_xaiw03tne1`: perubahan 1 (desktop), "Alasan": menurut Gusti (14 Des 2026), kebanyakan responden survei memakai laptop. Angka survei belum ada di repo dan Drive (`docs/arsip/audit-figma-wbs.md` menulis bahwa survei 1.4 dan 1.6 tidak bisa dicek dari repo).
- Saran `sg_pxz46pnbwk`: perubahan 2 (Belajar Mandiri), "Alasan": menurut Gusti (14 Des 2026), Belajar Mandiri memang dikodekan, tetapi di awal terlupa dicantumkan. Beda dengan Charter ("hanya didesain") dan dengan catatan Doc serta `CLAUDE.md` (keputusan kelompok 24 Nov).
- Saran `sg_cmevlwwc7z`: daftar pertanyaan terbuka. "Tiga hal" menjadi "Satu hal", dan pertanyaan alasan dipersempit ke Landing (25 Nov). Dua butir yang sudah dijawab (persetujuan Google, klien dan Dimas) dihapus.
- Saran `sg_7gld5991iu`: tabel persetujuan. Baris Klien menjadi "Mahasiswa Informatika UII (belum ada nama perwakilan)". Paragraf penutup: Charter dan README repo `fokusbareng` mencatat tiga anggota, jadi Dimas Rangga Diza tidak ada di tabel (keputusan Gusti, 14 Des 2026).
- Belum dikerjakan, `CLAUDE.md` (lokal): ganti catatan pengecualian di aturan 11 dengan aturan yang benar, atau hapus catatannya. Berkas itu tidak ikut Git.

Bila Google dibatalkan (kodenya sudah di `main`): tulis di butir 9 bahwa fitur ditunda, tolak saran `sg_mos8b52vms` dan saran Google di atas (`sg_fl75jzb9dy`, `sg_4pbkqq3zem`, `sg_sxizjx9b7b`, `sg_2emgjnpmck`), dan hapus catatan pengecualian di `CLAUDE.md`.

## Uji

- PHP: lihat `backend/README.md` bagian uji. `backend/tests/uji_api.php` (20 lolos), `backend/tests/uji_google.php` (10 lolos), `backend/tests/uji-wasit.mjs` (sama di 2400 titik waktu). Hasil 13 Des 2026 di PHP 8.3 dan MySQL 8.0. Uji Google butuh kolom `google_sub`; tanpa itu ia berhenti dengan pesan yang menyebut skrip migrasi.
- JS: `npm test` dan `npm run build`.
- Manual: 4 browser di atas, di `https://fokusbareng.my.id`.
- Cek database sebelum dan sesudah tiap uji Google (dari folder proyek, container `db` harus jalan): `docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng -e "SELECT COUNT(*) AS akun, SUM(google_sub IS NOT NULL) AS akun_google, SUM(kata_sandi IS NULL) AS tanpa_sandi FROM pengguna"'`. Pada 13 Des 2026 pukul 17.17 ada 3 akun (semuanya akun sandi). Pada 14 Des 2026 sekitar pukul 14.11 hasilnya `5 / 2 / 2` (D2). Pakai angka itu sebagai pembanding: masuk ulang dan penolakan tidak mengubahnya.

## Risiko dan batas

- Google memblokir permintaan OAuth di webview tertanam. Tautan undangan sering dibuka dari chat. Belum diuji.
- Tanpa `nonce`: token yang bocor bisa dipakai ulang sampai kedaluwarsa (sekitar 1 jam). `shortcut: tanpa nonce, naik ke nonce dari server bila ada ancaman nyata.`
- Kunci publik Google diambil dari container lewat HTTPS keluar. Bila gagal, `masuk_google` menolak. Jalur sandi tetap jalan.
- Kebijakan B: akun sandi lama tidak pulih lewat Google. Hanya reset oleh pengelola.
- Email di jalur sandi tidak diverifikasi. Orang yang mendaftar dengan email milik orang lain (belum terdaftar) membuat pemilik aslinya ditolak saat menekan Google (`account-exists-with-different-credential`). Itu gangguan, bukan pembajakan. Pengelola bisa mereset atau menghapus akunnya.
- Bila email sebuah akun Google dipakai ulang oleh akun Google lain (`sub` berbeda), `masuk_google` menolaknya dengan `auth/account-exists-with-different-credential` (sudah diuji di `uji_google.php`), tetapi pesan di layar menyebut "kata sandi", padahal akun itu tidak punya sandi. Jarang terjadi dan tidak membuka celah keamanan. Betulkan teksnya bila terjadi.
- Plan C (Vercel + Supabase) tidak punya Google.
- Tampilan tombol dilihat 13 Des 2026 di situs hidup (hasil di B11) dan lewat satu login asli di Chrome Mac (lihat Status). Yang belum terverifikasi: ada tidaknya layar peringatan Testing (tidak ada fotonya), waktu tombol muncul di jaringan biasa, Safari iPhone, dan klik di Chrome Android. `locale: 'id'` dipasang 14 Des 2026 (butir 8) dan terbukti untuk tombol non-personal dan personal (D3, Chrome Mac). Belum dilihat ulang sesudah perbaikan: Chrome Android.
- Tombol personal menampilkan nama dan email pemilik sesi Google di peramban itu. Di expo, laptop demo yang masuk ke akun Google pribadi menampilkannya ke pengunjung. Pakai profil Chrome khusus demo atau jendela Tamu.
- Di ponsel, jarak baris paragraf kedua di halaman Daftar lebih longgar karena `.auth__data-link` memakai `min-height: var(--tap-min)` (aturan 13). Bukan bug Google. Cocokkan dengan Figma bila mengganggu.
- Lebar tombol dihitung sekali saat digambar (`shortcut:` di komponen). Memutar layar di ponsel tidak menggambar ulang.
- Dua permintaan pertama yang bersamaan untuk akun Google baru yang sama bisa memicu galat unik sekali (400 `invalid-argument`). Pengguna menekan lagi. Ada `shortcut:` di `aksi_masuk_google`.
- Bila Google tidak terjangkau dan ada token dengan `kid` asing berulang, tiap permintaan mencoba ambil ulang kunci (batas waktu 3 detik). Aturan rate limit Cloudflare menahan ini per IP di tepi (60 per 10 detik, D11). Kunci Google tetap diambil ulang paling cepat tiap menit selama Google terjangkau.
- Skrip `accounts.google.com/gsi/client` dimuat di peramban hanya saat Client ID terisi. Itu dependensi runtime dari luar (bukan paket npm). CLAUDE.md meminta persetujuan untuk dependensi baru.
- Uji PHP memakai `openssl_pkey_new`. Bila PHP bawaan MAMP gagal membuat kunci (tidak menemukan `openssl.cnf`), `uji_google.php` berhenti dengan pesan galat OpenSSL.
- Resep reset sandi dan daftar akun demo (runbook bagian 7 dan 8) tidak bergantung pada Google, tetapi masuk ke `main` bersama kode Google (PR #1). Cara paling murah mematikan Google: kosongkan `GOOGLE_CLIENT_ID` dan build ulang. Tombol hilang, jalur sandi tetap jalan. Menghapus kodenya dari `main` perlu commit baru yang membuang kode Google, dan bagian 7 dan 8 runbook harus tetap ada.

## Cara melanjutkan

1. Baca `CLAUDE.md` dan berkas ini.
2. Jalankan `git status`. Cocokkan dengan centang di sini.
3. Lanjut dari tugas pertama yang belum dicentang. Satu tugas, satu langkah. Perbarui centang.
4. Sebelum menyatakan selesai: `npm run build`, `npm test`, tes PHP, dan ringkasan 3 sampai 5 kalimat.
5. Claude tidak bisa menjalankan perintah `docker` (VM tanpa Docker, dan computer use tidak boleh mengetik di Terminal). Minta Gusti menjalankannya dan menempel hasilnya. Peramban bawaan bisa membuka `https://fokusbareng.my.id` dan `http://127.0.0.1:8080` untuk cek bundel, iframe tombol, dan API (`javascript_tool`).
