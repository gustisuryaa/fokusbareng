-- MySQL 8.4, khusus akun fb_web yang sudah ada pada skema lengkap.
-- Hentikan penulisan. REVOKE tingkat tabel juga menghapus izin kolom, jadi GRANT harus sesudahnya.
REVOKE IF EXISTS UPDATE ON fokusbareng.pengguna FROM 'fb_web'@'%';
GRANT UPDATE (kata_sandi, versi_sesi, reset_diminta, reset_coba, reset_hash, reset_berikut) ON fokusbareng.pengguna TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.room FROM 'fb_web'@'%';
GRANT UPDATE (durasi_menit, mulai_diminta, status, waktu_mulai, waktu_selesai, alasan_hasil, urutan_check_in_hasil) ON fokusbareng.room TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.peserta_room FROM 'fb_web'@'%';
GRANT UPDATE (siap, hasil, poin_didapat) ON fokusbareng.peserta_room TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.notes_peserta FROM 'fb_web'@'%';
GRANT UPDATE (isi) ON fokusbareng.notes_peserta TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.kehadiran FROM 'fb_web'@'%';
GRANT UPDATE (online, terakhir) ON fokusbareng.kehadiran TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.sesi_mandiri_berjalan FROM 'fb_web'@'%';
GRANT UPDATE (id_sesi, rencana) ON fokusbareng.sesi_mandiri_berjalan TO 'fb_web'@'%';
REVOKE IF EXISTS UPDATE ON fokusbareng.aktivasi_email FROM 'fb_web'@'%';
GRANT UPDATE (uid) ON fokusbareng.aktivasi_email TO 'fb_web'@'%';
