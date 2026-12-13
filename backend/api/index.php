<?php
// Satu pintu API: POST /api/index.php?aksi=<nama> dengan body JSON.
// Balasan: {"data": ...} bila berhasil, {"error": {"code", "message"}} bila gagal.
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';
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
    'daftar', 'masuk', 'masuk_google', 'keluar', 'sesi', 'nama_pengguna', 'waktu_server',
    'buat_room', 'buka_room', 'ambil_room', 'atur_durasi', 'simpan_notes', 'minta_mulai', 'batal_mulai',
    'konfirmasi_siap', 'mulai_battle', 'detak_kehadiran', 'jawab_check_in', 'keluar_battle', 'klaim_hasil',
    'riwayat_saya', 'poin_room', 'mulai_sesi_mandiri', 'simpan_sesi_mandiri', 'daftar_sesi_mandiri',
];
// Hanya aksi ini yang mengubah session login
const AKSI_AKUN = ['daftar', 'masuk', 'masuk_google', 'keluar'];
// Aksi tanpa tulis ke database: tetap menjawab saat database mati, supaya klien bisa membedakan
// "belum masuk" dari "database tidak bisa dihubungi"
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
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/', 'secure' => $https]);
session_start();
$GLOBALS['uid'] = $_SESSION['uid'] ?? null;
// Lepas kunci file session supaya detak dan polling dari tab yang sama tidak saling menunggu
if (!in_array($aksi, AKSI_AKUN, true)) {
    session_write_close();
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        gagal('invalid-argument', 'Gunakan metode POST.', 405);
    }
    if (!in_array($aksi, DAFTAR_AKSI, true)) {
        gagal('not-found', 'Aksi tidak dikenal.', 404);
    }
    // Form lintas situs hanya bisa mengirim text/plain, jadi tolak selain JSON
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        gagal('invalid-argument', 'Gunakan Content-Type application/json.', 415);
    }
    $input = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($input)) {
        gagal('invalid-argument', 'Data tidak valid.');
    }

    $pakaiTransaksi = !in_array($aksi, AKSI_TANPA_TRANSAKSI, true);
    if ($pakaiTransaksi) db()->beginTransaction();
    $data = ('aksi_' . $aksi)($input);
    if ($pakaiTransaksi) db()->commit();
    kirim(200, ['data' => $data]);
} catch (GalatApi $e) {
    if (db_terbuka()) db()->rollBack();
    kirim($e->status, ['error' => ['code' => $e->kode, 'message' => $e->getMessage()]]);
} catch (PDOException $e) {
    if (db_terbuka()) db()->rollBack();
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
    error_log($e);
    // Termasuk saat server database dimatikan
    kirim(503, ['error' => ['code' => 'unavailable', 'message' => 'Database tidak bisa dihubungi. Coba lagi.']]);
} catch (Throwable $e) {
    if (db_terbuka()) db()->rollBack();
    error_log($e);
    kirim(500, ['error' => ['code' => 'internal', 'message' => 'Terjadi galat di server.']]);
}

function db_terbuka(): bool
{
    try {
        return db()->inTransaction();
    } catch (Throwable $e) {
        return false;
    }
}
