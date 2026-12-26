# Back-end FokusBareng (Supabase)

> Di folder ini back-end utama adalah PHP + MySQL (lihat `backend/README.md`, mulai 4 Des 2026). Dokumen ini tetap berlaku untuk versi Supabase, dan tabel fungsi di bagian 5 sama dengan nama aksi API PHP.

Versi 1.0, 29 November 2026. Menggantikan Firebase atas arahan dosen PABW (database harus SQL). Disetujui Naufal (PIC back-end).

## 1. Ringkasan

- **Database:** PostgreSQL di Supabase paket Free, project `fokusbareng`, region Singapura (`ap-southeast-1`).
- **Login:** Supabase Auth, email dan kata sandi.
- **Real-time:** perubahan tabel `room` dikirim lewat Supabase Realtime. Klien juga membaca ulang setiap 5 detik sebagai cadangan.
- **Prinsip:** klien tidak menulis tabel langsung. Semua penulisan lewat fungsi SQL yang memeriksa aturan main dan memakai jam server `now()`. Hasil battle ditulis server, bukan klien.
- **Bentuk data di layar tidak berubah.** `ambil_room` mengirim objek room dengan bentuk yang sama dengan mock (`struktur-data.md` bagian 1). Karena itu `referee.js` dan semua view tetap sama.

## 2. Tabel

Turunan skema MySQL `docs/erd/akademik/p21-p22` dengan tiga tambahan yang dibutuhkan aplikasi.

| Tabel | Isi | Beda dengan ERD v2 |
|---|---|---|
| `tier` | Lima gelar dan ambang poin | Sama |
| `pengguna` | Nama dan email, satu baris per akun Auth | `uid` bertipe `uuid` dari Supabase Auth |
| `room` | Host, mode, durasi, status, waktu, alasan hasil | Tambah `mulai_diminta`, `kedaluwarsa_pada`, `urutan_check_in_hasil`, `diubah_pada` |
| `peserta_room` | Siap, hasil, poin per pemain | `notes` dipindah ke tabel sendiri |
| `notes_peserta` | Isi Notes | **Baru.** Dipisah supaya lawan tidak bisa membacanya sebelum kalah |
| `check_in` | Jadwal Check-In per room | Sama, PK `(id_room, urutan)` |
| `respons_check_in` | Waktu jawaban | Sama, FK komposit ke `peserta_room` |
| `kehadiran` | Detak terakhir dan status online | **Baru.** Pengganti presence Firebase |
| `sesi_mandiri` | Sesi Belajar Mandiri | Tambah `check_in_aktif`, `poin_didapat`, `alasan_berakhir` (30 Nov) |
| `sesi_mandiri_berjalan` | Sesi yang sedang berjalan, satu per pengguna | Baru 1 Des, tanpa akses langsung |

Kendala penting:

- **Durasi:** normal 15, 25, 45, atau 60 menit; demo 3 menit.
- **Status dan alasan:** room selesai wajib punya alasan, dan room yang belum selesai tidak boleh punya alasan.
- **Peserta:** maksimal dua per room, dijaga trigger.
- **Notes:** 1 sampai 140 karakter.

## 3. Keamanan

- **RLS aktif di semua tabel.** Hak tabel bawaan untuk `anon` dan `authenticated` dicabut.
- **Hanya dua tabel yang bisa dibaca langsung:**
  - `room`, oleh pesertanya saja. Ini dibutuhkan Realtime.
  - `tier`.
- **Fungsi API** memakai `SECURITY DEFINER` dan hanya bisa dipanggil pengguna yang masuk.
- **Fungsi pembantu** ada di schema `privat`, yang tidak terbuka ke API.
- **Notes lawan** hanya dikirim oleh `ambil_room` setelah lawan itu menang.
- **Jadwal Check-In** tetap terkirim ke klien sejak battle mulai. Ini batasan MVP yang sama dengan sebelumnya (opsi A).

## 4. Kehadiran dan putus sinyal

- Selama halaman terlihat, klien mengirim `detak_kehadiran` setiap 2 detik.
- Pemain dianggap **terputus** dalam dua kondisi:
  - `online = false`, yang ditulis saat tab disembunyikan atau ditutup, atau
  - detak terakhir sudah lebih dari 6 detik (`presence.staleMs`).
- Waktu terputus dihitung dari detak terakhir. Kalah otomatis berlaku 10 detik setelah itu.
- Angka 2 detik dan 6 detik ada di `gameRules.js`. Angka 6 detik juga ada di `privat.aturan`, dan `tests/sqlRules.test.js` menjaga keduanya tetap sama.

## 5. Fungsi API (dipanggil lewat `supabase.rpc`)

| Fungsi services | Fungsi SQL | Catatan |
|---|---|---|
| `getProfile` | `nama_pengguna`, `riwayat_saya` | Riwayat hanya milik sendiri; room demo tidak dihitung |
| `createRoom` | `buat_room(p_durasi, p_mode)` | Host langsung tercatat sebagai peserta |
| `openRoom` | `buka_room(p_id)` | Mengembalikan rute; tamu dicatat di sini |
| `listenRoom` | `ambil_room(p_id)` + Realtime | Menulis hasil bila wasit sudah memutus |
| `setDuration` | `atur_durasi` | Host, selama di Lobi |
| `setNotes` | `simpan_notes` | Peserta, selama di Lobi |
| `requestStart` | `minta_mulai` | Host, butuh tamu dan Notes 2/2 |
| `cancelStart` | `batal_mulai` | Menghapus status siap kedua pemain |
| `confirmReady` | `konfirmasi_siap` | Battle langsung mulai bila keduanya siap |
| `startBattle` | `mulai_battle` | Cadangan, aman dipanggil berulang |
| `setPresence` | `detak_kehadiran` | Detak berkala |
| `answerCheckIn` | `jawab_check_in(p_id, p_indeks)` | Hanya di jendela 20 detik, sekali |
| `forfeit` | `keluar_battle` | Keluar Arena = kalah |
| `claimResult` | `klaim_hasil` | Server menilai sendiri; isi klaim klien diabaikan |
| `applyPoints` | `poin_room` | Poin sudah ditulis server saat hasil |
| `startSoloSession` | `mulai_sesi_mandiri` | Waktu mulai, teknik, Check-In dicatat server; sesi baru membatalkan yang lama (1 Des) |
| `saveSoloSession` | `simpan_sesi_mandiri` | `p_id` dari `mulai_sesi_mandiri`; poin dihitung server; `p_alasan` wajib sesuai `p_penuh` dan Check-In; simpan ulang aman |
| `listSoloSessions` | `daftar_sesi_mandiri` | |
| `getServerOffset` | `waktu_server` | Selisih jam dihitung dengan waktu pulang-pergi |

Galat membawa kode `ERROR_CODES` di kolom HINT, lalu diterjemahkan oleh `src/services/supabase/mapping.js`.

## 6. Wasit

`privat.nilai_battle` dan `privat.kekalahan` adalah port langsung dari `evaluateBattle` dan `findLoss` di `src/domain/referee.js`.

- `supabase/tests/uji-wasit.mjs` membandingkan keduanya pada room acak. Hasil uji 1 Des 2026: **sama di 2400 titik waktu**, 19 uji lolos.
- Bila aturan wasit diubah, ubah keduanya, lalu jalankan uji itu.

## 7. Pengaturan project

1. Terapkan semua migrasi di `supabase/migrations/` secara berurutan. Di project `fokusbareng` kedelapan migrasi sudah diterapkan (tiga migrasi 1 Des, `sesi_mulai_server`, `poin_sebanding`, dan `indeks_respons`, diterapkan 1 Des 2026). Akun yang pernah membuat room tidak bisa dihapus dari dashboard Auth karena `room.uid_pembuat` memakai `on delete restrict`; hapus dulu room miliknya bila perlu. Selama migrasi belum diterapkan, RPC dengan parameter baru gagal dan Rangkuman menampilkan "Belum tersimpan".
2. Matikan **Confirm email** di Authentication > Sign In / Providers > Email. Kalau tetap aktif, pendaftaran tidak langsung masuk, dan pengiriman email bawaan Supabase dibatasi sehingga cepat habis.
3. Isi `.env` (lihat `.env.example`).
4. Project Free dijeda Supabase bila tidak ada aktivitas selama seminggu. Buka dasbor atau aplikasinya beberapa hari sebelum expo.
