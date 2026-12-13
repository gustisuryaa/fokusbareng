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
| Halaman blokir sementara dari Cloudflare (10 detik) | Aturan rate limit mengenai IP bersama | Tunggu 10 detik. Bila sering, naikkan batasnya (bagian 6). |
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

**Skema berubah** saat sudah ada data: `fokusbareng.sql` hanya dimuat saat volume kosong. Ubah tabel yang ada dengan `ALTER TABLE` (phpMyAdmin di `http://localhost:8081`), lalu samakan `fokusbareng.sql` supaya volume baru sama dengan yang lama.

## 6. Daftar cek Cloudflare dan Hostinger (butuh login pemilik akun)

- [ ] Tunnel `fokusbareng-expo`: **Healthy**. Public hostname `fokusbareng.my.id` dan `www.fokusbareng.my.id` mengarah ke `http://web:80`.
- [ ] DNS: kedua nama memakai CNAME ke tunnel dengan proxy menyala.
- [ ] SSL/TLS: **Always Use HTTPS** menyala. Wake Lock layar Arena butuh HTTPS.
- [ ] Aturan redirect `www.fokusbareng.my.id` ke `fokusbareng.my.id`. Cookie login berlaku per alamat. Tanpa redirect, pengunjung yang masuk lewat `www` tampak belum masuk di alamat tanpa `www`.
- [ ] Satu aturan **rate limiting** (paket Free hanya boleh satu): URI Query String berisi `aksi=daftar`, `aksi=masuk`, atau `aksi=buat_room`; karakteristik IP; periode 10 detik; sekitar 30 permintaan; aksi Block 10 detik. **Jangan** masukkan `ambil_room` atau `detak_kehadiran`: pengunjung expo berbagi satu IP, dan polling tiap detik akan memblokir semua orang.
- [ ] **Bot Fight Mode**: bila menyala, uji daftar dan buat room dari ponsel di data seluler. Bila gagal, matikan.
- [ ] Hostinger: domain aktif, masa berlaku melewati 7 Jan 2027, nameserver mengarah ke Cloudflare.
- [ ] Setelah expo: lepaskan `fokusbareng.my.id` dari proyek Vercel.

## 7. Belum diuji (per 13 Des 2026)

- [ ] Tunnel di Wi-Fi tempat expo
- [ ] Banyak ponsel sekaligus lewat satu IP (jumlahnya ditentukan kelompok)
- [ ] Uji dosen: `docker compose stop db`, lalu `stop web`, nyalakan lagi, catat tampilannya (`docs/uji-alpha-uat.md` bagian 3)
- [ ] Seluruh bagian 6
