// Hanya untuk proyek sementara gladi.sh pada port lokal dinamis.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbtest-[a-f0-9]{16}$/)
assert(!['8080', '8081'].includes(new URL(base).port))
const samples = []

async function account() {
  let cookie
  async function call(action, params = {}) {
    const start = performance.now()
    let response
    let payload
    try {
      response = await fetch(base + '/api/index.php?aksi=' + action, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(5000),
      })
      payload = await response.json()
    } catch (error) {
      throw new Error(action + ' gagal setelah ' + Math.round(performance.now() - start) + ' ms', { cause: error })
    }
    assert(response.ok && 'data' in payload, [action, response.status, payload.error?.code].join(' '))
    for (const value of response.headers.getSetCookie()) {
      if (value.startsWith('PHPSESSID=') || (!cookie && value.startsWith('fb_daftar='))) cookie = value.split(';')[0]
    }
    samples.push(performance.now() - start)
    return payload.data
  }
  await call('sesi')
  const user = await call('daftar', {
    name: 'Peserta Gladi', email: randomUUID() + '@example.com', password: randomUUID(),
  })
  assert(cookie && user.uid)
  assert.equal((await call('sesi')).uid, user.uid)
  assert.equal((await call('profil_saya')).duelPoints, 0)
  return { uid: user.uid, call }
}

async function prepare() {
  const [a, b] = await Promise.all([account(), account()])
  const room = { p_id: await a.call('buat_room', { p_mode: 'demo', p_durasi: 3 }) }
  assert.equal(await b.call('buka_room', { ...room, p_pin: (await a.call('ambil_room', room)).invitePin }), 'guest_lobby')
  await a.call('simpan_notes', { ...room, p_isi: 'Bawa buku' })
  await b.call('simpan_notes', { ...room, p_isi: 'Siapkan pulpen' })
  const lobby = await b.call('ambil_room', room)
  assert.equal(lobby.notes[a.uid], undefined)
  assert.equal(Object.keys(lobby.notesSet).length, 2)
  return { a, b, room }
}

async function play({ a, b, room }, full) {
  await a.call('minta_mulai', room)
  await a.call('konfirmasi_siap', room)
  await b.call('konfirmasi_siap', room)
  await a.call('mulai_battle', room)
  const start = performance.now()
  let answered = false
  for (let tick = 0; tick < (full ? 90 : 12); tick++) {
    await sleep(Math.max(0, start + tick * 1000 - performance.now()))
    const [one, two] = await Promise.all([a, b].map(async ({ call }) => {
      const [state] = await Promise.all([
        call('ambil_room', room),
        tick % 2 === 0 && call('detak_kehadiran', { ...room, p_online: true }),
        tick % 10 === 0 && call('waktu_server'),
      ])
      assert(state.battle)
      return state
    }))
    if (one.result || two.result) {
      assert(full && answered)
      const final = await b.call('ambil_room', room)
      assert.equal(final.result.winnerUid, a.uid)
      assert.equal(final.result.reason, 'missed_checkin')
      assert.equal(final.notes[a.uid], 'Bawa buku')
      assert.deepEqual((await a.call('ambil_room', room)).result, final.result)
      assert.equal(await a.call('poin_room', room), null)
      assert.equal((await a.call('profil_saya')).duelPoints, 0)
      return
    }
    if (full && !answered && one.battle.checkIns?.[0]) {
      await a.call('jawab_check_in', { ...room, p_indeks: 0 })
      answered = true
    }
  }
  assert(!full, 'Duel demo tidak mencapai Hasil dalam 90 detik')
  await a.call('keluar_battle', room)
  assert.equal((await b.call('ambil_room', room)).result.winnerUid, b.uid)
}

for (const count of [2, 10, 20, 50]) {
  console.log('Menyiapkan', count, 'pemain')
  const matches = []
  for (let i = 0; i < count / 2; i++) matches.push(await prepare())
  console.log('Memulai duel untuk', count, 'pemain')
  samples.length = 0
  await Promise.all(matches.map(match => play(match, count === 2)))
  samples.sort((a, b) => a - b)
  console.log(count, 'pemain,', samples.length, 'permintaan, p95',
    Math.ceil(samples[Math.ceil(samples.length * 0.95) - 1]), 'ms, maksimum',
    Math.ceil(samples.at(-1)), 'ms')
}
