<?php
// Koneksi database. Nilai bawaan untuk MAMP di laptop Gusti (MySQL port 3306, user root, sandi root).
// Di Docker cukup isi variabel lingkungan DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS.
define('DB_HOST', getenv('DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'fokusbareng');
define('DB_USER', getenv('DB_USER') ?: 'root');
define('DB_PASS', getenv('DB_PASS') !== false ? getenv('DB_PASS') : 'root');
