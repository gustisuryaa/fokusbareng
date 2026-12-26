-- Latihan saja. Gunakan server terpisah dan akun tanpa akses ke database aplikasi.
-- FokusBareng (kelompok E-Duel): query untuk halaman aplikasi, PABW P21.
-- Jalankan setelah 01_skema.sql dan 02_data.sql. Basis data: fokusbareng_akademik_p21_p22 (MySQL 8).
-- Setiap query diawali komentar: pertanyaan bisnis, halaman atau fitur, teknik, dan jumlah baris.
USE fokusbareng_akademik_p21_p22;

-- Query 1
-- Pertanyaan: Apa saja pertarungan yang pernah diikuti Bayu beserta hasil dan poinnya, dari yang terbaru?
-- Halaman/fitur: Dasbor, bagian Riwayat
-- Teknik: JOIN tiga tabel (peserta_room, room, pengguna), WHERE, ORDER BY
-- Jumlah baris: 6
SELECT r.id_room, r.mode, r.durasi_menit, pr.hasil, pr.poin_didapat, r.waktu_selesai
FROM peserta_room pr
JOIN room r ON pr.id_room = r.id_room
JOIN pengguna p ON pr.uid = p.uid
WHERE p.email = 'bayu@example.com'
  AND r.status = 'selesai'
ORDER BY r.waktu_selesai DESC;

-- Query 2
-- Pertanyaan: Berapa total poin tiap pemain dan di tier mana mereka sekarang?
-- Halaman/fitur: Dasbor, cincin tier (TierRing) dan Profil
-- Teknik: LEFT JOIN, GROUP BY, subquery di SELECT (tier tertinggi yang poin_minimum-nya terpenuhi)
-- Jumlah baris: 6
SELECT p.nama,
       COALESCE(SUM(pr.poin_didapat), 0) AS total_poin,
       (SELECT t.nama_tier
          FROM tier t
         WHERE t.poin_minimum <= COALESCE(SUM(pr.poin_didapat), 0)
         ORDER BY t.poin_minimum DESC
         LIMIT 1) AS tier_sekarang
FROM pengguna p
LEFT JOIN peserta_room pr ON p.uid = pr.uid
GROUP BY p.uid, p.nama
ORDER BY total_poin DESC, p.nama;

-- Query 3
-- Pertanyaan: Siapa saja pemain yang sudah ikut minimal 4 room?
-- Halaman/fitur: Dasbor, daftar pemain paling aktif
-- Teknik: JOIN, GROUP BY dengan HAVING
-- Jumlah baris: 3
SELECT p.nama, COUNT(*) AS jumlah_room
FROM pengguna p
JOIN peserta_room pr ON p.uid = pr.uid
GROUP BY p.uid, p.nama
HAVING COUNT(*) >= 4
ORDER BY jumlah_room DESC, p.nama;

-- Query 4
-- Pertanyaan: Room mana yang belum punya jadwal Check-In sama sekali?
-- Halaman/fitur: Lobi (LobbyView), room berstatus menunggu
-- Teknik: LEFT JOIN dengan IS NULL
-- Jumlah baris: 1
SELECT r.id_room, r.status, r.dibuat_pada
FROM room r
LEFT JOIN check_in c ON r.id_room = c.id_room
WHERE c.id_room IS NULL;

-- Query 5
-- Pertanyaan: Check-In mana yang tidak dijawab siapa pun?
-- Halaman/fitur: Arena (ArenaView), jejak Check-In (CheckInTrail)
-- Teknik: LEFT JOIN dengan IS NULL pada kunci gabungan (id_room, urutan)
-- Jumlah baris: 24
SELECT c.id_room, c.urutan, c.waktu_jadwal
FROM check_in c
LEFT JOIN respons_check_in rc
       ON c.id_room = rc.id_room AND c.urutan = rc.urutan
WHERE rc.uid IS NULL
ORDER BY c.id_room, c.urutan;

-- Query 6
-- Pertanyaan: Sesi mandiri mana yang menit fokusnya di atas rata-rata semua sesi?
-- Halaman/fitur: Belajar Mandiri (SoloView), riwayat sesi
-- Teknik: JOIN, subquery di WHERE
-- Jumlah baris: 4
SELECT p.nama, s.teknik, s.menit_fokus
FROM sesi_mandiri s
JOIN pengguna p ON s.uid = p.uid
WHERE s.menit_fokus > (SELECT AVG(menit_fokus) FROM sesi_mandiri)
ORDER BY s.menit_fokus DESC, p.nama;

-- Query 7
-- Pertanyaan: Berapa rata-rata detik tiap pemain menjawab Check-In setelah jadwalnya muncul?
-- Halaman/fitur: Arena, dialog Check-In (CheckInDialog)
-- Teknik: JOIN empat tabel (respons_check_in, check_in, peserta_room, pengguna), GROUP BY, fungsi agregat
-- Jumlah baris: 6
SELECT p.nama,
       COUNT(*) AS jumlah_respons,
       ROUND(AVG(TIMESTAMPDIFF(SECOND, c.waktu_jadwal, rc.waktu_respons)), 1) AS rata_detik
FROM respons_check_in rc
JOIN check_in c ON rc.id_room = c.id_room AND rc.urutan = c.urutan
JOIN peserta_room pr ON rc.id_room = pr.id_room AND rc.uid = pr.uid
JOIN pengguna p ON pr.uid = p.uid
GROUP BY p.uid, p.nama
ORDER BY rata_detik, p.nama;

-- Query 8
-- Pertanyaan: Berapa room yang berakhir karena tiap alasan?
-- Halaman/fitur: Hasil (ResultView), alasan room berakhir
-- Teknik: GROUP BY pada kolom ENUM, WHERE
-- Jumlah baris: 4
SELECT alasan_hasil, COUNT(*) AS jumlah_room
FROM room
WHERE status = 'selesai'
GROUP BY alasan_hasil
ORDER BY jumlah_room DESC, alasan_hasil;
