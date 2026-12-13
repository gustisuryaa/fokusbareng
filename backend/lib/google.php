<?php
// Masuk dengan Google: memeriksa ID token tanpa pustaka. Tanda tangan RS256 dicek dengan kunci publik Google,
// lalu iss, aud, exp, dan email. Hanya dipakai aksi_masuk_google (backend/lib/auth.php).

const GOOGLE_URL_KUNCI = 'https://www.googleapis.com/oauth2/v1/certs';
const GOOGLE_PENERBIT = ['accounts.google.com', 'https://accounts.google.com'];
const GOOGLE_TOKEN_MAKS_BYTE = 4096;
// Kunci Google berganti tiap beberapa hari. Cache satu jam; kid yang belum dikenal memicu ambil ulang, paling cepat tiap menit.
const GOOGLE_KUNCI_UMUR_DETIK = 3600;
const GOOGLE_KUNCI_JEDA_DETIK = 60;

// Kosong = login Google mati. Diisi dari GOOGLE_CLIENT_ID (backend/config.php).
function google_client_id(): string
{
    return GOOGLE_CLIENT_ID;
}

function base64url_ke_biner(string $teks): string|false
{
    return base64_decode(strtr($teks, '-_', '+/'), true);
}

// Kunci publik Google (kid => sertifikat PEM). $segarkan = true: ambil ulang dari Google bila cache sudah lewat jeda.
// shortcut: cache di berkas sementara per container, tanpa kunci antarproses; pindah ke database bila web dijalankan lebih dari satu container.
function kunci_google(bool $segarkan = false): array
{
    $berkas = sys_get_temp_dir() . '/fokusbareng-google-kunci.json';
    $isi = @file_get_contents($berkas);
    $cache = $isi === false ? null : json_decode($isi, true);
    $cache = is_array($cache) && is_array($cache['kunci'] ?? null) ? $cache : null;
    $umur = $cache ? time() - (int) ($cache['waktu'] ?? 0) : PHP_INT_MAX;
    if ($cache && $umur < GOOGLE_KUNCI_UMUR_DETIK && !($segarkan && $umur >= GOOGLE_KUNCI_JEDA_DETIK)) {
        return $cache['kunci'];
    }
    $konteks = stream_context_create(['http' => ['timeout' => 3, 'ignore_errors' => true]]);
    $jawaban = @file_get_contents(GOOGLE_URL_KUNCI, false, $konteks);
    $kunci = $jawaban === false ? null : json_decode($jawaban, true);
    $kunci = is_array($kunci) ? array_filter($kunci, fn ($pem) => is_string($pem) && str_starts_with($pem, '-----BEGIN CERTIFICATE-----')) : [];
    if (!$kunci) {
        // Google tidak terjangkau: pakai cache lama bila ada, supaya login Google tidak ikut mati
        if ($cache) {
            return $cache['kunci'];
        }
        gagal('auth/google-unavailable', 'Google tidak bisa dihubungi. Coba lagi.', 503);
    }
    file_put_contents($berkas, json_encode(['waktu' => time(), 'kunci' => $kunci]), LOCK_EX);
    return $kunci;
}

// Mengembalikan klaim yang sudah diperiksa: sub, email (huruf kecil), name. Apa pun yang salah melempar auth/invalid-google-token.
// $ambilKunci bisa diganti uji supaya tidak butuh internet.
// shortcut: tanpa nonce, token yang bocor bisa dipakai ulang sampai exp (sekitar 1 jam); tambah nonce dari server bila ada ancaman nyata.
function verifikasi_token_google(string $token, string $clientId, ?callable $ambilKunci = null): array
{
    $ambilKunci ??= 'kunci_google';
    $tolak = fn () => gagal('auth/invalid-google-token', 'Token Google tidak valid.');
    $bagian = explode('.', $token);
    if ($clientId === '' || strlen($token) > GOOGLE_TOKEN_MAKS_BYTE || count($bagian) !== 3) {
        $tolak();
    }
    [$kepala64, $isi64, $tandatangan64] = $bagian;
    $kepala = json_decode((string) base64url_ke_biner($kepala64), true);
    $isi = json_decode((string) base64url_ke_biner($isi64), true);
    $tandatangan = base64url_ke_biner($tandatangan64);
    // Hanya RS256. "none" dan HS256 ditolak sebelum kunci apa pun dipakai.
    if (!is_array($kepala) || !is_array($isi) || !$tandatangan || ($kepala['alg'] ?? null) !== 'RS256' || !is_string($kepala['kid'] ?? null)) {
        $tolak();
    }

    $kunci = $ambilKunci(false);
    if (!isset($kunci[$kepala['kid']])) {
        $kunci = $ambilKunci(true);
    }
    $kunciPublik = isset($kunci[$kepala['kid']]) ? openssl_pkey_get_public($kunci[$kepala['kid']]) : false;
    if ($kunciPublik === false || openssl_verify("$kepala64.$isi64", $tandatangan, $kunciPublik, OPENSSL_ALGO_SHA256) !== 1) {
        $tolak();
    }

    $sekarang = time();
    $sub = $isi['sub'] ?? null;
    $email = $isi['email'] ?? null;
    $emailTerverifikasi = ($isi['email_verified'] ?? null) === true || ($isi['email_verified'] ?? null) === 'true';
    if (!in_array($isi['iss'] ?? null, GOOGLE_PENERBIT, true)
        || ($isi['aud'] ?? null) !== $clientId
        || !is_numeric($isi['exp'] ?? null) || $isi['exp'] <= $sekarang
        || (isset($isi['nbf']) && (!is_numeric($isi['nbf']) || $isi['nbf'] > $sekarang + 60))
        || !is_string($sub) || $sub === '' || strlen($sub) > 255
        || !is_string($email) || !$emailTerverifikasi) {
        $tolak();
    }
    $email = strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
        gagal('auth/invalid-email', 'Email tidak valid.');
    }
    $nama = trim(mb_substr(is_string($isi['name'] ?? null) ? trim($isi['name']) : '', 0, 60));
    if ($nama === '') {
        $nama = mb_substr(strstr($email, '@', true), 0, 60);
    }
    return ['sub' => $sub, 'email' => $email, 'name' => $nama];
}
