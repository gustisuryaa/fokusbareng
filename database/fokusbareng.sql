-- FokusBareng: skema MySQL 8 untuk back-end PHP (MAMP / phpMyAdmin).
-- Turunan docs/erd/v2 dengan tambahan yang dibutuhkan aplikasi (sama seperti versi Supabase):
-- kata_sandi di pengguna, kolom lobi di room, notes_peserta, kehadiran, dan sesi_mandiri_berjalan.
-- Semua waktu disimpan dalam UTC dengan presisi milidetik, DATETIME(3).
-- Impor lewat phpMyAdmin (tab Import) atau: mysql -u root -p < database/fokusbareng.sql
-- Skema ini tidak menghapus apa pun: bila tabel sudah ada, impor berhenti dengan galat dan data aman.
-- Untuk mengulang dari kosong, jalankan database/reset.sql dulu (menghapus semua data).

CREATE DATABASE IF NOT EXISTS fokusbareng DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- Di Docker database sudah dibuat oleh MYSQL_DATABASE dengan collation bawaan; samakan
ALTER DATABASE fokusbareng CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE fokusbareng;

CREATE TABLE tier (
  id_tier      INT NOT NULL AUTO_INCREMENT,
  nama_tier    VARCHAR(20) NOT NULL,
  poin_minimum INT NOT NULL,
  PRIMARY KEY (id_tier),
  UNIQUE (nama_tier),
  UNIQUE (poin_minimum),
  CONSTRAINT chk_tier_poin CHECK (poin_minimum >= 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS aktivasi_email (
  uid VARCHAR(28) PRIMARY KEY,
  email VARCHAR(100) NOT NULL UNIQUE,
  reset_diminta DATETIME(3) NOT NULL,
  reset_hash BINARY(32) NULL UNIQUE,
  reset_coba TINYINT UNSIGNED NOT NULL DEFAULT 0,
  reset_berikut DATETIME(3) NULL,
  INDEX (reset_diminta)
) ENGINE=InnoDB;

CREATE TABLE pengguna (
  uid         VARCHAR(28)  NOT NULL,
  nama        VARCHAR(60)  NOT NULL,
  email       VARCHAR(100) NOT NULL,
  kata_sandi  VARCHAR(255) NULL,      -- hasil password_hash(), bukan teks asli; NULL untuk akun yang hanya masuk lewat Google
  versi_sesi INT UNSIGNED NOT NULL DEFAULT 0,
  reset_diminta DATETIME(3) NULL,
  reset_hash BINARY(32) NULL,
  reset_coba TINYINT UNSIGNED NOT NULL DEFAULT 0,
  reset_berikut DATETIME(3) NULL,
  UNIQUE KEY uq_reset_hash (reset_hash),
  KEY ix_reset_diminta (reset_diminta),
  google_sub  VARCHAR(255) NULL,      -- ID akun Google (klaim "sub" di token); NULL untuk akun sandi
  dibuat_pada DATETIME(3)  NOT NULL,
  PRIMARY KEY (uid),
  UNIQUE (email),
  UNIQUE KEY uq_pengguna_google_sub (google_sub),
  CONSTRAINT chk_pengguna_nama CHECK (CHAR_LENGTH(TRIM(nama)) BETWEEN 1 AND 60),
  CONSTRAINT chk_pengguna_masuk CHECK (kata_sandi IS NOT NULL OR google_sub IS NOT NULL)
) ENGINE = InnoDB;

CREATE TABLE room (
  id_room               VARCHAR(20) NOT NULL,
  uid_pembuat           VARCHAR(28) NOT NULL,
  mode                  ENUM('normal', 'demo') NOT NULL DEFAULT 'normal',
  durasi_menit          INT         NOT NULL DEFAULT 25,
  status                ENUM('menunggu', 'berjalan', 'selesai') NOT NULL DEFAULT 'menunggu',
  mulai_diminta         BOOLEAN     NOT NULL DEFAULT FALSE,
  dibuat_pada           DATETIME(3) NOT NULL,
  kedaluwarsa_pada      DATETIME(3) NOT NULL,
  waktu_mulai           DATETIME(3) NULL,
  waktu_selesai         DATETIME(3) NULL,
  alasan_hasil          ENUM('keluar', 'check_in_terlewat', 'terputus', 'waktu_habis') NULL,
  urutan_check_in_hasil INT         NULL,
  PRIMARY KEY (id_room),
  CONSTRAINT chk_room_durasi CHECK (
    (mode = 'normal' AND durasi_menit IN (15, 25, 45, 60)) OR (mode = 'demo' AND durasi_menit = 3)
  ),
  CONSTRAINT chk_room_waktu CHECK (waktu_selesai IS NULL OR waktu_selesai >= waktu_mulai),
  CONSTRAINT chk_room_alasan CHECK ((status = 'selesai') = (alasan_hasil IS NOT NULL)),
  CONSTRAINT chk_room_mulai CHECK (status = 'menunggu' OR waktu_mulai IS NOT NULL),
  CONSTRAINT fk_room_pembuat FOREIGN KEY (uid_pembuat) REFERENCES pengguna (uid) ON DELETE RESTRICT
) ENGINE = InnoDB;

CREATE TABLE peserta_room (
  id_room        VARCHAR(20) NOT NULL,
  uid            VARCHAR(28) NOT NULL,
  siap           BOOLEAN     NOT NULL DEFAULT FALSE,
  hasil          ENUM('menang', 'kalah', 'seri') NULL,
  poin_didapat   INT         NULL,
  bergabung_pada DATETIME(3) NOT NULL,
  PRIMARY KEY (id_room, uid),
  INDEX (uid),
  CONSTRAINT chk_peserta_poin CHECK (poin_didapat IS NULL OR poin_didapat >= 0),
  CONSTRAINT fk_peserta_room FOREIGN KEY (id_room) REFERENCES room (id_room) ON DELETE CASCADE,
  CONSTRAINT fk_peserta_pengguna FOREIGN KEY (uid) REFERENCES pengguna (uid) ON DELETE RESTRICT
) ENGINE = InnoDB;

-- Notes dipisah dari peserta_room supaya isinya hanya dikirim ke pemilik, atau ke lawan setelah pemiliknya menang
CREATE TABLE notes_peserta (
  id_room VARCHAR(20)  NOT NULL,
  uid     VARCHAR(28)  NOT NULL,
  isi     VARCHAR(140) NOT NULL,
  PRIMARY KEY (id_room, uid),
  CONSTRAINT chk_notes_isi CHECK (CHAR_LENGTH(TRIM(isi)) >= 1),
  CONSTRAINT fk_notes_peserta FOREIGN KEY (id_room, uid) REFERENCES peserta_room (id_room, uid) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE check_in (
  id_room      VARCHAR(20) NOT NULL,
  urutan       INT         NOT NULL,
  waktu_jadwal DATETIME(3) NOT NULL,
  PRIMARY KEY (id_room, urutan),
  CONSTRAINT chk_checkin_urutan CHECK (urutan >= 1),
  CONSTRAINT fk_checkin_room FOREIGN KEY (id_room) REFERENCES room (id_room) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE respons_check_in (
  id_room       VARCHAR(20) NOT NULL,
  urutan        INT         NOT NULL,
  uid           VARCHAR(28) NOT NULL,
  waktu_respons DATETIME(3) NOT NULL,
  PRIMARY KEY (id_room, urutan, uid),
  INDEX (id_room, uid),
  CONSTRAINT fk_respons_checkin FOREIGN KEY (id_room, urutan) REFERENCES check_in (id_room, urutan) ON DELETE CASCADE,
  CONSTRAINT fk_respons_peserta FOREIGN KEY (id_room, uid) REFERENCES peserta_room (id_room, uid) ON DELETE CASCADE
) ENGINE = InnoDB;

-- Detak kehadiran. Pemain dianggap terputus bila online = FALSE atau detak terakhir sudah basi.
CREATE TABLE kehadiran (
  id_room  VARCHAR(20) NOT NULL,
  uid      VARCHAR(28) NOT NULL,
  online   BOOLEAN     NOT NULL,
  terakhir DATETIME(3) NOT NULL,
  PRIMARY KEY (id_room, uid),
  CONSTRAINT fk_kehadiran_peserta FOREIGN KEY (id_room, uid) REFERENCES peserta_room (id_room, uid) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE sesi_mandiri (
  id_sesi         VARCHAR(20) NOT NULL,
  uid             VARCHAR(28) NOT NULL,
  teknik          ENUM('pomodoro', 'fokus_panjang', 'satu_blok') NOT NULL,
  menit_fokus     INT         NOT NULL,
  waktu_mulai     DATETIME(3) NOT NULL,
  waktu_selesai   DATETIME(3) NOT NULL,
  selesai_penuh   BOOLEAN     NOT NULL,
  check_in_aktif  BOOLEAN     NOT NULL DEFAULT FALSE,
  poin_didapat    INT         NOT NULL DEFAULT 0,
  alasan_berakhir ENUM('selesai', 'manual', 'lewat_checkin', 'keluar_tab') NULL,
  PRIMARY KEY (id_sesi),
  INDEX (uid),
  CONSTRAINT chk_sesi_menit CHECK (menit_fokus >= 1),
  CONSTRAINT chk_sesi_waktu CHECK (waktu_selesai >= waktu_mulai),
  CONSTRAINT chk_sesi_lama CHECK (menit_fokus * 60 <= TIMESTAMPDIFF(SECOND, waktu_mulai, waktu_selesai)),
  -- Poin selalu sama dengan rumus: 1 poin per 5 menit fokus, hanya bila Check-In aktif
  CONSTRAINT chk_sesi_poin CHECK (poin_didapat = CASE WHEN check_in_aktif THEN menit_fokus DIV 5 ELSE 0 END),
  CONSTRAINT chk_sesi_alasan_penuh CHECK (alasan_berakhir IS NULL OR (alasan_berakhir = 'selesai') = selesai_penuh),
  CONSTRAINT chk_sesi_alasan_check_in CHECK (alasan_berakhir IS NULL OR alasan_berakhir <> 'lewat_checkin' OR check_in_aktif),
  CONSTRAINT fk_sesi_pengguna FOREIGN KEY (uid) REFERENCES pengguna (uid) ON DELETE CASCADE
) ENGINE = InnoDB;

-- Sesi Belajar Mandiri yang sedang berjalan, satu per pengguna. Waktu mulai dicatat server.
CREATE TABLE sesi_mandiri_berjalan (
  uid            VARCHAR(28) NOT NULL,
  id_sesi        VARCHAR(20) NOT NULL,
  teknik         ENUM('pomodoro', 'fokus_panjang', 'satu_blok') NOT NULL,
  check_in_aktif BOOLEAN     NOT NULL,
  waktu_mulai    DATETIME(3) NOT NULL,
  rencana JSON NULL,
  tanpa_jadwal BOOLEAN GENERATED ALWAYS AS (rencana IS NULL) STORED,
  PRIMARY KEY (id_sesi),
  UNIQUE KEY uq_mandiri_jadwal (uid, tanpa_jadwal),
  CONSTRAINT fk_berjalan_pengguna FOREIGN KEY (uid) REFERENCES pengguna (uid) ON DELETE CASCADE
) ENGINE = InnoDB;

-- Batas dua peserta per room tidak bisa ditulis sebagai CHECK, jadi dijaga trigger
DELIMITER //
CREATE TRIGGER trg_peserta_maks_dua
BEFORE INSERT ON peserta_room
FOR EACH ROW
BEGIN
  IF (SELECT COUNT(*) FROM peserta_room WHERE id_room = NEW.id_room) >= 2 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Room sudah berisi dua peserta';
  END IF;
END//
DELIMITER ;

INSERT INTO tier (nama_tier, poin_minimum) VALUES
  ('Teralihkan', 0), ('Terjaga', 90), ('Teguh', 240), ('Tajam', 480), ('Jawara', 900);

CREATE SQL SECURITY INVOKER VIEW status_room AS
SELECT id_room, mode, kedaluwarsa_pada,
       CASE WHEN status = 'menunggu' AND kedaluwarsa_pada < UTC_TIMESTAMP(3)
            THEN 'kedaluwarsa' ELSE status END AS status
FROM room;
