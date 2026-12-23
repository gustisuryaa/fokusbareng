-- Jalankan sekali setelah migrasi reset sandi. Kolom lama dan riwayat tetap utuh.
ALTER TABLE pengguna
  ADD reset_coba TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD reset_berikut DATETIME(3) NULL, ALGORITHM=INSTANT;
ALTER TABLE sesi_mandiri_berjalan ADD rencana JSON NULL, ALGORITHM=INSTANT;
