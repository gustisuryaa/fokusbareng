<?php
// Satu pintu API: POST /api/index.php?aksi=<nama> dengan body JSON.
// Balasan: {"data": ...} bila berhasil, {"error": {"code", "message"}} bila gagal.
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/reset.php';
require_once __DIR__ . '/../lib/wasit.php';
require_once __DIR__ . '/../lib/room.php';
require_once __DIR__ . '/../lib/solo.php';

// Galat PHP hanya masuk log; di MAMP (php.ini dev) warning tercetak dan merusak JSON serta membuka path berkas
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

// Nama aksi sama dengan nama fungsi SQL versi Supabase, supaya services di klien mudah dibandingkan
const DAFTAR_AKSI = [
    'demo',
    'minta_reset', 'reset_sandi',
    'daftar', 'masuk', 'masuk_google', 'keluar', 'sesi', 'nama_pengguna', 'waktu_server',
    'buat_room', 'buka_room', 'ambil_room', 'atur_durasi', 'simpan_notes', 'minta_mulai', 'batal_mulai',
    'konfirmasi_siap', 'mulai_battle', 'detak_kehadiran', 'jawab_check_in', 'keluar_battle', 'klaim_hasil',
    'riwayat_saya', 'profil_saya', 'peringkat', 'poin_room', 'mulai_sesi_mandiri', 'update_mandiri', 'simpan_sesi_mandiri', 'daftar_sesi_mandiri',
];
// Hanya aksi ini yang mengubah session login
const AKSI_AKUN = ['daftar', 'masuk', 'masuk_google', 'keluar'];
// Selain daftar ini, akses wajib memakai sesi yang sudah masuk.
const AKSI_PUBLIK = ['demo', 'daftar', 'masuk', 'masuk_google', 'keluar', 'sesi', 'waktu_server', 'minta_reset', 'reset_sandi'];
const MAKS_JSON = 16384;
// sesi tetap perlu database bila ada UID untuk dibaca.
const AKSI_TANPA_TRANSAKSI = ['sesi', 'waktu_server', 'keluar'];

function kirim(int $status, array $isi): void
{
    http_response_code($status);
    echo json_encode($isi, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

$aksi = $_GET['aksi'] ?? '';

// Secure bila diakses lewat HTTPS, termasuk di belakang Cloudflare Tunnel (X-Forwarded-Proto)
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
// Bawaan PHP menghapus sesi yang diam 24 menit; Belajar Mandiri (sesi Fokus panjang 50 menit) tidak memanggil API selama itu.
// Strict mode: ID sesi yang tidak dikenal server tidak dipakai (cegah session fixation).
ini_set('session.gc_maxlifetime', '28800');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/', 'secure' => $https]);
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        gagal('invalid-argument', 'Gunakan metode POST.', 405);
    }
    if (!in_array($aksi, DAFTAR_AKSI, true)) {
        gagal('not-found', 'Aksi tidak dikenal.', 404);
    }
    // API satu asal. Klien tanpa header browser tetap wajib mengirim objek JSON.
    $asal = ($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    if ((isset($_SERVER['HTTP_ORIGIN']) && strcasecmp($_SERVER['HTTP_ORIGIN'], $asal) !== 0)
        || (isset($_SERVER['HTTP_SEC_FETCH_SITE']) && $_SERVER['HTTP_SEC_FETCH_SITE'] !== 'same-origin')) {
        gagal('permission-denied', 'Asal permintaan tidak diizinkan.', 403);
    }
    $tipe = trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]);
    if (strcasecmp($tipe, 'application/json') !== 0) {
        gagal('invalid-argument', 'Gunakan Content-Type application/json.', 415);
    }
    $body = file_get_contents('php://input', false, null, 0, MAKS_JSON + 1);
    if (strlen($body) > MAKS_JSON || (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > MAKS_JSON) {
        gagal('invalid-argument', 'Permintaan terlalu besar.', 413);
    }
    $objek = json_decode($body, false, 8);
    if (!is_object($objek)) gagal('invalid-argument', 'Data tidak valid.');
    $input = (array) $objek;

    // Demo tidak membuka sesi akun atau koneksi MySQL.
    if ($aksi === 'demo') {
        require_once __DIR__ . '/../lib/demo.php';
        kirim(200, ['data' => aksi_demo($input)]);
        exit;
    }

    // Batasi sebelum membuka sesi PHP atau transaksi. Satu Wi-Fi bisa dipakai seluruh stan.
    if (in_array($aksi, ['masuk', 'masuk_google', 'daftar'], true)) {
        $peramban = id_peramban();
        batas_expo('akses', $peramban, 12, 60);
        if ($aksi === 'daftar' || ($aksi === 'masuk' && batas_expo('login', $peramban, 12, 60) > 3)) {
            periksa_turnstile($aksi, $input);
        }
    }
    if (in_array($aksi, ['minta_reset', 'reset_sandi'], true)) {
        batas_expo($aksi, id_peramban(), 5, 60);
        if ($aksi === 'minta_reset') periksa_turnstile($aksi, $input);
        limitResetRequests($aksi);
    }
    $login = in_array($aksi, AKSI_AKUN, true) && $aksi !== 'keluar';
    $GLOBALS['uid'] = null;
    if ($login || ($aksi !== 'waktu_server' && isset($_COOKIE[session_name()]))) {
        if (!session_start()) gagal('unavailable', 'Sesi tidak tersedia.', 503);
        $GLOBALS['uid'] = $_SESSION['uid'] ?? null;
        if (!in_array($aksi, AKSI_AKUN, true)) {
            session_write_close();
            // Polling dengan cookie yang sudah dicabut tidak boleh mengganti cookie login baru.
            header_remove('Set-Cookie');
        }
    }
    if ($GLOBALS['uid'] && ($aksi === 'sesi' || !in_array($aksi, AKSI_PUBLIK, true))) {
        $versi = q('SELECT versi_sesi FROM pengguna WHERE uid = ?', [$GLOBALS['uid']])->fetchColumn();
        if ($versi === false || (int) $versi !== ($_SESSION['versi'] ?? 0)) $GLOBALS['uid'] = null;
    }
    if (!in_array($aksi, AKSI_PUBLIK, true)) uid_wajib();
    // Penanda tab hanya bisa menolak permintaan. Identitas tetap berasal dari sesi PHP.
    $uidTab = $_SERVER['HTTP_X_FOKUSBARENG_UID'] ?? null;
    if ($uidTab !== null && $uidTab !== $GLOBALS['uid'] && !$login && $aksi !== 'waktu_server') {
        gagal('auth/not-signed-in', 'Akun berubah. Muat ulang halaman.', 401);
    }

    if ($aksi === 'sesi') id_peramban(true);
    if ($aksi === 'buat_room') batas_expo('room', uid_wajib(), 5, 60);
    if ($aksi === 'mulai_sesi_mandiri') {
        $lanjut = param($input, 'p_lanjut', 'string') !== null;
        batas_expo($lanjut ? 'lanjut' : 'mandiri', uid_wajib(), 10, 60);
    }
    $pakaiTransaksi = !in_array($aksi, AKSI_TANPA_TRANSAKSI, true);
    if ($pakaiTransaksi) {
        $pdo = db();
        mulai_transaksi($aksi);
    }
    $data = ('aksi_' . $aksi)($input);
    if ($pakaiTransaksi) $pdo->commit();
    if ($login && isset($data['uid'])) simpan_sesi_login($data['uid'], $GLOBALS['versi_login'] ?? 0);
    if ($aksi === 'sesi') header('X-Verify-Email: ' . (getenv('VERIFY_EMAIL') ? '1' : '0'));
    kirim(200, ['data' => $data]);
} catch (GalatApi $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    kirim($e->status, ['error' => ['code' => $e->kode, 'message' => $e->getMessage()]]);
} catch (PDOException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    $sqlState = (string) $e->getCode();
    if ($sqlState === '45000') {
        // Trigger trg_peserta_maks_dua
        kirim(400, ['error' => ['code' => 'permission-denied', 'message' => 'Room sudah berisi dua peserta.']]);
        exit;
    }
    if ($sqlState === '23000') {
        kirim(400, ['error' => ['code' => 'invalid-argument', 'message' => 'Data tidak valid.']]);
        exit;
    }
    error_log("API $aksi SQLSTATE[$sqlState] " . basename($e->getFile()) . ":" . $e->getLine());
    // Termasuk saat server database dimatikan
    kirim(503, ['error' => ['code' => 'database-unavailable', 'message' => 'Database tidak bisa dihubungi. Coba lagi.']]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log("API $aksi " . get_class($e) . " " . basename($e->getFile()) . ":" . $e->getLine());
    kirim(500, ['error' => ['code' => 'internal', 'message' => 'Terjadi galat di server.']]);
}
