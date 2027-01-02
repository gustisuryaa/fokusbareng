# Dokumentasi FokusBareng

Mulai dari [panduan menjalankan aplikasi](../README.md) dan [panduan SJK](operasional/sjk.md). Versi utama memakai Vue, PHP, MySQL, dan Docker Compose.

## Aplikasi aktif

| Kebutuhan | Panduan |
|---|---|
| Memahami sistem | [Arsitektur expo](arsitektur/README.md) dan [alur pengguna](arsitektur/alur-aplikasi.md) |
| Menelusuri sesi | [Duel dan pemulihan](arsitektur/alur-duel.md) dan [Belajar Mandiri](arsitektur/alur-belajar-mandiri.md) |
| Membaca database | [ERD MySQL](erd/README.md), [PNG](erd/erd-fokusbareng.png) dan [kamus data](erd/kamus-data.md) |
| Memperbarui volume lama | [Panduan migrasi](../database/README.md) |

## Progres dan bukti pengujian

| Dokumen | Kegunaan |
|---|---|
| [Gladi end-to-end](pengujian/e2e.md) | Hasil E01–E07 dan E09–E10. Panduan otomatisasi timer E08 untuk Windows. |
| [Hasil gladi Docker](pengujian/hasil-gladi-docker.md) | Perbandingan beban, pemulihan, ketahanan volume dan cakupan pengujian. |
| [Otorisasi backend](pengujian/otorisasi-backend.md) | Matriks 31 aksi PHP dan pengujian dengan enam akun sintetis. |
| [Alpha dan UAT](pengujian/uji-alpha-uat.md) | Alpha internal selesai, bukti pengujian dan target UAT eksternal yang belum terverifikasi. |
| [Runbook expo](operasional/runbook-expo.md) | Persiapan stan, tunnel, prosedur cadangan dan pemulihan. |

## Audit

[Rilis keamanan 3 Januari](audit/rilis-2027-01-03.md) mencatat hasil verifikasi produksi dan pemulihan cadangan. [Audit keamanan 2 Januari](audit/keamanan-2027-01-02.md) mencakup Vue, API PHP, izin MySQL dan Docker.

Baca [hasil pemeriksaan pengumpulan 4 Januari](audit/pengumpulan-2027-01-02.md). Lihat [kesiapan expo 27 Desember](audit/kesiapan-expo-2026-12-27.md) untuk hasil simulasi 50 pemain, TLS dan pemeriksaan database setelah pembersihan. [Indeks audit](audit/README.md) menyimpan laporan terdahulu. Nomor baris dan hasil pengujian mengacu pada revisi saat masing-masing audit dilakukan.

## Lingkup dan keputusan

- [Project Charter Kelompok 6](<resmi/Project Charter FokusBareng Kelompok 6.docx.pdf>) dan [daftar dokumen resmi](resmi/README.md).
- [Keputusan aturan permainan](keputusan-aturan.md) dan [riwayat login Google](arsip/rencana-google-login.md).
- [Pengantar aplikasi](../README.md) dan [panduan backend PHP](../backend/README.md).

## Desain dan implementasi

- [Panduan desain](desain/design-system.md) dan [identitas visual](desain/brand/README.md).
- [Arsip akademik P19–P22](erd/akademik/README.md) memakai database latihan tersendiri.
- [Backend alternatif Supabase](alternatif/backend-supabase.md), [panduan Supabase](../supabase/README.md) dan [struktur data historis](arsip/struktur-data.md).

## Arsip

Gunakan [indeks arsip](arsip/README.md) untuk menelusuri proses awal. Dokumen lama mencakup [audit backend](arsip/audit-backend.md), [pemetaan Figma dan WBS](arsip/audit-figma-wbs.md), [laporan tahap 5](arsip/laporan-tahap5.md) serta [usulan Firebase](arsip/usulan-firebase-v1.3.md). Pemetaan lama membantu mencari aktivitas, sedangkan nomor dan lingkup final mengikuti dokumen kelompok yang disetujui.
