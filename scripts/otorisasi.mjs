// Hanya dipanggil gladi.sh pada proyek acak, dengan akun sintetis dan Google dimatikan.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbtest-[a-f0-9]{16}$/)
assert(Number(new URL(base).port) > 1024 && !['8080', '8081'].includes(new URL(base).port))

const sumber = readFileSync(new URL('../backend/api/index.php', import.meta.url), 'utf8')
const aksi = sumber.match(/const DAFTAR_AKSI = \[([^\]]+)\]/)[1].match(/[a-z_]+/g)
const publik = ['demo', 'daftar', 'masuk', 'masuk_google', 'keluar', 'sesi', 'waktu_server', 'minta_reset', 'reset_sandi']
const terlindung = aksi.filter(x => !publik.includes(x))
const dicoba = new Set()

async function kirim(nama, cookie = '', data = {}, opsi = {}) {
  const response = await fetch(base + '/api/index.php?aksi=' + nama, {
    method: opsi.method || 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', Origin: base,
      ...(cookie ? { Cookie: cookie } : {}), ...opsi.headers },
    body: opsi.method === 'GET' ? undefined : opsi.raw ?? JSON.stringify(data),
    redirect: 'error', signal: AbortSignal.timeout(5000),
  })
  assert.match(response.headers.get('cache-control') ?? '', /no-store/i)
  assert.equal(response.headers.has('x-powered-by'), false)
  const body = await response.json()
  const status = opsi.status ?? 200
  assert.equal(response.status, status, [nama, response.status, body.error?.code].join(' '))
  if (status === 429) assert(Number(response.headers.get('Retry-After')) > 0)
  if (status === 200) assert(Object.hasOwn(body, 'data'), nama)
  else {
    assert.equal(body.error?.code, opsi.kode, nama)
    assert(!Object.hasOwn(body, 'data'), nama)
  }
  if (status !== 401 && aksi.includes(nama)) dicoba.add(nama)
  const set = response.headers.getSetCookie().filter(v => v.startsWith('PHPSESSID=')).at(-1)
  const browser = response.headers.getSetCookie().find(v => v.startsWith('fb_daftar='))?.split(';')[0]
  return { data: body.data, browser, set, cookie: set?.split(';')[0] }
}

const tolak = (nama, cookie, data, status = 403, kode = 'permission-denied', opsi = {}) =>
  kirim(nama, cookie, data, { status, kode, ...opsi })
const baca = async (...args) => (await kirim(...args)).data
const tanpaSesi = (nama, cookie = '') => tolak(nama, cookie, {}, 401, 'auth/not-signed-in')
for (const nama of terlindung) await tanpaSesi(nama)
assert.equal(await baca('sesi'), null)
assert.equal(await baca('keluar'), null)
assert(Number.isInteger(await baca('waktu_server')))
const { browser: pemulihan } = await kirim('sesi')
await baca('minta_reset', pemulihan, { email: 'uji@example.test' })
await tolak('reset_sandi', pemulihan, { token: 'invalid', password: 'rahasia-panjang' }, 400, 'reset-invalid')
await tolak('masuk_google', pemulihan, {}, 503, 'auth/google-unavailable')
await tolak('demo', pemulihan, {}, 400, 'invalid-argument')
await tolak('tidak_terdaftar', '', {}, 404, 'not-found')
await tolak('sesi', '', {}, 405, 'invalid-argument', { method: 'GET' })
for (const type of ['text/plain', 'application/jsonp']) {
  await tolak('sesi', '', {}, 415, 'invalid-argument', { headers: { 'Content-Type': type } })
}
for (const raw of ['[]', 'null', '{', '']) await tolak('sesi', '', {}, 400, 'invalid-argument', { raw })
await tolak('sesi', '', { teks: 'a'.repeat(16384) }, 413, 'invalid-argument')

async function daftar(name) {
  const akun = { name, email: randomUUID() + '@example.test', password: randomUUID() }
  const { browser } = await kirim('sesi')
  assert(browser)
  const { data, cookie, set } = await kirim('daftar', browser, akun)
  assert(cookie && data.uid)
  assert(/; HttpOnly/i.test(set) && /; SameSite=Lax/i.test(set))
  assert.deepEqual(Object.keys(data).sort(), ['email', 'name', 'uid'])
  return { ...akun, uid: data.uid, browser, cookie }
}
const a = await daftar('Host Uji')
const b = await daftar('Tamu Uji')
const c = await daftar('Pengunjung Uji')
const { cookie: A } = a, { cookie: B } = b, { cookie: C } = c
for (const headers of [{ Origin: 'https://luar.invalid' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
  await tolak('keluar', A, {}, 403, 'permission-denied', { headers })
}
const tabLama = { headers: { 'X-FokusBareng-Uid': a.uid } }
for (const nama of ['keluar', 'buat_room', 'profil_saya']) {
  await tolak(nama, B, {}, 401, 'auth/not-signed-in', tabLama)
}
assert.equal((await baca('sesi', B)).uid, b.uid)
assert.equal((await baca('sesi', A, { uid: b.uid }, tabLama)).uid, a.uid)
assert.equal(await baca('nama_pengguna', A, { p_uid: a.uid }), a.name)
await tolak('nama_pengguna', B, { p_uid: a.uid }, 404, 'not-found')

const room = { p_id: await baca('buat_room', A, { p_mode: 'normal', p_durasi: 15 }) }
await tolak('ambil_room', B, room)
const pin = (await baca('ambil_room', A, room)).invitePin
assert.match(pin, /^\d{6}$/)
assert.equal(await baca('buka_room', B, room), 'pin_required')
for (let i = 0; i < 6; i++) {
  assert.equal(await baca('buka_room', C, { ...room, p_pin: 'salah' }), 'pin_invalid')
}
await tolak('buka_room', C, { ...room, p_pin: pin }, 429, 'rate-limited')
await tolak('ambil_room', C, room)
assert.equal(await baca('buka_room', B, { ...room, p_pin: pin }), 'guest_lobby')
assert.equal(await baca('buka_room', B, room), 'guest_lobby')
assert(!('invitePin' in await baca('ambil_room', B, room)))
for (let i = 0; i < 4; i++) await baca('buat_room', A)
await tolak('buat_room', A, {}, 429, 'rate-limited')
await baca('buat_room', B)
const akunBaru = () => ({ name: 'Uji', email: randomUUID() + '@example.test', password: randomUUID() })
await tolak('daftar', '', akunBaru(), 400, 'cookie-required')
for (let i = 0; i < 2; i++) await baca('daftar', a.browser, akunBaru())
await tolak('daftar', a.browser, akunBaru(), 429, 'rate-limited')
await baca('daftar', b.browser, akunBaru())
assert.equal(await baca('buka_room', C, room), 'full')
assert.equal(await baca('nama_pengguna', B, { p_uid: a.uid }), a.name)
await tolak('nama_pengguna', C, { p_uid: b.uid }, 404, 'not-found')
// Peramban lain pada alamat lokal yang sama tetap memiliki kuota sendiri.
for (let i = 0; i < 4; i++) await baca('minta_reset', pemulihan, akunBaru())
await tolak('minta_reset', pemulihan, akunBaru(), 429, 'rate-limited')
await baca('minta_reset', b.browser, akunBaru())
await tolak('reset_sandi', pemulihan, { token: 'invalid', password: 'rahasia-panjang' }, 400, 'reset-invalid')
for (let i = 0; i < 11; i++) await tolak('masuk_google', pemulihan, {}, 503, 'auth/google-unavailable')
await tolak('masuk', pemulihan, {}, 429, 'rate-limited')
await tolak('masuk_google', b.browser, {}, 503, 'auth/google-unavailable')
const host = ['atur_durasi', 'minta_mulai', 'mulai_battle']
const peserta = ['ambil_room', 'simpan_notes', 'batal_mulai', 'konfirmasi_siap', 'detak_kehadiran',
  'jawab_check_in', 'keluar_battle', 'klaim_hasil', 'poin_room']
for (const nama of host) await tolak(nama, B, room)
for (const nama of [...host, ...peserta]) await tolak(nama, C, room)
await baca('atur_durasi', A, { ...room, p_durasi: 25 })
await baca('simpan_notes', A, { ...room, p_isi: 'Catatan A' })
await baca('simpan_notes', B, { ...room, p_uid: a.uid, p_isi: 'Catatan B' })
assert.deepEqual((await baca('ambil_room', A, room)).notes, { [a.uid]: 'Catatan A' })
assert.deepEqual((await baca('ambil_room', B, room)).notes, { [b.uid]: 'Catatan B' })
await baca('minta_mulai', A, room)
await baca('batal_mulai', B, room)
await baca('minta_mulai', A, room)
await baca('konfirmasi_siap', B, { ...room, p_uid: a.uid })
assert.deepEqual((await baca('ambil_room', A, room)).ready, { [b.uid]: true })
await baca('konfirmasi_siap', A, room)
await baca('mulai_battle', A, room)
await tolak('detak_kehadiran', A, room, 400, 'invalid-argument')
await baca('detak_kehadiran', A, { ...room, p_online: true })
await tolak('jawab_check_in', B, { ...room, p_indeks: 0 }, 400, 'permission-denied')
await tolak('klaim_hasil', B, room, 400, 'permission-denied')
await tolak('keluar_battle', C, room)
await baca('keluar_battle', B, { ...room, p_uid: a.uid })
await tolak('poin_room', C, room)
await tolak('ambil_room', C, room)
assert.equal((await baca('poin_room', A, room)).outcome, 'win')
assert.equal((await baca('poin_room', B, room)).outcome, 'loss')
assert.equal((await baca('ambil_room', B, room)).notes[a.uid], 'Catatan A')
assert.equal((await baca('ambil_room', A, room)).notes[b.uid], undefined)
assert.deepEqual(await baca('riwayat_saya', C, { p_uid: a.uid }), {})
assert.equal((await baca('profil_saya', C, { p_uid: b.uid })).name, c.name)
assert.equal((await baca('peringkat', C, { p_uid: b.uid })).me, null)
const solo = await baca('mulai_sesi_mandiri', A, { p_teknik: 'block', p_check_in: true })
await tolak('update_mandiri', C, { p_id: solo.id, p_aksi: 'batal' }, 400, 'invalid-argument')
await baca('update_mandiri', A, { p_id: solo.id, p_aksi: 'batal' })
await tolak('simpan_sesi_mandiri', C, { p_id: solo.id, p_menit: 1, p_selesai: solo.startedAt + 60000,
  p_penuh: false, p_alasan: 'manual' }, 400, 'invalid-argument')
assert.deepEqual(await baca('daftar_sesi_mandiri', C, { p_uid: a.uid }), {})

const mulai = { p_teknik: 'block', p_check_in: true }
for (let i = 0; i < 9; i++) await tolak('mulai_sesi_mandiri', A, {}, 400, 'invalid-argument')
await tolak('mulai_sesi_mandiri', A, mulai, 429, 'rate-limited')
const lain = await baca('mulai_sesi_mandiri', B, mulai)
await tolak('mulai_sesi_mandiri', B, { ...mulai, p_lanjut: lain.id, p_ganti: lain.id }, 400, 'invalid-argument')
for (let i = 0; i < 9; i++) await tolak('mulai_sesi_mandiri', B, {}, 400, 'invalid-argument')
await tolak('mulai_sesi_mandiri', B, mulai, 429, 'rate-limited')
const lanjut = await baca('mulai_sesi_mandiri', B, { ...mulai, p_lanjut: lain.id })
await baca('update_mandiri', B, { p_id: lanjut.id, p_aksi: 'batal' })

// Berganti akun di perangkat yang sama, lalu keluar. Cookie sebelum rotasi harus sudah dicabut.
// Simulasi terminasi HTTPS di proxy. Tidak menghubungi tunnel.
const https = { headers: { Origin: base.replace('http:', 'https:'), 'X-Forwarded-Proto': 'https' } }
const baru = await kirim('masuk', A + '; ' + a.browser, { email: b.email, password: b.password }, https)
assert(baru.cookie && baru.cookie !== A && baru.data.uid === b.uid)
assert(/; Secure/i.test(baru.set))
assert.equal((await tanpaSesi('profil_saya', A)).set, undefined)
const keluar = await kirim('keluar', baru.cookie, {}, https)
assert(/Max-Age=0/i.test(keluar.set) && /; Secure/i.test(keluar.set))
await tanpaSesi('profil_saya', baru.cookie)
assert.equal((await baca('sesi', B)).uid, b.uid)
assert.deepEqual([...dicoba].sort(), [...aksi].sort())
console.log('Otorisasi:', dicoba.size, 'aksi,', terlindung.length, 'wajib login, 6 akun uji.')
