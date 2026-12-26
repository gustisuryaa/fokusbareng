# Arsitektur aplikasi expo

[Alur pengguna](alur-aplikasi.md) · [ERD](../erd/README.md) · [Matriks otorisasi](../pengujian/otorisasi-backend.md)

```mermaid
flowchart TD
    A[Browser pengunjung] -->|HTTPS| B[Cloudflare]
    B --> C[Tunnel]
    C --> D[Apache]
    E[Browser di laptop] -->|localhost 8080| D
    D --> F[Vue dan aset statis]
    D -->|API| G[PHP dan sesi login]
    G -->|PDO| H[(MySQL 8.4)]
    I[phpMyAdmin lokal 8081] --> H
    H --> J[(Volume db-data)]
```

[Vue Router](../../src/router/index.js) memilih layar dan memeriksa sesi. [Pemilih layanan](../../src/services/index.js) memakai PHP secara default. Browser mengirim aksi ke [API](../../backend/api/index.php). PHP memeriksa akses dan menentukan hasil duel. Kedua pemain harus terhubung ke server yang sama.

[Compose](../../docker-compose.yml) menyimpan data MySQL pada volume terpisah dari container web. Tunnel adalah jalur masuk publik opsional. Untuk gangguan web, database atau jaringan, ikuti [runbook](../operasional/runbook-expo.md).

Mode mock memakai data peramban. [Supabase](../alternatif/backend-supabase.md) merupakan backend alternatif dengan akun dan riwayat tersendiri. Mengganti sumber data tidak memindahkan akun.
