<?php
// Satu container web. Hanya kode undangan yang dibagikan, identitas per tab tetap privat.
const DEMO_LIMIT = 900;

function bersihkan_demo(): void
{
    foreach (glob(sys_get_temp_dir() . '/fb-demo-????????.json') ?: [] as $path) {
        if (@filemtime($path) >= time()) continue;
        $file = @fopen($path, 'r');
        if (!$file) continue;
        if (flock($file, LOCK_EX | LOCK_NB) && fstat($file)['mtime'] < time()) unlink($path);
        fclose($file);
    }
}

function mulai_demo(array &$room, int $now): void
{
    $room['start'] = $now;
    $room['expires'] = $now + DEMO_LIMIT * 1000;
    $offsets = aturan('expo')[$room['minutes']]['offsets'];
    foreach ($offsets as $i => $offset) {
        $room['jadwal'][] = ['urutan' => $i + 1, 'waktu_jadwal' => ke_waktu($now + ($offset + random_int(0, 5)) * 1000)];
    }
    foreach ($room['players'] as $id => $_) {
        $room['hadir'][$id] = ['online' => true, 'terakhir' => ke_waktu($now)];
    }
}

function perbarui_demo(array &$r, string $me, string $action, ?int $index, int $now): array
{
    $other = $me === 'host' ? 'guest' : 'host';
    $window = aturan('expo')[$r['minutes']]['seconds'];
    $rules = aturan('demo');
    $rules['responseWindowMs'] = $window * 1000;
    $end = null;
    $active = null;
    if ($r['start'] !== null) {
        $end = $r['start'] + $r['minutes'] * 60000;
        if (!$r['result']) {
            if ($r['solo']) {
                $loss = kekalahan($r, $me, $rules, $now, $r['start']);
                if ($loss && $loss['at'] < min($now, $end)) $r['result'] = ['reason' => $loss['reason'], 'loserUid' => $me];
                elseif ($now >= $end) $r['result'] = ['reason' => 'timeup', 'winnerUid' => $me];
            } else {
                $r['result'] = putusan_duel('host', 'guest', $r, $rules, $now, $r['start'], $end);
            }
        }
        if (!$r['result']) {
            if ($action === 'leave') {
                $r['result'] = ['reason' => 'leave', 'loserUid' => $me, 'winnerUid' => $other];
            } else {
                $r['hadir'][$me]['terakhir'] = ke_waktu($now);
                foreach ($r['jadwal'] as $i => $item) {
                    $open = ke_ms($item['waktu_jadwal']);
                    $deadline = $open + $rules['responseWindowMs'];
                    if ($now < $open || $now > $deadline || isset($r['respons'][$me][$i])) continue;
                    if ($action === 'answer' && $index === $i) $r['respons'][$me][$i] = $now;
                    else $active = ['index' => $i, 'deadline' => $deadline];
                }
            }
        }
    }
    $result = $r['result'];
    $lost = ($result['loserUid'] ?? null) === $me;
    return [
        'serverNow' => $now, 'expires' => $r['expires'], 'minutes' => $r['minutes'],
        'solo' => $r['solo'], 'host' => $me === 'host', 'name' => $r['players'][$me]['name'],
        'opponent' => $r['players'][$other]['name'] ?? null,
        'end' => $end, 'window' => $window, 'active' => $active,
        'answered' => count($r['respons'][$me] ?? []), 'total' => count($r['jadwal'] ?? []),
        'result' => !$result ? null : ($lost ? 'loss' : (($result['winnerUid'] ?? null) === $me ? 'win' : 'draw')),
        'reason' => $result['reason'] ?? null,
        'note' => $lost && !$r['solo'] ? $r['players'][$other]['note'] : '',
    ];
}

function aksi_demo(array $in): array
{
    $action = param($in, 'action', 'string');
    $token = param($in, 'token', 'string') ?? '';
    if (!in_array($action, ['create','solo','join','start','read','answer','leave'], true)
        || !preg_match('/^[a-f0-9]{48}$/D', $token)) gagal('invalid-argument', 'Permintaan demo tidak valid.');
    $create = $action === 'create' || $action === 'solo';
    $index = param($in, 'index', 'int');
    $key = hash('sha256', $token);
    if ($create || $action === 'join') {
        $name = trim(param($in, 'name', 'string') ?? '');
        $note = trim(param($in, 'note', 'string') ?? '');
        if ($name === '' || mb_strlen($name) > 24 || mb_strlen($note) > 200) gagal('invalid-argument', 'Isi nama maksimal 24 karakter dan Notes maksimal 200 karakter.');
        batas_expo('tamu', id_peramban(), 12, 60);
        $player = compact('key', 'name', 'note');
    }
    if ($create) {
        $minutes = param($in, 'minutes', 'int');
        if (!isset(aturan('expo')[$minutes])) gagal('invalid-argument', 'Pilih 1, 3, atau 5 menit.');
        batas_expo('kapasitas-demo', 'web', 120, 60);
        $code = strtoupper(id_acak(8));
    } else {
        $code = strtoupper(trim(param($in, 'code', 'string') ?? ''));
        if (!preg_match('/^[0-9A-F]{8}$/D', $code)) gagal('invalid-argument', 'Kode room demo terdiri dari 8 karakter.');
    }
    $path = sys_get_temp_dir() . '/fb-demo-' . $code . '.json';
    $old = umask(0077);
    $file = @fopen($path, $create ? 'x+' : 'r+');
    umask($old);
    if (!$file && $create) gagal('unavailable', 'Room belum bisa dibuat. Coba lagi.', 503);
    if (!$file) gagal('demo-missing', 'Room demo tidak ditemukan atau sudah berakhir.', 404);
    try {
        if (!flock($file, LOCK_EX)) gagal('unavailable', 'Coba lagi.', 503);
        $now = sekarang_ms();
        $before = null;
        if ($create) {
            $me = 'host';
            $r = ['minutes' => $minutes, 'start' => null, 'result' => null, 'solo' => $action === 'solo',
                'expires' => $now + 600000, 'players' => ['host' => $player]];
            if ($r['solo']) mulai_demo($r, $now);
        } else {
            $r = json_decode(stream_get_contents($file), true, 12, JSON_THROW_ON_ERROR);
            if ($r['expires'] <= $now) gagal('demo-missing', 'Demo sudah berakhir. Buat sesi baru.', 404);
            $before = $r;
            $me = null;
            foreach ($r['players'] as $id => $p) {
                if (hash_equals($p['key'], $key)) $me = $id;
            }
            if ($action === 'join' && !$me && !$r['solo'] && !$r['start'] && !isset($r['players']['guest'])) {
                $me = 'guest';
                $r['players'][$me] = $player;
            }
            if (!$me) gagal('demo-denied', 'Room sudah penuh atau tidak tersedia.', 403);
            if ($action === 'start' && !$r['start']) {
                if ($me !== 'host' || !isset($r['players']['guest'])) gagal('demo-wait', 'Tunggu host dan lawan siap.');
                mulai_demo($r, $now);
            }
            if ($action === 'leave' && !$r['start']) {
                if ($me === 'host') $r['expires'] = 0;
                else unset($r['players']['guest']);
                $data = ['left' => true];
            }
        }
        $data ??= perbarui_demo($r, $me, $action, $index, $now);
        if ($before !== $r) {
            storeAttemptCount($file, json_encode($r, JSON_THROW_ON_ERROR));
            // mtime menyimpan batas kedaluwarsa agar pembersih tidak perlu membaca Notes.
            touch($path, intdiv($r['expires'], 1000));
        }
        return ['code' => $code] + $data;
    } finally {
        fclose($file);
    }
}
