<?php
// Wasit di server. Port dari evaluateBattle dan findLoss di src/domain/referee.js
// Klien boleh menebak hasil, yang menulis hasil hanya server.

function aturan_room(array $room): array
{
    return aturan($room['mode']);
}

function ambil_room_baris(string $id, bool $kunci = false): ?array
{
    $baris = q('SELECT * FROM room WHERE id_room = ?' . ($kunci ? ' FOR UPDATE' : ''), [$id])->fetch();
    return $baris ?: null;
}

function tamu(array $room): ?string
{
    $baris = q('SELECT uid FROM peserta_room WHERE id_room = ? AND uid <> ?', [$room['id_room'], $room['uid_pembuat']])->fetch();
    return $baris ? $baris['uid'] : null;
}

function lawan(string $id, string $uid): ?string
{
    $baris = q('SELECT uid FROM peserta_room WHERE id_room = ? AND uid <> ?', [$id, $uid])->fetch();
    return $baris ? $baris['uid'] : null;
}

function adalah_peserta(string $id, string $uid): bool
{
    return (bool) q('SELECT 1 FROM peserta_room WHERE id_room = ? AND uid = ?', [$id, $uid])->fetch();
}

// Baca sekali per penilaian. Kedua pemain dan layar memakai data yang sama.
// Pemanggil yang menulis hasil sudah mengunci room sebelum pembacaan ini.
function data_battle(string $id): array
{
    $jadwal = q('SELECT urutan, waktu_jadwal FROM check_in WHERE id_room = ? ORDER BY waktu_jadwal, urutan', [$id])->fetchAll();
    $hadir = q('SELECT uid, online, terakhir FROM kehadiran WHERE id_room = ?', [$id])->fetchAll();
    $respons = [];
    foreach (q('SELECT uid, urutan, waktu_respons FROM respons_check_in WHERE id_room = ?', [$id]) as $row) {
        $respons[$row['uid']][$row['urutan'] - 1] = ke_ms($row['waktu_respons']);
    }
    return ['jadwal' => $jadwal, 'hadir' => array_column($hadir, null, 'uid'), 'respons' => $respons];
}

// Kapan $uid kalah menurut data saat ini. Null bila belum ada alasan.
function kekalahan(array $data, string $uid, array $a, int $now, int $mulai): ?array
{
    $lostAt = null;
    $disconnectAt = null;
    $k = $data['hadir'][$uid] ?? null;
    if ($k && (!$k['online'] || $now - ke_ms($k['terakhir']) > $a['staleMs'])) {
        $lostAt = max($mulai, ke_ms($k['terakhir']));
        $disconnectAt = $lostAt + $a['disconnectToleranceMs'];
    }

    $respons = $data['respons'][$uid] ?? [];
    $missedAt = null;
    $missedIdx = null;
    foreach ($data['jadwal'] as $c) {
        $buka = ke_ms($c['waktu_jadwal']);
        $batas = $buka + $a['responseWindowMs'];
        $jawab = $respons[$c['urutan'] - 1] ?? null;
        if ($jawab !== null && $jawab >= $buka && $jawab <= $batas) {
            continue;
        }
        $missedIdx = (int) $c['urutan'] - 1;
        $missedAt = ($lostAt !== null && $lostAt <= $batas) ? max($batas, $disconnectAt) : $batas;
        break;
    }

    if ($disconnectAt === null && $missedAt === null) {
        return null;
    }
    // Yang paling awal menentukan; bila sama, putus didahulukan
    if ($disconnectAt !== null && ($missedAt === null || $disconnectAt <= $missedAt)) {
        return ['at' => $disconnectAt, 'reason' => 'disconnect', 'index' => $missedAt === $disconnectAt ? $missedIdx : null];
    }
    return ['at' => $missedAt, 'reason' => 'missed_checkin', 'index' => $missedIdx];
}

// Keputusan wasit pada $now. Null bila battle masih berjalan.
// Poin dihitung sampai batas waktu (`at`), meski putusan baru boleh dibuat sesudahnya.
function nilai_battle(string $id, int $now, ?array $r = null, ?array $data = null): ?array
{
    $r ??= ambil_room_baris($id);
    $tamu = $r ? tamu($r) : null;
    if (!$r || $r['status'] !== 'berjalan' || $tamu === null) {
        return null;
    }
    $a = aturan_room($r);
    $mulai = ke_ms($r['waktu_mulai']);
    $akhir = $mulai + $r['durasi_menit'] * 60000;
    return putusan_duel($r['uid_pembuat'], $tamu, $data ?? data_battle($id), $a, $now, $mulai, $akhir);
}

function putusan_duel(string $host, string $tamu, array $data, array $a, int $now, int $mulai, int $akhir): ?array
{
    $batas = min($now, $akhir);
    $kalahHost = kekalahan($data, $host, $a, $now, $mulai);
    if ($kalahHost) {
        $kalahHost['uid'] = $host;
    }
    $kalahTamu = kekalahan($data, $tamu, $a, $now, $mulai);
    if ($kalahTamu) {
        $kalahTamu['uid'] = $tamu;
    }
    $putus = array_values(array_filter([$kalahHost, $kalahTamu], fn ($x) => $x && $x['at'] < $batas));

    if (count($putus) === 0) {
        return $now >= $akhir ? ['outcome' => 'draw', 'reason' => 'timeup', 'at' => $akhir] : null;
    }

    if (count($putus) === 2) {
        [$x, $y] = $putus;
        // Seri baru pasti setelah keduanya memenuhi syarat
        $pasti = max($x['at'], $y['at']);
        if ($x['reason'] === 'disconnect' && $y['reason'] === 'disconnect') {
            return ['outcome' => 'draw', 'reason' => 'disconnect', 'at' => $pasti];
        }
        if ($x['index'] !== null && $x['index'] === $y['index']) {
            return ['outcome' => 'draw', 'reason' => 'missed_checkin', 'checkInIndex' => $x['index'], 'at' => $pasti];
        }
        if ($x['at'] === $y['at']) {
            $seri = ['outcome' => 'draw', 'reason' => $x['reason'], 'at' => $pasti];
            if ($x['reason'] === 'missed_checkin') {
                $seri['checkInIndex'] = $x['index'];
            }
            return $seri;
        }
        $kalah = $x['at'] < $y['at'] ? $x : $y;
    } else {
        $kalah = $putus[0];
        $lain = $kalah['uid'] === $host ? $kalahTamu : $kalahHost;
        // Lawan juga belum menjawab Check-In yang sama dan masih punya waktu: tunggu, hasilnya bisa seri
        if ($now < $akhir && $kalah['index'] !== null && $lain && $lain['index'] === $kalah['index'] && $lain['at'] >= $batas) {
            return null;
        }
    }

    $hasil = [
        'outcome' => 'win',
        'reason' => $kalah['reason'],
        'winnerUid' => $kalah['uid'] === $host ? $tamu : $host,
        'loserUid' => $kalah['uid'],
        'at' => $kalah['at'],
    ];
    if ($kalah['reason'] === 'missed_checkin') {
        $hasil['checkInIndex'] = $kalah['index'];
    }
    return $hasil;
}

// Menulis hasil, status, dan poin kedua peserta. Poin sebanding menit berjalan (cermin calcBattlePoints);
// battle yang berakhir sebelum Check-In pertama dibuka tidak berpoin.
function tulis_hasil(string $id, array $hasil): void
{
    $r = ambil_room_baris($id);
    $a = aturan_room($r);
    $mulai = ke_ms($r['waktu_mulai']);
    // Battle berakhir saat hasilnya pasti (`at`), bukan saat ditulis: battle yang ditinggal lalu dinilai belakangan
    // tidak menambah menit. Keluar sengaja tanpa `at` berakhir sekarang. Batas bawah = waktu mulai (CHECK chk_room_waktu).
    $selesai = max($mulai, $hasil['at'] ?? sekarang_ms());
    $menit = intdiv(min($selesai, $mulai + $r['durasi_menit'] * 60000) - $mulai, 60000);
    $pertama = ke_ms(q('SELECT MIN(waktu_jadwal) AS w FROM check_in WHERE id_room = ?', [$id])->fetch()['w']);
    $berpoin = $a['awardsPoints'] && $pertama !== null && $selesai >= $pertama;

    $alasan = ['forfeit' => 'keluar', 'missed_checkin' => 'check_in_terlewat', 'disconnect' => 'terputus'][$hasil['reason']] ?? 'waktu_habis';
    $urutan = isset($hasil['checkInIndex']) ? $hasil['checkInIndex'] + 1 : null;
    q("UPDATE room SET status = 'selesai', waktu_selesai = ?, alasan_hasil = ?, urutan_check_in_hasil = ? WHERE id_room = ?",
        [ke_waktu($selesai), $alasan, $urutan, $id]);

    foreach (q('SELECT uid FROM peserta_room WHERE id_room = ?', [$id])->fetchAll() as $p) {
        if ($hasil['outcome'] === 'draw') {
            [$status, $dasar] = ['seri', $a['points']['draw']];
        } elseif ($p['uid'] === $hasil['winnerUid']) {
            [$status, $dasar] = ['menang', $a['points']['win']];
        } else {
            [$status, $dasar] = ['kalah', $a['points']['lose']];
        }
        $poin = !$a['awardsPoints'] ? null : ($berpoin ? intdiv($dasar * $menit, $r['durasi_menit']) : 0);
        q('UPDATE peserta_room SET hasil = ?, poin_didapat = ? WHERE id_room = ? AND uid = ?', [$status, $poin, $id, $p['uid']]);
    }
}

// Pemanggil sudah mengunci room dengan FOR UPDATE. true bila hasil baru saja ditulis.
function selesaikan(array $room, int $now, ?array $data = null): bool
{
    if ($room['status'] !== 'berjalan') {
        return false;
    }
    $id = $room['id_room'];
    $keputusan = nilai_battle($id, $now, $room, $data);
    if ($keputusan === null) {
        return false;
    }
    tulis_hasil($id, $keputusan);
    return true;
}

// Jadwal Check-In (port generateCheckInSchedule), dalam ms sejak battle mulai
function jadwal_check_in(int $durasi, array $a): array
{
    $rentang = $a['intervalMaxMs'] - $a['intervalMinMs'];
    $terakhir = $durasi * 60000 - $a['quietEndMs'];
    $hasil = [];
    $offset = $a['firstAtMs'] + random_int(0, $rentang);
    while ($offset <= $terakhir) {
        $hasil[] = $offset;
        $offset += $a['intervalMinMs'] + random_int(0, $rentang);
    }
    if (!$hasil && $a['firstAtMs'] <= $terakhir) {
        $hasil[] = $a['firstAtMs'];
    }
    return $hasil;
}

// Map uid => nilai dikirim sebagai objek JSON, kosong berarti tidak dikirim
function objek(array $map): ?object
{
    return $map ? (object) $map : null;
}

// Room dalam bentuk yang sama dengan struktur-data.md bagian 1, dilihat dari $uid.
function bentuk_room(string $id, string $uid, ?array $r = null, ?array $data = null): ?array
{
    $r ??= ambil_room_baris($id);
    if (!$r) {
        return null;
    }
    $peserta = q('SELECT uid, siap, hasil FROM peserta_room WHERE id_room = ?', [$id])->fetchAll();
    if (!in_array($uid, array_column($peserta, 'uid'), true)) {
        gagal('permission-denied', 'Kamu bukan peserta room ini.', 403);
    }
    $tamu = null;
    $meta = [
        'hostUid' => $r['uid_pembuat'],
        'durationMin' => (int) $r['durasi_menit'],
        'createdAt' => ke_ms($r['dibuat_pada']),
        'expiresAt' => ke_ms($r['kedaluwarsa_pada']),
    ];
    if ($r['mode'] === 'demo') {
        $meta['mode'] = 'demo';
    }
    $menang = null;
    $kalah = null;
    $siap = [];
    foreach ($peserta as $p) {
        if ($p['uid'] !== $r['uid_pembuat']) $tamu = $p['uid'];
        if ($p['siap']) {
            $siap[$p['uid']] = true;
        }
        if ($p['hasil'] === 'menang') {
            $menang = $p['uid'];
        } elseif ($p['hasil'] === 'kalah') {
            $kalah = $p['uid'];
        }
    }

    $hasil = null;
    if ($r['status'] === 'selesai') {
        $hasil = array_filter([
            'outcome' => $menang === null ? 'draw' : 'win',
            'reason' => ['keluar' => 'forfeit', 'check_in_terlewat' => 'missed_checkin', 'terputus' => 'disconnect'][$r['alasan_hasil']] ?? 'timeup',
            'winnerUid' => $menang,
            'loserUid' => $kalah,
            'checkInIndex' => $r['urutan_check_in_hasil'] === null ? null : $r['urutan_check_in_hasil'] - 1,
            'at' => ke_ms($r['waktu_selesai']),
        ], fn ($v) => $v !== null);
    }

    $data ??= data_battle($id);
    $battle = null;
    if ($r['waktu_mulai'] !== null) {
        $mulai = ke_ms($r['waktu_mulai']);
        $checkIns = [];
        $now = sekarang_ms();
        foreach ($data['jadwal'] as $c) {
            // Jadwal Check-In yang belum dibuka tidak dikirim, supaya tidak bisa diintip lewat DevTools
            if ($r['status'] === 'berjalan' && ke_ms($c['waktu_jadwal']) > $now) {
                continue;
            }
            $checkIns[$c['urutan'] - 1] = ['offsetMs' => ke_ms($c['waktu_jadwal']) - $mulai];
        }
        $battle = array_filter(['startedAt' => $mulai, 'checkIns' => objek($checkIns)], fn ($v) => $v !== null);
    }

    $notesSet = [];
    $notes = [];
    foreach (q('SELECT uid, isi FROM notes_peserta WHERE id_room = ?', [$id]) as $n) {
        $notesSet[$n['uid']] = true;
        // Notes sendiri selalu, Notes pemenang setelah hasil
        if ($n['uid'] === $uid || $n['uid'] === $menang) {
            $notes[$n['uid']] = $n['isi'];
        }
    }

    $responses = $data['respons'];
    $presence = [];
    foreach ($data['hadir'] as $k) {
        $presence[$k['uid']] = ['online' => (bool) $k['online'], 'lastSeen' => ke_ms($k['terakhir'])];
    }

    return array_filter([
        'meta' => $meta,
        'guestUid' => $tamu,
        'startRequested' => (bool) $r['mulai_diminta'],
        'notesSet' => objek($notesSet),
        'ready' => objek($siap),
        'battle' => $battle,
        'responses' => objek(array_map(fn ($m) => (object) $m, $responses)),
        'presence' => objek($presence),
        'result' => $hasil,
        'notes' => objek($notes),
    ], fn ($v) => $v !== null);
}
