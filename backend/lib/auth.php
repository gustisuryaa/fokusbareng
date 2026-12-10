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

// Batas percobaan masuk: 5 kali salah per akun dalam 5 menit, lalu ditolak sampai jendela habis.
// shortcut: dicatat di berkas sementara container web, hilang saat container dimulai ulang;
// pindah ke tabel database bila web dijalankan lebih dari satu container.
const MASUK_MAKS_GAGAL = 5;
const MASUK_JENDELA_DETIK = 300;

function berkas_percobaan(string $email): string
{
    return sys_get_temp_dir() . '/fokusbareng-masuk-' . sha1($email);
}

function jumlah_gagal_masuk(string $email): int
{
    $isi = @file_get_contents(berkas_percobaan($email));
    $data = $isi === false ? null : json_decode($isi, true);
    return is_array($data) && time() - $data['mulai'] <= MASUK_JENDELA_DETIK ? (int) $data['jumlah'] : 0;
}

function catat_gagal_masuk(string $email): void
{
    $berkas = berkas_percobaan($email);
    $isi = @file_get_contents($berkas);
    $data = $isi === false ? null : json_decode($isi, true);
    if (!is_array($data) || time() - $data['mulai'] > MASUK_JENDELA_DETIK) {
        $data = ['mulai' => time(), 'jumlah' => 0];
    }
    $data['jumlah']++;
    file_put_contents($berkas, json_encode($data), LOCK_EX);
}

function aksi_masuk(array $in): array
{
    $email = strtolower(trim((string) param($in, 'email', 'string')));
    $sandi = (string) param($in, 'password', 'string');
    if (jumlah_gagal_masuk($email) >= MASUK_MAKS_GAGAL) {
        gagal('auth/too-many-requests', 'Terlalu banyak percobaan masuk. Tunggu beberapa menit.', 429);
    }
    $baris = q('SELECT uid, kata_sandi FROM pengguna WHERE email = ?', [$email])->fetch();
    if (!$baris || !password_verify($sandi, $baris['kata_sandi'])) {
        // Hanya akun yang ada yang dicatat, supaya email acak tidak memenuhi disk
        if ($baris) {
            catat_gagal_masuk($email);
        }
        gagal('auth/invalid-credential', 'Email atau kata sandi salah.');
    }
    @unlink(berkas_percobaan($email));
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
