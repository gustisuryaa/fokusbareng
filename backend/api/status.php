<?php
// GET tanpa sesi. Web tetap hidup ketika MySQL sedang dihentikan.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$ready = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/api/ready';
if (!$ready) {
    require_once __DIR__ . '/../lib/demo.php';
    bersihkan_demo();
}
if ($ready) {
    try {
        require_once __DIR__ . '/../lib/db.php';
        if (getenv('VERIFY_EMAIL')) db()->query('SELECT uid, email, reset_diminta, reset_hash, reset_coba, reset_berikut FROM aktivasi_email LIMIT 0');
        // Periksa akses dan skema, termasuk migrasi Google, tanpa membaca data akun.
        db()->query('SELECT pengguna.google_sub, pengguna.versi_sesi, pengguna.reset_hash, pengguna.reset_diminta,
            pengguna.reset_coba, pengguna.reset_berikut, sesi_mandiri_berjalan.rencana, room.id_room, peserta_room.uid, notes_peserta.isi,
            check_in.urutan, respons_check_in.uid, kehadiran.online, sesi_mandiri.id_sesi,
            sesi_mandiri_berjalan.id_sesi, sesi_mandiri_berjalan.tanpa_jadwal, tier.id_tier
            FROM pengguna, room, peserta_room, notes_peserta, check_in, respons_check_in,
                 kehadiran, sesi_mandiri, sesi_mandiri_berjalan, tier LIMIT 0');
    } catch (Throwable $e) {
        http_response_code(503);
        echo '{"status":"unavailable"}';
        exit;
    }
}
echo $ready ? '{"status":"ready"}' : '{"status":"ok"}';
