// Hanya untuk proyek sementara gladi.sh pada port lokal dinamis.
import { getActiveCheckIn, getCheckInWindows, getRemainingMs } from '../src/domain/referee.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const combined = process.argv[3] === '--gabungan'
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', combined ? /^fbe2e-[a-f0-9]{16}$/ : /^fbtest-[a-f0-9]{16}$/)
assert(!['8080', '8081'].includes(new URL(base).port))
const samples = []

const expo = combined || process.argv[3] === '--expo'
const liveTest = process.argv[3] === '--turnstile'
const dummy = 'XXXX.DUMMY.TOKEN.XXXX'

async function account() {
  const cookies = new Map()
  async function call(action, params = {}, expected = 200) {
    const cookie = [...cookies.values()].join('; ')
    const start = performance.now()
    const slow = combined && ['ambil_room','detak_kehadiran','jawab_check_in','waktu_server'].includes(action)
    if (slow) await sleep(150)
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
      if (slow) await sleep(150)
    } catch (error) {
      throw new Error(action + ' gagal setelah ' + Math.round(performance.now() - start) + ' ms', { cause: error })
    }
    if (expected === 'quota' && response.status === 429) {
      assert.equal(payload.error.code, 'rate-limited')
      assert(Number(response.headers.get('Retry-After')) > 0)
      return null
    }
    if (expected !== 200 && expected !== 'quota') {
      assert.equal(response.status, expected, action + ' ' + payload.error?.code)
      if (expected === 429) assert(Number(response.headers.get('Retry-After')) > 0)
      return payload.error.code
    }
    assert(response.ok && 'data' in payload, [action, response.status, payload.error?.code].join(' '))
    for (const value of response.headers.getSetCookie()) {
      cookies.set(value.split('=')[0], value.split(';')[0])
    }
    samples.push(performance.now() - start)
    return payload.data
  }
  await call('sesi')
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() }
  const user = await call('daftar', {
    turnstile: expo && !combined ? 'daftar' : liveTest ? dummy : undefined,
    name: 'Peserta Gladi', ...credentials,
  })
  assert(cookies.has('PHPSESSID') && user.uid)
  assert.equal((await call('sesi')).uid, user.uid)
  assert.equal((await call('profil_saya')).duelPoints, 0)
  return { uid: user.uid, call, credentials }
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

const skew = [], delays = [], checkRtt = [], finalDelay = []
let answeredCount = 0
async function play({ a, b, room }, full, report) {
  await a.call('minta_mulai', room)
  await a.call('konfirmasi_siap', room)
  await b.call('konfirmasi_siap', room)
  await a.call('mulai_battle', room)
  const start = performance.now()
  const players = [a, b]
  const offsets = [0, 0]
  const remaining = [Infinity, Infinity]
  const sent = [new Set(), new Set()]
  let startedAt
  let answered = false
  for (let tick = 0; tick < (expo ? 190 : full ? 90 : 12); tick++) {
    await sleep(Math.max(0, start + tick * 1000 - performance.now()))
    // Dua gangguan serentak selama tiga detik pada seluruh klien API.
    if (combined && ((tick >= 35 && tick < 38) || (tick >= 95 && tick < 98))) continue
    const [one, two] = await Promise.all(players.map(async ({ call }, i) => {
      const before = Date.now()
      const [state] = await Promise.all([
        call('ambil_room', room),
        tick % 2 === 0 && call('detak_kehadiran', { ...room, p_online: true }),
        tick % 10 === 0 && call('waktu_server').then(time => {
          offsets[i] = time - Math.round((before + Date.now()) / 2)
        }),
      ])
      assert(state.battle)
      return state
    }))
    if (expo) {
      const now = Date.now()
      startedAt ??= one.battle.startedAt
      const states = [one, two]
      for (const [i, state] of states.entries()) {
        assert.equal(state.battle.startedAt, startedAt)
        const left = getRemainingMs(state, now + offsets[i])
        assert(left <= remaining[i], 'Timer bertambah')
        remaining[i] = left
      }
      skew.push(Math.abs(remaining[0] - remaining[1]))
      if (report && tick % 30 === 0) console.log('Detik', tick, 'jawaban', answeredCount, 'selisih maksimum', Math.max(...skew), 'ms')
      if (one.result && two.result) {
        assert.deepEqual(one.result, two.result)
        assert.equal(one.result.reason, 'timeup')
        assert.equal(one.result.outcome, 'draw')
        assert.equal(one.result.at - startedAt, 180000)
        assert.deepEqual(one.responses, two.responses)
        const windows = getCheckInWindows(one)
        assert(windows.length >= 2)
        for (const [i, player] of players.entries()) {
          assert.equal(sent[i].size, windows.length)
          for (const { index, openAt, deadline } of windows) {
            const at = one.responses[player.uid][index]
            assert(at >= openAt && at <= deadline)
            delays.push(at - openAt)
          }
          finalDelay.push(now + offsets[i] - one.result.at)
          assert.equal(await player.call('poin_room', room), null)
        }
        return
      }
      await Promise.all(states.map(async (state, i) => {
        const active = getActiveCheckIn(state, now + offsets[i])
        if (!active || sent[i].has(active.index)) return
        const before = performance.now()
        await players[i].call('jawab_check_in', { ...room, p_indeks: active.index })
        checkRtt.push(performance.now() - before)
        sent[i].add(active.index)
        answeredCount++
      }))
      continue
    }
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
  assert(!expo, 'Duel belum selesai setelah 190 detik')
  assert(!full, 'Duel demo tidak mencapai Hasil dalam 90 detik')
  await a.call('keluar_battle', room)
  assert.equal((await b.call('ambil_room', room)).result.winnerUid, b.uid)
}

if (liveTest) {
  const { call } = await account()
  assert.equal(await call('daftar', {}, 403), 'turnstile-required')
  console.log('Siteverify dummy lulus')
  process.exit(0)
}

async function testChallenge() {
  const { call, credentials, uid } = await account()
  for (const turnstile of [undefined, 'invalid', 'masuk']) {
    assert.equal(await call('daftar', { turnstile }, 403), 'turnstile-required')
  }
  assert.equal(await call('minta_reset', {}, 403), 'turnstile-required')
  assert.equal(await call('minta_reset', { turnstile: 'offline' }, 503), 'unavailable')
  assert.equal(await call('minta_reset', { turnstile: 'minta_reset' }, 400), 'auth/invalid-email')
  for (let i = 0; i < 3; i++) {
    assert.equal(await call('masuk', {}, 400), 'auth/invalid-credential')
  }
  assert.equal(await call('masuk', credentials, 403), 'turnstile-required')
  assert.equal((await call('masuk', { ...credentials, turnstile: 'masuk' })).uid, uid)
  assert.equal(await call('masuk_google', {}, 503), 'auth/google-unavailable')
  console.log('Verifikasi selektif, token salah, aksi berbeda dan gangguan layanan lulus')
}

async function repeatRequests(call, other) {
  const start = performance.now()
  let blocked = 0
  const params = { p_mode: 'demo', p_durasi: 3 }
  for (let i = 0; i < 360; i++) {
    await sleep(Math.max(0, start + i * 500 - performance.now()))
    if (!await call('buat_room', params, 'quota')) {
      blocked++
      if (blocked === 1 || blocked === 120 || blocked === 240) assert(await other('buat_room', params))
    }
  }
  assert(blocked >= 340)
  console.log('Buat room berulang: 360, dibatasi', blocked, 'diterima', 360 - blocked)
}

export async function prepareGroup(count) {
  console.log('Menyiapkan', count, 'pemain')
  const matches = []
  if (expo) {
    for (let i = 0; i < count / 2; i += 10) matches.push(...await Promise.all(Array.from({ length: Math.min(10, count / 2 - i) }, prepare)))
  } else {
    for (let i = 0; i < count / 2; i++) matches.push(await prepare())
  }
  assert.equal(matches.length * 2, count)
  return () => runGroup(count, matches)
}

async function runGroup(count, matches) {
  console.log('Memulai duel untuk', count, 'pemain')
  samples.length = 0
  const games = matches.map((match, i) => play(match, count === 2, i === 0))
  if (expo) games.push(repeatRequests(matches[0].a.call, matches[1].b.call))
  await Promise.all(games)
  if (expo) {
    assert.equal(finalDelay.length, count)
    assert.equal(delays.length, answeredCount)
    for (const [name, values] of Object.entries({ skew, delays, checkRtt, finalDelay })) {
      values.sort((a, b) => a - b)
      console.log(name, values.length, 'p95', Math.ceil(values[Math.ceil(values.length * .95) - 1]), 'maks', Math.ceil(values.at(-1)), 'ms')
    }
  }
  samples.sort((a, b) => a - b)
  console.log(count, 'pemain,', samples.length, 'permintaan, p95',
    Math.ceil(samples[Math.ceil(samples.length * 0.95) - 1]), 'ms, maksimum',
    Math.ceil(samples.at(-1)), 'ms')
}

if (process.argv[3] === '--rooms') {
  const players = []
  for (let i = 0; i < 5; i++) players.push(...await Promise.all(Array.from({length: 10}, account)))
  const ids = new Set()
  for (let i = 0; i < 5; i++) {
    const created = await Promise.allSettled(players.map(p => p.call('buat_room', { p_mode: 'demo' })))
    for (const row of created) if (row.status === 'fulfilled') ids.add(row.value)
    console.log('Putaran', i + 1, 'room unik kumulatif', ids.size)
  }
  assert.equal(ids.size, 250)
  const room = { p_id: [...ids][0] }
  const host = players[0]
  const pin = (await host.call('ambil_room', room)).invitePin
  const outcomes = await Promise.all(players.slice(1).map(p => p.call('buka_room', { ...room, p_pin: pin })))
  assert.equal(outcomes.filter(value => value === 'guest_lobby').length, 1)
  assert.equal(outcomes.filter(value => value === 'full').length, 48)
  console.log('49 tamu serentak, satu kursi terisi')

} else if (!combined) {
  if (expo) await testChallenge()
  for (const count of expo ? [100] : [2, 10, 20, 50]) {
    const run = await prepareGroup(count)
    await run()
  }
}
