-- Simpan satu sesi pra-migrasi dan satu sesi berjadwal per akun secara terpisah.
ALTER TABLE sesi_mandiri_berjalan
  ADD tanpa_jadwal BOOLEAN GENERATED ALWAYS AS (rencana IS NULL) STORED,
  ADD UNIQUE KEY uq_mandiri_jadwal (uid, tanpa_jadwal),
  DROP PRIMARY KEY, ADD PRIMARY KEY (id_sesi),
  DROP INDEX id_sesi;
