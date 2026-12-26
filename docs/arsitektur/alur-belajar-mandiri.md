# Belajar Mandiri

```mermaid
flowchart TD
    A[Dasbor] --> B[Belajar Mandiri]
    B --> C[Pilih teknik dan pengaturan]
    C --> D[Sesi aktif]
    D -->|Selesai atau diakhiri| E[Rangkuman]
    E --> B
    F[Buka ulang halaman sesi] --> G{Data akun saat ini}
    G -->|Sesi aktif| D
    G -->|Hanya hasil tersedia| E
    G -->|Kosong| B
```

1. [Pilihan belajar](../../src/views/SoloView.vue) berada di `/mandiri`. Pada ponsel, pilihan teknik menggunakan `/mandiri/teknik`. Desktop menyatukannya dalam satu layar.
2. [Sesi](../../src/views/SoloSessionView.vue) di `/mandiri/sesi` menjalankan timer sesuai teknik dan opsi Check-In. Tabel `sesi_mandiri_berjalan` menyimpan paling banyak satu sesi aktif per pengguna.
3. [Rangkuman](../../src/views/SoloSummaryView.vue) di `/mandiri/rangkuman` menampilkan hasil. Riwayat tersimpan di `sesi_mandiri`.

Untuk menguji isolasi akun, mulai sesi dengan akun A, muat ulang, lalu ganti ke akun B pada perangkat yang sama. Pastikan timer dan hasil A tidak muncul untuk B. Periksa kembali riwayat A setelah masuk ulang.
