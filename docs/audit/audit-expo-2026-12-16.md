# FokusBareng · Tindak lanjut audit Rocky

Audit 16 Desember, verifikasi lokal 17 Desember 2026 WIB. Basis Git `9e8b595` ditambah perubahan lokal. [GitHub Actions untuk versi dasar](https://github.com/gustisuryaa/fokusbareng/actions/runs/49469623362) terpisah dari [gladi lokal terbaru](../pengujian/hasil-gladi-docker.md).

## Ring timer dan Check-In

Masalah FB-01 terulang di Chrome headless pada macOS. Pada 1280 × 550 CSS px, angka **60:00** selebar 317,6 px melampaui diameter 286 px. Tombol keluar bertabrakan dengan Jejak Check-In. Ring kini menyesuaikan ruang setelah panel lain terpasang. Ukuran angka mengikuti sisi terpendek wadah SVG. Pada ukuran jendela yang sama, angka menjadi 182 px di dalam ring 275 px. Hitung mundur, sinkronisasi, poin dan putusan duel tetap sama.

Uji visual memakai komponen Vue dan data mock dengan jam tetap. Pada 20 ukuran layar, pengukuran mencakup Arena 60:00, 59:59, timer 00:00, Mandiri fokus, istirahat dan Check-In. Seluruh 120 kombinasi lolos pemeriksaan posisi angka dan label. Tombol Check-In masuk layar dan panel bawah tidak menutup tombol keluar di ukuran yang diuji.

| Kelompok | Ukuran area tampilan dalam CSS px |
|---|---|
| Ponsel | 320×568, 360×500, 360×640, 390×844, 430×932 |
| Tablet dan mendatar | 768×550, 844×390, 912×480, 915×412 |
| Desktop | 1024×400, 1024×440, 1024×768, 1093×550, 1280×400, 1280×550, 1280×720, 1366×650, 1366×768, 1440×900, 1920×1080 |

**Menunggu Windows.** Uji Chrome atau Edge pada laptop cadangan dengan skala layar aktual dan zoom 100% serta 125%. Coba skala Windows 100%, 125% dan 150% bila tersedia. Periksa jendela penuh dan pendek, pergantian digit, label, fokus tombol dan jawaban Check-In. Catat ukuran, skala, zoom dan versi Git. Ulangi satu duel di dua perangkat sampai hasil sama.

## Pemeriksaan operasional

| Audit | Hasil |
|---|---|
| FB-02 | [Panduan skema](../../backend/README.md#volume-aktif-dan-perubahan-skema) memisahkan migrasi, uji layanan dan reset. Tidak menjalankan migrasi pada volume utama. |
| FB-03 dan FB-04 | [Prosedur SJK, Windows dan perpindahan host](../operasional/runbook-expo.md#uji-sjk-dan-laptop-windows) tersedia. PowerShell, perpindahan tunnel dan pemulihan di Windows belum diuji. |
| FB-05 dan FB-06 | README menjelaskan Node 24 di host dan Node 22 di Docker, keduanya memakai lockfile. Indeks tidak lagi bergantung pada dua dokumen lokal yang diabaikan Git. |
| FB-07 | Navigasi jangkar mengikuti preferensi kurangi gerakan. Dua tes router memeriksa kedua pilihan. |
| FB-08 dan FB-09 | [Gladi Docker](../pengujian/hasil-gladi-docker.md) memakai PHP + MySQL lokal. Pengujian beban tidak menyentuh tunnel. Cadangan Supabase perlu uji ulang dengan dua akun. |

FB-10 sampai FB-12 tetap untuk evaluasi sesudah expo. Pemecahan komponen besar, penataan aset dan reorganisasi pengujian tidak diperlukan untuk perbaikan ini.
