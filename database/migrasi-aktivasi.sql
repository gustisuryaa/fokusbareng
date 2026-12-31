CREATE TABLE IF NOT EXISTS aktivasi_email (
  uid VARCHAR(28) PRIMARY KEY,
  email VARCHAR(100) NOT NULL UNIQUE,
  reset_diminta DATETIME(3) NOT NULL,
  reset_hash BINARY(32) NULL UNIQUE,
  reset_coba TINYINT UNSIGNED NOT NULL DEFAULT 0,
  reset_berikut DATETIME(3) NULL,
  INDEX (reset_diminta)
) ENGINE=InnoDB;
