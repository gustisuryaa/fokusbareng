# Referensi desain: GDGoC IPB dan Discord untuk FokusBareng

Tanggal: 2026-12-05. Status: bahan diskusi, belum ada yang dikodekan dari dokumen ini. Soal tampilan, Figma "Redesign v2" tetap acuan utama (CLAUDE.md), jadi usulan di sini perlu disetujui kelompok dan masuk Figma dulu.

Cara lihat: kedua halaman dibuka di peramban di lebar 1024 dan 375, digulir sampai bawah, lalu font, warna, bayangan, tombol, dan lebar halaman dibaca langsung dari halaman.

## 1. Apa yang dilihat

### GDGoC IPB (gdgocipb.com)

- **Satu metafora mengikat seluruh halaman: kaset video dan speedrun game.** Ada bilah tetap di bawah layar seperti layar kamera ("PLAY · CH 02 · TIGA MISI"), pencatat waktu "SP 0:00:00:00" yang jalan sejak halaman dibuka, jalan raya di sisi kanan dengan mobil yang maju mengikuti gulir, dan di akhir halaman berubah jadi "STOP · END · GILIRANMU". Setiap section diberi nomor bab (01 Kenalan sampai 05).
- **Lokal dan spesifik.** Hero berupa kampus IPB versi voxel 3D dengan Chrome Dino, galeri ikon Bogor (Tugu Kujang, Istana Bogor, Stasiun Bogor).
- **Bisa dimainkan.** Di atas footer ada game Dino sungguhan ("Ikut main"), dengan rekor sendiri.
- **Konten bertanggal yang hidup.** Linimasa Tech League menulis "Hari ini 5 Desember 2026 WIB" dan setiap tahap berstatus "Akan datang".
- **Jujur soal data.** Footer menjelaskan dalam satu paragraf bahwa login Google hanya untuk member dan peserta, menyimpan nama, email, foto, ID akun, plus tautan Privasi dan Syarat Penggunaan.
- **Gaya:** latar krem `#FAF9F2`, warna Google (biru `#2464E8`, kuning, merah, hijau), font Poppins untuk isi dan font piksel untuk judul, sudut 0, bayangan keras bergeser 2 sampai 5 px.
- **Ponsel:** tidak ada overflow di 375 px. Bilah kamera tetap ada dalam versi ringkas. Tapi layar pertama adalah loader "Menyiapkan kampus 3D…" yang menahan isi.
- **Kelemahan:** judul utama memakai font piksel huruf kapital (sulit dibaca untuk teks panjang), efek teks acak saat muncul ("KENALAN DENGA2") membuat paragraf sangat pucat sebelum selesai, halaman hampir 8000 px.

### Discord (discord.com)

- **Fitur dijual lewat momen sosial, bukan nama fitur.** "Hop in when you're free, no need to call", "See who's around to chill". Judulnya menamai apa yang dirasakan pengguna.
- **Produk asli ditampilkan di kartu media besar.** Setiap fitur adalah satu kartu bersudut besar berisi video pendek UI Discord yang sungguhan (6 video), teks pendek di sampingnya, dan posisi teks-media berselang-seling.
- **Suara yang konsisten sampai akhir.** Penutup: "You can't scroll anymore. Better go chat." CTA hero menyesuaikan perangkat (di ponsel jadi "Download from App Store").
- **Header menyusut** jadi pil mengambang berisi logo dan "Log In" begitu halaman digulir.
- **Gaya:** latar biru tua `rgb(26, 32, 129)` dengan bintang dan maskot (Wumpus), font Ggsans untuk isi dan ABC Ginto Nord huruf kapital untuk semua judul, pita kata berjalan "TALK · PLAY · CHAT · HANG OUT" sebagai pemisah.
- **Ponsel:** visual produk naik ke atas judul, satu tombol utama. 7 tautan/tombol di bawah 44 px tinggi.
- **Kelemahan:** di stylesheet yang bisa dibaca tidak ada aturan `prefers-reduced-motion` padahal ada 6 video otomatis dan pita berjalan (stylesheet lintas domain tidak bisa dicek, jadi ini "tidak terdeteksi", bukan "pasti tidak ada").

## 2. Yang bisa diambil untuk FokusBareng

Yang diambil adalah **cara berpikirnya**, bukan gayanya. Gaya FokusBareng (gelap, satu aksen amber, cincin timer) sudah punya identitas sendiri.

| No | Pelajaran | Dari | Penerapan di FokusBareng | Catatan antislop |
|---|---|---|---|---|
| A | **Biarkan pengunjung mencoba mekanik intinya.** | Game Dino GDGoC, video UI Discord | Tombol "Masih fokus" di ponsel pada visual hero bisa ditekan. Hitung mundurnya nyata dari `gameRules.js` (20 detik). Kalau ditekan: "Tercatat dalam 6 detik. Kamu aman." Kalau habis: "Waktu habis. Di Arena, ini berarti kalah." Ini satu-satunya cara pengunjung expo merasakan Check-In tanpa daftar. | Interaksi asli, bukan dekorasi (R-26). Hanya mulai bila diklik, jadi aman untuk "kurangi gerakan" (R-19, R-39). Wajib bisa dipakai dengan keyboard dan diumumkan ke pembaca layar (`aria-live`). |
| B | **Satu metafora yang konsisten dari atas sampai bawah.** | Bilah kamera + speedrun GDGoC | Metafora FokusBareng sudah ada: sisa waktu. Garis progres amber di Landing sudah memakainya. Langkah berikutnya bisa berupa satu chip kecil di pojok bawah desktop yang menghitung mundur dari 25:00 sesuai gulir dan berubah jadi "Waktu habis. Giliranmu." di akhir halaman. | Opsional. Masuk dial MOTION 3 yang sudah ditetapkan. Jangan meniru bilah kamera atau font piksel (R-30). Bisa terasa ramai; uji dulu di Figma. |
| C | **Jujur soal data di footer.** | Paragraf login Google GDGoC | Sama dengan audit-006 nomor 2: satu paragraf di footer dan di bawah tombol Daftar: apa yang disimpan (nama tampilan, email, kata sandi yang di-hash, riwayat battle dan sesi), untuk apa, tidak dibagikan. | R-38, C-5. Teks harus sesuai yang benar-benar disimpan di `database/fokusbareng.sql`. |
| D | **Judul menamai momen, bukan fitur.** | "Hop in when you're free" Discord | Judul Landing sudah ke arah ini ("Belum ada lawan? Fokus sendiri dulu."). Yang masih bisa dipertajam: judul langkah "Lihat hasil" bisa jadi momennya ("Yang kalah traktir"). | R-16: tetap tanpa kata kosong. Teks harus masuk Figma dulu (aturan 8 CLAUDE.md). |
| E | **Suara yang sama sampai penutup.** | "You can't scroll anymore. Better go chat." | Penutup sekarang "Mulai satu sesi hari ini." cukup tapi datar. Contoh yang searah dengan hero: "Halamannya sudah habis. Timer-nya belum." | Satu kalimat, tanpa em dash. Pilihan nada ada di kelompok. |
| F | **Visual produk yang dibangun dari komponen asli.** | Video UI asli Discord | Sudah dilakukan: Landing memakai `RhythmBar`, `TierBadge`, dan salinan layar Arena, bukan screenshot palsu. Pertahankan. Sejak perbaikan hari ini angka di visual itu juga dibaca dari `gameRules.js`. | C-5 lolos. |
| G | **Ponsel: visual ke atas judul?** | Discord mobile | Di Landing ponsel visual Arena baru muncul sekitar 650 px dari atas. Menaruhnya di atas judul membuat orang melihat produk lebih dulu, tapi judul FokusBareng menjelaskan aturan yang tidak terbaca dari gambar. Saran: tetap judul dulu. | Keputusan sadar, bukan perubahan. Hindari loader layar penuh ala GDGoC. |
| H | **Lokalitas.** | Ikon Bogor GDGoC | FokusBareng sudah lokal di teks ("kantin FTI"). Ilustrasi kampus UII butuh aset baru, jadi harus ditanyakan ke kelompok dulu (R-23). | Jangan membuat ilustrasi atau maskot tanpa persetujuan. |

## 3. Yang jangan diambil

- **Font piksel atau monospace huruf kapital untuk judul** (GDGoC) dan **judul huruf kapital semua** (Discord). Melanggar aturan desain FokusBareng (tidak ada teks kapital semua, tidak ada font mono) dan R-06.
- **Bayangan keras bergeser** di setiap kartu (GDGoC). `design_terbaru.md` melarang bayangan berlapis; pemisah FokusBareng adalah perbedaan latar.
- **Latar biru-ungu pekat dengan bintang berpendar** (Discord). Pola R-01 yang paling mudah dikenali sebagai default.
- **Pita kata berjalan** (Discord). Dekorasi yang bergerak terus tanpa makna (R-19).
- **Efek teks acak saat muncul** (GDGoC). Teks tidak terbaca sampai animasi selesai (R-25, R-39).
- **Loader layar penuh di ponsel** (GDGoC). Isi tertahan demi aset 3D.
- **Maskot** (Discord). Butuh aset dan persetujuan; FokusBareng tidak punya maskot.
- **Menu dengan 9 tujuan** (Discord). Landing FokusBareng cukup 3 anchor + Masuk/Daftar.

## 4. Urutan yang disarankan

1. **C** (catatan data). Kecil, menutup audit-006 nomor 2.
2. **A** (Check-In yang bisa dicoba). Dampak terbesar untuk expo. Butuh frame baru di Figma (state ditekan dan waktu habis pada visual Landing).
3. **E** (kalimat penutup). Satu baris, perlu persetujuan teks.
4. **B** (chip sisa waktu). Hanya kalau setelah A halaman masih terasa datar.
