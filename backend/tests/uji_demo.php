<?php
// Jam sintetis untuk menguji semua durasi tanpa mengubah jam server.
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/wasit.php';
require_once __DIR__ . '/../lib/demo.php';

function cocok_demo($actual, $expected): void {
    if ($actual !== $expected) throw new RuntimeException('Hasil demo berbeda: ' . json_encode([$actual, $expected]));
}
foreach ([1 => [2, 8], 3 => [3, 15], 5 => [5, 20]] as $minutes => [$count, $seconds]) {
    foreach ([false, true] as $solo) {
        $players = ['host' => ['name' => 'A', 'note' => 'A']];
        if (!$solo) $players['guest'] = ['name' => 'B', 'note' => 'B'];
        $room = compact('minutes','solo','players') + ['result' => null];
        $start = 1800000000000;
        mulai_demo($room, $start);
        cocok_demo(count($room['jadwal']), $count);
        $late = $room;
        $timeout = perbarui_demo($late, 'host', 'read', null, $start + 11000);
        cocok_demo($timeout['reason'], 'disconnect');
        for ($t = $start; $t <= $start + $minutes * 60000; $t += 1000) {
            foreach ($players as $id => $_) {
                $data = perbarui_demo($room, $id, 'read', null, $t);
                cocok_demo($data['window'], $seconds);
                cocok_demo($data['note'], '');
                if ($data['active']) {
                    $idx = $data['active']['index'];
                    cocok_demo($data['active']['deadline'], $t + $seconds * 1000);
                    for ($i = 0; $i < 2; $i++) {
                        $ack = perbarui_demo($room, $id, 'answer', $idx, $t);
                        cocok_demo($ack['answered'], $idx + 1);
                        cocok_demo($ack['active'], null);
                    }
                }
            }
        }
        cocok_demo($data['result'], $solo ? 'win' : 'draw');
        cocok_demo($data['answered'], $count);
    }
}
echo "Demo 1/3/5 menit, batas respons, jawaban ganda, koneksi putus, seri dan Mandiri lulus.\n";
