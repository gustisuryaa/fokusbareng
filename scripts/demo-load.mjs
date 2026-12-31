// Hanya untuk proyek sementara scripts/gladi.sh --demo-load.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbtest-[a-f0-9]{16}$/)
const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert(!['8080', '8081'].includes(new URL(base).port))
const times = []

async function player(i) {
  let cookie
  const token = randomBytes(24).toString('hex')
  async function request(action, code, index) {
    const start = performance.now()
    const response = await fetch(base + '/api/index.php?aksi=' + (action ? 'demo' : 'sesi'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(action ? { action, code, index, token, name: 'Expo ' + i, minutes: 1 } : {}),
      signal: AbortSignal.timeout(5000),
    })
    if (!cookie) cookie = response.headers.getSetCookie().find(s => s.startsWith('fb_daftar=')).split(';')[0]
    const { data, error } = await response.json()
    assert(!error, error?.message)
    times.push(performance.now() - start)
    return data
  }
  await request()
  return request
}

const players = await Promise.all(Array.from({ length: 50 }, (_, i) => player(i)))
const rooms = await Promise.all(players.slice(0, 25).map(async (host, i) => {
  const { code } = await host('create')
  const guest = players[i + 25]
  await guest('join', code)
  await host('start', code)
  return { code, host, guest }
}))
for (let tick = 0; tick < 68; tick++) {
  const results = await Promise.all(rooms.flatMap(({ host, guest, code }) => [host, guest].map(async p => {
    let data = await p('read', code)
    if (data.active) data = await p('answer', code, data.active.index)
    if (data.result) {
      assert.equal(data.result, 'draw')
      assert.equal(data.answered, 2)
    }
    return data.result
  })))
  if (results.every(Boolean)) break
  assert(tick < 67)
  await sleep(900)
}
const p95 = times.sort((a, b) => a - b)[Math.floor(times.length * .95)]
console.log('25 duel tamu seri, 50 pemain, 100 jawaban, permintaan', times.length, 'p95', Math.round(p95), 'ms')
