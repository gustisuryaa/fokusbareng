<?php
// Satu container web. Saat dibuat ulang, PIN lobi diperbarui dan peramban perlu memuat ulang.
function kunci_expo(): string
{
    static $kunci;
    if (isset($kunci)) return $kunci;
    $mask = umask(0077);
    $file = fopen(sys_get_temp_dir() . '/fb-expo-key', 'c+');
    umask($mask);
    if (!$file) gagal('unavailable', 'Coba lagi nanti.', 503);
    try {
        if (!flock($file, LOCK_EX)) gagal('unavailable', 'Coba lagi nanti.', 503);
        $isi = stream_get_contents($file);
        if ($isi === '') {
            $isi = random_bytes(32);
            storeAttemptCount($file, $isi);
        }
        if (strlen($isi) !== 32) gagal('unavailable', 'Coba lagi nanti.', 503);
        return $kunci = $isi;
    } finally {
        fclose($file);
    }
}

function pin_room(string $id): string
{
    $hex = hash_hmac('sha256', 'room:' . $id, kunci_expo());
    return sprintf('%06d', hexdec(substr($hex, 0, 10)) % 1000000);
}

// Jendela berjalan. Bersihkan catatan yang lewat waktu tanpa menyimpan IP atau email.
function batas_expo(string $aksi, string $id, int $maks, int $detik): void
{
    $file = fopen(sys_get_temp_dir() . '/fb-expo-' . $aksi, 'c+');
    if (!$file) gagal('unavailable', 'Coba lagi nanti.', 503);
    try {
        if (!flock($file, LOCK_EX)) gagal('unavailable', 'Coba lagi nanti.', 503);
        $now = time();
        $data = json_decode(stream_get_contents($file) ?: '{}', true, 8, JSON_THROW_ON_ERROR);
        foreach ($data as $key => $waktu) {
            $data[$key] = array_values(array_filter($waktu, fn($t) => $t > $now - $detik));
            if (!$data[$key]) unset($data[$key]);
        }
        if (count($data[$id] ?? []) >= $maks) {
            header('Retry-After: ' . ($data[$id][0] + $detik - $now));
            gagal('rate-limited', 'Tunggu sebelum mencoba lagi.', 429);
        }
        $data[$id][] = $now;
        storeAttemptCount($file, json_encode($data, JSON_THROW_ON_ERROR));
    } finally {
        fclose($file);
    }
}

function peramban_daftar(bool $siapkan = false): void
{
    if (PHP_SAPI === 'cli') return;
    $token = $_COOKIE['fb_daftar'] ?? '';
    $id = is_string($token) ? substr($token, 0, 32) : '';
    $tanda = fn($id) => $id . hash_hmac('sha256', 'daftar:' . $id, kunci_expo());
    if (strlen($id) === 32 && hash_equals($tanda($id), $token)) {
        if (!$siapkan) batas_expo('daftar', $id, 3, 300);
        return;
    }
    setcookie('fb_daftar', $tanda(id_acak(32)), [
        'expires' => time() + 86400, 'path' => '/api', 'secure' => session_get_cookie_params()['secure'],
        'httponly' => true, 'samesite' => 'Lax',
    ]);
    if (!$siapkan) gagal('invalid-argument', 'Aktifkan cookie, lalu coba lagi.', 400);
}
