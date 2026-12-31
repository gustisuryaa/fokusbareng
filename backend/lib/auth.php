<?php
require_once __DIR__ . '/anti-spam.php';
// Akun: daftar, masuk, keluar memakai session PHP dan password_hash. Masuk dengan Google ada di aksi_masuk_google.
require_once __DIR__ . '/google.php';

function uid_wajib(): string
{
    if (empty($GLOBALS['uid'])) {
        gagal('auth/not-signed-in', 'Kamu perlu masuk dulu.', 401);
    }
    return $GLOBALS['uid'];
}

function data_akun(string $uid): ?array
{
    $baris = q('SELECT uid, nama, email FROM pengguna WHERE uid = ?', [$uid])->fetch();
    return $baris ? ['uid' => $baris['uid'], 'name' => $baris['nama'], 'email' => $baris['email']] : null;
}

function simpan_sesi_login(string $uid, int $versi = 0): void
{
    if (!session_regenerate_id(true)) {
        gagal('unavailable', 'Sesi belum bisa disimpan. Coba lagi.', 503);
    }
    $_SESSION = ['uid' => $uid, 'versi' => $versi];
}

function validasi_sandi(string $sandi): void
{
    if (mb_strlen($sandi) < 15) {
        gagal('invalid-argument', 'Gunakan minimal 15 karakter.');
    }
    if (str_contains($sandi, "\0") || strlen($sandi) > 72) {
        gagal('invalid-argument', 'Kata sandi tidak valid atau melebihi 72 byte.');
    }
}

function aksi_daftar(array $in): array
{
    $nama = trim((string) param($in, 'name', 'string'));
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    $sandi = (string) param($in, 'password', 'string');

    if (getenv('VERIFY_EMAIL')) {
        $token = (string) param($in, 'activation', 'string');
        if ($token === '') {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
                gagal('auth/invalid-email', 'Email tidak valid.');
            }
            peramban_daftar();
            limitResetRequests('aktivasi');
            $pulse = getenv('RESET_PULSE');
            if (!getenv('RESET_ENABLED') || ($pulse && @filemtime($pulse) < time() - 40)) {
                gagal('email-unavailable', 'Pengiriman email belum tersedia. Coba lagi nanti.');
            }
            q('DELETE FROM aktivasi_email WHERE reset_diminta <= NOW(3) - INTERVAL 15 MINUTE');
            if (q('SELECT 1 FROM pengguna WHERE email = ?', [$email])->fetchColumn()) {
                gagal('auth/email-already-in-use', 'Pendaftaran belum berhasil. Coba masuk atau pulihkan kata sandi.');
            }
            q('INSERT INTO aktivasi_email (uid,email,reset_diminta) VALUES (?,?,NOW(3))
               ON DUPLICATE KEY UPDATE uid = uid', [id_acak(28), $email]);
            return ['pending' => true];
        }
        $email = q('SELECT email FROM aktivasi_email WHERE reset_hash = ?
                    AND reset_diminta > NOW(3) - INTERVAL 15 MINUTE FOR UPDATE',
                   [hash('sha256', $token, true)])->fetchColumn();
        if (!$email) gagal('activation-invalid', 'Tautan tidak berlaku. Minta tautan baru melalui Daftar.');
        q('DELETE FROM aktivasi_email WHERE email = ?', [$email]);
    }

    if (mb_strlen($nama) < 1 || mb_strlen($nama) > 60) {
        gagal('invalid-argument', 'Nama harus 1 sampai 60 karakter.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
        gagal('auth/invalid-email', 'Email tidak valid.');
    }
    validasi_sandi($sandi);
    $ada = q('SELECT 1 FROM pengguna WHERE email = ?', [$email])->fetch();
    if ($ada) {
        gagal('auth/email-already-in-use', 'Pendaftaran belum berhasil. Coba masuk atau pulihkan kata sandi.');
    }

    if (!getenv('VERIFY_EMAIL')) peramban_daftar();
    $uid = id_acak(28);
    q('INSERT INTO pengguna (uid, nama, email, kata_sandi, dibuat_pada) VALUES (?, ?, ?, ?, ?)',
        [$uid, $nama, $email, password_hash($sandi, PASSWORD_DEFAULT), ke_waktu(sekarang_ms())]);
    return data_akun($uid);
}

// Batas percobaan masuk: 5 kali salah per akun dalam 5 menit, lalu ditolak sampai jendela habis.
// Dicatat di berkas sementara container web, hilang saat container dibuat ulang;
// pindah ke tabel database bila web dijalankan lebih dari satu container.
const MASUK_MAKS_GAGAL = 5;
const MASUK_JENDELA_DETIK = 300;

function berkas_percobaan(string $email): string
{
    return sys_get_temp_dir() . '/fokusbareng-masuk-' . sha1($email);
}

function storeAttemptCount($file, string $contents): void
{
    if (!rewind($file) || !ftruncate($file, 0) || fwrite($file, $contents) !== strlen($contents) || !fflush($file)) {
        gagal('unavailable', 'Coba lagi nanti.', 503);
    }
}

// Kunci satu akun selama pemeriksaan dan pencatatan. Jangan unlink berkas yang sedang
// dikunci karena proses berikutnya bisa mendapat berkas baru dengan kunci berbeda.
function periksa_sandi(string $email, string $sandi, string $hash): void
{
    $file = fopen(berkas_percobaan($email), 'c+');
    if (!$file) {
        gagal('unavailable', 'Pemeriksaan masuk belum tersedia.', 503);
    }
    try {
        if (!flock($file, LOCK_EX)) gagal('unavailable', 'Pemeriksaan masuk belum tersedia.', 503);
        $data = json_decode(stream_get_contents($file), true);
        $now = time();
        if (!isset($data['mulai'], $data['jumlah']) || $now - $data['mulai'] >= MASUK_JENDELA_DETIK) {
            $data = ['mulai' => $now, 'jumlah' => 0];
        }
        if ($data['jumlah'] >= MASUK_MAKS_GAGAL) {
            if (!headers_sent()) header('Retry-After: ' . ($data['mulai'] + MASUK_JENDELA_DETIK - $now));
            gagal('auth/too-many-requests', 'Terlalu banyak percobaan masuk. Tunggu beberapa menit.', 429);
        }
        $benar = !str_contains($sandi, "\0") && password_verify($sandi, $hash);
        $data['jumlah']++;
        storeAttemptCount($file, $benar ? '' : json_encode($data));
        if (!$benar) gagal('auth/invalid-credential', 'Email atau kata sandi salah.');
    } finally {
        fclose($file);
    }
}

function aksi_masuk(array $in): array
{
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    $sandi = (string) param($in, 'password', 'string');
    $baris = q('SELECT uid, email, kata_sandi, versi_sesi FROM pengguna WHERE email = ?', [$email])->fetch();
    if (!$baris || $baris['kata_sandi'] === null || strlen($sandi) > 72) {
        gagal('auth/invalid-credential', 'Email atau kata sandi salah.');
    }
    $GLOBALS['versi_login'] = $baris['versi_sesi'];
    // Setelah reset, batas percobaan untuk sandi lama tidak memblokir sandi baru.
    $kunci = $baris['email'] . ($baris['versi_sesi'] ? ':' . $baris['versi_sesi'] : '');
    periksa_sandi($kunci, $sandi, $baris['kata_sandi']);
    return data_akun($baris['uid']);
}

// Pembuatan akun Google perlu pilihan daftar yang eksplisit. Kunci akun adalah "sub", bukan email.
// Email yang sudah punya sandi tidak ditautkan ke Google: email di jalur sandi tidak diverifikasi, jadi menautkannya membuka pembajakan akun.
// shortcut: dua permintaan pertama yang bersamaan untuk sub yang sama memicu galat unik sekali (400) dan pengguna menekan lagi; tangkap galat itu dan ulangi SELECT bila sering terjadi.
function aksi_masuk_google(array $in, ?callable $ambilKunci = null): array
{
    if (google_client_id() === '') {
        gagal('auth/google-unavailable', 'Masuk dengan Google belum diaktifkan.', 503);
    }
    $klaim = verifikasi_token_google((string) param($in, 'credential', 'string'), google_client_id(), $ambilKunci);
    $baris = q('SELECT uid, google_sub FROM pengguna WHERE google_sub = ?', [$klaim['sub']])->fetch();
    // Kolasi tabel MySQL bisa menyamakan dua teks yang berbeda. Identitas Google harus persis.
    if ($baris && $baris['google_sub'] !== $klaim['sub']) {
        gagal('auth/account-exists-with-different-credential', 'Identitas Google tidak sesuai.');
    }
    $daftar = param($in, 'mode', 'string') === 'register';
    if ($baris && $daftar) gagal('auth/google-existing', 'Akun Google ini sudah terdaftar.');
    if (!$baris) {
        if (q('SELECT 1 FROM pengguna WHERE email = ?', [$klaim['email']])->fetch()) {
            gagal('auth/account-exists-with-different-credential', 'Email ini sudah terdaftar dengan cara masuk lain.');
        }
        if (!$daftar) gagal('auth/google-new', 'Kamu belum memiliki akun FokusBareng.');
        peramban_daftar();
        $baris = ['uid' => id_acak(28)];
        q('INSERT INTO pengguna (uid, nama, email, google_sub, dibuat_pada) VALUES (?, ?, ?, ?, ?)',
            [$baris['uid'], $klaim['name'], $klaim['email'], $klaim['sub'], ke_waktu(sekarang_ms())]);
    }
    return data_akun($baris['uid']);
}

function aksi_keluar(array $in): void
{
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE && !session_destroy()) {
        gagal('unavailable', 'Belum bisa keluar. Coba lagi.', 503);
    }
    $params = session_get_cookie_params();
    unset($params['lifetime']);
    setcookie(session_name(), '', ['expires' => 1] + $params);
}

// Pengguna yang sedang masuk, atau null
function aksi_sesi(array $in): ?array
{
    return empty($GLOBALS['uid']) ? null : data_akun($GLOBALS['uid']);
}

function aksi_nama_pengguna(array $in): string
{
    $saya = uid_wajib();
    $target = (string) param($in, 'p_uid', 'string');
    // Nama sendiri atau lawan yang berbagi room, termasuk untuk layar Hasil.
    $baris = q('SELECT u.nama FROM pengguna u WHERE u.uid = ? AND (u.uid = ? OR EXISTS (
        SELECT 1 FROM peserta_room saya JOIN peserta_room lawan ON lawan.id_room = saya.id_room
        WHERE saya.uid = ? AND lawan.uid = u.uid
    ))', [$target, $saya, $saya])->fetch();
    if (!$baris) {
        gagal('not-found', 'Profil tidak ditemukan.', 404);
    }
    return $baris['nama'];
}
