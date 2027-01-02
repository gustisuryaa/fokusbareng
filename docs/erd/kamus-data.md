# Kamus data MySQL

[Diagram relasi](README.md) · [DDL lengkap](../../database/fokusbareng.sql)

Waktu disimpan dalam UTC, dengan presisi milidetik. PK berarti kunci primer, FK kunci asing, UK kunci unik. Kunci gabungan dibaca sebagai satu pasangan atau tripel.

## tier

Ambang poin setiap gelar. PK `id_tier`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_tier` | `INT` | Tidak | PK | AUTO_INCREMENT |
| `nama_tier` | `VARCHAR(20)` | Tidak | UK | — |
| `poin_minimum` | `INT` | Tidak | UK | — |

## aktivasi_email

Permintaan verifikasi sebelum akun dibuat. PK `uid` mengidentifikasi permintaan, tanpa FK ke `pengguna`. Alamat email dan hash tautan masing-masing unik. Indeks `reset_diminta` mendukung pembersihan permintaan kedaluwarsa.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `uid` | `VARCHAR(28)` | Tidak | PK | — |
| `email` | `VARCHAR(100)` | Tidak | UK | — |
| `reset_diminta` | `DATETIME(3)` | Tidak | — | — |
| `reset_hash` | `BINARY(32)` | Ya | UK | — |
| `reset_coba` | `TINYINT UNSIGNED` | Tidak | — | 0 |
| `reset_berikut` | `DATETIME(3)` | Ya | — | — |

## pengguna

Identitas akun, metode masuk dan pemulihan sandi. PK `uid`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `uid` | `VARCHAR(28)` | Tidak | PK | — |
| `nama` | `VARCHAR(60)` | Tidak | — | — |
| `email` | `VARCHAR(100)` | Tidak | UK | — |
| `kata_sandi` | `VARCHAR(255)` | Ya | — | — |
| `versi_sesi` | `INT UNSIGNED` | Tidak | — | 0 |
| `reset_diminta` | `DATETIME(3)` | Ya | — | — |
| `reset_hash` | `BINARY(32)` | Ya | UK | — |
| `reset_coba` | `TINYINT UNSIGNED` | Tidak | — | 0 |
| `reset_berikut` | `DATETIME(3)` | Ya | — | — |
| `google_sub` | `VARCHAR(255)` | Ya | UK | — |
| `dibuat_pada` | `DATETIME(3)` | Tidak | — | — |

## room

Konfigurasi, masa berlaku dan hasil duel. PK `id_room`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK | — |
| `uid_pembuat` | `VARCHAR(28)` | Tidak | FK | — |
| `mode` | `ENUM('normal', 'demo')` | Tidak | — | 'normal' |
| `durasi_menit` | `INT` | Tidak | — | 25 |
| `status` | `ENUM('menunggu', 'berjalan', 'selesai')` | Tidak | — | 'menunggu' |
| `mulai_diminta` | `BOOLEAN` | Tidak | — | FALSE |
| `dibuat_pada` | `DATETIME(3)` | Tidak | — | — |
| `kedaluwarsa_pada` | `DATETIME(3)` | Tidak | — | — |
| `waktu_mulai` | `DATETIME(3)` | Ya | — | — |
| `waktu_selesai` | `DATETIME(3)` | Ya | — | — |
| `alasan_hasil` | `ENUM('keluar', 'check_in_terlewat', 'terputus', 'waktu_habis')` | Ya | — | — |
| `urutan_check_in_hasil` | `INT` | Ya | — | — |

- `(uid_pembuat)` → `pengguna(uid)` · ON DELETE RESTRICT

## peserta_room

Keanggotaan, kesiapan dan perolehan poin per pemain. PK `id_room, uid`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK, FK | — |
| `uid` | `VARCHAR(28)` | Tidak | PK, FK | — |
| `siap` | `BOOLEAN` | Tidak | — | FALSE |
| `hasil` | `ENUM('menang', 'kalah', 'seri')` | Ya | — | — |
| `poin_didapat` | `INT` | Ya | — | — |
| `bergabung_pada` | `DATETIME(3)` | Tidak | — | — |

- `(id_room)` → `room(id_room)` · ON DELETE CASCADE

- `(uid)` → `pengguna(uid)` · ON DELETE RESTRICT

## notes_peserta

Isi Notes terpisah dari data peserta. PK `id_room, uid`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK, FK | — |
| `uid` | `VARCHAR(28)` | Tidak | PK, FK | — |
| `isi` | `VARCHAR(140)` | Tidak | — | — |

- `(id_room, uid)` → `peserta_room(id_room, uid)` · ON DELETE CASCADE

## check_in

Jadwal Check-In per room. PK `id_room, urutan`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK, FK | — |
| `urutan` | `INT` | Tidak | PK | — |
| `waktu_jadwal` | `DATETIME(3)` | Tidak | — | — |

- `(id_room)` → `room(id_room)` · ON DELETE CASCADE

## respons_check_in

Jawaban seorang peserta untuk satu jadwal. PK `id_room, urutan, uid`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK, FK | — |
| `urutan` | `INT` | Tidak | PK, FK | — |
| `uid` | `VARCHAR(28)` | Tidak | PK, FK | — |
| `waktu_respons` | `DATETIME(3)` | Tidak | — | — |

- `(id_room, urutan)` → `check_in(id_room, urutan)` · ON DELETE CASCADE

- `(id_room, uid)` → `peserta_room(id_room, uid)` · ON DELETE CASCADE

## kehadiran

Status online dan waktu pembaruan terakhir. PK `id_room, uid`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_room` | `VARCHAR(20)` | Tidak | PK, FK | — |
| `uid` | `VARCHAR(28)` | Tidak | PK, FK | — |
| `online` | `BOOLEAN` | Tidak | — | — |
| `terakhir` | `DATETIME(3)` | Tidak | — | — |

- `(id_room, uid)` → `peserta_room(id_room, uid)` · ON DELETE CASCADE

## sesi_mandiri

Riwayat sesi belajar yang telah berakhir. PK `id_sesi`.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `id_sesi` | `VARCHAR(20)` | Tidak | PK | — |
| `uid` | `VARCHAR(28)` | Tidak | FK | — |
| `teknik` | `ENUM('pomodoro', 'fokus_panjang', 'satu_blok')` | Tidak | — | — |
| `menit_fokus` | `INT` | Tidak | — | — |
| `waktu_mulai` | `DATETIME(3)` | Tidak | — | — |
| `waktu_selesai` | `DATETIME(3)` | Tidak | — | — |
| `selesai_penuh` | `BOOLEAN` | Tidak | — | — |
| `check_in_aktif` | `BOOLEAN` | Tidak | — | FALSE |
| `poin_didapat` | `INT` | Tidak | — | 0 |
| `alasan_berakhir` | `ENUM('selesai', 'manual', 'lewat_checkin', 'keluar_tab')` | Ya | — | — |

- `(uid)` → `pengguna(uid)` · ON DELETE CASCADE

## sesi_mandiri_berjalan

Sesi aktif dan rencana pemulihan per akun. PK `id_sesi`. Kunci unik gabungan `(uid, tanpa_jadwal)` memisahkan sesi aktif dan sesi pra-migrasi.

| Kolom | Tipe | Boleh NULL | Kunci | Bawaan |
|---|---|---|---|---|
| `uid` | `VARCHAR(28)` | Tidak | UK, FK | — |
| `id_sesi` | `VARCHAR(20)` | Tidak | PK | — |
| `teknik` | `ENUM('pomodoro', 'fokus_panjang', 'satu_blok')` | Tidak | — | — |
| `check_in_aktif` | `BOOLEAN` | Tidak | — | — |
| `waktu_mulai` | `DATETIME(3)` | Tidak | — | — |
| `rencana` | `JSON` | Ya | — | — |
| `tanpa_jadwal` | `BOOLEAN` | Ya | UK | Dihitung dari `rencana IS NULL` |

- `(uid)` → `pengguna(uid)` · ON DELETE CASCADE
