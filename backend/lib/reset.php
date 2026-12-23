<?php
// Respons sama untuk semua alamat. Pengiriman di luar request agar waktu respons
// tidak bergantung pada apakah akun memiliki kata sandi.
function aksi_minta_reset(array $in): array
{
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
        gagal('auth/invalid-email', 'Periksa kembali alamat emailmu.');
    }
    $pulse = getenv('RESET_PULSE');
    if (!getenv('RESET_ENABLED') || ($pulse && @filemtime($pulse) < time() - 40)) {
        gagal('reset-unavailable', 'Pengiriman email pemulihan belum tersedia. Coba lagi nanti.');
    }
    q('UPDATE pengguna SET reset_diminta = NOW(3), reset_coba = 0, reset_berikut = NULL, reset_hash = NULL
       WHERE email = ? AND kata_sandi IS NOT NULL
       AND (reset_diminta IS NULL OR reset_diminta < NOW(3) - INTERVAL 15 MINUTE)', [$email]);
    return ['serverNow' => sekarang_ms(), 'delayed' => $pulse && is_file(dirname($pulse) . '/delayed')];
}

function aksi_reset_sandi(array $in): array
{
    $token = (string) param($in, 'token', 'string');
    $sandi = (string) param($in, 'password', 'string');
    validasi_sandi($sandi);
    $pesan = 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru.';
    if (!preg_match('/^[a-f0-9]{64}$/D', $token)) gagal('reset-invalid', $pesan);
    $hash = hash('sha256', $token, true);
    $uid = q('SELECT uid FROM pengguna WHERE reset_hash = ? AND kata_sandi IS NOT NULL
              AND reset_diminta > NOW(3) - INTERVAL 15 MINUTE FOR UPDATE', [$hash])->fetchColumn();
    if (!$uid) gagal('reset-invalid', $pesan);
    q('UPDATE pengguna SET kata_sandi = ?, versi_sesi = versi_sesi + 1,
       reset_coba = 0, reset_berikut = NULL, reset_hash = NULL, reset_diminta = NULL WHERE uid = ?', [password_hash($sandi, PASSWORD_DEFAULT), $uid]);
    return ['serverNow' => sekarang_ms()];
}

// Batas terpisah untuk dua aksi pemulihan di satu container. Polling duel tidak ikut dihitung.
function limitResetRequests(string $aksi): void
{
    $file = fopen(sys_get_temp_dir() . '/fb-' . $aksi . '-limit', 'c+');
    if (!$file) gagal('unavailable', 'Coba lagi nanti.', 503);
    try {
        if (!flock($file, LOCK_EX)) gagal('unavailable', 'Coba lagi nanti.', 503);
        $minute = intdiv(time(), 60);
        $data = json_decode(stream_get_contents($file), true);
        $count = ($data[0] ?? null) === $minute ? $data[1] : 0;
        if ($count >= 120) {
            header('Retry-After: ' . (60 - time() % 60));
            gagal('rate-limited', 'Terlalu banyak permintaan pemulihan. Coba lagi sebentar.', 429);
        }
        storeAttemptCount($file, json_encode([$minute, $count + 1]));
    } finally {
        fclose($file);
    }
}
