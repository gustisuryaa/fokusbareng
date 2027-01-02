# Database aplikasi

[ERD](../docs/erd/README.md) · [Kamus data](../docs/erd/kamus-data.md) · [Cadangan dan gladi](../docs/operasional/runbook-expo.md#5-gladi-docker-dan-cadangan)

## Instalasi baru

Docker Compose memasang [fokusbareng.sql](fokusbareng.sql) saat volume MySQL pertama kali dibuat. Skema ini sudah mencakup enam perubahan di bawah. Jangan mengimpor migrasi tambahan pada instalasi baru. [SQL tugas kuliah](../docs/erd/akademik/README.md) hanya untuk server latihan.

## Volume lama

Pembaruan image web tidak memperbarui isi volume. Selesaikan duel, hentikan penulisan, catat versi Git dan jalankan `sh scripts/backup.sh` dari akar repo. Simpan dump di luar Git. Uji pemulihan pada MySQL terpisah dan bandingkan jumlah akun, room, hasil serta sesi.

Periksa salinan terlebih dahulu di phpMyAdmin atau klien MySQL.

```sql
USE fokusbareng;
SHOW CREATE TABLE pengguna;
SHOW CREATE TABLE sesi_mandiri_berjalan;
SHOW FULL TABLES;
SHOW TRIGGERS;
```

Bandingkan dengan DDL aktif, termasuk indeks dan kendala. Terapkan hanya perubahan yang seluruh komponennya belum ada, sekali per database. Bila sebagian sudah ada, hentikan dan periksa perbedaan sebelum melanjutkan.

| Urutan pemeriksaan | Berkas | Komponen |
|---|---|---|
| 1 | [Reset sandi](migrasi-reset-sandi.sql) | versi_sesi, reset_diminta, reset_hash dan indeks reset |
| 2 | [Keandalan](migrasi-keandalan.sql) | Setelah langkah 1, menambah reset_coba, reset_berikut dan rencana sesi aktif |
| 3 | [Login Google](migrasi-google-login.sql) | google_sub unik, kata_sandi nullable dan kendala chk_pengguna_masuk |
| 4 | [Status room](migrasi-status-room.sql) | View status_room. Jika sudah ada, periksa dengan `SHOW CREATE VIEW status_room` |
| 5 | [Mandiri lama](migrasi-mandiri-lama.sql) | Setelah langkah 2. PK menjadi `id_sesi`, indeks unik `(uid, tanpa_jadwal)` memisahkan sesi lama dan sesi aktif. |
| 6 | [Aktivasi email](migrasi-aktivasi.sql) | Tabel antrean aktivasi terpisah. Tidak mengubah data pengguna yang sudah ada. |

Jalankan migrasi aktivasi dengan database `fokusbareng` terpilih. Untuk instalasi yang sudah memakai akun layanan terpisah, tambahkan izin berikut dengan akun administrator sesudah membuat tabel. Jangan membuat ulang akun layanan atau mengganti kata sandinya.

```sql
GRANT SELECT, INSERT, UPDATE (uid), DELETE ON fokusbareng.aktivasi_email TO 'fb_web'@'%';
GRANT SELECT, UPDATE (reset_berikut, reset_coba, reset_hash) ON fokusbareng.aktivasi_email TO 'fb_email'@'%';
```

Perbarui web dan pengirim email bersamaan. Cek kesehatan pengirim, `/api/ready`, aktivasi akun baru, dan login akun lama. [Alur aktivasi](../backend/README.md#aktivasi-akun-baru).

Hentikan penulisan selama migrasi Mandiri dan pergantian web. Setelah akun punya dua baris, jangan jalankan backend lama karena operasi lamanya mengubah seluruh sesi berdasarkan UID.

Sesudah uji pada salinan berhasil dan tim siap, ulangi perubahan terpilih pada volume tujuan sebelum memasang web baru. Periksa `/api/ready`, login, profil, riwayat, duel dan Mandiri. Jika gagal, hentikan penulisan dan pulihkan cadangan terverifikasi pada volume terpisah bersama versi web yang cocok. Pertahankan volume lama sampai hasilnya diperiksa.

**Jangan gunakan reset.sql atau docker compose down -v pada data stan.** Keduanya dapat menghapus data.

## Hak tulis akun web

[Penyiapan akun baru](../scripts/akun-runtime.sh) membatasi UPDATE pada kolom yang digunakan API. Pembuatan ulang container tidak mengubah hak akun yang sudah ada.

Untuk instalasi lama dengan akun terpisah, periksa `SHOW GRANTS FOR 'fb_web'@'%'` dan simpan hasilnya secara privat sebelum perubahan. [Penyesuaian izin](izin-update-web.sql) khusus untuk skema lengkap 11 tabel dengan akun tersebut. Uji dahulu pada salinan terisolasi. Jalankan saat tidak ada penulisan karena perubahan izin MySQL berlaku langsung dan tidak dapat dibatalkan dengan ROLLBACK. Jika ada kegagalan, hentikan proses dan pulihkan grant lama sebelum membuka layanan. Verifikasi kembali izin, aktivasi, pemulihan sandi, duel dan Mandiri.
