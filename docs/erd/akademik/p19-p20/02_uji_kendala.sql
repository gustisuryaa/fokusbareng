-- Latihan saja. Gunakan server terpisah dan akun tanpa akses ke database aplikasi.
-- Jalankan data awal, lalu perintah a sampai e satu per satu (semuanya harus gagal).
USE fokusbareng_akademik_p20;
INSERT INTO tier (nama_tier, poin_minimum) VALUES
  ('Teralihkan', 0), ('Terjaga', 90), ('Teguh', 240), ('Tajam', 480), ('Jawara', 900);
INSERT INTO pengguna (uid, nama, email) VALUES
  ('uidBayu00000000000000000001', 'Bayu', 'bayu@example.com'),
  ('uidAninda000000000000000002', 'Aninda', 'aninda@example.com');
INSERT INTO room (id_room, kode_undangan, uid_pembuat, durasi_menit)
  VALUES ('-NxRoomA000000000001', 'AB12CD', 'uidBayu00000000000000000001', 25);
INSERT INTO peserta_room (id_room, uid, notes) VALUES
  ('-NxRoomA000000000001', 'uidBayu00000000000000000001', 'Traktir es teh di kantin FTI.');

-- a. email sudah dipakai Bayu
INSERT INTO pengguna (uid, nama, email)
  VALUES ('uidDimas0000000000000000003', 'Dimas', 'bayu@example.com');
-- b. durasi 30 menit tidak tersedia
INSERT INTO room (id_room, kode_undangan, uid_pembuat, durasi_menit)
  VALUES ('-NxRoomB000000000002', 'ZX98YU', 'uidBayu00000000000000000001', 30);
-- c. room tanpa pembuat
INSERT INTO room (id_room, kode_undangan, uid_pembuat)
  VALUES ('-NxRoomC000000000003', 'QW34ER', NULL);
-- d. uid peserta tidak terdaftar
INSERT INTO peserta_room (id_room, uid)
  VALUES ('-NxRoomA000000000001', 'uidTidakAda000000000000009');
-- e. Bayu bergabung dua kali ke room yang sama
INSERT INTO peserta_room (id_room, uid)
  VALUES ('-NxRoomA000000000001', 'uidBayu00000000000000000001');
