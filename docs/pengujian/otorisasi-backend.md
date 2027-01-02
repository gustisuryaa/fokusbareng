# Otorisasi backend PHP FokusBareng

Matriks diperbarui pada 2 Januari 2027 berdasarkan [daftar aksi API](../../backend/api/index.php). Hasil uji terdahulu mengikuti versi pada tanggal masing-masing.

**Cara menjelaskannya ke dosen.** Misalnya A membuat room, B memasukkan PIN dan bergabung, lalu C membuka tautan yang sama. Ketiganya sudah login. Server mengecek siapa yang terdaftar di room itu. A bisa mengatur durasi, B bisa menulis Notes miliknya, sedangkan C hanya mendapat pesan bahwa room penuh. Setelah B kalah, B boleh membaca Notes A. A tetap tidak boleh membaca Notes B.

## Yang berubah

| Kondisi yang terlihat di kode sebelum revisi | Keputusan dan perilaku baru |
|---|---|
| Akun yang sudah masuk dapat meminta nama pengguna lain lewat UID. Layar room penuh juga meminta identitas pemain. | Nama dibatasi untuk diri sendiri dan akun yang berbagi setidaknya satu room, termasuk riwayat. Layar penuh cukup menerima status. Cache nama berakhir bersama layar. |
| Pembukaan tautan menjalankan wasit sebelum memeriksa keanggotaan. Pemeriksaan poin juga membaca status selesai lebih dulu. | Hanya peserta dapat memicu penilaian dan membaca poin. Aturan waktu, gangguan dan perhitungan poin tetap sama. |
| Login mengubah sesi sebelum transaksi disahkan. Logout hanya menghancurkan sesi di server. | Login mengganti ID sesi setelah commit. Logout mencabut sesi dan mengakhiri cookie di browser. |
| Tab lama dapat tetap aktif sejenak setelah tab lain berganti akun. | Klien mengirim UID yang diharapkan lewat `X-FokusBareng-Uid` saat ada pengguna. Server menolak ketidakcocokan. Klien membuang balasan yang terlambat setelah akunnya berubah. |
| Pemeriksaan jenis konten mencocokkan awalan teks. Server menerima array JSON sebagai masukan. | API hanya menerima POST dengan tipe media `application/json`, objek JSON maksimal 16 KiB dan kedalaman terbatas. Bila ada, Origin harus cocok dengan skema dan host, dan Sec-Fetch-Site harus bernilai `same-origin`. |
| Batas gagal login membaca dan menulis penghitung secara terpisah. | Penguncian berkas mencakup pemeriksaan dan pembaruan satu akun. Setelah lima kegagalan, percobaan berikutnya menerima 429 dan Retry-After sampai jendela lima menit berakhir. |

## Matriks 31 aksi

Identitas pelaku berasal dari sesi PHP. Parameter seperti `p_uid` tidak memberikan hak bertindak atas nama orang lain. 9 aksi pertama dapat dipanggil tanpa login. Sebanyak 22 aksi berikutnya memerlukan sesi. API menolak aksi di luar daftar.

| Aksi | Pemanggil | Batas data atau tindakan |
|---|---|---|
| `demo` | Tamu atau pengguna yang sudah masuk | Identitas sementara per tab, terpisah dari sesi PHP. Kode undangan hanya untuk bergabung. Hanya host dapat memulai duel. Notes pemenang hanya dikirim ke lawan yang kalah. Server menetapkan jadwal dan hasil. |
| `daftar` | Publik | Maksimal 3 akun baru per 5 menit per cookie peramban, termasuk pendaftaran Google. Nama 1–60 karakter, sandi minimal 15 karakter dan maksimal 72 byte. |
| `masuk` | Publik | Sandi harus cocok dengan akun. Akun lama tetap bisa masuk dengan sandi 6–14 karakter. Penghitung memakai email akun yang tersimpan. |
| `masuk_google` | Publik | Hanya jika diaktifkan. Verifikasi token dan cocokkan identitas Google secara persis. Tidak menautkan akun hanya berdasarkan email. |
| `keluar` | Publik | Hanya sesi pada cookie permintaan. Tanpa sesi tetap bisa membersihkan cookie. |
| `sesi` | Publik | UID, nama dan email milik sesi atau null. Menyiapkan cookie bertanda tangan sebelum pendaftaran. |
| `minta_reset` | Publik | Respons sama untuk semua email valid. Hanya akun lokal dengan kata sandi yang masuk antrean, maksimal sekali per 15 menit. |
| `reset_sandi` | Publik | Token sekali pakai berlaku 15 menit. Sandi baru minimal 15 karakter dan maksimal 72 byte. Sukses mengganti sandi membatalkan sesi lama. |
| `waktu_server` | Publik | Waktu server dalam milidetik. |
| `nama_pengguna` | Diri sendiri atau sesama peserta | Hanya nama tampilan. Akun tak terkait dan akun tak ditemukan memberi galat 404 yang sama. |
| `buat_room` | Pengguna login | Maksimal 5 kali per menit per akun. Server menjadikan pembuat sebagai host dan peserta pertama. |
| `buka_room` | Pengguna login dengan tautan | Slot kosong di lobi aktif memerlukan `p_pin` berupa string enam digit. Tanpa PIN mendapat `pin_required`, PIN keliru mendapat `pin_invalid`. Maksimal 6 pengiriman per menit per akun. Peserta bisa kembali. Orang ketiga menerima `full` tanpa identitas. Tautan tidak berlaku menghasilkan `invalid`. |
| `ambil_room` | Peserta | Hanya host menerima `invitePin` selama lobi belum memiliki tamu. Detail room, kehadiran, kesiapan, Notes sendiri dan jadwal yang sudah dibuka selama duel. Setelah ada pemenang, lawannya dapat membaca Notes pemenang. |
| `atur_durasi` | Host | Durasi sesuai mode selama lobi berlaku. |
| `simpan_notes` | Peserta | Hanya Notes sendiri di lobi, 1–140 karakter dan tidak kosong setelah dipangkas. |
| `minta_mulai` | Host | Lobi aktif, dua peserta dan dua Notes. |
| `batal_mulai` | Peserta | Di lobi, membatalkan permintaan dan menghapus kesiapan keduanya. |
| `konfirmasi_siap` | Peserta | Hanya kesiapan sendiri setelah permintaan host. Server memulai duel saat keduanya siap. |
| `mulai_battle` | Host | Memeriksa kembali syarat mulai. Panggilan ulang tidak memulai duel kedua. |
| `detak_kehadiran` | Peserta | Status boolean milik sendiri. Lobi kedaluwarsa ditolak. Detak setelah hasil diabaikan. |
| `jawab_check_in` | Peserta | Sekali per peserta per Check-In, dalam jendela waktu server. |
| `keluar_battle` | Peserta | Keluar atas nama sendiri. Putusan yang sudah pasti tetap berlaku. |
| `klaim_hasil` | Peserta | Meminta penilaian. Pemenang dan poin ditetapkan server. |
| `riwayat_saya` | Pemilik akun | Riwayat duel normal milik sesi, termasuk penyelesaian duel tertunda. |
| `profil_saya` | Pemilik akun | Ringkasan duel dan Mandiri milik sesi. |
| `peringkat` | Pengguna login | Periode `week` (sejak Senin pukul 00.00 WIB) atau `all`. Server mengembalikan 50 besar dan posisi akun pada sesi jika skornya positif. Hanya poin duel normal dan Mandiri yang dihitung. |
| `poin_room` | Peserta | Poin sendiri sesudah hasil. Mode demo menghasilkan null. |
| `mulai_sesi_mandiri` | Pemilik akun | Membuat sesi atau mengonfirmasi ID sesi sendiri untuk melanjutkan atau menggantinya. |
| `update_mandiri` | Pemilik akun | ID sesi berjalan harus cocok. Server memeriksa waktu, mencatat Check-In, melewati istirahat atau membatalkan sesi. |
| `simpan_sesi_mandiri` | Pemilik akun | ID sesi harus cocok dengan akun, durasi diperiksa dan poin dihitung server. Pengulangan tidak menambah poin. |
| `daftar_sesi_mandiri` | Pemilik akun | Daftar sesi tersimpan milik akun saat ini. |

## Pengujian 2 Januari 2027

[Gladi keamanan](../audit/keamanan-2027-01-02.md) meluluskan 256 tes. Secara terpisah, [skrip otorisasi](../../scripts/otorisasi.mjs) memeriksa 31 aksi dengan enam akun sintetis, termasuk penolakan akses tanpa sesi untuk 22 aksi privat. Pada `peringkat`, parameter `p_uid` tidak mengganti identitas pemilik sesi.

## Pengujian 23 Desember 2026

Gladi Docker dengan MySQL 8.4 meluluskan 175 tes termasuk tiga integrasi database. Skrip HTTP dengan tiga akun sintetis memeriksa 29 aksi dan memastikan 21 aksi memerlukan login. Beberapa jalur diuji melalui penolakan. Pengirim memakai simulasi lokal.

## Bukti dan batas pengujian 15 Desember 2026

- **Lokal tanpa Docker.** Build Vue mode PHP dan lint 12 berkas PHP lulus. Vitest melaporkan 153 lulus dan tiga integrasi MySQL dilewati.
- **Simulasi terisolasi.** Salinan backend memakai adaptor SQL sementara untuk SQLite. Skrip [otorisasi](../../scripts/otorisasi.mjs) menjalankan 100 panggilan melalui PHP-CGI dengan tiga akun sintetis. Seluruh 26 aksi tercakup, termasuk 20 penolakan tanpa login, pergantian akun, cookie, asal permintaan, batas host, privasi Notes dan data Mandiri. Sebagian aksi diuji melalui jalur penolakan. Login Google di API ini sengaja nonaktif. Header HTTPS disimulasikan.
- **Fungsi PHP pada simulasi yang sama.** 25 pemeriksaan API dan 10 pemeriksaan Google dengan kunci uji lulus. Wasit PHP dan JavaScript cocok di 2.400 titik waktu. Adaptor mengubah sintaks SQL, melewati pemeriksaan skema khusus MySQL serta uji penguncian dua koneksi. Adaptor tidak dipakai dalam aplikasi.
- **Docker dan MySQL 8.4.** Berdasarkan [dua log gladi lokal](hasil-gladi-docker.md) dari Terminal Gusti, 156/156 tes lulus pada masing-masing putaran, termasuk tiga integrasi MySQL. Uji HTTP terpisah mencakup 26 aksi dengan tiga akun dan memeriksa 20 aksi wajib login. Keduanya mencapai `Gladi selesai.` Login Google diuji dengan kunci sintetis. Uji HTTP untuk Google memeriksa penolakan saat fitur dinonaktifkan.
- **Verifikasi berikutnya.** Pastikan web utama memakai build terbaru saat tidak ada duel aktif. Lanjutkan uji dua perangkat melalui tunnel sesuai [runbook](../operasional/runbook-expo.md). Periksa bahwa proxy mempertahankan Host publik dan meneruskan skema HTTPS yang benar, lalu cek login Google nyata bila dipakai.

## Batas cakupan

Penanda UID tab hanya mencegah kekeliruan saat cookie berubah. Server tetap memeriksa keanggotaan dan kepemilikan tanpa header itu. Permintaan yang sudah diproses sebelum logout dapat selesai. Batas gagal login berada di satu container web. Pembatasan lalu lintas di Cloudflare belum diverifikasi ulang. Perubahan backend berlaku pada PHP, sedangkan Supabase dan mock memiliki aturan tersendiri.

Rujukan teknis untuk pemeriksaan ini meliputi [otorisasi OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [pencegahan CSRF OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) dan [penghapusan sesi PHP](https://www.php.net/manual/en/function.session-destroy.php).
