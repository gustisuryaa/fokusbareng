# Duel dan pemulihan room

```mermaid
flowchart TD
    A[Buat room atau buka undangan] --> B[Baca room setelah login]
    B --> C{Status yang diterima}
    C -->|Menunggu| D[Lobi]
    D -->|Duel dimulai| E[Arena]
    C -->|Berjalan| E
    E -->|Hasil tersedia| F[Hasil]
    C -->|Selesai| F
    B -->|Gangguan jaringan| G[Coba lagi]
    G --> B
    B -->|Room hilang atau akses ditolak| H[Pesan sesuai penyebab]
    F -->|Main lagi| I[Lobi baru]
```

| Layar | Rute | Tanggung jawab |
|---|---|---|
| [Lobi](../../src/views/LobbyView.vue) | `/room/:id` | Undangan, durasi, Notes dan kesiapan. Jika hasil sudah ada, langsung ke Hasil. |
| [Arena](../../src/views/ArenaView.vue) | `/room/:id/arena` | Timer dan Check-In. Kembali ke Lobi bila duel belum dimulai. |
| [Hasil](../../src/views/ResultView.vue) | `/room/:id/hasil` | Tampilkan hasil dari server. Jika belum selesai, kembali ke Arena atau Lobi sesuai status. |

Saat masuk ulang, pertahankan ID dan mode. Uji dua kondisi dengan tautan Arena yang sama, ketika duel masih berlangsung dan setelah lawan menyelesaikannya. Gangguan jaringan tidak membuktikan room hilang. Lihat [aturan permainan](../keputusan-aturan.md) dan [uji pemulihan](../pengujian/uji-alpha-uat.md).
