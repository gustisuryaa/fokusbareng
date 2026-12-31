<?php
// Koneksi PDO dan fungsi bantu yang dipakai semua aksi API.
require_once __DIR__ . '/../config.php';

// Galat yang boleh dilihat pengguna. Kode sama dengan ERROR_CODES di src/services/errors.js.
class GalatApi extends Exception
{
    public function __construct(public string $kode, string $pesan, public int $status = 400)
    {
        parent::__construct($pesan);
    }
}

function gagal(string $kode, string $pesan, int $status = 400): void
{
    throw new GalatApi($kode, $pesan, $status);
}

function db(bool $reconnect = false): PDO
{
    static $pdo = null;
    if ($reconnect) $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_TIMEOUT => 2,
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
    }
    return $pdo;
}

function mulai_transaksi(string $aksi): void
{
    // Riwayat membaca daftar sebelum mengunci tiap room. Baca jawaban terbaru setelah
    // menunggu kunci, tanpa mengubah isolasi untuk transaksi lain.
    // Saat tambah peserta, hindari gap lock antar-room dari trigger penghitung peserta.
    // Pembersihan aktivasi kedaluwarsa tidak boleh mengunci rentang pendaftaran baru.
    if (in_array($aksi, ['daftar', 'riwayat_saya', 'profil_saya', 'buat_room', 'buka_room'], true)) {
        db()->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    }
    db()->beginTransaction();
}

// Menjalankan query dengan prepared statement
function q(string $sql, array $param = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $stmt->execute($param);
    return $stmt;
}

// Satu jam untuk semua: waktu server PHP dalam milidetik (sama dengan waktu_server di klien)
function sekarang_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

// Milidetik ke teks DATETIME(3) UTC, dan sebaliknya
function ke_waktu(int $ms): string
{
    return gmdate('Y-m-d H:i:s', intdiv($ms, 1000)) . sprintf('.%03d', $ms % 1000);
}

function ke_ms(?string $waktu): ?int
{
    if ($waktu === null) {
        return null;
    }
    $bagian = explode('.', $waktu);
    $milidetik = isset($bagian[1]) ? (int) str_pad(substr($bagian[1], 0, 3), 3, '0') : 0;
    return strtotime($bagian[0] . ' UTC') * 1000 + $milidetik;
}

function id_acak(int $panjang = 20): string
{
    return substr(bin2hex(random_bytes(16)), 0, $panjang);
}

// Angka aturan main. HARUS sama dengan src/config/gameRules.js (dijaga tests/phpRules.test.js).
function aturan(string $kunci): array
{
    static $semua = null;
    $semua ??= json_decode(file_get_contents(__DIR__ . '/../aturan.json'), true);
    return $semua[$kunci];
}

// Membaca parameter dari body JSON dengan tipe yang benar; null bila tidak ada
function param(array $input, string $nama, string $tipe)
{
    $nilai = $input[$nama] ?? null;
    if ($nilai === null) {
        return null;
    }
    $cocok = match ($tipe) {
        'int' => is_int($nilai),
        'bool' => is_bool($nilai),
        'string' => is_string($nilai),
    };
    if (!$cocok) {
        gagal('invalid-argument', 'Data tidak valid.');
    }
    return $nilai;
}
