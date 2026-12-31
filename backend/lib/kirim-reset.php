<?php
// Hanya dijalankan oleh layanan email. Token mentah tidak disimpan di DB atau log.
require_once __DIR__ . '/db.php';

function sendNextReset(callable $kirim, bool $aktivasi = false): bool
{
    $table = $aktivasi ? 'aktivasi_email' : 'pengguna';
    $filter = $aktivasi ? '' : ' AND kata_sandi IS NOT NULL';
    // Klaim 30 detik. Lepaskan kunci DB sebelum menunggu jaringan.
    db()->beginTransaction();
    try {
        $akun = q("SELECT uid, email, reset_diminta, reset_coba FROM $table WHERE reset_hash IS NULL
                   AND reset_diminta > NOW(3) - INTERVAL 15 MINUTE $filter
                   AND reset_coba < 5 AND (reset_berikut IS NULL OR reset_berikut <= NOW(3))
                   ORDER BY reset_diminta LIMIT 1 FOR UPDATE SKIP LOCKED")->fetch();
        if (!$akun) {
            db()->commit();
            return false;
        }
        q('UPDATE ' . $table . ' SET reset_berikut = NOW(3) + INTERVAL 30 SECOND, reset_coba = reset_coba + 1 WHERE uid = ?', [$akun['uid']]);
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        throw $e;
    }

    // Payload dan kunci idempotensi stabil bila proses mati setelah Resend menerima pesan.
    $id = ($aktivasi ? 'aktivasi/' : '') . $akun['uid'] . '/' . $akun['reset_diminta'];
    $key = getenv('RESEND_API_KEY') ?: bin2hex(random_bytes(32));
    $token = hash_hmac('sha256', 'reset/' . $id, $key);
    $url = 'https://fokusbareng.my.id/' . ($aktivasi ? 'daftar#aktivasi=' : 'atur-sandi#token=') . $token;
    $where = ' WHERE uid = ? AND reset_diminta = ? AND reset_coba = ? AND reset_hash IS NULL';
    $claim = [$akun['uid'], $akun['reset_diminta'], $akun['reset_coba'] + 1];
    if ($kirim($akun['email'], $url, hash('sha256', $id))) {
        q('UPDATE ' . $table . ' SET reset_hash = ?, reset_berikut = NULL' . $where,
          [hash('sha256', $token, true), ...$claim]);
    } else {
        $delay = $claim[2] >= 5 ? 0 : 15 * (2 ** (int) $akun['reset_coba']);
        q('UPDATE ' . $table . ' SET reset_berikut = NOW(3) + INTERVAL ? SECOND' . $where, [$delay, ...$claim]);
        error_log('Pengiriman email gagal. Periksa layanan email.');
    }
    return true;
}

function sendWithResend(string $email, string $url, string $id): bool
{
    $aktivasi = str_contains($url, '/daftar#aktivasi=');
    $pesan = [
        'from' => 'FokusBareng <noreply@fokusbareng.my.id>',
        'to' => [$email],
        'subject' => $aktivasi ? 'Aktifkan akun FokusBareng' : 'Atur ulang kata sandi FokusBareng',
        'text' => $aktivasi
            ? "Buka tautan ini untuk memilih nama dan kata sandi akun FokusBareng:\n$url\n\nBerlaku sekali selama 15 menit sejak diminta. Abaikan jika kamu tidak mendaftar."
            : "Buka tautan ini untuk membuat kata sandi baru:\n$url\n\nTautan hanya berlaku sekali selama 15 menit sejak diminta. Jika kamu tidak memintanya, abaikan email ini.",
    ];
    $ctx = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => 8, 'follow_location' => 0,
        'header' => ['Content-Type: application/json', 'User-Agent: FokusBareng/1.0',
                     'Idempotency-Key: ' . $id, 'Authorization: Bearer ' . getenv('RESEND_API_KEY')],
        'content' => json_encode($pesan, JSON_THROW_ON_ERROR),
    ]]);
    $hasil = @file_get_contents('https://api.resend.com/emails', false, $ctx);
    return $hasil !== false && isset(json_decode($hasil, true)['id']);
}

function runEmailWorker(callable $kirim): void
{
    $stopping = false;
    pcntl_async_signals(true);
    pcntl_signal(SIGTERM, static function () use (&$stopping) {
        $stopping = true;
    });
    $pulse = getenv('RESET_PULSE');
    $reconnect = false;
    $previousFailures = 0;
    while (!$stopping) {
        try {
            if ($reconnect) db(true);
            $reconnect = false;
            $sent = sendNextReset($kirim);
            if (getenv('VERIFY_EMAIL') && !$stopping) {
                if ($sent) sleep(1);
                $sent = sendNextReset($kirim, true) || $sent;
            }
            if ($stopping) break;
            if ($pulse) {
                $delayed = dirname($pulse) . '/delayed';
                $late = q('SELECT 1 FROM pengguna WHERE reset_hash IS NULL AND kata_sandi IS NOT NULL
                    AND reset_diminta BETWEEN NOW(3) - INTERVAL 15 MINUTE AND NOW(3) - INTERVAL 2 MINUTE LIMIT 1')->fetchColumn();
                // Pertahankan alarm satu jam, termasuk proses yang mati saat klaim terakhir.
                $failures = (int) q('SELECT COUNT(*) FROM pengguna WHERE reset_diminta > NOW(3) - INTERVAL 1 HOUR
                    AND reset_hash IS NULL AND reset_coba >= 5 AND reset_berikut <= NOW(3)')->fetchColumn();
                if (getenv('VERIFY_EMAIL')) {
                    $late = $late || q('SELECT 1 FROM aktivasi_email WHERE reset_hash IS NULL
                        AND reset_diminta BETWEEN NOW(3) - INTERVAL 15 MINUTE AND NOW(3) - INTERVAL 2 MINUTE LIMIT 1')->fetchColumn();
                    $failures += (int) q('SELECT COUNT(*) FROM aktivasi_email WHERE reset_hash IS NULL
                        AND reset_diminta > NOW(3) - INTERVAL 1 HOUR AND reset_coba >= 5 AND reset_berikut <= NOW(3)')->fetchColumn();
                }
                if ($failures !== $previousFailures) {
                    error_log("Email kehabisan percobaan dalam satu jam terakhir: $failures");
                    $previousFailures = $failures;
                }
                $late = $late || $failures;
                if ($late) touch($delayed);
                elseif (is_file($delayed)) unlink($delayed);
                touch($pulse);
            }
            if (!$stopping) sleep($sent ? 1 : 2);
        } catch (Throwable $e) {
            if ($stopping) break;
            error_log('Pengirim reset terhenti sementara. Memeriksa ulang koneksi.');
            $reconnect = true;
            sleep(5);
        }
    }
    if ($pulse && is_file($pulse)) unlink($pulse);
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    if (!getenv('RESEND_API_KEY')) exit("RESEND_API_KEY belum diisi.\n");
    runEmailWorker('sendWithResend');
}
