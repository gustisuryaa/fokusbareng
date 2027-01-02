# Runbook expo FokusBareng

**Status:** panduan operasi, bukan dokumen resmi kelompok. Dibuat 13 Des 2026 dari audit persiapan expo (7 Jan 2027). Alamat publik: `https://fokusbareng.my.id`.

**Cara kerjanya.** Laptop menjalankan Docker: web (Apache + PHP + Vue), db (MySQL), dan tunnel. Tunnel membuat sambungan **keluar** ke Cloudflare. Pengunjung membuka alamat publik, lalu Cloudflare meneruskan permintaan lewat tunnel ke container web. Router dan Wi-Fi tempat expo tidak perlu membuka port.

Port web (`8080`) dan phpMyAdmin (`8081`) hanya terbuka di laptop ini (`127.0.0.1`). Ponsel di Wi-Fi yang sama tidak bisa membukanya. Itu disengaja: semua pengunjung harus lewat Cloudflare, supaya HTTPS dan aturan Cloudflare berlaku.

## Uji Invisible Turnstile lokal

Jalankan `sh scripts/gladi.sh --turnstile` dengan Docker dan Chrome. Proyek sementara memakai kunci uji Invisible resmi Cloudflare, database terpisah dan penampung email lokal. Uji ini memeriksa alur formulir dan tampilan, tanpa mengukur kemampuan deteksi bot di jaringan expo.

Mode Invisible ditentukan oleh widget Cloudflare yang terkait dengan sitekey. Build frontend saja tidak mengganti mode widget publik. Saat merencanakan rilis, pastikan mode widget sesuai, tautan Turnstile Privacy Addendum tersedia di kebijakan privasi dan kunci uji tidak dipakai untuk situs publik.

## Rilis publik

Pada Mac publik, `docker-compose.override.yml` kini menunjuk ke `~/.config/fokusbareng/compose-public.yml`. Pertahankan tautan ini. Konfigurasi tersebut memuat pengaturan Mac sebelumnya, sitekey untuk build dan berkas privat `~/.config/fokusbareng/turnstile.conf` khusus web. Jangan menyalin rahasia ke repo, log atau tangkapan layar. Periksa konfigurasi dengan `docker compose config --quiet`. Compose standar tanpa override tidak mengaktifkan Turnstile.

### Hak akses MySQL

Pada host publik, web menggunakan `fb_web` dan pengirim reset menggunakan `fb_email`. Akun `fokusbareng` tetap untuk administrasi lokal dan presentasi phpMyAdmin. Jangan bagikan sandi administrator. Simpan salinan privat konfigurasi bersama cadangan di tempat aman. Dump aplikasi tidak menyertakan akun MySQL.

Hanya saat menyiapkan database pengganti yang sudah dipulihkan dan belum memiliki kedua akun, jalankan `sh scripts/akun-runtime.sh "$HOME/.config/fokusbareng/runtime.yml"` dengan target baru. Skrip menolak target yang sudah ada dan tidak mengganti akun lama. Jika gagal, periksa keberadaan kedua akun dan haknya sebelum melanjutkan. Di dalam masing-masing layanan pada override privat, sertakan baris berikut sesuai nama layanan, pertahankan pengaturan Resend dan Turnstile.

```yaml
services:
  web:
    extends: {file: "${HOME}/.config/fokusbareng/runtime.yml", service: web}
  email:
    extends: {file: "${HOME}/.config/fokusbareng/runtime.yml", service: email}
```

### Urutan rilis aman

1. Jalankan `sh scripts/gladi.sh` di proyek terisolasi. Catat revisi, ID image web dan email yang aktif, lalu beri tag rollback unik pada kedua image sebelum build. Simpan override lama di luar repo dengan izin 0600.
2. Jalankan `sh scripts/backup.sh`. Uji restore di MySQL terpisah. Bandingkan isi seluruh tabel, view status_room dan trigger trg_peserta_maks_dua. Jangan mengimpor dump ke volume aktif. Untuk volume sebelum aktivasi email, uji [migrasi dan izin tabel aktivasi](../../database/README.md#volume-lama) pada salinan dahulu. Setelah tidak ada sesi atau antrean reset aktif dan penulisan dihentikan, terapkan migrasi dan izin sebelum menjalankan pemeriksaan rilis.
3. Jalankan `docker compose build web email`. Pastikan sitekey build sesuai dengan widget publik. Umumkan jeda penggunaan. Penggantian container web menghapus sesi login lokal, kunci PIN dan hitungan pembatasan. Jangan mengganti web selama expo berlangsung.
4. Gunakan blok berikut pada Mac publik dengan Node.js. Pemeriksaan hanya membaca kondisi saat itu. Jika ada sesi baru atau permintaan reset maupun aktivasi yang sedang diproses, tunda rilis. Jangan menghapus lobi atau sesi lama.

```sh
sh scripts/cek-rilis.sh &&
docker compose up -d --no-deps --no-build --wait email web &&
curl -fsS --max-time 10 http://127.0.0.1:8080/api/ready &&
curl -fsS --max-time 10 https://fokusbareng.my.id/api/ready
```

5. Periksa status semua container, akun DB yang digunakan kedua layanan dan kesamaan data sebelum dan sesudah rilis. Pastikan halaman masuk terbuka. Jika perlu rollback, tag ulang image simpanan sebagai `fokusbareng-migrasi-web:latest` dan `fokusbareng-migrasi-email:latest`. Pertahankan konfigurasi privat yang tervalidasi. Bila masalahnya berasal dari konfigurasi, pulihkan salinan privat yang cocok dengan image dan periksa kembali izin akun. Jalankan ulang hanya layanan terdampak dengan `--no-deps --no-build --wait`. Verifikasi kedua URL ready. Jangan mengganti volume MySQL.

## Undangan dan batas anti-spam di versi PHP dengan PIN

- Pasang QR halaman utama. Host membagikan tautan langsung ke lawan dan menyampaikan PIN enam digit secara terpisah. Jangan proyeksikan layar host. PIN hilang setelah tamu masuk. Peserta yang memuat ulang tidak perlu mengetik PIN lagi.
- Peramban yang sama bisa membuat 3 akun dalam 5 menit, termasuk akun Google baru. Keluar dari akun tidak menghapus hitungan. Gunakan perangkat masing-masing atau mode tamu di `/demo`. Pada perangkat bersama, pakai profil tanpa akun pribadi dan tutup tab setelah giliran selesai.
- Setelah pembaruan anti-spam 27 Desember terpasang, satu peramban mendapat 12 percobaan gabungan untuk masuk, masuk Google dan daftar per menit. Permintaan email pemulihan dan penggantian sandi masing-masing mendapat 5 percobaan per menit. Batas darurat server tetap 120 per menit per aksi pemulihan untuk seluruh pengguna.
- Untuk Mandiri, tiap akun mendapat 10 permintaan mulai atau ganti per menit dan 10 permintaan lanjut secara terpisah. Permintaan gagal juga dihitung. Batas ini tidak mencakup Check-In atau penyimpanan hasil.
- Setiap akun bisa membuat 5 room dan mengirim 6 PIN dalam satu menit. Tunggu sesuai pesan jika batas tercapai. Membuka tautan tanpa mengirim PIN tidak dihitung.
- Batas aplikasi tidak memakai IP. Aturan Cloudflare tetap menghitung gabungan permintaan dari IP yang sama. Uji dari Wi-Fi lokasi sebelum membuka stan.
- Hitungan dan kunci PIN tersimpan sementara di satu container web. Jika container dibuat ulang, muat ulang halaman dan gunakan PIN terbaru dari host. Cookie baru atau profil peramban berbeda mendapat kuota pendaftaran baru.

## Uji SJK dan laptop Windows

Mac menjadi host utama dalam panduan ini. Siapkan Windows sebagai cadangan lokal dan biarkan tunnel Windows mati. Catat OS, skala layar, zoom browser, versi Compose, direktori proyek, SHA dan perubahan lokal pada kedua laptop. Hubungkan charger dan cegah laptop tidur selama demo.

**Pada host yang sedang melayani pengunjung**, cukup jalankan pemeriksaan berikut dari folder proyek di Terminal atau PowerShell. Jangan tampilkan isi `.env`, dump, cookie atau keluaran lengkap `docker compose config` di proyektor.

```sh
git status -sb
git rev-parse HEAD
docker compose version
docker compose --profile tunnel --profile email ps -a
docker compose images
docker compose exec -T db sh -c 'grep " /var/lib/mysql " /proc/mounts'
```

Untuk menunjukkan nama volume, buka Docker Desktop → container db → **Inspect** → bagian **Mounts** saja, atau jalankan perintah berikut di kedua OS.

```sh
docker inspect --format '{{range .Mounts}}{{println .Type .Name .Destination .RW}}{{end}}' $(docker compose ps -q db)
```

Cari volume bernama dengan akhiran `_db-data` pada `/var/lib/mysql` dan bind mount SQL hanya baca. Pertahankan nama proyek Compose agar volume yang sama dipakai lagi. PHP dan phpMyAdmin terhubung ke `db:3306` melalui jaringan internal. Dari laptop, buka [web](http://127.0.0.1:8080) dan [phpMyAdmin](http://127.0.0.1:8081). Masuk sebagai `fokusbareng` memakai sandi aplikasi secara privat. Tunjukkan struktur tabel tanpa menampilkan data akun.

**Pada laptop uji terpisah**, buka Docker Desktop, jalankan PowerShell di folder clone yang sudah berisi `.env` lokal. Untuk instalasi baru, jalankan `sh scripts/sjk.sh` lewat Git Bash dahulu atau isi kedua sandi secara manual di salinan `.env.example`. Pastikan tidak ada tunnel aktif untuk domain utama di laptop ini.

```powershell
docker compose config --quiet
docker compose up -d --build --wait web db phpmyadmin
docker compose ps
curl.exe -i http://127.0.0.1:8080/api/health
curl.exe -i http://127.0.0.1:8080/api/ready
```

1. Buat akun latihan di web. Catat jumlah akun via `SELECT COUNT(*) FROM pengguna;` di phpMyAdmin. Selesaikan semua duel.
2. Jalankan `docker compose stop db`. Ulangi dua perintah curl. Health harus 200 dan ready 503. Muat ulang profil. Jalankan `docker compose start --wait db` dan periksa profil serta ready 200.
3. Jalankan `docker compose stop web`. Kedua curl harus gagal. Tunjukkan bahwa phpMyAdmin masih bisa membaca jumlah akun. Pulihkan dengan `docker compose start --wait web`. Setelah ready 200, refresh tab Dasbor dengan alamat yang sama. Periksa apakah akun latihan tetap masuk. Pembuatan ulang container web bisa menghapus sesi PHP.
4. Untuk bukti persistensi pada proyek latihan, jalankan `docker compose down` tanpa opsi penghapusan volume. Kemudian `docker compose up -d --wait web db phpmyadmin`. Cocokkan nama volume, jumlah akun dan login ulang dengan akun latihan tadi.

Di macOS gunakan `curl` untuk menggantikan `curl.exe`. Skrip `gladi.sh` dan `backup.sh` diuji dengan shell POSIX di Mac. Jalur PowerShell di atas tidak memerlukan skrip tersebut. Untuk Windows, uji ekspor SQL lewat phpMyAdmin dan impor ke database latihan kosong yang terpisah sebelum mempercayakan data ke laptop itu.

### Monitoring tambahan Healthchecks.io (opsional)

#### Email terpisah untuk Web dan Database MySQL

Di Mac demo yang sudah dikonfigurasi, jalankan dari folder proyek di dua Terminal. Untuk latihan lokal tanpa tunnel, gunakan perintah lokal di bagian Uji SJK.

```sh
# Terminal A, hanya pada host publik
docker compose --profile tunnel --profile email start --wait

# Terminal B
sh scripts/monitor-expo.sh --split
```

Perintah start memakai container yang sudah ada. Pastikan kelima layanan tersedia dengan `docker compose --profile tunnel --profile email ps -a`. Tunggu web dan DB sehat sebelum menjalankan monitor. Di instalasi standar, tambahkan `phpmyadmin` ke daftar layanan bila perlu mengaksesnya secara lokal. Jangan melakukan uji stop pada host yang sedang melayani pengunjung.

- **FokusBareng - Web** mengikuti HTTP 200 dari /api/health pada 127.0.0.1 port 8080. Ini memeriksa Apache dan PHP lokal. Gangguan domain atau tunnel saja tidak terdeteksi.
- **FokusBareng - Database MySQL** menjalankan SELECT di container db dengan akun aplikasi. Jika Docker tidak bisa melakukan exec atau akun tidak bisa membaca tabel pengguna, check ini juga gagal.
- **/api/ready** tetap dicetak untuk diagnosis. Jika kedua check sehat tetapi ready 503, periksa koneksi PHP ke db dan skema. Mode terpisah tidak mengirim email untuk kegagalan ready saja.

Tiap check mengirim DOWN saat gagal dan UP saat pulih. Periksa kedua ping awal dan gunakan satu pengirim per check. Jika Mac mati atau internet hilang, kedua check bisa melaporkan DOWN karena ping hilang. Hentikan dengan Ctrl+C, lalu pause kedua check di Healthchecks. Pastikan keduanya kembali aktif setelah ping pertama sesi berikutnya.

Untuk menyiapkan Mac lain, buat dua check khusus dengan periode 1 menit, grace 2 menit dan integrasi email. Simpan masing-masing URL ping HTTPS UUID sebagai satu baris di `~/.config/fokusbareng/web-url` dan `~/.config/fokusbareng/db-url` dengan izin 600. Jangan membagikan URL melalui Git. Jangan jalankan monitor gabungan bersamaan jika hanya menginginkan dua jenis email.

#### Mode lokal atau satu check gabungan

Di Mac, biarkan Terminal A untuk perintah Docker. Dari folder proyek di Terminal B jalankan `sh scripts/monitor-expo.sh`. Hentikan dengan Ctrl+C. Tanpa `HC_PING_URL`, semua pemeriksaan tetap lokal. Di Windows gunakan dua perintah curl di atas.

Untuk mengaktifkan cloud, pemilik akun membuat check **FokusBareng – Readiness Expo** di Healthchecks.io, periode 1 menit dan grace 2 menit. Pilih email tim yang disetujui. Aktifkan check dan gunakan satu pengirim saja. Ganti perintah lokal dengan perintah berikut di Mac. Tempel URL ping UUID HTTPS dari hc-ping.com saat diminta, lalu tekan Enter. Jangan gunakan API key, shell tracing atau rekam layar saat menyalin URL.

```sh
bash -c 'read -rsp "URL ping privat: " HC_PING_URL && echo && export HC_PING_URL && exec sh scripts/monitor-expo.sh'
```

Monitor menunggu dua detik setelah setiap putaran. Hanya ready 200 berarti sukses. Selain itu dikirim ke `/fail`. Ping pertama langsung, perubahan setelah dua sampel sejenis, heartbeat 60 detik. Jarak minimal antarpercobaan 15 detik. Monitor mengirim status terkini tanpa isi permintaan. Hanya respons HTTP 200 dengan isi OK dihitung berhasil. Gangguan cloud tidak menghentikan probe lokal.

Tahan setiap kondisi sampai Terminal mencatat perubahan dan cloud menerimanya jika tersedia. Periksa Events, email gagal dan pemulihan. Jika laptop mati atau internet putus, deteksi bergantung pada periode dan grace. Email bisa terlambat. Simpan tangkapan layar sukses, gagal, sukses dan email tanpa URL, identitas atau data akun. Setelah Ctrl+C, pause check agar tidak ada alarm palsu. Aktifkan kembali sebelum gladi berikutnya.

Monitor tidak menyalakan layanan. Operator menjalankan start lalu memuat ulang profil untuk memeriksa fungsi aplikasi. Jika internet putus, gunakan Terminal dan bukti gladi. [API Healthchecks](https://healthchecks.io/docs/http_api/) · [Kebijakan restart Docker](https://docs.docker.com/engine/containers/start-containers-automatically/)

### Pindah host saat ada gangguan

Gunakan satu host aktif jika dua database berdiri sendiri. [Cloudflare bisa meneruskan permintaan ke beberapa replika tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/). Sesi PHP, duel aktif dan volume tidak tersalin otomatis.

1. Pastikan versi aplikasi di Windows sudah diuji dan kedua endpoint lokal 200. Catat apakah Windows memakai data latihan atau cadangan yang disetujui tim. Untuk data latihan, beri tahu peserta bahwa akun dan riwayat terpisah.
2. Setelah duel selesai, hentikan konektor Mac dengan `docker compose --profile tunnel stop tunnel`. Pastikan konektor lama benar-benar offline, termasuk bila Mac sempat mati dan menyala lagi.
3. Jika memakai tunnel yang sama dan konfigurasi sudah disiapkan privat, jalankan `docker compose --profile tunnel up -d --no-deps tunnel` di Windows. Untuk domain uji terpisah, gunakan URL uji yang sudah disepakati.
4. Cek domain dan `/api/ready` dari jaringan seluler. Login ulang dengan dua perangkat dan tuntaskan satu duel baru dari `/dasbor?mode=demo` sampai hasil kedua pemain cocok. Untuk kembali ke Mac, hentikan konektor Windows dahulu dan ulangi pemeriksaan. Data baru di Windows perlu ditangani terpisah.

## 1. Sebelum hari H (di rumah, internet stabil)

- [ ] `docker compose --profile tunnel pull`. Versi `cloudflared` dipatok di `docker-compose.yml`. Bila tag-nya tidak ada, perintah ini gagal sekarang, bukan di hari expo.
- [ ] Ikuti [rilis publik](#rilis-publik) bila perlu memperbarui image. Untuk menyalakan layanan yang sudah disiapkan, gunakan `docker compose --profile tunnel --profile email start --wait`.
- [ ] `docker compose --profile tunnel --profile email ps -a`: pastikan web, db dan email healthy serta tunnel berjalan.
- [ ] Dari ponsel di **data seluler** (bukan Wi-Fi rumah): buka `https://fokusbareng.my.id`, daftar, buat room, ajak ponsel kedua lewat tautan, main satu battle demo.
- [ ] Buat cadangan (bagian 5). Simpan di luar folder proyek.
- [ ] Setelah uji terakhir, jangan pasang pembaruan macOS, Docker Desktop, atau `cloudflared` sampai expo selesai.
- [ ] Isi daftar cek Cloudflare (bagian 6).

## 2. Hari H: menyalakan

1. Colok charger. Sambungkan laptop ke Wi-Fi tempat expo (atau hotspot ponsel, bagian 4).
2. `open -a Docker`. Tunggu sampai Docker Desktop berstatus running.
3. `cd ~/Projects/fokusbareng-migrasi && docker compose --profile tunnel --profile email start --wait`
4. `docker compose --profile tunnel --profile email ps -a`. Lalu buka `https://fokusbareng.my.id` dari ponsel di data seluler.
5. Di tab terminal lain: `caffeinate -dims`. Biarkan jalan sepanjang expo. Jangan tutup layar laptop: laptop tetap tidur bila layar ditutup.
6. Dasbor Cloudflare, halaman Tunnels: `fokusbareng-expo` harus **Healthy**.

### Demo tamu di booth

Pastikan versi yang menyediakan `/demo` sudah terpasang sebelum mencetak [QR Expo](../../public/demo-expo.png). Pindai dari dua perangkat. Pastikan halaman menampilkan **Coba FokusBareng** tanpa kewajiban masuk. Untuk satu pengunjung, pilih **Mandiri**. Untuk dua pengunjung, host memilih **Buat room** dan membagikan kode delapan karakter atau tautan. Lawan memilih **Gabung**. Tulis Notes sebelum masuk lobi. Host menekan **Mulai duel** setelah kedua nama tampil.

| Durasi | Jumlah Check-In | Waktu menjawab |
|---|---|---|
| 1 menit | 2 | 8 detik |
| 3 menit | 3 | 15 detik |
| 5 menit | 5 | 20 detik |

Usai sesi, pilih **Main lagi** untuk mengulang atau **Selesai** untuk kembali. Pada perangkat bersama, jangan masuk dengan akun pribadi. Hindari informasi pribadi pada nama dan Notes.

Identitas acak disimpan dalam sessionStorage per tab agar muat ulang bisa melanjutkan sesi. Server menyimpan demo di berkas privat sementara dalam satu container web. Akses berakhir 10 menit setelah lobi dibuat atau 15 menit setelah timer mulai. Pemeriksaan kesehatan Docker membersihkan berkas kedaluwarsa setiap 5 detik selama web berjalan. Penggantian container memutus demo. Tunggu sampai pengunjung selesai sebelum rilis. Tidak ada migrasi MySQL untuk mode tamu.

Jalankan `sh scripts/gladi.sh --demo` untuk uji Chrome terpisah, `sh scripts/gladi.sh --demo-load` untuk 25 duel tamu bersamaan, dan `sh scripts/gladi.sh` untuk regresi aplikasi. Periksa juga alur akun lama di bawah ini.

### Cek mode tiga menit untuk akun pribadi

Untuk pengujian akun terdaftar, gunakan `https://fokusbareng.my.id/dasbor?mode=demo`. Apache mengarahkan pengunjung HTTP dan www ke alamat HTTPS utama melalui 308. Cloudflare dapat mengalihkan lebih dulu. Pastikan tautan mengarahkan pengguna tanpa sesi ke halaman masuk.

```sh
curl -sS -L --max-redirs 3 -o /dev/null -w '%{http_code} %{url_effective}\n' 'http://www.fokusbareng.my.id/dasbor?mode=demo'
curl -fsS https://fokusbareng.my.id/api/ready
```

Harapkan `200 https://fokusbareng.my.id/dasbor?mode=demo` dan status `ready`. Jangan masuk jika browser menampilkan “Not Secure”. Jika Google menolak origin, cek alamat akhir dan klien Web yang dipakai build. Uji dengan akun email latihan sebagai cadangan. Jangan menghapus cookie untuk memulihkan tab HTTP. Buka kembali HTTPS pada profil yang sama.

Masuk di dua perangkat atau profil berbeda. Buat room demo, buka tautan undangan, masukkan PIN yang diberikan host, tulis Notes lalu mulai. Check-In pertama dijadwalkan antara detik ke-30 dan 50. Jawab dari satu perangkat saja. Setelah batas 20 detik, ketuk **Lihat hasil** pada perangkat yang kalah dan cocokkan Notes. Poin demo tetap nol.

## 3. Selama expo

- Tiap 30 menit cek `docker compose --profile tunnel --profile email ps -a` dan `docker compose --profile tunnel logs --tail 30 tunnel web`.
- Charger terpasang. Ventilasi laptop terbuka.
- Selesai expo, buat cadangan dahulu dengan `sh scripts/backup.sh`. Hentikan semua layanan proyek dengan `docker compose --profile tunnel --profile email stop`.

| Gejala | Kemungkinan sebab | Tindakan |
|---|---|---|
| HTTP 502 sesekali saat duel, tetapi web lokal sehat | Periksa apakah tunnel mencatat `Unable to reach the origin service` dan `EOF` pada waktu yang sama. Pembatalan permintaan saat pindah layar bisa menghasilkan `context canceled`. | Periksa log web dan tunnel dengan penanda waktu. Pastikan `curl -sSI -H 'Connection: keep-alive' http://127.0.0.1:8080/api/health` menghasilkan `Connection: close`. Hindari me-restart web saat duel aktif. |
| Halaman error Cloudflare (misalnya 1033 atau 502) | Tunnel putus atau container `web` berhenti | `docker compose --profile tunnel --profile email ps -a`. Bila ada yang `Exited`: `docker compose --profile tunnel --profile email up -d --wait web db email tunnel`. Lihat `docker compose --profile tunnel logs --tail 50 tunnel`. |
| Log tunnel terus mencoba menyambung ulang | Wi-Fi tempat expo memblokir port 7844 | Pindah ke hotspot ponsel (bagian 4). |
| Situs terbuka, tetapi daftar, masuk, atau room gagal dengan layar galat koneksi | `db` berhenti atau belum siap | `docker compose --profile tunnel --profile email ps -a`. Bila `db` bukan `healthy`: `docker compose restart db`, tunggu 30 detik. |
| Satu pengunjung saja yang galat koneksi | Sinyal ponsel pengunjung | Minta muat ulang halaman. Aplikasi mencoba lagi sendiri. |
| Pengguna mendapat 429 saat masuk | 5 kali salah sandi per akun dalam 5 menit | Tunggu 5 menit. Jangan membuat ulang container saat expo ramai: semua sesi login ikut hilang. |
| Pengunjung lupa sandi | Masuk lewat email atau Google | Ikuti bagian 8. Jangan membuat akun pengganti karena progres terikat ke akun lama. |
| Daftar, masuk, atau buat room gagal sebentar dengan pesan galat koneksi | Aturan rate limit Cloudflare: ambang 200 permintaan aksi itu dari satu IP dalam 10 detik (Cloudflare menjawab 429 dengan halaman HTML, bukan JSON) | Tunggu 10 detik. Jika berulang, cek peristiwa Cloudflare dan bedakan dari batas per akun sebelum mengubah aturan. |
| Battle yang berjalan berhenti saat laptop tidur | Laptop masuk mode tidur | Bangunkan laptop. Pemain yang putus lebih dari 10 detik dinilai sesuai aturan putus. |

### Belajar Mandiri berhenti setelah dipulihkan

Selama Fokus dengan Check-In aktif, jaga halaman tetap terlihat. Chrome bisa melaporkan halaman tersembunyi saat jendela diminimalkan atau tertutup penuh. Jika status ini berlangsung lebih dari 10 detik, riwayat menampilkan **Keluar tab** dan waktu fokus dipotong sejak halaman mulai tersembunyi.

Untuk menguji pemulihan, masuk lagi dan pilih **Lanjutkan di sini**. Pastikan timer mengikuti waktu mulai semula. Catat waktu perubahan `document.visibilityState` selama pengujian. Pindah tab 5 detik lalu kembali, pastikan timer berlanjut. Setelah setidaknya satu menit fokus, pindah tab 13 detik dan periksa alasan berhenti serta menit fokus setelah login ulang.

## 4. Rencana cadangan

**B: jaringan tempat expo bermasalah.** Tunnel hanya butuh koneksi keluar ke Cloudflare lewat port 7844 (TCP dan UDP). Bila Wi-Fi tempat expo memblokirnya, sambungkan laptop ke hotspot ponsel. Pengunjung tetap memakai Wi-Fi atau data mereka sendiri. Bila bisa, uji tunnel di Wi-Fi tempat expo sehari sebelumnya.

**C: laptop atau Docker rusak.** Versi Vercel + Supabase tetap ada sebagai cadangan. Proyek Supabase `fokusbareng` aktif saat dicek 13 Des 2026. Bagikan alamat `*.vercel.app` dari proyek FokusBareng di Vercel. DNS tidak perlu diubah. Akun dan riwayat di versi itu **terpisah** dari versi Docker, jadi semua orang daftar ulang.

- [ ] Kandidat dari audit 14 Desember adalah [FokusBareng di Vercel](https://fokusbareng.vercel.app/masuk). Konfirmasi URL, login dan duel dua akun sebelum membagikannya.
- [ ] Seminggu sebelum expo: buka alamat itu, daftar, masuk, main satu battle. Proyek Supabase gratis yang lama tidak dipakai bisa dijeda; cek statusnya di dasbor Supabase.

Jangan hapus versi Vercel dan proyek Supabase sebelum expo selesai.

## 5. Gladi Docker dan cadangan

### Sebelum membuka stan

Lakukan [rilis publik](#rilis-publik) sebelum hari expo jika ada perubahan. Pada hari expo cukup nyalakan container yang sudah disiapkan dan periksa kondisinya.

```bash
docker compose --profile tunnel --profile email start --wait
docker compose --profile tunnel --profile email ps -a
curl -i http://127.0.0.1:8080/api/health
curl -i http://127.0.0.1:8080/api/ready
docker compose --profile tunnel logs --tail 30 web db tunnel
docker stats --no-stream
sh scripts/backup.sh
```

**Cadangan** disimpan di `~/Cadangan-FokusBareng` dengan waktu pembuatan dan akhiran unik. Simpan berkas SQL secara privat karena berisi email dan hash sandi. Sebelum pemulihan, buat salinan baru dan periksa isi cadangan di database kosong terpisah. Jangan impor di atas data aktif.

### Gladi terpisah

`sh scripts/gladi.sh` memakai proyek Compose acak, port lokal dinamis dan volume uji baru. Tunnel tidak dinyalakan. Siapkan Docker Desktop dengan Compose yang mendukung `!override`, PHP 8.3 dengan pdo_mysql dan mbstring, Node 24 dan paket dari `npm ci`. Skrip otomatis mencari PHP di MAMP bila perintah php tidak ditemukan.

Skrip memeriksa [otorisasi 30 aksi](../pengujian/otorisasi-backend.md) dengan enam akun sintetis. Sembilan aksi terbuka untuk publik. Pastikan muncul `Otorisasi: 30 aksi, 21 wajib login, 6 akun uji.` Tahap berikutnya menguji duel demo dua sesi dengan satu Check-In terlewat, beban 10, 20 dan 50 peserta, impor SQL ke database kosong, penghentian layanan dan ketahanan volume. Periksa jumlah permintaan, p95 dan maksimum. P95 berarti 95% permintaan selesai dalam waktu itu atau lebih cepat. Batas waktu satu permintaan adalah 5 detik. Uji beban berlangsung singkat di localhost. Catat juga hasil uji jaringan lokasi.

Gladi juga memeriksa halaman login phpMyAdmin, koneksi dari container itu ke tabel pengguna, pengalihan HTTP dan www termasuk parameter undangan, serta profil akun sintetis dengan cookie yang sama setelah stop/start MySQL dan web. Untuk demo langsung ikuti [urutan SJK](#uji-sjk-dan-laptop-windows) pada laptop latihan.

### Urutan uji di stan

Selesaikan sesi terlebih dahulu. Aturan hasil dan poin tetap berlaku saat server terputus. Setelah setiap langkah periksa kedua alamat lokal di atas. Tunggu layanan siap sebelum langkah berikutnya.

| Perintah | Bukti yang diharapkan |
|---|---|
| `docker compose stop db` | Health 200, ready 503. Web terbuka, aksi yang memerlukan database gagal. |
| `docker compose start --wait db` | Keduanya 200. Muat kembali Dasbor. |
| `docker compose stop web` | Kedua alamat lokal tidak bisa dihubungi. MySQL masih aktif. |
| `docker compose start --wait web` | Keduanya 200. Refresh Dasbor di tab HTTPS yang sama, lalu cek akses dari jaringan seluler. |
| `docker compose --profile tunnel stop tunnel` | Lokal tetap 200. Periksa domain lewat data seluler. |
| `docker compose --profile tunnel start tunnel` | Cek kembali domain termasuk /api/ready. |
| `docker compose --profile tunnel --profile email down` | Container dihapus. Volume tetap ada. Jangan tambahkan opsi `-v` karena menghapus data. |
| `docker compose --profile tunnel --profile email up -d --wait web db email tunnel` | Masuk kembali dengan akun uji lama dan periksa riwayat. |
| `docker compose --profile tunnel --profile email stop` | Semua layanan proyek berhenti. Cek dengan `docker compose --profile tunnel --profile email ps -a`. |

Bila lokal siap tetapi domain gagal, periksa log tunnel dan koneksi internet. Health menguji Apache dan PHP. Ready juga menguji akses tabel MySQL. Periksa login dan jaringan luar secara terpisah.

Ulangi alur Lobi, Arena, Hasil dan Belajar Mandiri pada dua perangkat berbeda. Periksa lebar 360, 390, 430, 768, 1024 dan 1440 piksel, keyboard seluler, tombol Notes, dialog Check-In dan penggantian akun. Catat waktu detak terakhir, durasi putus 8, 10 dan 11 detik, hasil kedua perangkat serta poin setelah memuat ulang.

## 6. Daftar cek Cloudflare dan Hostinger (butuh login pemilik akun)

- [ ] Tunnel `fokusbareng-expo`: **Healthy**. Public hostname `fokusbareng.my.id` dan `www.fokusbareng.my.id` mengarah ke `http://web:80`.
- [ ] DNS: kedua nama memakai CNAME ke tunnel dengan proxy menyala.
- [ ] SSL/TLS: **Always Use HTTPS** menyala. Wake Lock layar Arena butuh HTTPS.
- [ ] Aturan redirect `www.fokusbareng.my.id` ke `fokusbareng.my.id`. Cookie login berlaku per alamat. Tanpa redirect, pengunjung yang masuk lewat `www` tampak belum masuk di alamat tanpa `www`.
- [ ] **Rate limiting: dua aturan, sudah dibuat dan diuji 14 Des 2026 (rinciannya di D11 `docs/arsip/rencana-google-login.md`).** Cek: Security rules menampilkan Rate limiting rules 1 dari 1, dan Rules menampilkan 1 URL Rewrite aktif. Paket Free hanya boleh memakai Path di aturan rate limit, jadi ada dua aturan. Aturan 1 (Rules, Transform Rules, URL Rewrite, `Cap rl untuk aksi sensitif`) menulis ulang path `/api/index.php` menjadi `/api/index.php/rl` bila `aksi` adalah `daftar`, `masuk`, `masuk_google`, atau `buat_room`. Bila aturannya dibuat ulang: di kolom path isi `api/index.php/rl` tanpa garis miring awal, karena kolomnya sudah menampilkan `/`. Aturan 2 (Security rules, `Batas laju aksi sensitif`): Path `/api/index.php/rl`, karakteristik IP, periode 10 detik, 200 permintaan (26 Desember 2026), aksi Block 10 detik. **Jangan** buat aturan rate limit untuk seluruh `/api/index.php`: polling `ambil_room` dan `detak_kehadiran` memblokir semua pengunjung yang berbagi satu IP. Aturan 1 bergantung pada Apache yang menerima path tambahan setelah `index.php`. Bila daftar atau masuk gagal sesudah `docker/apache.conf` diubah, hapus aturan 1 (aturan 2 sendirian tidak berbuat apa-apa).
- [ ] **Bot Fight Mode**: bila menyala, uji daftar dan buat room dari ponsel di data seluler. Bila gagal, matikan.
- [ ] Hostinger: domain aktif, masa berlaku melewati 7 Jan 2027, nameserver mengarah ke Cloudflare.
- [ ] Setelah expo: lepaskan `fokusbareng.my.id` dari proyek Vercel.

## 7. Verifikasi stan menjelang 7 Januari 2027

Tinjauan 26 Desember berdasarkan [gladi 24 Desember](../audit/audit-2026-12-24.md). Gladi terisolasi lulus dengan 181 tes, 29 aksi dan simulasi sampai 50 pemain. Pemulihan cadangan serta health dan ready publik juga sudah diperiksa pada tanggal itu. Ulangi pemeriksaan di lokasi dan catat hasil aktual di [lembar uji perangkat](../pengujian/uji-alpha-uat.md).

- [ ] Tunnel di Wi-Fi tempat expo
- [ ] Banyak ponsel sekaligus lewat satu IP (jumlahnya ditentukan kelompok)
- [ ] Uji dosen: `docker compose stop db`, lalu `stop web`, nyalakan lagi, catat tampilannya (`docs/pengujian/uji-alpha-uat.md` bagian 3)
- [ ] Uji pengiriman ke akun uji, buka tautan sekali, pastikan sesi lama berakhir dan riwayat masih sama.

- [ ] Login Google (bagian 9) di perangkat sungguhan: Client ID sudah dibuat dan dipasang (13 Des 2026). Tombol tampil di situs hidup dan pengambilan kunci Google dari container berhasil, satu login Google asli berhasil di Chrome Mac (13 Des 2026 malam, dari foto). Masuk ulang, uji penolakan, dan perangkat lain belum diuji.
- [ ] Seluruh bagian 6

## 8. Lupa sandi dan akun demo

Sebelum memperbarui web, buat cadangan privat dan uji migrasi sesuai [panduan backend](../../backend/README.md#keandalan-sesi-dan-email). Lakukan saat tidak ada duel atau sesi aktif. Profil email memerlukan RESEND_API_KEY. Di instalasi lokal tanpa pengiriman gunakan `sh scripts/sjk.sh`.

1. Untuk akun email, buka **Masuk → Lupa kata sandi?**. Buka tautan asli dari email dalam 15 menit. Bila halaman dimuat ulang, buka kembali email. Periksa folder spam.
2. Akun Google masuk kembali lewat Google. Jangan mengubah sandi melalui SQL atau meminta pengguna memberikan token.
3. Jika pemulihan terganggu, jalankan `docker compose --profile email ps email` dan `docker compose --profile email logs --tail 30 email`. Periksa status pengiriman Resend. Pantau lokal dengan `sh scripts/monitor-expo.sh --email`.
   Jika pengirim berhenti saat web dan database sehat, jalankan `docker compose --profile email up -d --no-deps --wait email`. Tambahkan `phpmyadmin` setelah `email` jika diperlukan untuk demo. Pastikan monitor mencetak `email=ok`. Pemeriksaan `/api/ready` dan mode `--split` tidak memantau pengiriman email.
4. Pengirim memperbarui penanda setiap siklus berhasil. Jika penanda lebih lama dari 40 detik, permintaan baru ditolak sementara. Antrean di atas dua menit membuat pengirim tidak sehat. Periksa koneksi database, kunci dan domain sebelum mencoba lagi. Jangan menjalankan dua proyek dengan tunnel yang sama.
5. Batas aplikasi per container adalah 120 permintaan per menit untuk masing-masing aksi pemulihan dan satu permintaan per akun lokal per 15 menit. Pantau HTTP 429 dan pemakaian Resend. Saat meninjau Cloudflare, pisahkan kedua aksi ini dari polling duel dan uji jaringan kampus bersama.

### Bila pengirim berhenti dengan kode 137

Pada 23 Desember 2026 pukul 12.44 WIB, Docker Compose meminta lima container berhenti. Log Docker Desktop mencatat pengirim menerima sinyal 28 (`SIGWINCH`) dari image Apache. Setelah tiga detik Docker menghentikannya secara paksa. Status saat diperiksa adalah `ExitCode=137` dan `OOMKilled=false`. Pada 22.16 WIB Compose menjalankan tiga container tanpa pengirim. Permintaan start berikutnya untuk pengirim baru tercatat pukul 22.28 WIB.

Image pengirim sekarang menggunakan PHP CLI dengan ekstensi `pcntl` dan sinyal `SIGTERM`. Pengirim menyelesaikan siklus aktif, menghapus heartbeat lalu keluar. Compose menyediakan waktu 30 detik. Hindari mempersingkat batas ini saat ada pengiriman. Setelah stop yang disengaja, `restart: unless-stopped` tetap menghormati perintah tersebut. Jalankan semua layanan expo dengan perintah di bagian 2. Untuk memulihkan hanya pengirim saat MySQL sudah sehat, gunakan langkah 3 di atas.

Jika kode 137 muncul lagi, periksa waktu kejadian dan status sebelum membuat ulang container.

```sh
docker inspect --format 'exit={{.State.ExitCode}} oom={{.State.OOMKilled}} selesai={{.State.FinishedAt}} sinyal={{.Config.StopSignal}} batas={{.Config.StopTimeout}}' "$(docker compose --profile email ps -aq email)"
```

Cocokkan waktunya dengan log Docker Desktop. Periksa apakah ada permintaan stop, penghentian paksa setelah batas waktu, atau laporan memori habis. Kode 137 saja belum menjelaskan penyebabnya.

### Akun demo

Buat beberapa akun lewat halaman Daftar sebelum hari H. Daftar dan reset membutuhkan sandi minimal 15 karakter dan maksimal 72 byte. Akun lama tetap bisa masuk dengan sandi 6–14 karakter. Catat email dan sandinya di kertas atau catatan pribadi. **Jangan** menulis sandi di repo ini.

| Akun | Email | Dipakai di |
|---|---|---|
| Demo 1 | `demo1@fokusbareng.my.id` | Laptop, profil peramban 1 |
| Demo 2 | `demo2@fokusbareng.my.id` | Laptop, profil peramban 2 (atau jendela private) |
| Demo 3 | `demo3@fokusbareng.my.id` | Ponsel presenter |

- Pakai dua profil peramban (atau satu jendela biasa dan satu private), masing-masing dengan akun berbeda. Presenter tidak perlu keluar lalu masuk lagi.
- Gunakan alamat latihan yang dikuasai tim. Aplikasi mengirim tautan pemulihan lewat Resend untuk akun bersandi saat pengirim aktif.
- Pisahkan data latihan di proyek Docker uji. Jangan mereset database utama untuk membersihkan akun demo.

## 9. Login Google (opsional)

Tombol Google hanya muncul bila `GOOGLE_CLIENT_ID` terisi di `.env`. Tanpa itu, semuanya jalan seperti biasa dan tidak ada kode Google yang dimuat di peramban. Email dan kata sandi tetap ada. Rencana dan keputusan: `docs/arsip/rencana-google-login.md`.

**Menyalakan** (di rumah, jauh sebelum hari H):

1. Buat Client ID jenis **Web application** di Google Cloud Console. Daftarkan `https://fokusbareng.my.id` di Authorized JavaScript origins tanpa path. Untuk uji lokal gunakan origin yang benar-benar dibuka, misalnya `http://localhost:8080` untuk Docker atau `http://localhost:5173` untuk Vite. Biarkan status **Testing** dulu. Dokumen Google menyebut aplikasi yang hanya meminta `openid`, `email`, dan `profile` boleh dipakai akun mana pun, tetapi teks di Console menulis hanya test user. Karena itu uji di langkah 6 dengan akun Google yang **bukan** pemilik project. Bila gagal, atau layar peringatannya mengganggu: isi URL homepage dan URL privacy policy di halaman Branding (tombol **Publish app** terkunci sebelum keduanya terisi), lalu tekan **Publish app**.
2. Buat cadangan (bagian 5).
3. Jalankan migrasi skema **sekali**, sebelum image baru dipasang. Menjalankannya dua kali menghasilkan galat dan tidak mengubah data:

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng' < database/migrasi-google-login.sql
```

4. Isi `GOOGLE_CLIENT_ID=` di `.env`, lalu ikuti [prosedur rilis publik](#rilis-publik). Client ID tertanam di hasil build, jadi `--build` wajib.
5. Cek bahwa container web bisa mengambil kunci Google (butuh internet keluar dan sertifikat CA). Hasilnya harus `ok`:

```bash
docker compose exec -T web php -r 'echo strlen((string) @file_get_contents("https://www.googleapis.com/oauth2/v1/certs")) > 1000 ? "ok\n" : "gagal\n";'
```

6. Uji di empat tempat: Chrome desktop, Safari iPhone, Chrome Android, dan jendela private. Daftar lewat Google dengan akun yang bukan pemilik project, keluar, masuk lagi lewat Google. Lalu tekan Google dengan email yang sudah terdaftar memakai sandi: pesan penolakan harus muncul.
7. Aturan rate limit Cloudflare (bagian 6): sudah dibuat dan diuji 14 Des 2026. `masuk_google` ikut aturan 1. Tidak ada yang perlu dikerjakan di sini.

**Perlu diketahui:**

- Google memblokir login di peramban dalam aplikasi (Instagram, LINE, dan sejenisnya). Pengunjung yang membuka tautan dari sana bisa gagal. Minta mereka membuka tautan di Chrome atau Safari, atau pakai email dan sandi.
- Container web butuh internet keluar ke `www.googleapis.com` untuk mengambil kunci Google (disimpan satu jam). Tanpa itu login Google gagal, login email dan sandi tidak terpengaruh.
- Akun buatan Google tidak punya sandi, jadi tidak ada "lupa sandi" untuk akun itu: mereka masuk lewat Google lagi.
- Email yang sudah terdaftar dengan sandi **tidak** ditautkan ke Google. Pengguna itu tetap masuk dengan email dan sandi.
- CSP di [Apache](../../docker/apache.conf) mengizinkan skrip `/gsi/client`, gaya `/gsi/style`, serta koneksi dan iframe `/gsi/` di accounts.google.com sesuai [panduan Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).
- **Mematikan lagi:** kosongkan `GOOGLE_CLIENT_ID`, lalu ikuti [prosedur rilis publik](#rilis-publik). Akun buatan Google tidak bisa masuk sampai Google dinyalakan lagi.

### Pantauan domain dan email

Jalankan masing-masing di terminal terpisah. Mode publik dapat dijalankan dari mesin lain dengan shell POSIX dan curl agar gangguan tunnel atau laptop ikut terdeteksi. Mode email memerlukan Docker pada host aplikasi.

```sh
sh scripts/monitor-expo.sh --public
sh scripts/monitor-expo.sh --email
```

Mode publik memeriksa HTTPS setiap 15 detik dan hanya menerima HTTP 200 dengan isi persis `{"status":"ready"}`. Mode email mengikuti healthcheck pengirim. Tanpa HC_PING_URL hasil hanya tampil di terminal. Untuk notifikasi, gunakan URL check privat berbeda untuk setiap mode melalui prompt tersembunyi pada bagian Healthchecks, dengan menambahkan opsi mode setelah nama skrip. Jangan pakai ulang URL web atau DB. Uji alarm dan pemulihannya dengan `sh scripts/test-monitor.sh` sebelum menguji pengiriman notifikasi nyata.

Sesudah memperbarui web, cek header pada domain utama HTTPS. HSTS berlaku satu hari khusus domain utama. Di sana CSP juga mengizinkan elemen skrip Cloudflare dari jalur `https://static.cloudflareinsights.com/beacon.min.js` dan versi di bawahnya. Cek di Network bahwa skrip berhasil dimuat dan POST ke `/cdn-cgi/rum` pada domain sendiri mendapat 2xx. Jalur ini mengikuti [panduan Cloudflare](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/). Uji tombol Google, login biasa, undangan, halaman pemulihan dan timer setelah deploy. Jangan aktifkan preload atau perluas HSTS ke subdomain tanpa memeriksa cakupan HTTPS.
