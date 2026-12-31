<?php
// Uji masuk dengan Google ke database langsung (tanpa HTTP dan tanpa internet). Token ditandatangani kunci uji,
// kunci publiknya diberikan lewat closure, jadi tidak ada panggilan ke Google. Jalankan dari folder proyek:
//   FB_TEST_DB=1 php backend/tests/uji_google.php
// Menulis dan menghapus data di database uji (hanya akun @uji-google.test): tolak bila dibuka lewat peramban
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

const CLIENT_UJI = 'uji-client.apps.googleusercontent.com';
const DOMAIN_UJI = '@uji-google.test';
// Harus ada sebelum config.php dibaca (lewat db.php)
putenv('GOOGLE_CLIENT_ID=' . CLIENT_UJI);
// Sesi nyata tanpa cookie, supaya session_regenerate_id di simpan_sesi_login jalan seperti di server.
// Keluaran memakai fwrite: echo membuat header dianggap sudah terkirim, lalu ID sesi tidak bisa diganti.
session_save_path(sys_get_temp_dir());
ini_set('session.use_cookies', '0');
session_cache_limiter('');
session_start();

require_once __DIR__ . '/database_uji.php';
require_once __DIR__ . '/../lib/auth.php';

$lolos = 0;
function ok(string $label): void { global $lolos; $lolos++; fwrite(STDOUT, "ok $label\n"); }
function cek($syarat, string $pesan = 'gagal'): void { if (!$syarat) throw new Exception($pesan); }
function sama($a, $b, string $pesan = ''): void
{
    if (json_encode($a) !== json_encode($b)) throw new Exception("$pesan\n  dapat: " . json_encode($a) . "\n  harus: " . json_encode($b));
}
function harus_gagal(string $kode, callable $fn): void
{
    try { $fn(); } catch (GalatApi $e) { cek($e->kode === $kode, "kode {$e->kode}, harus $kode: " . $e->getMessage()); return; }
    throw new Exception("harus gagal dengan $kode");
}

// Satu transaksi per aksi, seperti api/index.php
function transaksi(callable $fn)
{
    db()->beginTransaction();
    try {
        $hasil = $fn();
        db()->commit();
        simpan_sesi_login($hasil['uid']);
        return $hasil;
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        throw $e;
    }
}
function aksi(string $nama, array $in): ?array { return transaksi(fn () => ('aksi_' . $nama)($in)); }
function masuk_google(string $token, ?callable $kunci = null, string $mode = 'register'): array
{
    global $kunciUji;
    return transaksi(fn () => aksi_masuk_google(['credential' => $token, 'mode' => $mode], $kunci ?? $kunciUji));
}

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function token(array $klaim, $kunciPrivat, array $kepala = []): string
{
    $kepala += ['alg' => 'RS256', 'kid' => 'kid-uji', 'typ' => 'JWT'];
    $badan = b64u(json_encode($kepala)) . '.' . b64u(json_encode($klaim));
    openssl_sign($badan, $tanda, $kunciPrivat, OPENSSL_ALGO_SHA256);
    return $badan . '.' . b64u($tanda);
}
// $ubah menimpa isi dasar; nilai null menghapus klaim
function klaim(string $email, array $ubah = []): array
{
    $dasar = ['iss' => 'https://accounts.google.com', 'aud' => CLIENT_UJI, 'sub' => 'sub-' . $email, 'email' => $email,
        'email_verified' => true, 'name' => 'Pengguna Uji', 'iat' => time(), 'exp' => time() + 3600];
    return array_filter($ubah + $dasar, fn ($v) => $v !== null);
}
function hitung(): int
{
    return (int) q('SELECT COUNT(*) FROM pengguna WHERE email LIKE ? OR google_sub LIKE ?', ['%' . DOMAIN_UJI, 'sub-%'])->fetchColumn();
}
function bersihkan(): void
{
    q('DELETE FROM pengguna WHERE email LIKE ? OR google_sub LIKE ?', ['%' . DOMAIN_UJI, 'sub-%']);
    @unlink(berkas_percobaan('sandi' . DOMAIN_UJI));
}

if (!q("SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'pengguna' AND column_name = 'google_sub'")->fetch()) {
    fwrite(STDERR, "Kolom google_sub belum ada. Jalankan database/migrasi-google-login.sql atau impor ulang database/fokusbareng.sql.\n");
    exit(1);
}

$kunciPrivat = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
$kunciLain = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
cek($kunciPrivat && $kunciLain, 'openssl_pkey_new gagal: ' . openssl_error_string());
$pem = openssl_pkey_get_details($kunciPrivat)['key'];
$kunciUji = fn (bool $segarkan = false) => ['kid-uji' => $pem];

try {
    bersihkan();
    $sesiAwal = session_id();

    // Akun baru
    $email = 'baru' . DOMAIN_UJI;
    harus_gagal('auth/google-new', fn () => masuk_google(token(klaim($email), $kunciPrivat), null, 'login'));
    $akun = masuk_google(token(klaim($email, ['name' => 'Budi Uji']), $kunciPrivat));
    sama(array_keys($akun), ['uid', 'name', 'email'], 'bentuk balasan');
    sama([$akun['name'], $akun['email'], strlen($akun['uid'])], ['Budi Uji', $email, 28]);
    sama(q('SELECT kata_sandi, google_sub FROM pengguna WHERE uid = ?', [$akun['uid']])->fetch(), ['kata_sandi' => null, 'google_sub' => 'sub-' . $email]);
    cek(($_SESSION['uid'] ?? null) === $akun['uid'], 'sesi login tidak tersimpan');
    cek(session_id() !== $sesiAwal, 'ID sesi tidak diganti');
    ok('token sah membuat akun tanpa sandi dan menyimpan sesi');

    harus_gagal('auth/google-existing', fn () => masuk_google(token(klaim($email), $kunciPrivat)));
    $lagi = masuk_google(token(klaim($email), $kunciPrivat), null, 'login');
    sama($lagi['uid'], $akun['uid'], 'uid berbeda');
    sama(hitung(), 1, 'akun ganda');
    $subLain = klaim($email, ['sub' => strtoupper('sub-' . $email)]);
    harus_gagal('auth/account-exists-with-different-credential', fn () => masuk_google(token($subLain, $kunciPrivat)));
    $ganti = masuk_google(token(klaim('ganti' . DOMAIN_UJI, ['sub' => 'sub-' . $email]), $kunciPrivat), null, 'login');
    sama([$ganti['uid'], $ganti['email']], [$akun['uid'], $email], 'sub yang dikenal harus tetap ke akun lama');
    ok('masuk berikutnya memakai sub, walau email di Google berubah');

    // Kebijakan B: email yang sudah ada tidak ditautkan
    $uidSandi = id_acak(28);
    q('INSERT INTO pengguna (uid, nama, email, kata_sandi, dibuat_pada) VALUES (?, ?, ?, ?, ?)',
        [$uidSandi, 'Pemilik Sandi', 'sandi' . DOMAIN_UJI, password_hash('rahasia', PASSWORD_DEFAULT), ke_waktu(sekarang_ms())]);
    harus_gagal('auth/account-exists-with-different-credential', fn () => masuk_google(token(klaim('Sandi' . DOMAIN_UJI), $kunciPrivat)));
    sama(q('SELECT google_sub FROM pengguna WHERE uid = ?', [$uidSandi])->fetchColumn(), null, 'akun sandi tidak boleh tertaut');
    harus_gagal('auth/account-exists-with-different-credential', fn () => masuk_google(token(klaim($email, ['sub' => 'sub-lain']), $kunciPrivat)));
    ok('email yang sudah dipakai (sandi atau Google lain) tidak ditautkan');

    // Akun Google tidak punya sandi; jalur sandi lama tetap jalan
    harus_gagal('auth/invalid-credential', fn () => aksi('masuk', ['email' => $email, 'password' => 'apa saja']));
    harus_gagal('auth/email-already-in-use', fn () => aksi('daftar', ['name' => 'X', 'email' => $email, 'password' => 'rahasia-panjang1']));
    sama(aksi('masuk', ['email' => 'sandi' . DOMAIN_UJI, 'password' => 'rahasia'])['uid'], $uidSandi);
    harus_gagal('auth/invalid-credential', fn () => aksi('masuk', ['email' => 'sandi' . DOMAIN_UJI, 'password' => 'salah-salah']));
    harus_gagal('auth/email-already-in-use', fn () => aksi('daftar', ['name' => 'X', 'email' => 'sandi' . DOMAIN_UJI, 'password' => 'rahasia-panjang1']));
    ok('akun Google ditolak di jalur sandi, jalur email dan sandi tetap bekerja');

    // Token palsu atau rusak
    $headerHs = b64u(json_encode(['alg' => 'HS256', 'kid' => 'kid-uji']));
    $badanHs = $headerHs . '.' . b64u(json_encode(klaim('hs' . DOMAIN_UJI)));
    $tolak = [
        'tanda tangan kunci lain' => token(klaim('a' . DOMAIN_UJI), $kunciLain),
        'alg none' => b64u(json_encode(['alg' => 'none', 'kid' => 'kid-uji'])) . '.' . b64u(json_encode(klaim('b' . DOMAIN_UJI))) . '.',
        'HS256 dengan kunci publik sebagai rahasia' => $badanHs . '.' . b64u(hash_hmac('sha256', $badanHs, $pem, true)),
        'aud salah' => token(klaim('c' . DOMAIN_UJI, ['aud' => 'client-lain']), $kunciPrivat),
        'iss salah' => token(klaim('d' . DOMAIN_UJI, ['iss' => 'https://akun-palsu.example']), $kunciPrivat),
        'exp lewat' => token(klaim('e' . DOMAIN_UJI, ['exp' => time() - 10]), $kunciPrivat),
        'exp bukan angka' => token(klaim('f' . DOMAIN_UJI, ['exp' => 'besok']), $kunciPrivat),
        'nbf di masa depan' => token(klaim('g' . DOMAIN_UJI, ['nbf' => time() + 600]), $kunciPrivat),
        'email belum diverifikasi' => token(klaim('h' . DOMAIN_UJI, ['email_verified' => false]), $kunciPrivat),
        'email_verified tidak ada' => token(klaim('i' . DOMAIN_UJI, ['email_verified' => null]), $kunciPrivat),
        'sub kosong' => token(klaim('j' . DOMAIN_UJI, ['sub' => '']), $kunciPrivat),
        'sub tidak ada' => token(klaim('k' . DOMAIN_UJI, ['sub' => null]), $kunciPrivat),
        'kid tidak dikenal' => token(klaim('l' . DOMAIN_UJI), $kunciPrivat, ['kid' => 'kid-asing']),
        'kid bukan teks' => token(klaim('m' . DOMAIN_UJI), $kunciPrivat, ['kid' => null]),
        'lebih dari 4096 byte' => token(klaim('n' . DOMAIN_UJI, ['name' => str_repeat('x', 5000)]), $kunciPrivat),
        'bukan JWT' => 'abc.def',
        'kosong' => '',
    ];
    $sebelum = hitung();
    foreach ($tolak as $label => $t) {
        harus_gagal('auth/invalid-google-token', fn () => masuk_google($t));
    }
    sama(hitung(), $sebelum, 'token yang ditolak tetap membuat akun');
    harus_gagal('auth/invalid-google-token', fn () => verifikasi_token_google(token(klaim('o' . DOMAIN_UJI), $kunciPrivat), '', $kunciUji));
    ok(count($tolak) + 1 . ' token palsu atau rusak ditolak dan tidak membuat akun');

    // Isi klaim yang sah tapi tidak biasa
    $panjangEmail = str_repeat('x', 60) . '@' . str_repeat('d', 40) . '.test';
    harus_gagal('auth/invalid-email', fn () => masuk_google(token(klaim($panjangEmail), $kunciPrivat)));
    harus_gagal('auth/invalid-email', fn () => masuk_google(token(klaim('bukan-email'), $kunciPrivat)));
    $teks = masuk_google(token(klaim('strtrue' . DOMAIN_UJI, ['email_verified' => 'true']), $kunciPrivat));
    sama($teks['email'], 'strtrue' . DOMAIN_UJI, 'email_verified "true" harus diterima');
    $panjang = masuk_google(token(klaim('panjang' . DOMAIN_UJI, ['name' => str_repeat('Ä', 80)]), $kunciPrivat));
    sama(mb_strlen($panjang['name']), 60, 'nama harus dipotong 60 karakter');
    sama(masuk_google(token(klaim('tanpa.nama' . DOMAIN_UJI, ['name' => null]), $kunciPrivat))['name'], 'tanpa.nama');
    sama(masuk_google(token(klaim('spasi' . DOMAIN_UJI, ['name' => '   ']), $kunciPrivat))['name'], 'spasi');
    ok('email terlalu panjang ditolak, nama dipotong 60 karakter, nama kosong diganti bagian depan email');

    // Kunci Google berputar: kid baru memicu satu kali ambil ulang
    $panggilan = [];
    $putar = function (bool $segarkan = false) use (&$panggilan, $pem) {
        $panggilan[] = $segarkan;
        return $segarkan ? ['kid-baru' => $pem] : ['kid-lama' => 'bukan-kunci'];
    };
    masuk_google(token(klaim('putar' . DOMAIN_UJI), $kunciPrivat, ['kid' => 'kid-baru']), $putar);
    sama($panggilan, [false, true], 'kid baru harus memicu satu kali ambil ulang');
    $panggilan = [];
    harus_gagal('auth/invalid-google-token', fn () => masuk_google(token(klaim('asing' . DOMAIN_UJI), $kunciPrivat, ['kid' => 'kid-asing']), $putar));
    sama($panggilan, [false, true], 'kid asing: satu kali ambil ulang lalu ditolak');
    $panggilan = [];
    masuk_google(token(klaim('lama' . DOMAIN_UJI), $kunciPrivat, ['kid' => 'kid-lama']), fn (bool $s = false) => ['kid-lama' => $pem]);
    sama($panggilan, [], 'kid yang dikenal tidak boleh memicu ambil ulang');
    ok('kunci baru diambil ulang satu kali, kid asing ditolak');

    // Cache kunci: yang masih segar dipakai tanpa internet, juga saat diminta ambil ulang (jeda 60 detik)
    $berkasKunci = sys_get_temp_dir() . '/fokusbareng-google-kunci.json';
    $cadangan = @file_get_contents($berkasKunci);
    $isiCache = ['kid-cache' => '-----BEGIN CERTIFICATE-----x'];
    file_put_contents($berkasKunci, json_encode(['waktu' => time(), 'kunci' => $isiCache]));
    try {
        sama(kunci_google(false), $isiCache);
        sama(kunci_google(true), $isiCache);
    } finally {
        $cadangan === false ? @unlink($berkasKunci) : file_put_contents($berkasKunci, $cadangan);
    }
    ok('cache kunci yang masih segar dipakai tanpa ambil ulang');

    // Tanpa GOOGLE_CLIENT_ID, aksi menolak dan tidak menyentuh database (proses terpisah: konstanta hanya bisa diisi sekali)
    $kodeKosong = trim((string) shell_exec('GOOGLE_CLIENT_ID= ' . escapeshellarg(PHP_BINARY) . ' -r ' . escapeshellarg(
        'require "' . __DIR__ . '/../lib/db.php"; require "' . __DIR__ . '/../lib/auth.php";'
        . ' try { aksi_masuk_google(["credential" => "x"]); } catch (GalatApi $e) { echo $e->kode; }'
    )));
    sama($kodeKosong, 'auth/google-unavailable', 'tanpa Client ID aksi harus menolak');
    ok('tanpa GOOGLE_CLIENT_ID login Google menolak');

    // Aksi tidak masuk AKSI_AKUN: login tampak berhasil tapi sesi tidak disimpan
    $index = file_get_contents(__DIR__ . '/../api/index.php');
    foreach (['DAFTAR_AKSI', 'AKSI_AKUN'] as $daftar) {
        cek(preg_match("/const $daftar = \\[[^\\]]*'masuk_google'/", $index) === 1, "masuk_google belum ada di $daftar (api/index.php)");
    }
    ok('masuk_google terdaftar di DAFTAR_AKSI dan AKSI_AKUN');
} finally {
    bersihkan();
    if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
}
fwrite(STDOUT, "\n$lolos lolos\n");
