<?php
// Kedua suite menulis lalu membersihkan data. Jangan pernah memakai fallback koneksi dari .env.
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
if (getenv('FB_TEST_DB') !== '1') {
    fwrite(STDERR, "Gunakan sh scripts/gladi.sh atau aktifkan FB_TEST_DB=1 pada database uji kosong.\n");
    exit(1);
}
foreach (['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASS'] as $key) {
    if (getenv($key) === false || getenv($key) === '') {
        fwrite(STDERR, "Variabel $key untuk database uji belum disetel.\n");
        exit(1);
    }
}
require_once __DIR__ . '/../lib/db.php';
if (q('SELECT 1 FROM pengguna LIMIT 1')->fetchColumn()) {
    fwrite(STDERR, "Database berisi akun. Pengujian dibatalkan.\n");
    exit(1);
}
