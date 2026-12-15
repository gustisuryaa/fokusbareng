# Brief untuk Claude · Pembaruan FokusBareng di Oracle Primavera Cloud

**MPTI · Kelompok 6 · Informatika FTI UII · 15 Desember 2026 WIB**  
Manajer proyek Gusti Surya Aditama · Tim Naufal Allaam Najib dan Dzaikra Naqa

## Tugasmu

Buka proyek **FokusBareng** milik Kelompok 6 di Oracle Primavera Cloud. Cocokkan bukti di bawah dengan aktivitas yang sudah ada, perbarui progres yang bisa dipertanggungjawabkan, lalu baca ulang hasilnya. Fokus pada perubahan 14–15 Desember 2026. Gunakan bahasa Indonesia formal untuk catatan yang akan dibaca dosen.

**Kesimpulan per 15 Desember.** Implementasi inti sudah terintegrasi dan dua gladi Docker lokal lulus. Bukti ini mendukung kemajuan pengembangan dan pengujian teknis. Penutupan MVP masih memerlukan pencocokan terhadap kriteria Charter, hasil pengujian pengguna dan versi yang benar-benar tersedia di domain publik.

Berkas ini dapat dipakai sendiri. Jika tersedia, buka juga folder lokal `~/Projects/fokusbareng-migrasi/docs/`. Revisi terbaru masih mencakup perubahan lokal yang belum di-commit. Jangan mengandalkan isi GitHub saja.

## 1. Cocokkan proyek dan jadwal sebelum menulis

1. Verifikasi workspace, Project ID, nama proyek, tim dan jadwal aktif. Jika ada lebih dari satu proyek serupa, jangan menulis sampai identitasnya jelas.
2. Baca WBS, Activity ID, nama aktivitas, status, jenis persentase, progres, tanggal aktual, sisa durasi, catatan terakhir dan Data Date. Simpan nilai awal baris yang akan diubah. Periksa apakah pembaruan 15 Desember sudah tercatat agar tidak menggandakan catatan.
3. Bandingkan dengan WBS terbaru, jadwal yang disetujui dan Catatan Perubahan tim. Folder resmi lokal berisi Project Charter dan README. WBS v4, jadwal rinci dan persetujuan perubahan perlu dicari di sumber kelompok atau Primavera.
4. Gunakan **15 Desember 2026** sebagai tanggal laporan. Jangan otomatis mengubah Data Date maupun menjadikan tanggal laporan sebagai Actual Start atau Actual Finish. Jika jadwal aktif berbeda dari Charter, laporkan selisihnya beserta sumber yang berlaku.

### Tonggak dalam Charter awal

| Tonggak | Target awal | Cara membaca |
|---|---|---|
| Mulai proyek | 4 Oktober 2026 | Penghitungan 52 hari kerja dimulai 5 Oktober. |
| Finalisasi desain | 28 Oktober 2026 | Cocokkan dengan persetujuan desain. |
| Modul kode inti | 20 November 2026 | Tanggal uji ulang tidak menggantikan tanggal penyelesaian awal. |
| UAT selesai | 2 Desember 2026 | Periksa berita acara atau rekap peserta. |
| Rencana selesai | 9 Desember 2026 | Bandingkan dengan jadwal aktif dan bukti aktual. |
| Batas peluncuran dan penutupan | 15 Desember 2026 | Tinjau aktivitas yang masih terbuka dan laporkan dampaknya. |

Jika target sudah lewat tetapi bukti belum ditemukan, tulis **perlu verifikasi** di laporan. Jangan menganggap aktivitas terlambat atau belum dikerjakan hanya karena berkasnya tidak ada di repo. Pisahkan persiapan expo Januari dari tenggat MPTI Desember.

## 2. Peta pekerjaan ke aktivitas Primavera

Nomor di bawah adalah **referensi WBS**, bukan Activity ID. Nomor bertanda * berasal dari catatan teknis atau arsip dan perlu dicocokkan dengan WBS aktif. Cari berdasarkan keluaran tugas juga. Jika dua baris merujuk aktivitas yang sama, gabungkan catatannya.

| WBS atau kata kunci pencarian | Bukti dan progres terbaru | Tindakan di Primavera |
|---|---|---|
| 1.4 dan 1.6 · survei kebutuhan | Charter menargetkan minimal 25 responden Informatika UII dan kesimpulan tertulis sebelum 3 November. Rekap belum tersedia di repo. | Cari rekap tim. Pertahankan nilai yang ada sampai ada bukti tambahan. |
| 3.2.1–3.2.3* · Dasbor, Lobi, Arena, autentikasi | Pemulihan saat koneksi terganggu, pencegahan jawaban ganda, status penyimpanan Notes, pemulihan layar Hasil dan pergantian akun sudah ditangani. | Catat perbaikan pada aktivitas implementasi atau perbaikan terkait. Pisahkan pemeriksaan visual 390 dan 1440 piksel jika belum ada bukti. |
| 3.2.4* · integrasi front-end dan back-end | Vue terhubung ke PHP dan MySQL. Alur dua akun dari pembuatan room hingga hasil berjalan pada dua gladi. | Catat integrasi lokal lulus. Jika aktivitas hanya mensyaratkan integrasi lokal, cocokkan bukti selesai dan tanggal aktual sebelum menutup. |
| 3.3.5 · toleransi putus sinyal | Server memakai toleransi 10 detik. Pengujian mencakup batas tepat, urutan detak dan pembacaan room, serta jawaban bersamaan. Aturan hasil dan poin tetap. | Catat implementasi dan uji regresi. Pisahkan dari uji sinkronisasi timer dua perangkat. |
| Keamanan API, sesi dan hak akses | Tiga akun sintetis menguji 26 aksi HTTP. Seluruh 20 aksi yang wajib login menolak akses tanpa sesi. Detail room, nama, Notes, poin dan Mandiri mengikuti hak akses. | Masukkan bukti ke aktivitas backend atau QA yang sesuai. Bila tidak ada aktivitas khusus, gunakan catatan pada aktivitas terkait. |
| 4.1.1 · uji wasit | Dua gladi lulus. Wasit PHP dan JavaScript dibandingkan pada 2.400 titik waktu per rangkaian. Sepuluh skenario usulan punya tes otomatis yang relevan. | Cocokkan daftar 10 skenario yang disahkan dan lampirkan rekap hasil per skenario. Klaim 10/10 resmi hanya setelah cocok. |
| 4.1.2 · sinkronisasi timer | Target selisih maksimal 3 detik pada minimal 9 dari 10 sesi. Belum ada rekap dua perangkat di repo. | Cari pengukuran aktual. Waktu respons API tidak mengukur selisih timer kedua layar. |
| 4.2.1 · rekrutmen UAT | Target usulan minimal 10 mahasiswa aktif. | Verifikasi daftar peserta unik. Akun sintetis tidak dihitung. |
| 4.2.2 · pelaksanaan UAT | Target usulan minimal 80% kriteria penerimaan lolos. Kriteria dan cara agregasi perlu konfirmasi kelompok. | Cari rekap per peserta dan kriteria, hasil aktual serta persetujuan. Jangan menyalin tingkat kelulusan Vitest ke nilai UAT. |
| 5.1.1 · URL pratinjau | Ada riwayat akses ke `https://fokusbareng.my.id`. Log 15 Desember menunjukkan web dan DB utama sehat serta proses tunnel aktif. Build terbaru hanya terbukti pada proyek Docker uji. | Verifikasi versi publik dan akses seluler. Charter menempatkan URL pratinjau sebelum 4.2.2. Periksa hubungan yang sudah ada tanpa mengubahnya. |
| Infrastruktur, cadangan dan pemulihan | Dua kali pemulihan SQL, simulasi DB dan web berhenti, serta pembuatan ulang container lulus. Enam jumlah data tetap cocok. | Catat sebagai bukti kesiapan teknis bila termasuk lingkup MPTI. Pisahkan hasil gladi SJK dari capaian penerimaan pengguna. |
| Peluncuran, laporan akhir, presentasi dan penutupan | Log pengujian tidak mencatat serah terima, penyerahan laporan atau penilaian dosen. | Cari bukti masing-masing keluaran sebelum menutup milestone terkait. |

### Penelusuran 10 skenario usulan untuk 4.1.1

Nomor 1–8 pada [daftar uji](uji-alpha-uat.md) mengacu pada tes bernomor sama di [referee.test.js](../tests/referee.test.js). Cakupannya meliputi kedua pemain menjawab, satu atau dua pemain melewatkan Check-In, respons 19,9 detik, jawaban terlambat, putus 8 dan 11 detik, serta kembali sebelum batas respons. Skenario usulan 9 merujuk tes 12 tentang keluar sengaja. Skenario 10 merujuk tes 13 tentang poin di [referee.test.js](../tests/referee.test.js) dan [mockService.test.js](../tests/mockService.test.js). Periksa juga [uji PHP](../backend/tests/uji_api.php) untuk perilaku server. Cantumkan jenis pengujian pada rekap agar hasil simulasi dan perangkat fisik dapat dibedakan.

## 3. Bukti gladi yang boleh dikutip

Kedua gladi dijalankan Gusti melalui `sh scripts/gladi.sh` pada proyek Docker sementara yang terpisah dari data stan. Lingkungan web memakai Apache, PHP 8.3 dan MySQL 8.4. Durasi di tabel hanya untuk Vitest.

| Waktu mulai Vitest, 15 Desember WIB | Tes | Durasi | Otorisasi HTTP terpisah | Permintaan fase duel |
|---|---|---:|---|---:|
| 11:31:52 | 156/156, 15 berkas | 37,13 detik | 26 aksi, 20 wajib login, 3 akun | 2.059 |
| 11:36:57 | 156/156, 15 berkas | 36,14 detik | 26 aksi, 20 wajib login, 3 akun | 2.047 |

Kedua rangkaian menguji ulang kumpulan tes yang sama. Catat **156 tes lulus pada masing-masing putaran**. Tiga integrasi PHP dan MySQL sudah termasuk dalam 156 tes. Uji HTTP berjalan terpisah setelah Vitest.

| Pemain serentak | p95 pukul 11:31 | p95 pukul 11:36 | Maksimum terbaru |
|---:|---:|---:|---:|
| 2 | 18 ms | 18 ms | 20 ms |
| 10 | 25 ms | 23 ms | 28 ms |
| 20 | 27 ms | 185 ms | 224 ms |
| 50 | 44 ms | 697 ms | 824 ms |

Pada 50 pemain, masing-masing putaran menyelesaikan 1.150 permintaan. Pada putaran terakhir, 95% permintaan selesai dalam 697 ms atau kurang. Kedua build berbeda. Skenario beban berlangsung singkat di localhost. Penyebab selisih belum diketahui. Lima puluh pemain simulasi tidak membuktikan pencapaian target pengguna terdaftar.

Saat MySQL dihentikan, `/api/health` tetap 200 dan `/api/ready` berubah menjadi 503. Setelah pemulihan, ready kembali 200. Hasil impor SQL dan pembuatan ulang container cocok untuk 85 akun uji, 42 room, 84 Notes, 1 respons Check-In, 84 keanggotaan dan 42 room selesai. Pemeriksaan membandingkan jumlah baris, tanpa memeriksa isi setiap kolom.

## 4. Risiko dan perubahan yang harus ditinjau

| Isu | Dampak | Langkah dan bukti untuk menutup isu |
|---|---|---|
| Waktu respons berubah saat 20–50 pemain | Pembaruan Arena berpotensi terlambat saat ramai. | Ulangi beban pada build yang sama, catat CPU, memori dan waktu per aksi. Uji dua perangkat melalui jaringan seluler. |
| Versi publik belum dipastikan | Pengunjung bisa menerima versi berbeda dari yang lulus gladi. | Minta bukti versi aktif serta hasil login, undangan, duel dan layar Hasil dari dua perangkat. |
| Bukti penerimaan belum terkumpul di repo | Kesiapan penutupan MPTI belum bisa ditentukan dari log teknis. | Cocokkan rekap 4.1.1, 4.1.2 dan 4.2 dengan persetujuan tim. Laporkan kekurangan secara spesifik. |
| Lingkup teknis berbeda dari Charter awal | WBS dan laporan bisa memuat teknologi atau keluaran yang keliru. | Cari Catatan Perubahan yang disetujui untuk migrasi Firebase ke PHP/MySQL, dukungan desktop, Landing, Mandiri dan Pemilihan Teknik. Charter awal menempatkan 2.2.2 dan 2.3.5 sebatas desain. Jangan otomatis menambah 3.2.5 atau mengubah baseline. |
| Login Google opsional | Bukti implementasi dan persetujuan lingkup berbeda. | Ada riwayat login nyata di Mac pada 13 Desember. Catatan 14 Desember menyebut persetujuan kelompok masih tertunda. Verifikasi keputusan terbaru pada butir 9 dan pengujian versi publik. Gladi memakai token uji dan mematikan login Google pada API HTTP. |

Pertahankan PIC yang tercatat di Primavera. Jika perlu tindak lanjut, arahkan sinkronisasi dokumen ke Gusti, pemeriksaan backend ke Naufal dan koordinasi UAT ke Naqa sesuai pembagian Charter yang perlu dicocokkan dengan tim. Jangan mengubah penugasan berdasarkan tabel ini.

## 5. Aturan pembaruan di Primavera

- Tambahkan catatan pada aktivitas yang cocok dan pertahankan riwayat lama. Jika aktivitas sudah selesai, catat hasil uji ulang tanpa menggeser tanggal selesai atau membuka ulang aktivitas.
- Perbarui status, tanggal aktual, persentase dan sisa durasi hanya jika cakupan aktivitas, bukti serta metode progresnya mendukung perubahan. Bila hanya ada bukti teknis, cukup tambahkan catatan dan laporkan kolom yang masih memerlukan konfirmasi.
- Pertahankan **Percent Complete Type**. Untuk Physical ikuti bobot keluaran atau tahapan yang disepakati. Untuk Duration gunakan sisa durasi kerja yang terverifikasi. Untuk Units gunakan realisasi dan sisa unit kerja. Untuk Scope periksa data lingkup yang terhubung. Jangan mengubah jenis persentase agar nilainya dapat diketik.
- Jangan membagi jumlah tes lulus dengan total tes untuk menentukan progres proyek. Jangan menaksir persentase keseluruhan, biaya aktual atau hari keterlambatan tanpa data jadwal. Laporkan nilai proyek yang benar-benar tercantum di Primavera beserta tanggal datanya.
- Pertahankan baseline, Data Date, relasi, kalender, anggaran, sumber daya dan struktur WBS. Jangan menjalankan penjadwalan ulang, membuat aktivitas duplikat, melakukan deployment atau mengubah kode. Catat usulan perubahan lingkup dan jadwal secara terpisah.
- Jika akses hanya baca, jadwal terkunci atau proyek tidak dapat dipastikan, siapkan tabel usulan yang siap disalin. Tandai setiap baris sebagai **belum diterapkan**. Jangan mengirim laporan ke dosen atau pihak lain.
- Setelah menyimpan, buka kembali aktivitas dan verifikasi nilai akhir. Jangan memuat email peserta, cookie, token, kredensial, isi Notes atau data pribadi dalam catatan dan tangkapan layar.

## 6. Teks siap pakai

**Catatan integrasi dan QA**

> 15 Desember 2026 — Dua pengujian lokal FokusBareng dengan PHP dan MySQL 8.4 meluluskan 156 dari 156 tes pada setiap putaran. Pengujian HTTP terpisah mencakup 26 aksi dengan tiga akun uji. Seluruh 20 aksi yang mewajibkan login menolak permintaan tanpa sesi. Pemulihan layanan serta pemeriksaan enam jumlah data setelah pemulihan cadangan dan pembuatan ulang container berhasil.

**Catatan risiko performa**

> 15 Desember 2026 — Masing-masing pengujian 50 pemain menyelesaikan 1.150 permintaan. Waktu respons p95 berubah dari 44 ms menjadi 697 ms dengan maksimum terakhir 824 ms. Tim perlu mengulang pengukuran pada build yang sama dan memeriksa pengalaman dua pengguna melalui jaringan seluler sebelum menetapkan kapasitas stan.

**Ringkasan untuk laporan MPTI**

> Tim telah mengintegrasikan aplikasi web FokusBareng dengan backend PHP dan MySQL serta memperkuat pembatasan akses antar akun. Dua gladi lokal pada 15 Desember 2026 lulus. Tinjauan penutupan proyek masih memerlukan pencocokan hasil uji wasit, sinkronisasi timer dua perangkat, penerimaan pengguna dan versi publik terhadap kriteria proyek yang disetujui.

## 7. Hasil yang harus dikembalikan kepada Gusti

Cantumkan nama proyek, Project ID, Data Date, waktu pembaruan WIB dan status akses. Isi tabel ini hanya dengan baris nyata dari Primavera.

| WBS | Activity ID dan nama | Nilai sebelum | Nilai sesudah atau usulan | Bukti | Hasil verifikasi simpan |
|---|---|---|---|---|---|
| … | … | … | … | … | Tersimpan / sudah sesuai / belum diterapkan |

Akhiri dengan jumlah aktivitas yang berubah, yang sudah sesuai dan yang tertunda. Sebutkan tiga tindak lanjut paling penting, siapa yang perlu menindaklanjuti, serta bukti yang masih kurang. Jika tersedia, sertakan tautan aktivitas atau tangkapan layar sesudah penyimpanan. Bedakan catatan yang sudah ditulis dari perubahan angka progres.

## Sumber lokal

- [Project Charter Kelompok 6](<resmi/Project Charter FokusBareng Kelompok 6.docx.pdf>) · halaman 1 untuk target dan lingkup, halaman 2 untuk tonggak, halaman 3 untuk risiko serta ketergantungan.
- [Dua hasil gladi terbaru](hasil-gladi-docker.md) dan [matriks otorisasi](otorisasi-backend.md).
- [Rencana alpha dan UAT](uji-alpha-uat.md), [aturan permainan](keputusan-aturan.md) dan [runbook expo](runbook-expo.md).
- [Riwayat login Google dan persetujuan](rencana-google-login.md) dan [catatan kelanjutan](lanjutan-fokusbareng.md).
- [Pemetaan WBS lama](arsip/audit-figma-wbs.md) · hanya untuk membantu pencarian nama aktivitas.
- [Panduan Oracle Primavera Cloud tentang durasi](https://docs.oracle.com/cd/E80480_01/English/user_guides/schedule_management_user_guide/94816.htm) dan [definisi jenis persentase aktivitas](https://docs.oracle.com/en/industries/construction-engineering/primavera-cloud/rest-api/op-activity-project-projectid-codetype-codetypeid-codevalue-codevaluecode-get.html).
