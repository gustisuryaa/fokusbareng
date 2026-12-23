<?php
// Hanya dipasang di container email proyek uji. Tidak ada koneksi ke Resend.
if (PHP_SAPI !== 'cli' || getenv('RESEND_API_KEY') !== 'local-test') exit(1);
require '/var/www/backend/lib/kirim-reset.php';
umask(0077);
runEmailWorker(function ($email, $url) {
    if (!str_ends_with($email, '@example.test')) return false;
    return file_put_contents('/tmp/' . hash('sha256', $email), $url, LOCK_EX) !== false;
});
