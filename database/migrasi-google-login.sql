-- Migrasi 13 Des 2026: login Google (kolom google_sub, kata_sandi boleh NULL).
-- Hanya untuk volume MySQL yang SUDAH berjalan. Volume baru memakai database/fokusbareng.sql dan tidak butuh berkas ini.
-- Jalankan SEKALI, sebelum image web yang baru dipasang. Menjalankannya dua kali menghasilkan galat
-- "Duplicate check constraint name" dan tidak mengubah data. Cadangkan dulu (docs/operasional/runbook-expo.md bagian 5).
--   docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" fokusbareng' < database/migrasi-google-login.sql
-- Semua akun yang ada punya kata_sandi, jadi syarat chk_pengguna_masuk langsung terpenuhi.
ALTER TABLE pengguna
  MODIFY kata_sandi VARCHAR(255) NULL,
  ADD COLUMN google_sub VARCHAR(255) NULL AFTER kata_sandi,
  ADD UNIQUE KEY uq_pengguna_google_sub (google_sub),
  ADD CONSTRAINT chk_pengguna_masuk CHECK (kata_sandi IS NOT NULL OR google_sub IS NOT NULL);
