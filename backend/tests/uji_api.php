<?php
// Uji back-end PHP langsung ke database (tanpa HTTP): alur aksi API, lalu room acak untuk uji kesetaraan wasit.
// Jalankan dari folder proyek (data uji dihapus lagi di akhir):
//   FB_TEST_DB=1 php backend/tests/uji_api.php /tmp/kasus-wasit.json
//   node backend/tests/uji-wasit.mjs /tmp/kasus-wasit.json
// Di MAMP pakai PHP bawaan MAMP, misalnya /Applications/MAMP/bin/php/php8.2.0/bin/php.
// Menulis dan menghapus data di database uji: tolak bila dibuka lewat peramban
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
require_once __DIR__ . '/database_uji.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/reset.php';
require_once __DIR__ . '/../lib/kirim-reset.php';
require_once __DIR__ . '/../lib/wasit.php';
require_once __DIR__ . '/../lib/room.php';
require_once __DIR__ . '/../lib/solo.php';

$lolos = 0;
function ok(string $label): void { global $lolos; $lolos++; echo "ok $label\n"; }
function cek($syarat, string $pesan = 'gagal'): void { if (!$syarat) throw new Exception($pesan); }
function sama($a, $b, string $pesan = ''): void
{
    if (json_encode($a) !== json_encode($b)) throw new Exception("$pesan\n  dapat: " . json_encode($a) . "\n  harus: " . json_encode($b));
}

// Memanggil aksi sebagai $uid dalam satu transaksi, seperti api/index.php. Hasil dikonversi lewat JSON.
function sebagai(?string $uid, string $aksi, array $in = [])
{
    $GLOBALS['uid'] = $uid;
    mulai_transaksi($aksi);
    try {
        $hasil = ('aksi_' . $aksi)($in);
        db()->commit();
        return json_decode(json_encode($hasil), true);
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}
function harus_gagal(string $kode, callable $fn): void
{
    try { $fn(); } catch (GalatApi $e) { cek($e->kode === $kode, "kode {$e->kode}, harus $kode: " . $e->getMessage()); return; }
    throw new Exception("harus gagal dengan $kode");
}
function pengguna(string $nama): string
{
    $uid = id_acak(28);
    q('INSERT INTO pengguna (uid, nama, email, kata_sandi, dibuat_pada) VALUES (?, ?, ?, ?, ?)',
        [$uid, $nama, $uid . '@uji.test', password_hash('rahasia', PASSWORD_DEFAULT), ke_waktu(sekarang_ms() - 86400000)]);
    return $uid;
}
$readOnly = fopen(__FILE__, 'r');
harus_gagal('unavailable', fn () => storeAttemptCount($readOnly, '1'));
fclose($readOnly);

$plan = ['jadwal' => [[240000]], 'fokus' => 15];
foreach ([238999 => false, 239000 => true, 260000 => true, 261500 => true, 261501 => false] as $at => $accepted) {
    sama(soloPosition($plan, 0, $at)['aktif'], $accepted ? ['0-0'] : []);
}

// Menggeser kolom waktu sebuah baris sebanyak $ms ke masa lalu
function mundur(string $tabel, string $kolom, int $ms, string $where, array $param): void
{
    q("UPDATE $tabel SET $kolom = $kolom - INTERVAL ? MICROSECOND WHERE $where", array_merge([$ms * 1000], $param));
}

// Battle 15 menit yang sudah berjalan sejak $mulai (ms). Satu Check-In di menit ke-4; $jawab = uid yang menjawabnya;
// $detak = uid => waktu detak terakhir (ms). Ditulis langsung ke tabel, seperti kasus acak di bawah.
function battle_tersusun(string $host, string $tamu, int $mulai, array $jawab, array $detak): string
{
    $id = sebagai($host, 'buat_room', ['p_durasi' => 15, 'p_mode' => 'normal']);
    q('INSERT INTO peserta_room (id_room, uid, bergabung_pada) VALUES (?, ?, ?)', [$id, $tamu, ke_waktu($mulai)]);
    q("UPDATE room SET status = 'berjalan', waktu_mulai = ? WHERE id_room = ?", [ke_waktu($mulai), $id]);
    q('INSERT INTO check_in VALUES (?, 1, ?)', [$id, ke_waktu($mulai + 240000)]);
    foreach ($jawab as $u) {
        q('INSERT INTO respons_check_in VALUES (?, 1, ?, ?)', [$id, $u, ke_waktu($mulai + 245000)]);
    }
    foreach ($detak as $u => $waktu) {
        q('INSERT INTO kehadiran VALUES (?, ?, 1, ?)', [$id, $u, ke_waktu($waktu)]);
    }
    return $id;
}

// Lepaskan kunci penulis tepat ketika pembaca hendak mengunci room.
// Urutan ini menguji snapshot lama tanpa bergantung pada sleep atau kecepatan mesin.
class CommitBeforeLock extends PDOStatement
{
    protected function __construct(private PDO $writer, private string $id) {}

    public function execute(?array $params = null): bool
    {
        if ($this->writer->inTransaction() && $params === [$this->id] && str_contains($this->queryString, 'FOR UPDATE')) {
            $this->writer->commit();
        }
        return parent::execute($params);
    }
}

function uji_jawaban_bersamaan(string $host, string $guest, string $action): void
{
    $start = sekarang_ms() - 300000;
    $id = battle_tersusun($host, $guest, $start, [$host], []);
    $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4';
    $writer = new PDO($dsn, DB_USER, DB_PASS);
    $writer->beginTransaction();
    try {
        $writer->prepare('SELECT id_room FROM room WHERE id_room = ? FOR UPDATE')->execute([$id]);
        $writer->prepare('INSERT INTO respons_check_in VALUES (?, 1, ?, ?)')
            ->execute([$id, $guest, ke_waktu($start + 240000 + aturan('normal')['responseWindowMs'])]);
        db()->setAttribute(PDO::ATTR_STATEMENT_CLASS, [CommitBeforeLock::class, [$writer, $id]]);
        $result = sebagai($host, $action, ['p_id' => $id]);
        cek(!$writer->inTransaction(), 'pembaca harus mengunci room');
        if ($action === 'ambil_room') {
            cek(isset($result['responses'][$guest][0]) && !isset($result['result']));
        } else {
            cek(!isset($result[$id]));
        }
        sama(ambil_room_baris($id)['status'], 'berjalan', $action);
    } finally {
        db()->setAttribute(PDO::ATTR_STATEMENT_CLASS, [PDOStatement::class]);
        if ($writer->inTransaction()) $writer->rollBack();
    }
}

$A = pengguna('Gusti'); $B = pengguna('Naufal'); $C = pengguna('Naqa');
try {
    putenv('RESET_ENABLED=1');
    putenv('RESET_PULSE=/tmp/fb-belum-hidup-' . id_acak());
    harus_gagal('reset-unavailable', fn () => sebagai(null, 'minta_reset', ['email' => "$A@uji.test"]));
    putenv('RESET_PULSE');
    putenv('RESEND_API_KEY=local-test');
    sebagai(null, 'minta_reset', ['email' => "$A@uji.test"]);
    try {
        sendNextReset(function ($email, $url) use (&$awal) {
            $awal = $url;
            throw new RuntimeException('simulasi berhenti');
        });
        cek(false);
    } catch (RuntimeException $e) { sama($e->getMessage(), 'simulasi berhenti'); }
    sebagai(null, 'minta_reset', ['email' => "$C@uji.test"]);
    cek(sendNextReset(function ($email) use ($C) { sama($email, "$C@uji.test"); return false; }));
    cek(!sendNextReset(fn () => true));
    q('UPDATE pengguna SET reset_berikut = NOW(3) WHERE uid = ?', [$A]);
    cek(sendNextReset(function ($email, $url) use ($awal) { cek($awal === $url); return true; }));
    q('UPDATE pengguna SET reset_berikut = NOW(3) WHERE uid = ?', [$C]);
    cek(sendNextReset(fn () => true));
    ok('klaim reset pulih, payload stabil dan akun lain tidak tertahan');
    q('UPDATE pengguna SET reset_diminta = NOW(3), reset_coba = 0, reset_hash = NULL WHERE uid = ?', [$C]);
    for ($attempt = 1; $attempt <= 5; $attempt++) {
        q('UPDATE pengguna SET reset_berikut = NOW(3) WHERE uid = ?', [$C]);
        cek(sendNextReset(fn () => false));
    }
    cek(!sendNextReset(fn () => true));
    sama((int) q('SELECT reset_coba FROM pengguna WHERE uid = ?', [$C])->fetchColumn(), 5);
    ok('berhenti setelah lima kegagalan');
    $alamat = ['email' => "$B@uji.test"];
    sebagai(null, 'minta_reset', ['email' => 'tidak-ada@example.test']);
    cek(!sendNextReset(fn () => true));
    cek(is_int(sebagai(null, 'minta_reset', $alamat)['serverNow']));
    cek(sendNextReset(function ($tujuan, $url) use (&$token, $alamat) {
        sama($tujuan, $alamat['email']);
        $token = explode('#token=', $url)[1];
        return true;
    }));
    cek(is_int(sebagai(null, 'minta_reset', $alamat)['serverNow']));
    cek(!sendNextReset(fn () => true));
    $ubah = ['token' => $token, 'password' => 'sandi-baru-lulus'];
    harus_gagal('reset-invalid', fn () => sebagai(null, 'reset_sandi', ['token' => str_repeat('0', 64)] + $ubah));
    harus_gagal('invalid-argument', fn () => sebagai(null, 'reset_sandi', ['password' => 'lama123'] + $ubah));
    cek(is_int(sebagai(null, 'reset_sandi', $ubah)['serverNow']));
    harus_gagal('reset-invalid', fn () => sebagai(null, 'reset_sandi', $ubah));
    sama(aksi_masuk($alamat + $ubah)['uid'], $B);
    sama((int) q('SELECT versi_sesi FROM pengguna WHERE uid = ?', [$B])->fetchColumn(), 1);
    cek(is_int(sebagai(null, 'minta_reset', $alamat)['serverNow']));
    cek(sendNextReset(function ($email, $url) use (&$ubah) {
        $ubah['token'] = explode('#token=', $url)[1];
        return true;
    }));
    q('UPDATE pengguna SET reset_diminta = NOW() - INTERVAL 16 MINUTE WHERE uid = ?', [$B]);
    harus_gagal('reset-invalid', fn () => sebagai(null, 'reset_sandi', $ubah));
    ok('reset sandi, pembatasan, versi sesi, token sekali pakai dan kedaluwarsa');

    // ---------- Akun ----------
    $_SESSION = [];
    harus_gagal('auth/invalid-email', fn () => aksi_daftar(['name' => 'X', 'email' => 'bukan-email', 'password' => 'rahasia']));
    harus_gagal('invalid-argument', fn () => aksi_daftar(['name' => 'X', 'email' => 'x@uji.test', 'password' => '123']));
    foreach (["abc\0def", 'ééé', str_repeat('a', 14), str_repeat('a', 73)] as $sandi) {
        harus_gagal('invalid-argument', fn () => aksi_daftar(['name' => 'X', 'email' => 'x@uji.test', 'password' => $sandi]));
    }
    harus_gagal('auth/email-already-in-use', fn () => aksi_daftar(['name' => 'X', 'email' => "$A@uji.test", 'password' => 'rahasia-panjang']));
    harus_gagal('auth/invalid-credential', fn () => aksi_masuk(['email' => "$A@uji.test", 'password' => 'salah']));
    harus_gagal('auth/not-signed-in', fn () => sebagai(null, 'buat_room'));
    sama(sebagai($A, 'nama_pengguna', ['p_uid' => $A]), 'Gusti');
    harus_gagal('not-found', fn () => sebagai($A, 'nama_pengguna', ['p_uid' => $B]));
    ok('akun: validasi, sandi salah, wajib masuk');

    // 5 kali salah, lalu sandi yang benar pun ditolak sampai jendela habis
    for ($i = 0; $i < MASUK_MAKS_GAGAL; $i++) {
        harus_gagal('auth/invalid-credential', fn () => aksi_masuk(['email' => "$C@uji.test", 'password' => 'salah']));
    }
    harus_gagal('auth/too-many-requests', fn () => aksi_masuk(['email' => "$C@uji.test", 'password' => 'rahasia']));
    unlink(berkas_percobaan("$C@uji.test"));
    harus_gagal('auth/invalid-credential', fn () => aksi_masuk(['email' => "$C@uji.test", 'password' => 'salah'])); ok('batas percobaan masuk');

    // ---------- Alur room ----------
    $expired = sebagai($A, 'buat_room', ['p_mode' => 'demo']);
    sama(q('SELECT status FROM status_room WHERE id_room = ?', [$expired])->fetchColumn(), 'menunggu');
    mundur('room', 'kedaluwarsa_pada', aturan('demo')['roomTtlMs'] + 1000, 'id_room = ?', [$expired]);
    sama(q('SELECT status FROM status_room WHERE id_room = ?', [$expired])->fetchColumn(), 'kedaluwarsa');
    sama(sebagai($A, 'ambil_room', ['p_id' => $expired]), null);
    sama(sebagai($B, 'buka_room', ['p_id' => $expired]), 'invalid');
    harus_gagal('permission-denied', fn () => sebagai($A, 'simpan_notes', ['p_id' => $expired, 'p_isi' => 'Uji']));
    sama(ambil_room_baris($expired)['status'], 'menunggu');
    ok('lobi kedaluwarsa tidak aktif dan riwayat tetap utuh');
    $id = sebagai($A, 'buat_room', ['p_durasi' => 25, 'p_mode' => 'normal']);
    cek(strlen($id) === 20);
    harus_gagal('invalid-argument', fn () => sebagai($A, 'buat_room', ['p_durasi' => 30, 'p_mode' => 'normal'])); ok('durasi 30 ditolak');
    sama(sebagai($B, 'buka_room', ['p_id' => $id, 'p_pin' => pin_room($id)]), 'guest_lobby');
    sama(sebagai($B, 'buka_room', ['p_id' => $id]), 'guest_lobby');
    sama(sebagai($A, 'buka_room', ['p_id' => $id]), 'host_lobby');
    sama(sebagai($C, 'buka_room', ['p_id' => $id]), 'full'); ok('tamu bergabung, orang ketiga penuh');
    sama(sebagai($C, 'buka_room', ['p_id' => 'tidakada']), 'invalid');
    sama(sebagai($A, 'nama_pengguna', ['p_uid' => $B]), 'Naufal');
    harus_gagal('permission-denied', fn () => sebagai($C, 'ambil_room', ['p_id' => $id]));
    harus_gagal('permission-denied', fn () => bentuk_room($id, $C));
    harus_gagal('not-found', fn () => sebagai($C, 'nama_pengguna', ['p_uid' => $A]));
    ok('detail room dan nama lawan hanya untuk peserta');

    harus_gagal('permission-denied', fn () => sebagai($B, 'atur_durasi', ['p_id' => $id, 'p_durasi' => 45]));
    sebagai($A, 'atur_durasi', ['p_id' => $id, 'p_durasi' => 15]);
    harus_gagal('permission-denied', fn () => sebagai($A, 'minta_mulai', ['p_id' => $id]));
    harus_gagal('invalid-argument', fn () => sebagai($A, 'simpan_notes', ['p_id' => $id, 'p_isi' => '   ']));
    harus_gagal('invalid-argument', fn () => sebagai($A, 'simpan_notes', ['p_id' => $id, 'p_isi' => str_repeat('x', 141)]));
    sebagai($A, 'simpan_notes', ['p_id' => $id, 'p_isi' => 'Traktir es teh.']);
    sebagai($B, 'simpan_notes', ['p_id' => $id, 'p_isi' => 'Bersihkan meja lab.']);
    $roomB = sebagai($B, 'ambil_room', ['p_id' => $id]);
    sama($roomB['notes'], [$B => 'Bersihkan meja lab.'], 'Notes lawan tidak terbaca');
    sama(count($roomB['notesSet']), 2); ok('Notes rahasia, notesSet terlihat');

    harus_gagal('permission-denied', fn () => sebagai($B, 'konfirmasi_siap', ['p_id' => $id]));
    harus_gagal('permission-denied', fn () => sebagai($B, 'minta_mulai', ['p_id' => $id]));
    sebagai($A, 'minta_mulai', ['p_id' => $id]);
    sebagai($B, 'konfirmasi_siap', ['p_id' => $id]);
    sebagai($A, 'batal_mulai', ['p_id' => $id]);
    $roomB = sebagai($B, 'ambil_room', ['p_id' => $id]);
    cek($roomB['startRequested'] === false && !isset($roomB['ready'])); ok('Batal menghapus siap');
    sebagai($A, 'minta_mulai', ['p_id' => $id]);
    sebagai($A, 'konfirmasi_siap', ['p_id' => $id]);
    sebagai($A, 'detak_kehadiran', ['p_id' => $id, 'p_online' => false]);
    mundur('kehadiran', 'terakhir', 60000, 'id_room = ?', [$id]);
    sebagai($B, 'konfirmasi_siap', ['p_id' => $id]);
    sebagai($A, 'mulai_battle', ['p_id' => $id]); // aman dipanggil berulang
    $roomB = sebagai($B, 'ambil_room', ['p_id' => $id]);
    cek($roomB['battle']['startedAt'] > 0);
    $mulai = $roomB['battle']['startedAt'];
    sama([$roomB['presence'][$A]['lastSeen'], $roomB['presence'][$B]['lastSeen']], [$mulai, $mulai]);
    cek(!isset($roomB['result']));
    ok('detak lama dan detak kosong di Lobi mendapat toleransi penuh di Arena');
    $offsets = array_map(fn ($b) => ke_ms($b['waktu_jadwal']) - $mulai,
        q('SELECT waktu_jadwal FROM check_in WHERE id_room = ?', [$id])->fetchAll());
    cek(count($offsets) >= 1 && min($offsets) >= 240000 && max($offsets) <= 15 * 60000 - 60000);
    cek(!isset($roomB['battle']['checkIns']), 'jadwal Check-In yang belum dibuka tidak dikirim');
    ok('battle mulai, ' . count($offsets) . ' Check-In, jadwal tersembunyi');
    harus_gagal('permission-denied', fn () => sebagai($A, 'simpan_notes', ['p_id' => $id, 'p_isi' => 'ubah'])); ok('Notes terkunci saat battle');

    cek(!isset($roomB['checkInKey']), 'tidak ada penanda sebelum Check-In dibuka');
    // Geser jadwal supaya Check-In pertama terbuka sekarang
    q('UPDATE check_in SET waktu_jadwal = ? WHERE id_room = ? AND urutan = 1', [ke_waktu(sekarang_ms() - 2000), $id]);
    $terbuka = sebagai($B, 'ambil_room', ['p_id' => $id]);
    $terlihat = array_keys($terbuka['battle']['checkIns']);
    $keyA = sebagai($A, 'ambil_room', ['p_id' => $id])['checkInKey'];
    cek(strlen($keyA) === 64 && $terbuka['checkInKey'] !== $keyA);
    sama(sebagai($A, 'ambil_room', ['p_id' => $id])['checkInKey'], $keyA);
    sama($terlihat, [0], 'hanya Check-In yang sudah dibuka terkirim');
    sebagai($A, 'jawab_check_in', ['p_id' => $id, 'p_indeks' => 0]);
    cek(!isset(sebagai($A, 'ambil_room', ['p_id' => $id])['checkInKey']));
    sama(sebagai($B, 'ambil_room', ['p_id' => $id])['checkInKey'], $terbuka['checkInKey']);
    harus_gagal('permission-denied', fn () => sebagai($A, 'jawab_check_in', ['p_id' => $id, 'p_indeks' => 0]));
    harus_gagal('permission-denied', fn () => sebagai($C, 'jawab_check_in', ['p_id' => $id, 'p_indeks' => 0])); ok('jawab Check-In sekali, bukan peserta ditolak');
    sebagai($A, 'detak_kehadiran', ['p_id' => $id, 'p_online' => true]);
    sebagai($B, 'detak_kehadiran', ['p_id' => $id, 'p_online' => true]);
    harus_gagal('permission-denied', fn () => sebagai($A, 'klaim_hasil', ['p_id' => $id])); ok('klaim sebelum waktunya ditolak');

    // Battle sudah berjalan 6 dari 15 menit saat B keluar
    mundur('room', 'waktu_mulai', 6 * 60000, 'id_room = ?', [$id]);
    sebagai($B, 'keluar_battle', ['p_id' => $id]);
    harus_gagal('already-exists', fn () => sebagai($B, 'keluar_battle', ['p_id' => $id]));
    $roomA = sebagai($A, 'ambil_room', ['p_id' => $id]);
    $hasil = $roomA['result']; $hasil['at'] = 0;
    sama($hasil, ['outcome' => 'win', 'reason' => 'forfeit', 'winnerUid' => $A, 'loserUid' => $B, 'at' => 0]);
    $roomB = sebagai($B, 'ambil_room', ['p_id' => $id]);
    sama($roomB['notes'][$A], 'Traktir es teh.', 'yang kalah membaca Notes pemenang');
    cek(!isset($roomA['notes'][$B]), 'pemenang tidak membaca Notes yang kalah'); ok('keluar = kalah, Notes pemenang terbuka');
    harus_gagal('permission-denied', fn () => sebagai($C, 'poin_room', ['p_id' => $id]));
    $pa = sebagai($A, 'poin_room', ['p_id' => $id]); $pb = sebagai($B, 'poin_room', ['p_id' => $id]);
    sama([$pa['delta'], $pa['outcome'], $pa['opponentName']], [intdiv(30 * 6, 15), 'win', 'Naufal']);
    sama([$pb['delta'], $pb['outcome']], [intdiv(5 * 6, 15), 'loss']);
    sama(count(sebagai($A, 'riwayat_saya')), 1); ok('poin sebanding menit berjalan, riwayat dari server');

    // Keluar sebelum Check-In pertama dibuka: tanpa poin
    $awal = sebagai($A, 'buat_room', ['p_durasi' => 15, 'p_mode' => 'normal']);
    sebagai($C, 'buka_room', ['p_id' => $awal, 'p_pin' => pin_room($awal)]);
    sebagai($A, 'simpan_notes', ['p_id' => $awal, 'p_isi' => 'Traktir es teh.']);
    sebagai($C, 'simpan_notes', ['p_id' => $awal, 'p_isi' => 'Bayar parkir.']);
    sebagai($A, 'minta_mulai', ['p_id' => $awal]);
    sebagai($A, 'konfirmasi_siap', ['p_id' => $awal]);
    sebagai($C, 'konfirmasi_siap', ['p_id' => $awal]);
    sebagai($C, 'keluar_battle', ['p_id' => $awal]);
    sama([sebagai($A, 'poin_room', ['p_id' => $awal])['delta'], sebagai($C, 'poin_room', ['p_id' => $awal])['delta']], [0, 0]);
    ok('keluar sebelum Check-In pertama tidak berpoin');

    // Battle ditinggal kedua pemain dan waktunya habis: riwayat_saya menilainya (seri, waktu habis)
    $sebelum = count(sebagai($A, 'riwayat_saya'));
    $tinggal = sebagai($A, 'buat_room', ['p_durasi' => 15, 'p_mode' => 'normal']);
    sebagai($C, 'buka_room', ['p_id' => $tinggal, 'p_pin' => pin_room($tinggal)]);
    sebagai($A, 'simpan_notes', ['p_id' => $tinggal, 'p_isi' => 'Traktir es teh.']);
    sebagai($C, 'simpan_notes', ['p_id' => $tinggal, 'p_isi' => 'Bayar parkir.']);
    sebagai($A, 'minta_mulai', ['p_id' => $tinggal]);
    sebagai($A, 'konfirmasi_siap', ['p_id' => $tinggal]);
    sebagai($C, 'konfirmasi_siap', ['p_id' => $tinggal]);
    mundur('room', 'waktu_mulai', 20 * 60000, 'id_room = ?', [$tinggal]);
    sama(q('SELECT status FROM room WHERE id_room = ?', [$tinggal])->fetch()['status'], 'berjalan');
    sama(sebagai($B, 'buka_room', ['p_id' => $tinggal]), 'full');
    harus_gagal('permission-denied', fn () => sebagai($B, 'ambil_room', ['p_id' => $tinggal]));
    sama(ambil_room_baris($tinggal)['status'], 'berjalan', 'orang ketiga tidak memicu wasit');
    sama(count(sebagai($A, 'riwayat_saya')), $sebelum + 1);
    $poinAwal = sebagai($A, 'profil_saya')['duelPoints'];
    sebagai($C, 'riwayat_saya');
    sama(sebagai($A, 'profil_saya')['duelPoints'], $poinAwal);
    sama(q('SELECT status FROM room WHERE id_room = ?', [$tinggal])->fetch()['status'], 'selesai'); ok('battle ditinggal ditutup saat riwayat dibuka');

    // Waktu berakhir = saat hasil pasti, bukan saat dinilai (aturan anti farming 1 Des). Dinilai belasan menit setelahnya.
    $toleransi = aturan('normal')['disconnectToleranceMs'];
    $poinMenang = aturan('normal')['points']['win'];
    $poinKalah = aturan('normal')['points']['lose'];
    $selesaiPada = fn ($rid) => ke_ms(q('SELECT waktu_selesai FROM room WHERE id_room = ?', [$rid])->fetch()['waktu_selesai']);

    // Kedua pemain pergi 20 detik setelah mulai, jauh sebelum Check-In pertama: seri, tanpa poin
    $m1 = sekarang_ms() - 30 * 60000;
    $kosong = battle_tersusun($A, $C, $m1, [], [$A => $m1 + 20000, $C => $m1 + 20000]);
    sebagai($A, 'ambil_room', ['p_id' => $kosong]);
    sama($selesaiPada($kosong), $m1 + 20000 + $toleransi, 'selesai saat putusnya pasti');
    sama([sebagai($A, 'poin_room', ['p_id' => $kosong])['delta'], sebagai($C, 'poin_room', ['p_id' => $kosong])['delta']], [0, 0]);

    // Lawan putus di menit ke-6 setelah Check-In pertama dijawab, dinilai di menit ke-14: poin untuk 6 menit
    $m2 = sekarang_ms() - 14 * 60000;
    $putus = battle_tersusun($A, $C, $m2, [$A, $C], [$A => sekarang_ms(), $C => $m2 + 6 * 60000]);
    sebagai($A, 'ambil_room', ['p_id' => $putus]);
    $menang = sebagai($A, 'poin_room', ['p_id' => $putus]);
    sama([$menang['delta'], $menang['focusMin'], $menang['at']], [intdiv($poinMenang * 6, 15), 6, $m2 + 6 * 60000 + $toleransi]);
    sama(sebagai($C, 'poin_room', ['p_id' => $putus])['delta'], intdiv($poinKalah * 6, 15));

    // Room lama yang masih memakai detak Lobi mendapat toleransi sejak Arena mulai.
    $m3 = sekarang_ms() - 14 * 60000;
    $mati = battle_tersusun($A, $C, $m3, [$A], [$A => sekarang_ms(), $C => $m3 - 120000]);
    sebagai($A, 'ambil_room', ['p_id' => $mati]);
    sama($selesaiPada($mati), $m3 + $toleransi, 'putus dihitung dari awal Arena');
    $akhir3 = sebagai($A, 'poin_room', ['p_id' => $mati]);
    sama([$akhir3['delta'], $akhir3['focusMin']], [0, 0]);
    ok('poin dihitung sampai hasil pasti, bukan sampai dinilai');

    $now = sekarang_ms();
    $lama = $now - $toleransi - 1000;
    foreach (['ambil_room', 'detak_kehadiran'] as $pertama) {
        $rid = battle_tersusun($A, $B, $now - 60000, [], [$A => $lama, $B => $now]);
        $in = ['p_id' => $rid, 'p_online' => true];
        sebagai($A, $pertama, $in);
        sebagai($A, 'detak_kehadiran', $in);
        $room = sebagai($B, 'ambil_room', $in);
        sama([$room['result']['reason'], $room['result']['loserUid'], $room['presence'][$A]['lastSeen']],
            ['disconnect', $A, $lama], $pertama);
    }
    $rid = battle_tersusun($A, $B, $now - 60000, [], [$A => $lama, $B => $lama]);
    sebagai($B, 'detak_kehadiran', ['p_id' => $rid, 'p_online' => true]);
    sama(sebagai($A, 'ambil_room', ['p_id' => $rid])['result'],
        ['outcome' => 'draw', 'reason' => 'disconnect', 'at' => $lama + $toleransi]);
    ok('urutan detak dan polling tidak mengubah hasil, termasuk kedua pemain putus');

    $rid = battle_tersusun($A, $B, $now - 60000, [], [$A => $lama, $B => $now]);
    $batas = $lama + $toleransi;
    sama(nilai_battle($rid, $batas - 1), null);
    sama(nilai_battle($rid, $batas), null);
    sama(nilai_battle($rid, $batas + 1)['loserUid'], $A);
    sebagai($B, 'ambil_room', ['p_id' => $rid]);
    $rid = battle_tersusun($A, $B, $now - 300000, [$A], []);
    $batas = $now - 300000 + 240000 + aturan('normal')['responseWindowMs'];
    sama(nilai_battle($rid, $batas - 1), null);
    sama(nilai_battle($rid, $batas), null);
    sama(nilai_battle($rid, $batas + 1)['loserUid'], $B);
    ok('putusan baru berlaku satu milidetik setelah toleransi atau batas jawab');

    // Jangan memanggil ambil_room atau riwayat_saya sebelum memeriksa commit.
    sebagai($A, 'keluar_battle', ['p_id' => $rid]);
    sama(ambil_room_baris($rid)['alasan_hasil'], 'check_in_terlewat');
    sama($selesaiPada($rid), $batas);
    $entry = sebagai($A, 'poin_room', ['p_id' => $rid]);
    sama([$entry['outcome'], $entry['delta']], ['win', intdiv($poinMenang * 4, 15)]);
    harus_gagal('already-exists', fn () => sebagai($A, 'keluar_battle', ['p_id' => $rid]));
    ok('keluar setelah batas Check-In menyimpan putusan dan poin tanpa polling');

    uji_jawaban_bersamaan($A, $B, 'ambil_room');
    uji_jawaban_bersamaan($A, $B, 'riwayat_saya');
    ok('dua koneksi: ambil_room dan riwayat_saya melihat jawaban yang baru di-commit');

    $demo = sebagai($A, 'buat_room', ['p_mode' => 'demo']);
    $demoRoom = sebagai($A, 'ambil_room', ['p_id' => $demo]);
    sama([$demoRoom['meta']['durationMin'], $demoRoom['meta']['mode']], [3, 'demo']); ok('room demo 3 menit');

    // Waktu habis lewat klaim_hasil: seri, poin seri untuk keduanya
    $tu = sebagai($A, 'buat_room', ['p_durasi' => 15, 'p_mode' => 'normal']);
    $now = sekarang_ms();
    q('INSERT INTO peserta_room (id_room, uid, bergabung_pada) VALUES (?, ?, ?)', [$tu, $B, ke_waktu($now)]);
    q("UPDATE room SET status = 'berjalan', waktu_mulai = ? WHERE id_room = ?", [ke_waktu($now - 16 * 60000), $tu]);
    q('INSERT INTO check_in VALUES (?, 1, ?)', [$tu, ke_waktu($now - 12 * 60000)]);
    foreach ([$A, $B] as $u) q('INSERT INTO respons_check_in VALUES (?, 1, ?, ?)', [$tu, $u, ke_waktu($now - 12 * 60000 + 5000)]);
    sebagai($B, 'klaim_hasil', ['p_id' => $tu]);
    $tuRoom = sebagai($A, 'ambil_room', ['p_id' => $tu]);
    sama([$tuRoom['result']['outcome'], $tuRoom['result']['reason']], ['draw', 'timeup']);
    sama(sebagai($B, 'poin_room', ['p_id' => $tu])['delta'], 15);
    sama(sebagai($A, 'poin_room', ['p_id' => $tu])['focusMin'], 15); ok('waktu habis = seri, menit fokus dibatasi durasi');

    // ---------- Sesi mandiri ----------
    $MIN = 60000;
    // Verifikasi sesi baru, jeda, pencatatan sekali dan ID pengambilalihan yang sudah basi.
    $uji = sebagai($C, 'mulai_sesi_mandiri', ['p_teknik' => 'long', 'p_check_in' => false]);
    mundur('sesi_mandiri_berjalan', 'waktu_mulai', 55 * $MIN, 'uid = ?', [$C]);
    $lewati = ['p_id' => $uji['id'], 'p_aksi' => 'lewati', 'p_key' => '2'];
    $lanjut = sebagai($C, 'update_mandiri', $lewati);
    sama(sebagai($C, 'update_mandiri', $lewati), $lanjut);
    $resumed = sebagai($C, 'mulai_sesi_mandiri', ['p_teknik' => 'block', 'p_check_in' => true, 'p_lanjut' => $uji['id']]);
    sama($resumed['technique'], 'long');
    sama($resumed['starts'][2], $lanjut);
    sama($resumed['checkIn'], false);
    harus_gagal('invalid-argument', fn () => sebagai($C, 'update_mandiri', $lewati));
    harus_gagal('solo-ended', fn () => sebagai($C, 'update_mandiri', ['p_id' => $uji['id'], 'p_aksi' => 'waktu']));
    cek(sebagai($C, 'update_mandiri', ['p_id' => $resumed['id'], 'p_aksi' => 'waktu']) >= $resumed['serverNow']);
    $uji = $resumed;
    $rekap = ['p_id' => $uji['id'], 'p_selesai' => $lanjut, 'p_penuh' => false, 'p_alasan' => 'manual'];
    harus_gagal('invalid-argument', fn () => sebagai($C, 'simpan_sesi_mandiri', $rekap + ['p_menit' => 55]));
    sama(sebagai($C, 'simpan_sesi_mandiri', $rekap + ['p_menit' => 50]), $uji['id']);
    sama(sebagai($C, 'simpan_sesi_mandiri', $rekap + ['p_menit' => 50]), $uji['id']);
    $opsiC = ['p_teknik' => 'block', 'p_check_in' => true];
    $baru = sebagai($C, 'mulai_sesi_mandiri', $opsiC);
    sama(sebagai($C, 'mulai_sesi_mandiri', $opsiC + ['p_ganti' => $uji['id']])['conflict'], $baru['id']);
    $buka = $baru['checkIns'][0][0];
    mundur('sesi_mandiri_berjalan', 'waktu_mulai', $buka + 21000, 'uid = ?', [$C]);
    cek(sebagai($C, 'mulai_sesi_mandiri', $opsiC)['needsSummary']);
    $lewat = ['p_id' => $baru['id'], 'p_selesai' => $baru['startedAt'] - 21000, 'p_penuh' => false,
        'p_menit' => intdiv($buka, $MIN), 'p_alasan' => 'lewat_checkin'];
    sama(sebagai($C, 'simpan_sesi_mandiri', $lewat), $baru['id']);
    ok('jeda, Check-In terlewat, penyimpanan ulang dan konfirmasi penggantian sesi');
    $s1 = sebagai($A, 'mulai_sesi_mandiri', ['p_teknik' => 'pomodoro', 'p_check_in' => true]);
    mundur('sesi_mandiri_berjalan', 'waktu_mulai', 30 * $MIN, 'uid = ?', [$A]);
    $now = sebagai($A, 'waktu_server');
    $simpan = fn ($uid, $sid, $menit, $selesai, $penuh, $alasan) => sebagai($uid, 'simpan_sesi_mandiri',
        ['p_id' => $sid, 'p_menit' => $menit, 'p_selesai' => $selesai, 'p_penuh' => $penuh, 'p_alasan' => $alasan]);
    harus_gagal('invalid-argument', fn () => $simpan($A, $s1['id'], 31, $now, false, 'manual'));
    harus_gagal('invalid-argument', fn () => $simpan($A, $s1['id'], 20, $now + 60 * $MIN, false, 'manual'));
    harus_gagal('invalid-argument', fn () => $simpan($A, $s1['id'], 20, $now, true, 'manual'));
    harus_gagal('invalid-argument', fn () => $simpan($B, $s1['id'], 27, $now, false, 'keluar_tab'));
    harus_gagal('invalid-argument', fn () => $simpan($A, $s1['id'], 30, $now, false, 'manual'));
    harus_gagal('invalid-argument', fn () => $simpan($A, $s1['id'], 25, $now, false, 'manual'));
    // Jalur sesi yang sudah dimulai sebelum migrasi.
    q('UPDATE sesi_mandiri_berjalan SET rencana = NULL WHERE uid = ?', [$A]);
    $legacy = q('SELECT * FROM sesi_mandiri_berjalan WHERE uid = ?', [$A])->fetch();
    foreach (['p_lanjut', 'p_ganti'] as $pilihan) {
        harus_gagal('invalid-argument', fn () => sebagai($A, 'mulai_sesi_mandiri', $opsiC + [$pilihan => $s1['id']]));
    }
    $baruA = sebagai($A, 'mulai_sesi_mandiri', $opsiC);
    cek(isset($baruA['id']));
    sama(sebagai($A, 'mulai_sesi_mandiri', $opsiC)['conflict'], $baruA['id']);
    $pindah = sebagai($A, 'mulai_sesi_mandiri', $opsiC + ['p_lanjut' => $baruA['id']]);
    sama(q('SELECT * FROM sesi_mandiri_berjalan WHERE id_sesi = ?', [$s1['id']])->fetch(), $legacy);
    sebagai($A, 'update_mandiri', ['p_id' => $pindah['id'], 'p_aksi' => 'batal']);
    $baruA = sebagai($A, 'mulai_sesi_mandiri', $opsiC);
    sama(q('SELECT * FROM sesi_mandiri_berjalan WHERE id_sesi = ?', [$s1['id']])->fetch(), $legacy);
    sama($simpan($A, $s1['id'], 27, $now, false, 'keluar_tab'), $s1['id']);
    sama($simpan($A, $s1['id'], 27, $now, false, 'keluar_tab'), $s1['id']); // simpan ulang aman
    harus_gagal('invalid-argument', fn () => $simpan($B, $s1['id'], 1, $now, false, 'manual'));

    sama(sebagai($A, 'mulai_sesi_mandiri', $opsiC)['conflict'], $baruA['id']);
    ok('sesi lama dan sesi baru tetap terpisah saat lanjut, batal dan simpan dari perangkat asal');
    $lama = $baruA;
    $opsi = ['p_teknik' => 'block', 'p_blok' => 15, 'p_check_in' => false];
    $active = sebagai($A, 'mulai_sesi_mandiri', $opsi);
    sama([$active['conflict'], $active['startedAt'], $active['needsSummary']], [$lama['id'], $lama['startedAt'], false]);
    $aksi = ['p_id' => $lama['id'], 'p_aksi' => 'jawab', 'p_key' => '0-0'];
    harus_gagal('invalid-argument', fn () => sebagai($A, 'update_mandiri', $aksi));
    mundur('sesi_mandiri_berjalan', 'waktu_mulai', $lama['checkIns'][0][0], 'uid = ?', [$A]);
    sebagai($A, 'update_mandiri', $aksi);
    sebagai($A, 'update_mandiri', $aksi);
    $resumed = sebagai($A, 'mulai_sesi_mandiri', $opsi + ['p_lanjut' => $lama['id']]);
    sama($resumed['answered']['0-0'], true);
    sama($resumed['checkIns'], $lama['checkIns']);
    sama($resumed['blockMin'], 25);
    cek($resumed['serverNow'] > $resumed['startedAt']);
    sama(sebagai($A, 'mulai_sesi_mandiri', $opsi + ['p_lanjut' => $lama['id']])['conflict'], $resumed['id']);
    $lama = $resumed;
    $s2 = sebagai($A, 'mulai_sesi_mandiri', $opsi + ['p_ganti' => $lama['id']]);
    mundur('sesi_mandiri_berjalan', 'waktu_mulai', 15 * $MIN, 'uid = ?', [$A]);
    cek(sebagai($A, 'mulai_sesi_mandiri', $opsi)['needsSummary']);
    $now = $s2['startedAt'];
    harus_gagal('invalid-argument', fn () => $simpan($A, $lama['id'], 15, $now, true, 'selesai'));
    harus_gagal('invalid-argument', fn () => $simpan($A, $s2['id'], 15, $now, false, 'lewat_checkin'));
    $simpan($A, $s2['id'], 15, $now, true, 'selesai');
    harus_gagal('invalid-argument', fn () => sebagai($A, 'mulai_sesi_mandiri', ['p_teknik' => 'lain', 'p_check_in' => true]));
    $sesi = array_values(sebagai($A, 'daftar_sesi_mandiri'));
    $poin = array_column($sesi, 'points'); sort($poin);
    $alasan = array_column($sesi, 'endReason'); sort($alasan);
    sama([count($sesi), $poin, $alasan], [2, [0, 5], ['completed', 'left_tab']]);
    sama(sebagai($B, 'daftar_sesi_mandiri'), []); ok('sesi mandiri: mulai dari server, tidak paralel, poin dari server');

    $profil = sebagai($A, 'profil_saya');
    $history = sebagai($A, 'riwayat_saya');
    sama($profil['duelPoints'], array_sum(array_column($history, 'delta')));
    sama($profil['duelFocusMin'], array_sum(array_column($history, 'focusMin')));
    sama($profil['wins'] + $profil['draws'] + $profil['losses'], count($history));
    sama([$profil['soloPoints'], $profil['soloFocusMin']], [5, 42]);
    sama($profil['lastMatch']['at'], max(array_column($history, 'at')));
    ok('agregat profil cocok dengan riwayat dan melewatkan demo');

    harus_gagal('auth/not-signed-in', fn () => sebagai(null, 'peringkat'));
    harus_gagal('invalid-argument', fn () => sebagai($A, 'peringkat', ['period' => 'day']));
    $all = sebagai($A, 'peringkat', ['period' => 'all']);
    sama($all['me']['points'], $profil['duelPoints'] + $profil['soloPoints']);
    sama($all['me'], $all['top'][$all['me']['rank'] - 1]);
    $awalPeringkat = sebagai($C, 'peringkat');
    $batas = $awalPeringkat['weekStart'];
    sama(gmdate('N H:i', $batas / 1000 + 7 * 3600), '1 00:00');
    $totalAwal = sebagai($C, 'peringkat', ['period' => 'all'])['me']['points'] ?? 0;
    foreach ([-1, 0] as $offset) {
        $akhir = $batas + $offset;
        q("INSERT INTO sesi_mandiri (id_sesi, uid, teknik, menit_fokus, waktu_mulai, waktu_selesai, selesai_penuh, check_in_aktif, poin_didapat)
            VALUES (?, ?, 'pomodoro', 25, ?, ?, 1, 1, 5)", [id_acak(20), $C, ke_waktu($akhir - 1500000), ke_waktu($akhir)]);
    }
    $minggu = sebagai($C, 'peringkat')['me'];
    sama([$minggu['points'], $minggu['total']], [($awalPeringkat['me']['points'] ?? 0) + 5,
        $totalAwal + 10]);
    ok('peringkat mengikuti profil, gelar kumulatif dan batas Senin WIB');

    // ---------- Room acak untuk uji kesetaraan wasit (dibandingkan dengan referee.js oleh uji-wasit.mjs) ----------
    $kasus = [];
    $rnd = fn ($n) => random_int(0, $n - 1);
    for ($k = 0; $k < 600; $k++) {
        $rid = sebagai($A, 'buat_room', ['p_durasi' => 15, 'p_mode' => 'normal']);
        $start = sekarang_ms() - 20 * 60000;
        q('INSERT INTO peserta_room (id_room, uid, bergabung_pada) VALUES (?, ?, ?)', [$rid, $B, ke_waktu($start)]);
        q("UPDATE room SET status = 'berjalan', waktu_mulai = ? WHERE id_room = ?", [ke_waktu($start), $rid]);
        $n = 1 + $rnd(3);
        $offs = array_slice([240000 + $rnd(5) * 1000, 480000 + $rnd(5) * 1000, 720000 + $rnd(5) * 1000], 0, $n);
        foreach ($offs as $i => $o) q('INSERT INTO check_in VALUES (?, ?, ?)', [$rid, $i + 1, ke_waktu($start + $o)]);
        foreach ([$A, $B] as $u) {
            foreach ($offs as $i => $o) {
                if ($rnd(4) === 0) continue;
                q('INSERT INTO respons_check_in VALUES (?, ?, ?, ?)', [$rid, $i + 1, $u, ke_waktu($start + $o + $rnd(25) * 1000)]);
            }
            if ($rnd(2)) {
                q('INSERT INTO kehadiran VALUES (?, ?, ?, ?)', [$rid, $u, $rnd(3) > 0 ? 0 : 1, ke_waktu($start + $rnd(16 * 60) * 1000)]);
            }
        }
        $room = json_decode(json_encode(bentuk_room($rid, $A)), true);
        for ($t = 0; $t < 4; $t++) {
            $nowMs = $start + $rnd(17 * 60) * 1000;
            $kasus[] = ['room' => $room, 'now' => $nowMs, 'php' => nilai_battle($rid, $nowMs)];
        }
    }
    file_put_contents($argv[1] ?? sys_get_temp_dir() . '/kasus-wasit.json', json_encode($kasus));
    ok(count($kasus) . ' kasus wasit ditulis');
} finally {
    // Bersihkan data uji (room ikut terhapus lewat CASCADE pada tabel anak)
    $uids = [$A, $B, $C];
    foreach ($uids as $u) @unlink(berkas_percobaan("$u@uji.test"));
    q('DELETE FROM room WHERE uid_pembuat IN (?, ?, ?)', $uids);
    q('DELETE FROM pengguna WHERE uid IN (?, ?, ?)', $uids);
}
echo "\n$lolos lolos\n";
