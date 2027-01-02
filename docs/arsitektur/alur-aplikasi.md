# Alur pengguna

[Router Vue](../../src/router/index.js) memiliki 15 rute aplikasi saat memakai backend PHP. Hitungan ini mengecualikan dua halaman pengembangan dan pengalihan alamat tak dikenal. [Skenario UAT](../pengujian/uji-alpha-uat.md) memuat langkah pengujian perangkat.

| Akses | Rute |
|---|---|
| Tamu tanpa sesi akun | `/`, `/masuk`, `/daftar`, `/lupa-sandi` |
| Dengan atau tanpa sesi akun | `/demo`, `/atur-sandi` |
| Dasbor dan peringkat setelah login | `/dasbor`, `/peringkat` |
| Mandiri setelah login | `/mandiri`, `/mandiri/teknik`, `/mandiri/sesi`, `/mandiri/rangkuman` |
| Duel setelah login | `/room/:id`, `/room/:id/arena`, `/room/:id/hasil` |

Demo tamu memakai identitas sementara tanpa poin permanen. Peringkat tersedia pada backend PHP dan menampilkan skor mingguan atau sepanjang waktu.

## Masuk dan undangan

```mermaid
flowchart TD
    A[Buka halaman privat] --> B{Sesi aktif?}
    B -->|Ya| C[Tujuan awal]
    B -->|Tidak| D[Masuk]
    D -->|Berhasil| C
    E[Beranda] --> D
    E --> F[Daftar]
    F -->|Verifikasi email aktif| J[Tautan aktivasi]
    J --> K[Pilih nama dan sandi]
    F -->|Tanpa verifikasi email| K
    K --> G[Dasbor atau tujuan undangan]
    D --> H[Lupa sandi]
    H --> I[Atur sandi lewat tautan]
```

Beranda `/`, `/masuk`, `/daftar` dan `/lupa-sandi` ditujukan untuk tamu. Pengguna yang sudah masuk diarahkan ke tujuan internal yang valid atau `/dasbor`. Rute `/atur-sandi` menangani pemulihan. Saat sesi habis di halaman privat, aplikasi membawa pengguna ke Masuk dengan alamat tujuan lengkap, termasuk parameter mode demo.

## Dua jalur belajar

- [Duel dan pemulihan room](alur-duel.md) mencakup undangan, Lobi, Arena dan Hasil.
- [Belajar Mandiri](alur-belajar-mandiri.md) mencakup teknik, timer, pemulihan dan rangkuman.

Alamat tak dikenal kembali ke `/`. Setelah itu aturan sesi berlaku kembali.
