<?php
// Akun: daftar, masuk, keluar memakai session PHP dan password_hash.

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

function simpan_sesi_login(string $uid): void
{
    session_regenerate_id(true);
    $_SESSION['uid'] = $uid;
}

function aksi_daftar(array $in): array
{
    $nama = trim((string) param($in, 'name', 'string'));
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    $sandi = (string) param($in, 'password', 'string');

    if (mb_strlen($nama) < 1 || mb_strlen($nama) > 60) {
        gagal('invalid-argument', 'Nama harus 1 sampai 60 karakter.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
        gagal('auth/invalid-email', 'Email tidak valid.');
    }
    if (strlen($sandi) < 6) {
        gagal('invalid-argument', 'Kata sandi terlalu pendek.');
    }
    if (q('SELECT 1 FROM pengguna WHERE email = ?', [$email])->fetch()) {
        gagal('auth/email-already-in-use', 'Email ini sudah terdaftar.');
    }

    $uid = id_acak(28);
    q('INSERT INTO pengguna (uid, nama, email, kata_sandi, dibuat_pada) VALUES (?, ?, ?, ?, ?)',
        [$uid, $nama, $email, password_hash($sandi, PASSWORD_DEFAULT), ke_waktu(sekarang_ms())]);
    simpan_sesi_login($uid);
    return data_akun($uid);
}

function aksi_masuk(array $in): array
{
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    $sandi = (string) param($in, 'password', 'string');
    $baris = q('SELECT uid, kata_sandi FROM pengguna WHERE email = ?', [$email])->fetch();
    if (!$baris || !password_verify($sandi, $baris['kata_sandi'])) {
        gagal('auth/invalid-credential', 'Email atau kata sandi salah.');
    }
    simpan_sesi_login($baris['uid']);
    return data_akun($baris['uid']);
}

function aksi_keluar(array $in): void
{
    $_SESSION = [];
    session_destroy();
}

// Pengguna yang sedang masuk, atau null
function aksi_sesi(array $in): ?array
{
    return empty($GLOBALS['uid']) ? null : data_akun($GLOBALS['uid']);
}

function aksi_nama_pengguna(array $in): string
{
    uid_wajib();
    $baris = q('SELECT nama FROM pengguna WHERE uid = ?', [(string) param($in, 'p_uid', 'string')])->fetch();
    if (!$baris) {
        gagal('not-found', 'Profil tidak ditemukan.');
    }
    return $baris['nama'];
}
