# Runbook expo FokusBareng

**Status:** panduan operasi, bukan dokumen resmi kelompok. Dibuat 13 Des 2026 dari audit persiapan expo (7 Jan 2027). Alamat publik: `https://fokusbareng.my.id`.

**Cara kerjanya.** Laptop menjalankan Docker: web (Apache + PHP + Vue), db (MySQL), dan tunnel. Tunnel membuat sambungan **keluar** ke Cloudflare. Pengunjung membuka alamat publik, lalu Cloudflare meneruskan permintaan lewat tunnel ke container web. Router dan Wi-Fi tempat expo tidak perlu membuka port.

Port web (`8080`) dan phpMyAdmin (`8081`) hanya terbuka di laptop ini (`127.0.0.1`). Ponsel di Wi-Fi yang sama tidak bisa membukanya. Itu disengaja: semua pengunjung harus lewat Cloudflare, supaya HTTPS dan aturan Cloudflare berlaku.

## 1. Sebelum hari H (di rumah, internet stabil)

- [ ] `docker compose --profile tunnel pull`. Versi `cloudflared` dipatok di `docker-compose.yml`. Bila tag-nya tidak ada, perintah ini gagal sekarang, bukan di hari expo.
- [ ] `docker compose --profile tunnel up -d --build web db tunnel`
- [ ] `docker compose ps`: `db` berstatus `Up ... (healthy)`, `web` dan `tunnel` berstatus `Up`.
- [ ] Dari ponsel di **data seluler** (bukan Wi-Fi rumah): buka `https://fokusbareng.my.id`, daftar, buat room, ajak ponsel kedua lewat tautan, main satu battle demo.
- [ ] Buat cadangan (bagian 5). Simpan di luar folder proyek.
- [ ] Setelah uji terakhir, jangan pasang pembaruan macOS, Docker Desktop, atau `cloudflared` sampai expo selesai.
- [ ] Isi daftar cek Cloudflare (bagian 6).

## 2. Hari H: menyalakan

1. Colok charger. Sambungkan laptop ke Wi-Fi tempat expo (atau hotspot ponsel, bagian 4).
2. `open -a Docker`. Tunggu sampai Docker Desktop berstatus running.
3. `cd ~/Projects/fokusbareng-migrasi && docker compose --profile tunnel up -d web db tunnel`
4. `docker compose ps`. Lalu buka `https://fokusbareng.my.id` dari ponsel di data seluler.
5. Di tab terminal lain: `caffeinate -dims`. Biarkan jalan sepanjang expo. Jangan tutup layar laptop: laptop tetap tidur bila layar ditutup.
6. Dasbor Cloudflare, halaman Tunnels: `fokusbareng-expo` harus **Healthy**.

## 3. Selama expo

- Tiap 30 menit: `docker compose ps` dan `docker compose logs --tail 30 tunnel web`.
- Charger terpasang. Ventilasi laptop terbuka.
- Selesai expo: buat cadangan, lalu `docker compose --profile tunnel down` (tanpa `-v`; data tetap ada di volume).

| Gejala | Kemungkinan sebab | Tindakan |
|---|---|---|
| Halaman error Cloudflare (misalnya 1033 atau 502) | Tunnel putus atau container `web` berhenti | `docker compose ps`. Bila ada yang `Exited`: `docker compose --profile tunnel up -d web db tunnel`. Lihat `docker compose logs --tail 50 tunnel`. |
| Log tunnel terus mencoba menyambung ulang | Wi-Fi tempat expo memblokir port 7844 | Pindah ke hotspot ponsel (bagian 4). |
| Situs terbuka, tetapi daftar, masuk, atau room gagal dengan layar galat koneksi | `db` berhenti atau belum siap | `docker compose ps`. Bila `db` bukan `healthy`: `docker compose restart db`, tunggu 30 detik. |
| Satu pengunjung saja yang galat koneksi | Sinyal ponsel pengunjung | Minta muat ulang halaman. Aplikasi mencoba lagi sendiri. |
| Pengguna mendapat 429 saat masuk | 5 kali salah sandi per akun dalam 5 menit | Tunggu 5 menit. Jangan membuat ulang container saat expo ramai: semua sesi login ikut hilang. |
| Pengunjung lupa sandi | Aplikasi tidak punya fitur lupa sandi | Reset sandinya (bagian 8), atau minta daftar lagi dengan email lain. |
| Daftar, masuk, atau buat room gagal sebentar dengan pesan galat koneksi | Aturan rate limit Cloudflare: lebih dari 60 permintaan aksi itu dari satu IP dalam 10 detik (Cloudflare menjawab 429 dengan halaman HTML, bukan JSON) | Tunggu 10 detik. Bila sering, naikkan angka 60 di aturan 2 (bagian 6). |
| Battle yang berjalan berhenti saat laptop tidur | Laptop masuk mode tidur | Bangunkan laptop. Pemain yang putus lebih dari 10 detik dinilai sesuai aturan putus. |

## 4. Rencana cadangan

**B: jaringan tempat expo bermasalah.** Tunnel hanya butuh koneksi keluar ke Cloudflare lewat port 7844 (TCP dan UDP). Bila Wi-Fi tempat expo memblokirnya, sambungkan laptop ke hotspot ponsel. Pengunjung tetap memakai Wi-Fi atau data mereka sendiri. Bila bisa, uji tunnel di Wi-Fi tempat expo sehari sebelumnya.

**C: laptop atau Docker rusak.** Versi Vercel + Supabase tetap ada sebagai cadangan. Proyek Supabase `fokusbareng` aktif saat dicek 13 Des 2026. Bagikan alamat `*.vercel.app` dari proyek FokusBareng di Vercel. DNS tidak perlu diubah. Akun dan riwayat di versi itu **terpisah** dari versi Docker, jadi semua orang daftar ulang.

- [ ] Catat alamat Vercel yang benar: `________` (belum dicek per 13 Des 2026)
- [ ] Seminggu sebelum expo: buka alamat itu, daftar, masuk, main satu battle. Proyek Supabase gratis yang lama tidak dipakai bisa dijeda; cek statusnya di dasbor Supabase.

Jangan hapus versi Vercel dan proyek Supabase sebelum expo selesai.

## 5. Cadangan, pemulihan, dan reset data

**Cadangan.** Buat sebelum hari H, setelah uji, dan sesudah expo:

```bash
docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction fokusbareng' > ~/cadangan-fokusbareng-$(date +%F).sql
```

Berkas ini berisi akun dan hash sandi. Simpan di luar folder proyek dan jangan di-commit.

**Pulihkan** dari cadangan (menimpa data sekarang):

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng' < ~/cadangan-fokusbareng-2027-01-06.sql
```

**Reset ke kosong** (hapus akun uji sebelum expo):

```bash
docker compose --profile tunnel down -v
docker compose --profile tunnel up -d web db tunnel
```

`down -v` menghapus volume `db-data` dan **semua data**. Skema `database/fokusbareng.sql` dimuat ulang otomatis saat volume baru dibuat. Container web ikut dibuat ulang, jadi semua sesi login hilang. Jangan pakai `-v` untuk berhenti biasa.

**Skema berubah** saat sudah ada data: `fokusbareng.sql` hanya dimuat saat volume kosong. Ubah tabel yang ada dengan `ALTER TABLE` (phpMyAdmin di `http://localhost:8081`), lalu samakan `fokusbareng.sql` supaya volume baru sama dengan yang lama. Migrasi login Google sudah disiapkan sebagai berkas: `database/migrasi-google-login.sql` (bagian 9).

## 6. Daftar cek Cloudflare dan Hostinger (butuh login pemilik akun)

- [ ] Tunnel `fokusbareng-expo`: **Healthy**. Public hostname `fokusbareng.my.id` dan `www.fokusbareng.my.id` mengarah ke `http://web:80`.
- [ ] DNS: kedua nama memakai CNAME ke tunnel dengan proxy menyala.
- [ ] SSL/TLS: **Always Use HTTPS** menyala. Wake Lock layar Arena butuh HTTPS.
- [ ] Aturan redirect `www.fokusbareng.my.id` ke `fokusbareng.my.id`. Cookie login berlaku per alamat. Tanpa redirect, pengunjung yang masuk lewat `www` tampak belum masuk di alamat tanpa `www`.
- [ ] **Rate limiting: dua aturan, sudah dibuat dan diuji 14 Des 2026 (rinciannya di D11 `docs/rencana-google-login.md`).** Cek: Security rules menampilkan Rate limiting rules 1 dari 1, dan Rules menampilkan 1 URL Rewrite aktif. Paket Free hanya boleh memakai Path di aturan rate limit, jadi ada dua aturan. Aturan 1 (Rules, Transform Rules, URL Rewrite, `Cap rl untuk aksi sensitif`) menulis ulang path `/api/index.php` menjadi `/api/index.php/rl` bila `aksi` adalah `daftar`, `masuk`, `masuk_google`, atau `buat_room`. Bila aturannya dibuat ulang: di kolom path isi `api/index.php/rl` tanpa garis miring awal, karena kolomnya sudah menampilkan `/`. Aturan 2 (Security rules, `Batas laju aksi sensitif`): Path `/api/index.php/rl`, karakteristik IP, periode 10 detik, 60 permintaan, aksi Block 10 detik. **Jangan** buat aturan rate limit untuk seluruh `/api/index.php`: polling `ambil_room` dan `detak_kehadiran` memblokir semua pengunjung yang berbagi satu IP. Aturan 1 bergantung pada Apache yang menerima path tambahan setelah `index.php`. Bila daftar atau masuk gagal sesudah `docker/apache.conf` diubah, hapus aturan 1 (aturan 2 sendirian tidak berbuat apa-apa).
- [ ] **Bot Fight Mode**: bila menyala, uji daftar dan buat room dari ponsel di data seluler. Bila gagal, matikan.
- [ ] Hostinger: domain aktif, masa berlaku melewati 7 Jan 2027, nameserver mengarah ke Cloudflare.
- [ ] Setelah expo: lepaskan `fokusbareng.my.id` dari proyek Vercel.

## 7. Belum diuji (per 13 Des 2026)

- [ ] Tunnel di Wi-Fi tempat expo
- [ ] Banyak ponsel sekaligus lewat satu IP (jumlahnya ditentukan kelompok)
- [ ] Uji dosen: `docker compose stop db`, lalu `stop web`, nyalakan lagi, catat tampilannya (`docs/uji-alpha-uat.md` bagian 3)
- [ ] Perintah reset sandi (bagian 8) lewat `docker compose exec`. Isi perintahnya (PHP dan SQL) sudah diuji di luar Docker dengan jalur berkas disesuaikan (13 Des 2026). Belum dijalankan di dalam container.
- [ ] Login Google (bagian 9) di perangkat sungguhan: Client ID sudah dibuat dan dipasang (13 Des 2026). Tombol tampil di situs hidup dan pengambilan kunci Google dari container berhasil, satu login Google asli berhasil di Chrome Mac (13 Des 2026 malam, dari foto). Masuk ulang, uji penolakan, dan perangkat lain belum diuji.
- [ ] Seluruh bagian 6

## 8. Lupa sandi dan akun demo

**Aplikasi tidak punya fitur lupa sandi.** Pengunjung yang lupa sandi tidak bisa masuk sendiri. Ada tiga cara, dari yang paling murah:

1. Pengunjung daftar lagi dengan email lain. Di mode demo tidak ada poin, jadi tidak ada yang hilang.
2. Kamu mereset sandinya dengan perintah di bawah.
3. Hindari masalahnya dengan akun demo yang sudah disiapkan (lihat bawah).

**Reset sandi satu akun.** Ganti `EMAIL` dan `SANDI_BARU` (minimal 6 karakter). Perintah ini membuat hash di dalam container, menyimpannya, dan menghapus pembatas "terlalu banyak percobaan" untuk akun itu. Pengguna bisa masuk saat itu juga. Hash tidak perlu disalin, jadi tanda `$` di dalamnya tidak bisa rusak oleh shell.

```bash
docker compose exec -T web php -r 'require "/var/www/backend/lib/db.php"; require "/var/www/backend/lib/auth.php"; $email = strtolower(trim($argv[1])); $sandi = $argv[2]; if (strlen($sandi) < 6) exit("Sandi minimal 6 karakter.\n"); $n = q("UPDATE pengguna SET kata_sandi = ? WHERE email = ?", [password_hash($sandi, PASSWORD_DEFAULT), $email])->rowCount(); @unlink(berkas_percobaan($email)); echo "$n akun diubah.\n";' -- 'EMAIL' 'SANDI_BARU'
```

- `1 akun diubah.` berarti berhasil. `0 akun diubah.` berarti emailnya tidak ada: cek ejaannya.
- Sandi baru tampil di riwayat terminal. Itu aman untuk akun demo, tetapi jangan dipakai untuk akun asli.
- Perintah ini tidak mengakhiri sesi login yang sudah ada di peramban lain.

**Akun demo.** Buat beberapa akun lewat halaman Daftar sebelum hari H. Catat email dan sandinya di kertas atau catatan pribadi. **Jangan** menulis sandi di repo ini.

| Akun | Email | Dipakai di |
|---|---|---|
| Demo 1 | `demo1@fokusbareng.my.id` | Laptop, profil peramban 1 |
| Demo 2 | `demo2@fokusbareng.my.id` | Laptop, profil peramban 2 (atau jendela private) |
| Demo 3 | `demo3@fokusbareng.my.id` | Ponsel presenter |

- Pakai dua profil peramban (atau satu jendela biasa dan satu private), masing-masing dengan akun berbeda. Presenter tidak perlu keluar lalu masuk lagi.
- Alamat `@fokusbareng.my.id` hanya nama. Aplikasi tidak mengirim email dan tidak memeriksa kotak surat.
- Sesudah expo, hapus semua akun uji dengan reset data (bagian 5).

## 9. Login Google (opsional, belum aktif)

Tombol Google hanya muncul bila `GOOGLE_CLIENT_ID` terisi di `.env`. Tanpa itu, semuanya jalan seperti biasa dan tidak ada kode Google yang dimuat di peramban. Email dan kata sandi tetap ada. Rencana dan keputusan: `docs/rencana-google-login.md`.

**Menyalakan** (di rumah, jauh sebelum hari H):

1. Buat Client ID jenis **Web application** di Google Cloud Console. Authorized JavaScript origins: `https://fokusbareng.my.id`, `https://www.fokusbareng.my.id`, `http://localhost`, `http://localhost:5173`. Biarkan status **Testing** dulu. Dokumen Google menyebut aplikasi yang hanya meminta `openid`, `email`, dan `profile` boleh dipakai akun mana pun, tetapi teks di Console menulis hanya test user. Karena itu uji di langkah 6 dengan akun Google yang **bukan** pemilik project. Bila gagal, atau layar peringatannya mengganggu: isi URL homepage dan URL privacy policy di halaman Branding (tombol **Publish app** terkunci sebelum keduanya terisi), lalu tekan **Publish app**.
2. Buat cadangan (bagian 5).
3. Jalankan migrasi skema **sekali**, sebelum image baru dipasang. Menjalankannya dua kali menghasilkan galat dan tidak mengubah data:

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng' < database/migrasi-google-login.sql
```

4. Isi `GOOGLE_CLIENT_ID=` di `.env`, lalu `docker compose --profile tunnel up -d --build web db tunnel`. Client ID tertanam di hasil build, jadi `--build` wajib.
5. Cek bahwa container web bisa mengambil kunci Google (butuh internet keluar dan sertifikat CA). Hasilnya harus `ok`:

```bash
docker compose exec -T web php -r 'echo strlen((string) @file_get_contents("https://www.googleapis.com/oauth2/v1/certs")) > 1000 ? "ok\n" : "gagal\n";'
```

6. Uji di empat tempat: Chrome desktop, Safari iPhone, Chrome Android, dan jendela private. Daftar lewat Google dengan akun yang bukan pemilik project, keluar, masuk lagi lewat Google. Lalu tekan Google dengan email yang sudah terdaftar memakai sandi: pesan penolakan harus muncul.
7. Aturan rate limit Cloudflare (bagian 6): sudah dibuat dan diuji 14 Des 2026. `masuk_google` ikut aturan 1. Tidak ada yang perlu dikerjakan di sini.

**Perlu diketahui:**

- Google memblokir login di peramban dalam aplikasi (Instagram, LINE, dan sejenisnya). Pengunjung yang membuka tautan dari sana bisa gagal. Minta mereka membuka tautan di Chrome atau Safari, atau pakai email dan sandi.
- Container web butuh internet keluar ke `www.googleapis.com` untuk mengambil kunci Google (disimpan satu jam). Tanpa itu login Google gagal, login email dan sandi tidak terpengaruh.
- Akun buatan Google tidak punya sandi, jadi tidak ada "lupa sandi" untuk akun itu: mereka masuk lewat Google lagi. Bila perlu, beri sandi dengan perintah di bagian 8.
- Email yang sudah terdaftar dengan sandi **tidak** ditautkan ke Google. Pengguna itu tetap masuk dengan email dan sandi.
- Bila nanti kamu memasang Content-Security-Policy: izinkan `https://accounts.google.com/gsi/` di `script-src`, `frame-src`, `connect-src`, dan `style-src`.
- **Mematikan lagi:** kosongkan `GOOGLE_CLIENT_ID`, lalu `docker compose up -d --build`. Akun buatan Google tidak bisa masuk sampai Google dinyalakan lagi atau kamu memberinya sandi (bagian 8).
