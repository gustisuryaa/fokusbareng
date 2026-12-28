<?php
// Belajar Mandiri. Waktu mulai, teknik, dan Check-In dicatat server saat sesi dimulai;
// poin dihitung server: 1 poin per 5 menit fokus, hanya bila Check-In aktif.

const TEKNIK_KE_DB = ['pomodoro' => 'pomodoro', 'long' => 'fokus_panjang', 'block' => 'satu_blok'];
const ALASAN_KE_KLIEN = ['selesai' => 'completed', 'manual' => 'manual', 'lewat_checkin' => 'missed_checkin', 'keluar_tab' => 'left_tab'];

function aksi_mulai_sesi_mandiri(array $in): array
{
    $saya = uid_wajib();
    $teknik = TEKNIK_KE_DB[param($in, 'p_teknik', 'string') ?? ''] ?? null;
    $checkIn = param($in, 'p_check_in', 'bool');
    if ($teknik === null || $checkIn === null) {
        gagal('invalid-argument', 'Data sesi tidak valid.');
    }
    // Serialisasi juga ketika belum ada baris sesi. Konfirmasi hanya berlaku untuk ID yang dilihat.
    q('SELECT uid FROM pengguna WHERE uid = ? FOR UPDATE', [$saya]);
    // Sesi pra-migrasi tetap bisa disimpan dari perangkat asal tanpa mengunci sesi baru.
    $lama = q('SELECT * FROM sesi_mandiri_berjalan WHERE uid = ? AND tanpa_jadwal = 0 FOR UPDATE', [$saya])->fetch();
    $resume = param($in, 'p_lanjut', 'string');
    $replace = param($in, 'p_ganti', 'string');
    if ($resume !== null && $replace !== null) gagal('invalid-argument', 'Pilih lanjut atau ganti sesi.');
    if (!$lama && ($resume !== null || $replace !== null)) gagal('invalid-argument', 'Sesi sudah berakhir.');
    if ($lama && $resume === $lama['id_sesi']) {
        // Ganti ID di bawah kunci agar perangkat sebelumnya tidak bisa menimpa hasil.
        $plan = json_decode($lama['rencana'], true, 512, JSON_THROW_ON_ERROR);
        $id = id_acak();
        q('UPDATE sesi_mandiri_berjalan SET id_sesi = ? WHERE uid = ? AND id_sesi = ?', [$id, $saya, $resume]);
        return ['id' => $id, 'startedAt' => ke_ms($lama['waktu_mulai']), 'serverNow' => sekarang_ms(),
            'technique' => array_search($lama['teknik'], TEKNIK_KE_DB, true), 'blockMin' => $plan['fokus'],
            'checkIn' => (bool) $lama['check_in_aktif'], 'checkIns' => $plan['jadwal'],
            'answered' => (object) ($plan['jawab'] ?? []), 'starts' => (object) ($plan['lanjut'] ?? [])];
    }
    if ($lama && $lama['id_sesi'] !== $replace) {
        $start = ke_ms($lama['waktu_mulai']);
        $now = sekarang_ms();
        $plan = json_decode($lama['rencana'], true, 512, JSON_THROW_ON_ERROR);
        $position = soloPosition($plan, $start, $now);
        return ['conflict' => $lama['id_sesi'], 'canResume' => true, 'startedAt' => $start,
            'needsSummary' => $position['batas'] !== null || $now >= $position['akhir']];
    }
    $normal = aturan('normal');
    $blok = param($in, 'p_blok', 'int') ?? $normal['defaultDurationMin'];
    if ($teknik === 'satu_blok' && !in_array($blok, $normal['durationsMin'], true)) {
        gagal('invalid-argument', 'Durasi blok tidak valid.');
    }
    [$fokus, $jeda, $putaran] = aturan('solo')['techniques'][$in['p_teknik']];
    $fokus ??= $blok;
    $jadwal = [];
    for ($i = 0; $i < $putaran; $i++) {
        $jadwal[2 * $i] = $checkIn ? jadwal_check_in($fokus, $normal) : [];
    }
    $rencana = compact('fokus', 'jeda', 'jadwal');
    $id = id_acak();
    $mulai = sekarang_ms();
    if ($lama) {
        q('DELETE FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ?', [$saya, $lama['id_sesi']]);
    }
    q('INSERT INTO sesi_mandiri_berjalan (uid, id_sesi, teknik, check_in_aktif, waktu_mulai, rencana) VALUES (?, ?, ?, ?, ?, ?)',
        [$saya, $id, $teknik, $checkIn ? 1 : 0, ke_waktu($mulai), json_encode($rencana, JSON_THROW_ON_ERROR)]);
    return ['id' => $id, 'startedAt' => $mulai, 'checkIns' => $jadwal];
}

// Rekonstruksi waktu fokus dan batas Check-In dari data server saja.
function soloPosition(array $r, int $mulai, int $now): array
{
    $ms = 0;
    $batas = null;
    $terlewat = false;
    $aktif = [];
    $istirahat = null;
    $window = aturan('normal')['responseWindowMs'];
    $grace = aturan('solo')['serverGraceMs'];
    foreach ($r['jadwal'] as $i => $jadwal) {
        if ($i) {
            $lanjut = $r['lanjut'][$i] ?? $akhir + $r['jeda'] * 60000;
            if ($now >= $akhir && $now < $lanjut) $istirahat = $i;
            $mulai = $lanjut;
        }
        $akhir = $mulai + $r['fokus'] * 60000;
        $ms += max(0, min($akhir, $now) - $mulai);
        foreach ($jadwal as $j => $offset) {
            $key = "$i-$j";
            $buka = $mulai + $offset;
            if (isset($r['jawab'][$key])) continue;
            // Toleransi server untuk latensi saat membuka dan menutup jendela jawaban.
            if ($now >= $buka - $grace['early'] && $now <= $buka + $window + $grace['late']) $aktif[] = $key;
            if ($now === $buka) $terlewat = true;
            if ($now > $buka + $window) $batas ??= $buka;
        }
    }
    return compact('terlewat', 'ms', 'batas', 'aktif', 'istirahat', 'akhir');
}

function aksi_update_mandiri(array $in): ?int
{
    $uid = uid_wajib();
    $id = param($in, 'p_id', 'string');
    $aksi = param($in, 'p_aksi', 'string');
    if ($aksi === 'waktu') {
        if (!q('SELECT 1 FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ?', [$uid, $id])->fetchColumn()) {
            gagal('solo-ended', 'Sesi sudah berakhir atau diambil alih.', 409);
        }
        return sekarang_ms();
    }
    $s = q('SELECT waktu_mulai, rencana FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ? FOR UPDATE', [$uid, $id])->fetch();
    if (!$s) gagal('invalid-argument', 'Sesi sudah berakhir atau diambil alih.');
    if ($aksi === 'batal') {
        q('DELETE FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ?', [$uid, $id]);
        return null;
    }
    if (!$s['rencana']) gagal('invalid-argument', 'Jadwal tidak tersedia.');
    $r = json_decode($s['rencana'], true);
    $now = sekarang_ms();
    $pos = soloPosition($r, ke_ms($s['waktu_mulai']), $now);
    $key = param($in, 'p_key', 'string');
    if ($aksi === 'jawab' && (isset($r['jawab'][$key]) || in_array($key, $pos['aktif'], true))) {
        $r['jawab'][$key] = true;
    } elseif ($aksi === 'lewati' && $key !== null && isset($r['lanjut'][$key])) {
        return $r['lanjut'][$key];
    } elseif ($aksi === 'lewati' && $pos['istirahat'] !== null && (string) $pos['istirahat'] === $key) {
        $r['lanjut'][$key] = $now;
    } else {
        gagal('invalid-argument', 'Waktu tindakan ini sudah berubah.');
    }
    q('UPDATE sesi_mandiri_berjalan SET rencana = ? WHERE uid = ? AND id_sesi = ?', [json_encode($r, JSON_THROW_ON_ERROR), $uid, $id]);
    return $now;
}

function aksi_simpan_sesi_mandiri(array $in): string
{
    $saya = uid_wajib();
    $id = (string) param($in, 'p_id', 'string');
    // Simpan ulang sesi yang sudah masuk tidak dihitung dua kali
    if (q('SELECT 1 FROM sesi_mandiri WHERE id_sesi = ? AND uid = ?', [$id, $saya])->fetch()) {
        return $id;
    }
    $s = q('SELECT * FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ? FOR UPDATE', [$saya, $id])->fetch();
    if (!$s) {
        gagal('invalid-argument', 'Sesi tidak ditemukan atau sudah diganti sesi baru.');
    }
    $aturan = aturan('solo');
    $mulai = ke_ms($s['waktu_mulai']);
    $menit = param($in, 'p_menit', 'int');
    $selesai = param($in, 'p_selesai', 'int');
    $penuh = param($in, 'p_penuh', 'bool');
    $alasan = param($in, 'p_alasan', 'string');

    // Toleransi 5 detik untuk selisih jam perangkat
    if ($menit === null || $menit < 1 || $penuh === null
        || !isset(ALASAN_KE_KLIEN[$alasan ?? '']) || ($alasan === 'selesai') !== $penuh
        || ($alasan === 'lewat_checkin' && !$s['check_in_aktif'])
        || $menit > $aturan['maxFocusMin']
        || $selesai === null || $selesai < $mulai || $selesai > sekarang_ms() + 5000
        || $menit > intdiv($selesai - $mulai, 60000)) {
        gagal('invalid-argument', 'Data sesi tidak valid.');
    }
    // Sesi dari sebelum migrasi tidak memiliki jadwal server. Pertahankan validasi lama.
    if ($s['rencana'] !== null) {
        $pos = soloPosition(json_decode($s['rencana'], true), $mulai, $selesai);
        if ($menit !== intdiv($pos['ms'], 60000) || $selesai > $pos['akhir']
            || ($penuh && $selesai !== $pos['akhir'])
            || $pos['batas'] !== null
            || ($alasan === 'lewat_checkin' && !$pos['terlewat'])) {
            gagal('invalid-argument', 'Hasil tidak sesuai jadwal sesi.');
        }
    }
    $poin = $s['check_in_aktif'] ? intdiv($menit, $aturan['minutesPerPoint']) : 0;
    q('INSERT INTO sesi_mandiri (id_sesi, uid, teknik, menit_fokus, waktu_mulai, waktu_selesai, selesai_penuh,
         check_in_aktif, poin_didapat, alasan_berakhir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $saya, $s['teknik'], $menit, $s['waktu_mulai'], ke_waktu($selesai), $penuh ? 1 : 0,
         $s['check_in_aktif'], $poin, $alasan]);
    q('DELETE FROM sesi_mandiri_berjalan WHERE uid = ? AND id_sesi = ?', [$saya, $id]);
    return $id;
}

function aksi_daftar_sesi_mandiri(array $in): object
{
    $hasil = [];
    foreach (q('SELECT * FROM sesi_mandiri WHERE uid = ?', [uid_wajib()]) as $s) {
        $hasil[$s['id_sesi']] = [
            'technique' => array_search($s['teknik'], TEKNIK_KE_DB, true),
            'focusMin' => (int) $s['menit_fokus'],
            'startedAt' => ke_ms($s['waktu_mulai']),
            'endedAt' => ke_ms($s['waktu_selesai']),
            'completed' => (bool) $s['selesai_penuh'],
            'endReason' => ALASAN_KE_KLIEN[$s['alasan_berakhir']] ?? null,
            'checkIn' => (bool) $s['check_in_aktif'],
            'points' => (int) $s['poin_didapat'],
        ];
    }
    return (object) $hasil;
}
