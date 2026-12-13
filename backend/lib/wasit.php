<?php
// Wasit di server. Port dari evaluateBattle dan findLoss di src/domain/referee.js
// (sama dengan privat.nilai_battle versi Supabase). Klien boleh menebak hasil, yang menulis hasil hanya server.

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

// Kapan $uid kalah menurut data saat ini. Null bila belum ada alasan.
function kekalahan(string $id, string $uid, array $a, int $now): ?array
{
    $lostAt = null;
    $disconnectAt = null;
    $k = q('SELECT online, terakhir FROM kehadiran WHERE id_room = ? AND uid = ?', [$id, $uid])->fetch();
    if ($k && (!$k['online'] || $now - ke_ms($k['terakhir']) > $a['staleMs'])) {
        $lostAt = ke_ms($k['terakhir']);
        $disconnectAt = $lostAt + $a['disconnectToleranceMs'];
    }

    $respons = [];
    foreach (q('SELECT urutan, waktu_respons FROM respons_check_in WHERE id_room = ? AND uid = ?', [$id, $uid]) as $r) {
        $respons[(int) $r['urutan']] = ke_ms($r['waktu_respons']);
    }

    $missedAt = null;
    $missedIdx = null;
    foreach (q('SELECT urutan, waktu_jadwal FROM check_in WHERE id_room = ? ORDER BY waktu_jadwal, urutan', [$id]) as $c) {
        $buka = ke_ms($c['waktu_jadwal']);
        $batas = $buka + $a['responseWindowMs'];
        $jawab = $respons[(int) $c['urutan']] ?? null;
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
// `at` = kapan hasil itu pasti (kalah, atau timer habis), bukan kapan dinilai. Dipakai untuk menghitung poin.
function nilai_battle(string $id, int $now): ?array
{
    $r = ambil_room_baris($id);
    $tamu = $r ? tamu($r) : null;
    if (!$r || $r['status'] !== 'berjalan' || $tamu === null) {
        return null;
    }
    $a = aturan_room($r);
    $akhir = ke_ms($r['waktu_mulai']) + $r['durasi_menit'] * 60000;
    $batas = min($now, $akhir);

    $kalahHost = kekalahan($id, $r['uid_pembuat'], $a, $now);
    if ($kalahHost) {
        $kalahHost['uid'] = $r['uid_pembuat'];
    }
    $kalahTamu = kekalahan($id, $tamu, $a, $now);
    if ($kalahTamu) {
        $kalahTamu['uid'] = $tamu;
    }
    $putus = array_values(array_filter([$kalahHost, $kalahTamu], fn ($x) => $x && $x['at'] <= $batas));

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
        $lain = $kalah['uid'] === $r['uid_pembuat'] ? $kalahTamu : $kalahHost;
        // Lawan juga belum menjawab Check-In yang sama dan masih punya waktu: tunggu, hasilnya bisa seri
        if ($kalah['index'] !== null && $lain && $lain['index'] === $kalah['index'] && $lain['at'] > $batas) {
            return null;
        }
    }

    $hasil = [
        'outcome' => 'win',
        'reason' => $kalah['reason'],
        'winnerUid' => $kalah['uid'] === $r['uid_pembuat'] ? $tamu : $r['uid_pembuat'],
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

// Menilai dan menulis hasil bila wasit sudah memutuskan. true bila hasil baru saja ditulis.
function selesaikan(string $id): bool
{
    if (!q("SELECT 1 FROM room WHERE id_room = ? AND status = 'berjalan' FOR UPDATE", [$id])->fetch()) {
        return false;
    }
    $keputusan = nilai_battle($id, sekarang_ms());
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
// Bukan peserta hanya menerima meta dan guestUid (layar room penuh).
function bentuk_room(string $id, string $uid): ?array
{
    $r = ambil_room_baris($id);
    if (!$r) {
        return null;
    }
    $tamu = tamu($r);
    $meta = [
        'hostUid' => $r['uid_pembuat'],
        'durationMin' => (int) $r['durasi_menit'],
        'createdAt' => ke_ms($r['dibuat_pada']),
        'expiresAt' => ke_ms($r['kedaluwarsa_pada']),
    ];
    if ($r['mode'] === 'demo') {
        $meta['mode'] = 'demo';
    }
    if (!adalah_peserta($id, $uid)) {
        return array_filter(['meta' => $meta, 'guestUid' => $tamu], fn ($v) => $v !== null);
    }

    $peserta = q('SELECT uid, siap, hasil FROM peserta_room WHERE id_room = ?', [$id])->fetchAll();
    $menang = null;
    $kalah = null;
    $siap = [];
    foreach ($peserta as $p) {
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

    $battle = null;
    if ($r['waktu_mulai'] !== null) {
        $mulai = ke_ms($r['waktu_mulai']);
        $checkIns = [];
        $now = sekarang_ms();
        foreach (q('SELECT urutan, waktu_jadwal FROM check_in WHERE id_room = ?', [$id]) as $c) {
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

    $responses = [];
    foreach (q('SELECT uid, urutan, waktu_respons FROM respons_check_in WHERE id_room = ?', [$id]) as $x) {
        $responses[$x['uid']][$x['urutan'] - 1] = ke_ms($x['waktu_respons']);
    }

    $presence = [];
    foreach (q('SELECT uid, online, terakhir FROM kehadiran WHERE id_room = ?', [$id]) as $k) {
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
