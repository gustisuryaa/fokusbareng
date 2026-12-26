-- Latihan saja. Gunakan server terpisah dan akun tanpa akses ke database aplikasi.
-- Uji kendala skema v2. Jalankan setelah 01_skema.sql.
-- Bagian data awal harus berhasil; perintah a sampai j harus GAGAL satu per satu.
-- phpMyAdmin berhenti di galat pertama: jalankan data awal, lalu a sampai j satu per satu.
USE fokusbareng_akademik_p21_p22;

INSERT INTO tier (nama_tier, poin_minimum) VALUES
  ('Teralihkan', 0), ('Terjaga', 90), ('Teguh', 240), ('Tajam', 480), ('Jawara', 900);
INSERT INTO pengguna (uid, nama, email) VALUES
  ('uidBayu00000000000000000001', 'Bayu', 'bayu@example.com'),
  ('uidAninda000000000000000002', 'Aninda', 'aninda@example.com'),
  ('uidRaka00000000000000000003', 'Raka', 'raka@example.com');
INSERT INTO room (id_room, uid_pembuat, durasi_menit, status, waktu_mulai)
  VALUES ('-NxRoomA000000000001', 'uidBayu00000000000000000001', 25, 'berjalan', '2026-11-26 19:00:00');
INSERT INTO peserta_room (id_room, uid, notes) VALUES
  ('-NxRoomA000000000001', 'uidBayu00000000000000000001', 'Traktir es teh di kantin FTI.'),
  ('-NxRoomA000000000001', 'uidAninda000000000000000002', 'Bersihkan meja lab setelah praktikum.');
-- Room kedua masih menunggu tamu (satu peserta), dipakai untuk uji f dan g
INSERT INTO room (id_room, uid_pembuat) VALUES ('-NxRoomE000000000005', 'uidRaka00000000000000000003');
INSERT INTO peserta_room (id_room, uid) VALUES ('-NxRoomE000000000005', 'uidRaka00000000000000000003');
INSERT INTO check_in (id_room, urutan, waktu_jadwal)
  VALUES ('-NxRoomA000000000001', 1, '2026-11-26 19:05:12');

-- a. email sudah dipakai Bayu
INSERT INTO pengguna (uid, nama, email)
  VALUES ('uidDimas0000000000000000004', 'Dimas', 'bayu@example.com');
-- b. durasi 30 menit tidak tersedia
INSERT INTO room (id_room, uid_pembuat, durasi_menit)
  VALUES ('-NxRoomB000000000002', 'uidBayu00000000000000000001', 30);
-- c. room demo harus 3 menit
INSERT INTO room (id_room, uid_pembuat, mode, durasi_menit)
  VALUES ('-NxRoomC000000000003', 'uidBayu00000000000000000001', 'demo', 25);
-- d. room tanpa pembuat
INSERT INTO room (id_room, uid_pembuat) VALUES ('-NxRoomD000000000004', NULL);
-- e. room selesai tanpa alasan hasil
UPDATE room SET status = 'selesai', waktu_selesai = '2026-11-26 19:25:00'
  WHERE id_room = '-NxRoomA000000000001';
-- f. uid peserta tidak terdaftar
INSERT INTO peserta_room (id_room, uid) VALUES ('-NxRoomE000000000005', 'uidTidakAda000000000000009');
-- g. Raka bergabung dua kali ke room yang sama
INSERT INTO peserta_room (id_room, uid) VALUES ('-NxRoomE000000000005', 'uidRaka00000000000000000003');
-- h. orang ketiga masuk room yang sudah berisi dua peserta
INSERT INTO peserta_room (id_room, uid) VALUES ('-NxRoomA000000000001', 'uidRaka00000000000000000003');
-- i. bukan peserta merespons Check-In room ini
INSERT INTO respons_check_in (id_room, urutan, uid, waktu_respons)
  VALUES ('-NxRoomA000000000001', 1, 'uidRaka00000000000000000003', '2026-11-26 19:05:20');
-- j. sesi mandiri dengan menit fokus lebih lama dari sesinya
INSERT INTO sesi_mandiri (id_sesi, uid, teknik, menit_fokus, waktu_mulai, waktu_selesai, selesai_penuh)
  VALUES ('-NxSolo000000000001', 'uidBayu00000000000000000001', 'satu_blok', 25,
          '2026-11-26 20:00:00', '2026-11-26 20:10:00', FALSE);
