<?php
// Koneksi database dibaca dari backend/.env (pola materi P23). Salin .env.example menjadi .env lalu isi.
// Variabel lingkungan DB_* (Docker) menimpa isi .env. Kata sandi tidak ditulis di kode.
$berkasEnv = __DIR__ . '/.env';
$env = is_file($berkasEnv) ? parse_ini_file($berkasEnv, false, INI_SCANNER_RAW) : [];
if ($env === false) {
    throw new RuntimeException("Isi berkas .env tidak valid: $berkasEnv");
}
$baca = fn (string $kunci, string $bawaan = '') => getenv($kunci) !== false ? getenv($kunci) : (string) ($env[$kunci] ?? $bawaan);

define('DB_HOST', $baca('DB_HOST', '127.0.0.1'));
define('DB_PORT', $baca('DB_PORT', '3306'));
define('DB_NAME', $baca('DB_NAME', 'fokusbareng'));
define('DB_USER', $baca('DB_USER', 'root'));
define('DB_PASS', $baca('DB_PASS'));
// Client ID Google (publik, bukan rahasia). Kosong = login Google mati.
define('GOOGLE_CLIENT_ID', trim($baca('GOOGLE_CLIENT_ID')));
unset($berkasEnv, $env, $baca);
