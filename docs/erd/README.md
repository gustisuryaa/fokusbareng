# ERD FokusBareng · MySQL 8.4

[Diagram PNG](erd-fokusbareng.png) · [Kamus data dan FK gabungan](kamus-data.md) · [Skema aplikasi](../../database/fokusbareng.sql) · [Migrasi](../../database/README.md)

Sepuluh tabel dan sepuluh FK. Setiap anak merujuk tepat satu induk per FK. Lingkaran berarti opsional, garis tunggal berarti satu dan kaki bercabang berarti banyak.

```mermaid
erDiagram
    pengguna ||--o{ room : membuat
    room ||--o{ peserta_room : memiliki
    pengguna ||--o{ peserta_room : mengikuti
    peserta_room ||--o| notes_peserta : menyimpan
    room ||--o{ check_in : menjadwalkan
    check_in ||--o{ respons_check_in : menerima
    peserta_room ||--o{ respons_check_in : menjawab
    peserta_room ||--o| kehadiran : mencatat
    pengguna ||--o{ sesi_mandiri : menyelesaikan
    pengguna ||--o{ sesi_mandiri_berjalan : menjalankan
    tier {
        int id_tier PK
        varchar nama_tier UK
        int poin_minimum UK
    }
```

- Trigger `trg_peserta_maks_dua` membatasi satu room hingga dua peserta. Pembuat dan peserta merupakan dua relasi berbeda.
- Identitas peserta adalah pasangan room dan pengguna. Respons harus cocok dengan peserta sekaligus jadwal dalam room yang sama.
- `tier` adalah acuan rentang poin tanpa FK. `status_room` merupakan view yang menampilkan room menunggu yang lewat batas waktu sebagai kedaluwarsa.
- Satu pengguna dapat memiliki satu sesi berjadwal dan satu sesi pra-migrasi tanpa jadwal server. Riwayat memakai ID sesi sebagai PK.

## Tugas basis data

[SQL akademik terpisah](akademik/README.md) memuat model lama P19–P22. Untuk instalasi aplikasi, gunakan skema di folder database.
