-- Jalankan sekali pada database lama sebelum memperbarui web.
ALTER TABLE pengguna
  ADD versi_sesi INT UNSIGNED NOT NULL DEFAULT 0,
  ADD reset_diminta DATETIME(3) NULL,
  ADD reset_hash BINARY(32) NULL,
  ADD UNIQUE KEY uq_reset_hash (reset_hash),
  ADD KEY ix_reset_diminta (reset_diminta);
