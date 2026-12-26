# Dokumentasi FokusBareng

Mulai dari [panduan menjalankan aplikasi](../README.md) dan [panduan SJK](sjk.md). Versi utama memakai Vue, PHP, MySQL, dan Docker Compose.

## Progres dan bukti pengujian

| Dokumen | Kegunaan |
|---|---|
| [Hasil gladi Docker](hasil-gladi-docker.md) | Perbandingan beban, pemulihan, ketahanan volume dan cakupan pengujian. |
| [Otorisasi backend](otorisasi-backend.md) | Matriks hak akses aksi PHP dan pengujian tiga akun. |
| [Alpha dan UAT](uji-alpha-uat.md) | Usulan skenario, kriteria penerimaan dan prosedur pengukuran timer. |
| [Runbook expo](runbook-expo.md) | Persiapan stan, tunnel, prosedur cadangan dan pemulihan. |

## Audit

Baca [audit 24 Desember](audit/audit-2026-12-24.md) untuk hasil uji sesi dan pemulihan. [Folder audit](audit/) menyimpan laporan terdahulu. Nomor baris dan hasil pengujian mengacu pada revisi saat masing-masing audit dilakukan.

## Lingkup dan keputusan

- [Project Charter Kelompok 6](<resmi/Project Charter FokusBareng Kelompok 6.docx.pdf>) dan [daftar dokumen resmi](resmi/README.md).
- [Keputusan aturan permainan](keputusan-aturan.md) dan [riwayat login Google](rencana-google-login.md).
- [Pengantar aplikasi](../README.md) dan [panduan backend PHP](../backend/README.md).

## Desain dan implementasi

- [Panduan desain](design_terbaru.md) dan [identitas visual](brand/README.md).
- [Skema data awal](erd/skema.md), [skema versi kedua](erd/v2/skema.md) dan [skema SQL aplikasi](../database/fokusbareng.sql).
- [Backend alternatif Supabase](backend-supabase.md), [panduan Supabase](../supabase/README.md) dan [struktur data historis](struktur-data.md).

## Arsip

Gunakan [indeks arsip](arsip/README.md) untuk menelusuri proses awal. Dokumen lama mencakup [audit backend](arsip/audit-backend.md), [pemetaan Figma dan WBS](arsip/audit-figma-wbs.md), [laporan tahap 5](arsip/laporan-tahap5.md) serta [usulan Firebase](arsip/usulan-firebase-v1.3.md). Pemetaan lama membantu mencari aktivitas, sedangkan nomor dan lingkup final mengikuti dokumen kelompok yang disetujui.
