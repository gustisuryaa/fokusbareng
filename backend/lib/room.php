<?php
// Aksi room dan battle. Setiap aksi berjalan dalam satu transaksi (lihat api/index.php)
// dan mengunci baris room dengan FOR UPDATE supaya dua pemain tidak menulis bersamaan.

// Mengunci room dan memastikan pemanggil adalah peserta
function room_peserta(string $id, string $uid): array
{
    $r = ambil_room_baris($id, true);
    if (!$r) {
        gagal('not-found', 'Room tidak ditemukan.');
    }
    if (!adalah_peserta($id, $uid)) {
        gagal('permission-denied', 'Kamu bukan peserta room ini.', 403);
    }
    return $r;
}

function wajib_lobi(array $r): void
{
    if ($r['status'] !== 'menunggu' || sekarang_ms() > ke_ms($r['kedaluwarsa_pada'])) {
        gagal('permission-denied', 'Battle sudah dimulai atau room tidak berlaku.');
    }
}

function wajib_host(array $r, string $uid): void
{
    if ($r['uid_pembuat'] !== $uid) {
        gagal('permission-denied', 'Hanya host yang bisa melakukan ini.', 403);
    }
}

function id_room(array $in): string
{
    return (string) param($in, 'p_id', 'string');
}

function aksi_waktu_server(array $in): int
{
    return sekarang_ms();
}

function aksi_buat_room(array $in): string
{
    $saya = uid_wajib();
    $mode = param($in, 'p_mode', 'string') ?? 'normal';
    if (!in_array($mode, ['normal', 'demo'], true)) {
        gagal('invalid-argument', 'Mode tidak tersedia.');
    }
    $a = aturan($mode);
    $durasi = $mode === 'demo' ? $a['defaultDurationMin'] : (param($in, 'p_durasi', 'int') ?? $a['defaultDurationMin']);
    if (!in_array($durasi, $a['durationsMin'], true)) {
        gagal('invalid-argument', 'Durasi tidak tersedia.');
    }
    $id = id_acak();
    $now = sekarang_ms();
    q('INSERT INTO room (id_room, uid_pembuat, mode, durasi_menit, dibuat_pada, kedaluwarsa_pada) VALUES (?, ?, ?, ?, ?, ?)',
        [$id, $saya, $mode, $durasi, ke_waktu($now), ke_waktu($now + $a['roomTtlMs'])]);
    q('INSERT INTO peserta_room (id_room, uid, bergabung_pada) VALUES (?, ?, ?)', [$id, $saya, ke_waktu($now)]);
    return $id;
}

// Tabel "membuka tautan room" (keputusan-aturan.md bagian 7, port resolveRoomEntry)
function aksi_buka_room(array $in): string
{
    $saya = uid_wajib();
    $id = id_room($in);
    $r = ambil_room_baris($id, true);
    if (!$r) {
        return 'invalid';
    }
    if ($r['status'] === 'menunggu' && sekarang_ms() > ke_ms($r['kedaluwarsa_pada'])) {
        return 'invalid';
    }
    if (adalah_peserta($id, $saya)) {
        if ($r['status'] === 'selesai' || selesaikan($r, sekarang_ms())) return 'result';
        if ($r['status'] === 'berjalan') return 'arena';
        return $r['uid_pembuat'] === $saya ? 'host_lobby' : 'guest_lobby';
    }
    if ($r['status'] === 'menunggu' && tamu($r) === null) {
        $pin = param($in, 'p_pin', 'string');
        if ($pin === null) return 'pin_required';
        batas_expo('pin', $saya, 6, 60);
        if (!hash_equals(pin_room($r['id_room']), $pin)) return 'pin_invalid';
        q('INSERT INTO peserta_room (id_room, uid, bergabung_pada) VALUES (?, ?, ?)', [$id, $saya, ke_waktu(sekarang_ms())]);
        return 'guest_lobby';
    }
    return 'full';
}

// Hanya peserta boleh membaca detail dan meminta penilaian.
function aksi_ambil_room(array $in): ?array
{
    $saya = uid_wajib();
    $id = id_room($in);
    // Kunci sebelum SELECT biasa agar jawaban yang baru selesai ditulis ikut terbaca.
    $r = ambil_room_baris($id, true);
    if (!$r) return null;
    if (!adalah_peserta($id, $saya)) {
        gagal('permission-denied', 'Kamu bukan peserta room ini.', 403);
    }
    if ($r['status'] === 'menunggu' && sekarang_ms() > ke_ms($r['kedaluwarsa_pada'])) return null;
    $data = null;
    if ($r['status'] === 'berjalan') {
        $now = sekarang_ms();
        $data = data_battle($id);
        if (selesaikan($r, $now, $data)) {
            $r = ambil_room_baris($id);
        }
    }
    $room = bentuk_room($id, $saya, $r, $data);
    // Penanda pemulihan bukan bukti jawaban. Waktu dan keanggotaan diperiksa lagi saat menjawab.
    if ($r['status'] === 'berjalan') {
        foreach ($data['jadwal'] as $c) {
            $index = $c['urutan'] - 1;
            $buka = ke_ms($c['waktu_jadwal']);
            if ($now < $buka || $now > $buka + aturan_room($r)['responseWindowMs']
                || isset($data['respons'][$saya][$index])) continue;
            $scope = implode(':', ['checkin', session_id(), $saya, $id, $r['waktu_mulai'], $index, $buka]);
            $room['checkInKey'] = hash_hmac('sha256', $scope, kunci_expo());
            break;
        }
    }
    if ($r['status'] === 'menunggu' && $r['uid_pembuat'] === $saya && empty($room['guestUid'])) {
        $room['invitePin'] = pin_room($r['id_room']);
    }
    return $room;
}

function aksi_atur_durasi(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    wajib_host($r, $saya);
    wajib_lobi($r);
    $durasi = param($in, 'p_durasi', 'int');
    if (!in_array($durasi, aturan_room($r)['durationsMin'], true)) {
        gagal('invalid-argument', 'Durasi tidak tersedia.');
    }
    q('UPDATE room SET durasi_menit = ? WHERE id_room = ?', [$durasi, $r['id_room']]);
}

function aksi_simpan_notes(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    wajib_lobi($r);
    $isi = param($in, 'p_isi', 'string');
    $maks = aturan_room($r)['notesMaxLength'];
    if ($isi === null || mb_strlen(trim($isi)) < 1 || mb_strlen($isi) > $maks) {
        gagal('invalid-argument', "Notes harus 1 sampai $maks karakter.");
    }
    q('INSERT INTO notes_peserta (id_room, uid, isi) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE isi = VALUES(isi)',
        [$r['id_room'], $saya, $isi]);
}

function jumlah_notes(string $id): int
{
    return (int) q('SELECT COUNT(*) AS n FROM notes_peserta WHERE id_room = ?', [$id])->fetch()['n'];
}

function aksi_minta_mulai(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    wajib_host($r, $saya);
    wajib_lobi($r);
    if (tamu($r) === null || jumlah_notes($r['id_room']) < 2) {
        gagal('permission-denied', 'Lawan dan Notes 2/2 dibutuhkan sebelum mulai.');
    }
    q('UPDATE room SET mulai_diminta = TRUE WHERE id_room = ?', [$r['id_room']]);
}

function aksi_batal_mulai(array $in): void
{
    $r = room_peserta(id_room($in), uid_wajib());
    wajib_lobi($r);
    q('UPDATE room SET mulai_diminta = FALSE WHERE id_room = ?', [$r['id_room']]);
    q('UPDATE peserta_room SET siap = FALSE WHERE id_room = ?', [$r['id_room']]);
}

// Battle mulai begitu kedua pemain siap. Aman dipanggil berulang.
function mulai_jika_siap(string $id): void
{
    $r = ambil_room_baris($id, true);
    $now = sekarang_ms();
    if ($r['status'] !== 'menunggu' || !$r['mulai_diminta'] || $now > ke_ms($r['kedaluwarsa_pada'])) {
        return;
    }
    $siap = (int) q('SELECT COUNT(*) AS n FROM peserta_room WHERE id_room = ? AND siap', [$id])->fetch()['n'];
    if ($siap < 2 || jumlah_notes($id) < 2) {
        return;
    }
    q("UPDATE room SET status = 'berjalan', waktu_mulai = ? WHERE id_room = ?", [ke_waktu($now), $id]);
    // Toleransi dimulai di Arena, termasuk untuk pemain yang belum pernah mengirim detak.
    q('INSERT INTO kehadiran (id_room, uid, online, terakhir)
       SELECT id_room, uid, TRUE, ? FROM peserta_room WHERE id_room = ?
       ON DUPLICATE KEY UPDATE terakhir = ?', [ke_waktu($now), $id, ke_waktu($now)]);
    foreach (jadwal_check_in($r['durasi_menit'], aturan_room($r)) as $i => $offset) {
        q('INSERT INTO check_in (id_room, urutan, waktu_jadwal) VALUES (?, ?, ?)', [$id, $i + 1, ke_waktu($now + $offset)]);
    }
}

function aksi_konfirmasi_siap(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    wajib_lobi($r);
    if (!$r['mulai_diminta']) {
        gagal('permission-denied', 'Host belum menekan Mulai Adu Fokus.');
    }
    q('UPDATE peserta_room SET siap = TRUE WHERE id_room = ? AND uid = ?', [$r['id_room'], $saya]);
    mulai_jika_siap($r['id_room']);
}

function aksi_mulai_battle(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    wajib_host($r, $saya);
    mulai_jika_siap($r['id_room']);
}

function aksi_detak_kehadiran(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    $online = param($in, 'p_online', 'bool');
    if ($online === null) gagal('invalid-argument', 'Status kehadiran wajib diisi.');
    if ($r['status'] === 'menunggu') wajib_lobi($r);
    $now = sekarang_ms();
    if ($r['status'] === 'selesai' || selesaikan($r, $now)) {
        return;
    }
    // visibilitychange dan pagehide bisa sama-sama mengirim offline untuk satu kali putus.
    if (!$online && $r['status'] === 'berjalan') {
        $lama = q('SELECT online, terakhir FROM kehadiran WHERE id_room = ? AND uid = ?', [$r['id_room'], $saya])->fetch();
        if ($lama && (!$lama['online'] || $now - ke_ms($lama['terakhir']) > aturan_room($r)['staleMs'])) {
            return;
        }
    }
    q('INSERT INTO kehadiran (id_room, uid, online, terakhir) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE online = VALUES(online), terakhir = VALUES(terakhir)',
        [$r['id_room'], $saya, $online ? 1 : 0, ke_waktu($now)]);
}

function aksi_jawab_check_in(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    $urutan = (param($in, 'p_indeks', 'int') ?? -1) + 1;
    $now = sekarang_ms();
    $c = q('SELECT waktu_jadwal FROM check_in WHERE id_room = ? AND urutan = ?', [$r['id_room'], $urutan])->fetch();
    $buka = $c ? ke_ms($c['waktu_jadwal']) : null;
    $sudah = q('SELECT 1 FROM respons_check_in WHERE id_room = ? AND urutan = ? AND uid = ?', [$r['id_room'], $urutan, $saya])->fetch();
    if ($r['status'] !== 'berjalan' || $buka === null || $now < $buka
        || $now > $buka + aturan_room($r)['responseWindowMs'] || $sudah) {
        gagal('permission-denied', 'Waktu menjawab Check-In sudah lewat.');
    }
    q('INSERT INTO respons_check_in (id_room, urutan, uid, waktu_respons) VALUES (?, ?, ?, ?)',
        [$r['id_room'], $urutan, $saya, ke_waktu($now)]);
}

// Keluar dari Arena: kalah. Bila wasit ternyata sudah memutus lebih dulu, hasil itu yang berlaku.
function aksi_keluar_battle(array $in): void
{
    $saya = uid_wajib();
    $r = room_peserta(id_room($in), $saya);
    if ($r['status'] === 'selesai') {
        gagal('already-exists', 'Hasil battle sudah tercatat.');
    }
    if ($r['status'] !== 'berjalan') {
        gagal('permission-denied', 'Battle tidak sedang berjalan.');
    }
    $now = sekarang_ms();
    if (selesaikan($r, $now)) {
        return; // Hasil baru harus ikut commit.
    }
    tulis_hasil($r['id_room'], [
        'at' => $now,
        'outcome' => 'win', 'reason' => 'forfeit', 'winnerUid' => lawan($r['id_room'], $saya), 'loserUid' => $saya,
    ]);
}

// Klien meminta wasit menilai. Galat bila belum ada keputusan.
function aksi_klaim_hasil(array $in): void
{
    $r = room_peserta(id_room($in), uid_wajib());
    if ($r['status'] === 'selesai') {
        gagal('already-exists', 'Hasil battle sudah tercatat.');
    }
    if (!selesaikan($r, sekarang_ms())) {
        gagal('permission-denied', 'Hasil belum memenuhi syarat.');
    }
}

// Riwayat battle milik pemanggil dalam bentuk users/{uid}/history (struktur-data.md), room demo tidak dihitung
function riwayat(string $saya, ?string $id = null, bool $terakhir = false): array
{
    $filter = $id === null ? '' : ' AND r.id_room = ?';
    if ($terakhir) $filter .= ' ORDER BY r.waktu_selesai DESC, r.id_room DESC LIMIT 1';
    $baris = q("SELECT r.id_room, r.waktu_mulai, r.waktu_selesai, r.durasi_menit, p.hasil, p.poin_didapat, lawan.nama AS nama_lawan
        FROM peserta_room p
        JOIN room r ON r.id_room = p.id_room
        LEFT JOIN peserta_room pl ON pl.id_room = p.id_room AND pl.uid <> p.uid
        LEFT JOIN pengguna lawan ON lawan.uid = pl.uid
        WHERE p.uid = ? AND r.status = 'selesai' AND r.mode = 'normal' $filter",
        $id === null ? [$saya] : [$saya, $id])->fetchAll();
    $hasil = [];
    foreach ($baris as $b) {
        $mulai = ke_ms($b['waktu_mulai']);
        $selesai = ke_ms($b['waktu_selesai']);
        $hasil[$b['id_room']] = [
            'delta' => $b['poin_didapat'],
            'outcome' => ['menang' => 'win', 'kalah' => 'loss'][$b['hasil']] ?? 'draw',
            'focusMin' => intdiv(min($selesai, $mulai + $b['durasi_menit'] * 60000) - $mulai, 60000),
            'opponentName' => $b['nama_lawan'] ?? 'Lawan',
            'at' => $selesai,
        ];
    }
    return $hasil;
}

function selesaikan_tertunda(string $saya): void
{
    // Battle yang ditinggal kedua pemain tidak pernah dinilai karena tidak ada yang membuka room; nilai sekarang
    $berjalan = q("SELECT r.id_room FROM room r JOIN peserta_room p ON p.id_room = r.id_room
        WHERE p.uid = ? AND r.status = 'berjalan' ORDER BY r.id_room", [$saya])->fetchAll();
    foreach ($berjalan as $b) {
        $r = ambil_room_baris($b['id_room'], true);
        if ($r) selesaikan($r, sekarang_ms());
    }
}

function aksi_riwayat_saya(array $in): object
{
    $saya = uid_wajib();
    selesaikan_tertunda($saya);
    return (object) riwayat($saya);
}

// Satu respons berukuran tetap, termasuk ketika riwayat sudah panjang.
function aksi_profil_saya(array $in): array
{
    $uid = uid_wajib();
    selesaikan_tertunda($uid);
    $duel = q("SELECT SUM(p.poin_didapat) AS duelPoints,
        SUM(LEAST(r.durasi_menit, TIMESTAMPDIFF(MINUTE, r.waktu_mulai, r.waktu_selesai))) AS duelFocusMin,
        SUM(p.hasil = 'menang') AS wins, SUM(p.hasil = 'kalah') AS losses, SUM(p.hasil = 'seri') AS draws
        FROM peserta_room p JOIN room r ON r.id_room = p.id_room
        WHERE p.uid = ? AND r.status = 'selesai' AND r.mode = 'normal'", [$uid])->fetch();
    $solo = q('SELECT SUM(poin_didapat) AS soloPoints, SUM(menit_fokus) AS soloFocusMin
        FROM sesi_mandiri WHERE uid = ?', [$uid])->fetch();
    $last = riwayat($uid, null, true);
    $roomId = array_key_first($last);
    return array_map('intval', $duel + $solo) + [
        'name' => data_akun($uid)['name'],
        'lastMatch' => $roomId === null ? null : ['roomId' => $roomId] + $last[$roomId],
    ];
}

// Poin pemanggil untuk room ini (ditulis server saat hasil). Null untuk room demo.
function aksi_poin_room(array $in): ?array
{
    $saya = uid_wajib();
    $id = id_room($in);
    $r = room_peserta($id, $saya);
    if ($r['status'] !== 'selesai') {
        gagal('permission-denied', 'Battle belum selesai.');
    }
    return riwayat($saya, $id)[$id] ?? null;
}

// Poin periode menentukan posisi. Gelar selalu mengikuti total pada profil.
function aksi_peringkat(array $in): array
{
    $uid = uid_wajib();
    $period = $in['period'] ?? 'week';
    if (!in_array($period, ['week', 'all'], true)) gagal('invalid-argument', 'Periode tidak valid.');
    $week = new DateTimeImmutable('monday this week midnight', new DateTimeZone('Asia/Jakarta'));
    $start = $period === 'week' ? gmdate('Y-m-d H:i:s', $week->getTimestamp()) : '1000-01-01 00:00:00';
    $rows = q("WITH sesi AS (
        SELECT p.uid, p.poin_didapat AS poin, r.waktu_selesai AS akhir,
            LEAST(r.durasi_menit, TIMESTAMPDIFF(MINUTE, r.waktu_mulai, r.waktu_selesai)) AS menit
        FROM peserta_room p JOIN room r ON r.id_room = p.id_room
        WHERE r.mode = 'normal' AND r.status = 'selesai'
        UNION ALL
        SELECT uid, poin_didapat, waktu_selesai, menit_fokus FROM sesi_mandiri
    ), total AS (
        SELECT uid, SUM(poin) AS sepanjang, SUM(IF(akhir >= ?, poin, 0)) AS skor,
            SUM(IF(akhir >= ?, menit, 0)) AS fokus
        FROM sesi GROUP BY uid HAVING skor > 0
    ), urutan AS (
        SELECT *, ROW_NUMBER() OVER (ORDER BY skor DESC, fokus DESC, uid) AS posisi FROM total
    )
    SELECT u.nama, t.posisi, t.skor, t.sepanjang, t.uid = ? AS saya
    FROM urutan t JOIN pengguna u ON u.uid = t.uid
    WHERE t.posisi <= 50 OR t.uid = ? ORDER BY t.posisi", [$start, $start, $uid, $uid]);
    $top = [];
    $me = null;
    foreach ($rows as $r) {
        $entry = [
            'rank' => (int) $r['posisi'],
            'name' => $r['saya'] ? 'Kamu' : (str_contains($r['nama'], '@') ? 'Pemain' : explode(' ', trim($r['nama']))[0]),
            'points' => (int) $r['skor'],
            'total' => (int) $r['sepanjang'],
        ];
        if ($r['saya']) $me = $entry;
        if ($entry['rank'] <= 50) $top[] = $entry;
    }
    return ['top' => $top, 'me' => $me, 'weekStart' => $week->getTimestamp() * 1000];
}
