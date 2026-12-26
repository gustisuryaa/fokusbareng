# Alur pengguna

[Router Vue](../../src/router/index.js) memiliki 13 rute aplikasi. Dua halaman komponen khusus development tidak masuk alur expo. [Skenario UAT](../pengujian/uji-alpha-uat.md) memuat langkah pengujian perangkat.

## Masuk dan undangan

```mermaid
flowchart TD
    A[Buka halaman privat] --> B{Sesi aktif?}
    B -->|Ya| C[Tujuan awal]
    B -->|Tidak| D[Masuk]
    D -->|Berhasil| C
    E[Beranda] --> D
    E --> F[Daftar]
    F -->|Akun aktif| G[Dasbor atau tujuan undangan]
    D --> H[Lupa sandi]
    H --> I[Atur sandi lewat tautan]
```

Beranda `/`, `/masuk`, `/daftar` dan `/lupa-sandi` ditujukan untuk tamu. Pengguna yang sudah masuk diarahkan ke tujuan internal yang valid atau `/dasbor`. Rute `/atur-sandi` menangani pemulihan. Saat sesi habis di halaman privat, aplikasi membawa pengguna ke Masuk dengan alamat tujuan lengkap, termasuk parameter mode demo.

## Dua jalur belajar

- [Duel dan pemulihan room](alur-duel.md) mencakup undangan, Lobi, Arena dan Hasil.
- [Belajar Mandiri](alur-belajar-mandiri.md) mencakup teknik, timer, pemulihan dan rangkuman.

Alamat tak dikenal kembali ke `/`. Setelah itu aturan sesi berlaku kembali.
