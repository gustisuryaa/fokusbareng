import assert from 'node:assert/strict'

export async function read(page, base, action, params = {}) {
  const response = await page.request.post(base + '/api/index.php?aksi=' + action, {
    data: params, maxRedirects: 0, timeout: 10000, maxRetries: 1,
  })
  try {
    assert.equal(response.status(), 200, action + ' HTTP ' + response.status())
    const body = await response.json()
    assert(Object.hasOwn(body, 'data'), action + ' tanpa data')
    return body.data
  } finally {
    await response.dispose()
  }
}

export async function initialScore(page, base) {
  const profile = await read(page, base, 'profil_saya')
  assert.equal(profile.duelPoints, 0)
  assert.equal(profile.draws, 0)
  assert.deepEqual(await read(page, base, 'riwayat_saya'), {})
}

export function verifyDraw(room, counts) {
  assert.equal(room.meta.mode ?? 'normal', 'normal')
  assert.equal(room.meta.durationMin, 15)
  assert.equal(room.result.outcome, 'draw')
  assert.equal(room.result.reason, 'timeup')
  assert.equal(room.result.at - room.battle.startedAt, 900000)
  const schedule = Object.keys(room.battle.checkIns)
  assert(schedule.length > 0)
  assert.deepEqual(counts, [schedule.length, schedule.length])
  assert(room.meta.hostUid && room.guestUid && room.meta.hostUid !== room.guestUid)
  for (const uid of [room.meta.hostUid, room.guestUid]) {
    assert.deepEqual(Object.keys(room.responses[uid]), schedule)
  }
}

export function verifyScore(profile, history, id, at, opponent) {
  assert.equal(profile.duelPoints, 15)
  assert.equal(profile.draws, 1)
  assert.equal(profile.lastMatch.roomId, id)
  assert.deepEqual(Object.keys(history), [id])
  assert.deepEqual(history[id], { delta:15, outcome:'draw', focusMin:15, opponentName:opponent, at })
}

export async function normalDuel({ base, both, start, play, shot, record, notes }) {
  const id = await start(true, true)
  record('E06 · dua akun baru, 0 poin. Duel normal 15 menit dimulai.')
  const deadline = Date.now() + 960000
  const counts = await both((p,i) => play(p,i,false,deadline))
  const rooms = await both(p => read(p, base, 'ambil_room', {p_id:id}))
  for (const room of rooms) verifyDraw(room, counts)
  assert.deepEqual(rooms[0].result, rooms[1].result)
  const at = rooms[0].result.at
  record('E06 · waktu server 900 detik, Check-In per pemain ' + counts[0])
  for (let round = 0; round <= 2; round++) {
    await both(async (p,i) => {
      if (round) await p.reload()
      await p.locator('#result-title').filter({hasText:/^\s*Seri\s*$/}).waitFor()
      await p.locator('.result__points-value').filter({hasText:/^\+15$/}).waitFor()
      await p.locator('.result__tier-name').filter({hasText:'Teralihkan'}).waitFor()
      await p.getByText(counts[i] + ' dari ' + counts[i], {exact:true}).waitFor()
      const text = await p.locator('body').innerText()
      assert(!notes.some(note => text.includes(note)))
      const profile = await read(p, base, 'profil_saya')
      const history = await read(p, base, 'riwayat_saya')
      verifyScore(profile, history, id, at, i ? 'Peserta A' : 'Peserta B')
      await shot(p,i,'e06-hasil-' + round)
    })
    record('E06 · ' + (round ? 'reload ' + round : 'hasil awal') + ', masing-masing 15 poin dan satu riwayat')
  }
  await both(async (p,i) => {
    await p.goto(base + '/dasbor')
    await p.locator('.dashboard__body[aria-busy="false"]').waitFor()
    await p.locator('.dashboard__tier .angka-hero-s').filter({hasText:/^15$/}).waitFor()
    await p.locator('.dashboard__tier-name').filter({hasText:'Teralihkan'}).waitFor()
    await shot(p,i,'e06-dasbor')
  })
  record('E06 lulus · seri penuh, 15 poin per pemain, gelar Teralihkan dan satu riwayat setelah dua reload')
}
