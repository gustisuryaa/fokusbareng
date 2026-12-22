<?php
// Hanya dijalankan oleh layanan email. Token mentah tidak disimpan di DB atau log.
require_once __DIR__ . '/db.php';

function kirim_reset(callable $kirim): bool
{
    $akun = q('SELECT uid, email, reset_diminta FROM pengguna WHERE reset_hash IS NULL
               AND reset_diminta > NOW(3) - INTERVAL 15 MINUTE AND kata_sandi IS NOT NULL
               ORDER BY reset_diminta LIMIT 1')->fetch();
    if (!$akun) return false;
    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token, true);
    $klaim = q('UPDATE pengguna SET reset_hash = ? WHERE uid = ? AND reset_diminta = ? AND reset_hash IS NULL',
        [$hash, $akun['uid'], $akun['reset_diminta']]);
    if (!$klaim->rowCount()) return false;
    $url = 'https://fokusbareng.my.id/atur-sandi#token=' . $token;
    if (!$kirim($akun['email'], $url)) {
        error_log('Pengiriman email reset gagal. Periksa konfigurasi Resend.');
        q('UPDATE pengguna SET reset_hash = NULL WHERE reset_hash = ?', [$hash]);
        sleep(30);
    }
    return true;
}

function kirim_resend(string $email, string $url): bool
{
    $pesan = [
        'from' => 'FokusBareng <noreply@fokusbareng.my.id>',
        'to' => [$email],
        'subject' => 'Atur ulang kata sandi FokusBareng',
        'text' => "Buka tautan ini untuk membuat kata sandi baru:\n$url\n\nTautan hanya berlaku sekali selama 15 menit sejak diminta. Jika kamu tidak memintanya, abaikan email ini.",
    ];
    $ctx = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => 8, 'follow_location' => 0,
        'header' => ['Content-Type: application/json', 'User-Agent: FokusBareng/1.0',
                     'Authorization: Bearer ' . getenv('RESEND_API_KEY')],
        'content' => json_encode($pesan, JSON_THROW_ON_ERROR),
    ]]);
    $hasil = @file_get_contents('https://api.resend.com/emails', false, $ctx);
    return $hasil !== false && isset(json_decode($hasil, true)['id']);
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    if (!getenv('RESEND_API_KEY')) exit("RESEND_API_KEY belum diisi.\n");
    while (true) {
        kirim_reset('kirim_resend');
        sleep(2);
    }
}
