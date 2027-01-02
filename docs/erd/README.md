# ERD FokusBareng · MySQL 8.4

[Diagram PNG](erd-fokusbareng.png) · [Kamus data dan FK gabungan](kamus-data.md) · [Skema aplikasi](../../database/fokusbareng.sql) · [Migrasi](../../database/README.md)

11 tabel, 69 kolom dan 10 FK. Setiap anak merujuk tepat satu induk per FK. Lingkaran berarti opsional, garis tunggal berarti satu dan kaki bercabang berarti banyak.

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
    aktivasi_email {
        varchar uid PK
        varchar email UK
        datetime reset_diminta
        binary reset_hash UK
        tinyint reset_coba
        datetime reset_berikut
    }
    pengguna {
        varchar uid PK
        varchar nama
        varchar email UK
        varchar kata_sandi
        int versi_sesi
        datetime reset_diminta
        binary reset_hash UK
        tinyint reset_coba
        datetime reset_berikut
        varchar google_sub UK
        datetime dibuat_pada
    }
    room {
        varchar id_room PK
        varchar uid_pembuat FK
        enum mode
        int durasi_menit
        enum status
        boolean mulai_diminta
        datetime dibuat_pada
        datetime kedaluwarsa_pada
        datetime waktu_mulai
        datetime waktu_selesai
        enum alasan_hasil
        int urutan_check_in_hasil
    }
    peserta_room {
        varchar id_room PK, FK
        varchar uid PK, FK
        boolean siap
        enum hasil
        int poin_didapat
        datetime bergabung_pada
    }
    notes_peserta {
        varchar id_room PK, FK
        varchar uid PK, FK
        varchar isi
    }
    check_in {
        varchar id_room PK, FK
        int urutan PK
        datetime waktu_jadwal
    }
    respons_check_in {
        varchar id_room PK, FK
        int urutan PK, FK
        varchar uid PK, FK
        datetime waktu_respons
    }
    kehadiran {
        varchar id_room PK, FK
        varchar uid PK, FK
        boolean online
        datetime terakhir
    }
    sesi_mandiri {
        varchar id_sesi PK
        varchar uid FK
        enum teknik
        int menit_fokus
        datetime waktu_mulai
        datetime waktu_selesai
        boolean selesai_penuh
        boolean check_in_aktif
        int poin_didapat
        enum alasan_berakhir
    }
    sesi_mandiri_berjalan {
        varchar uid UK, FK
        varchar id_sesi PK
        enum teknik
        boolean check_in_aktif
        datetime waktu_mulai
        json rencana
        boolean tanpa_jadwal UK
    }
```

- `aktivasi_email` menyimpan permintaan sebelum akun dibuat sehingga tidak memiliki FK ke `pengguna`.
- Trigger `trg_peserta_maks_dua` membatasi satu room hingga dua peserta. Pembuat dan peserta merupakan dua relasi berbeda.
- Identitas peserta adalah pasangan room dan pengguna. Respons harus cocok dengan peserta sekaligus jadwal dalam room yang sama.
- `tier` adalah acuan rentang poin tanpa FK. `status_room` merupakan view yang menampilkan room menunggu yang lewat batas waktu sebagai kedaluwarsa.
- Satu pengguna dapat memiliki satu sesi berjadwal dan satu sesi pra-migrasi tanpa jadwal server. Pada `sesi_mandiri_berjalan`, PK adalah `id_sesi` dan UK gabungan `(uid, tanpa_jadwal)` membatasi jumlahnya hingga dua. Mermaid memakai simbol banyak untuk kedua relasi berbatas dua.

## Tugas basis data

[SQL akademik terpisah](akademik/README.md) memuat model lama P19–P22. Untuk instalasi aplikasi, gunakan skema di folder database.
