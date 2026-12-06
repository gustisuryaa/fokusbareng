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
    $id = id_acak();
    $mulai = sekarang_ms();
    // Sesi baru menggantikan sesi lama yang belum disimpan, supaya sesi tidak bisa paralel
    q('INSERT INTO sesi_mandiri_berjalan (uid, id_sesi, teknik, check_in_aktif, waktu_mulai) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_sesi = VALUES(id_sesi), teknik = VALUES(teknik),
         check_in_aktif = VALUES(check_in_aktif), waktu_mulai = VALUES(waktu_mulai)',
        [$saya, $id, $teknik, $checkIn ? 1 : 0, ke_waktu($mulai)]);
    return ['id' => $id, 'startedAt' => $mulai];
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
    $poin = $s['check_in_aktif'] ? intdiv($menit, $aturan['minutesPerPoint']) : 0;
    q('INSERT INTO sesi_mandiri (id_sesi, uid, teknik, menit_fokus, waktu_mulai, waktu_selesai, selesai_penuh,
         check_in_aktif, poin_didapat, alasan_berakhir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $saya, $s['teknik'], $menit, $s['waktu_mulai'], ke_waktu($selesai), $penuh ? 1 : 0,
         $s['check_in_aktif'], $poin, $alasan]);
    q('DELETE FROM sesi_mandiri_berjalan WHERE uid = ?', [$saya]);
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
