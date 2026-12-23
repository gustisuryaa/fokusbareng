import { beforeEach, describe, expect, it } from 'vitest'
import { NORMAL_RULES } from '../src/config/gameRules.js'
import { getActiveCheckIn, getCheckInWindows } from '../src/domain/referee.js'
import * as ops from '../src/services/mock/ops.js'
import * as bot from '../src/services/mock/dev.js'
import * as mock from '../src/services/mock/index.js'
import { resetStore, setClock, setSession, state } from '../src/services/mock/store.js'
import { ERROR_CODES } from '../src/services/errors.js'

// Skenario keputusan-aturan.md bagian 6 yang butuh "database": 10, 13, 14, 15, 16,
// ditambah alur penuh Lobi sampai Hasil memakai mock.
let time = 1_000_000
const HOST = 'host'
const GUEST = 'tamu'

function code(fn) {
  try {
    fn()
  } catch (error) {
    return error.code
  }
  return null
}

function lobbyWithGuest() {
  const roomId = ops.createRoom(HOST, { durationMin: 15 })
  ops.openRoom(GUEST, roomId)
  ops.setNotes(HOST, roomId, 'Traktir es teh di kantin FTI.')
  ops.setNotes(GUEST, roomId, 'Bersihkan meja lab setelah praktikum.')
  return roomId
}

function startedRoom() {
  const roomId = lobbyWithGuest()
  ops.requestStart(HOST, roomId)
  ops.confirmReady(HOST, roomId)
  ops.confirmReady(GUEST, roomId)
  ops.startBattle(HOST, roomId)
  ops.setPresence(HOST, roomId, true)
  ops.setPresence(GUEST, roomId, true)
  return roomId
}

beforeEach(() => {
  resetStore()
  time = 1_000_000
  setClock(() => time)
  ops.createUser(HOST, 'Gusti')
  ops.createUser(GUEST, 'Naufal')
})

describe('mock services', () => {
  it.each([9_999, 10_000, 10_001, 11_000])('kembali setelah %i ms tidak menghapus putusan', (gap) => {
    const id = startedRoom()
    const room = state.db.rooms[id]
    ops.setPresence(HOST, id, false)
    time += 2_000
    ops.setPresence(HOST, id, false)
    time += gap - 2_000
    ops.setPresence(HOST, id, true)
    if (gap <= NORMAL_RULES.disconnectToleranceMs) {
      expect(room.result).toBeUndefined()
      expect(room.presence[HOST].online).toBe(true)
    } else {
      expect(room.result).toMatchObject({ reason: 'disconnect', loserUid: HOST })
      expect(room.presence[HOST].online).toBe(false)
    }
  })

  it('saat keduanya putus, pemain pertama yang kembali juga mendapat hasil seri', () => {
    const id = startedRoom()
    ops.setPresence(HOST, id, false)
    ops.setPresence(GUEST, id, false)
    time += NORMAL_RULES.disconnectToleranceMs + 1
    ops.setPresence(GUEST, id, true)
    ops.setPresence(HOST, id, true)
    expect(state.db.rooms[id].result).toMatchObject({ outcome: 'draw', reason: 'disconnect' })
  })

  it('keluar setelah lawan melewatkan Check-In memakai waktu batas untuk poin', () => {
    const id = startedRoom()
    const room = state.db.rooms[id]
    const [first] = getCheckInWindows(room)
    time = first.deadline
    ops.answerCheckIn(HOST, id, first.index)
    time += 120_000
    ops.forfeit(HOST, id)
    expect(room.result).toMatchObject({ reason: 'missed_checkin', winnerUid: HOST, at: first.deadline })
    const minutes = Math.floor((first.deadline - room.battle.startedAt) / 60_000)
    expect(ops.applyPoints(HOST, id).focusMin).toBe(minutes)
  })

  it('daftar, masuk, keluar', async () => {
    const user = await mock.signUp({ name: 'Gusti', email: 'Gusti@students.uii.ac.id', password: 'rahasia-panjang1' })
    expect(user.name).toBe('Gusti')
    await mock.signOut()
    await expect(mock.signIn({ email: 'gusti@students.uii.ac.id', password: 'salah' })).rejects.toMatchObject({
      code: 'auth/invalid-credential',
    })
    await expect(mock.signUp({ name: 'Lain', email: 'gusti@students.uii.ac.id', password: 'rahasia-panjang2' })).rejects.toMatchObject({
      code: 'auth/email-already-in-use',
    })
    expect((await mock.signIn({ email: 'gusti@students.uii.ac.id', password: 'rahasia-panjang1' })).uid).toBe(user.uid)
  })

  it('bentuk room sama dengan struktur-data.md', () => {
    const roomId = startedRoom()
    const room = state.db.rooms[roomId]
    expect(Object.keys(room).sort()).toEqual(
      ['battle', 'guestUid', 'meta', 'notesSet', 'presence', 'ready', 'startRequested'].sort(),
    )
    expect(room.notesSet).toEqual({ [HOST]: true, [GUEST]: true })
    expect(state.db.roomNotes[roomId]).toEqual({
      [HOST]: 'Traktir es teh di kantin FTI.',
      [GUEST]: 'Bersihkan meja lab setelah praktikum.',
    })
    expect(Object.keys(room.meta).sort()).toEqual(['createdAt', 'durationMin', 'expiresAt', 'hostUid'])
    expect(room.battle.startedAt).toBe(time)
    expect(room.battle.checkIns[0].offsetMs).toBeGreaterThanOrEqual(NORMAL_RULES.checkIn.firstAtMs)
  })

  it('11. listenRoom hanya memberi Notes sendiri, lalu Notes pemenang untuk yang kalah', async () => {
    const roomId = startedRoom()
    const seen = (uid) => {
      setSession(uid)
      let value
      mock.listenRoom(roomId, (room) => (value = room))()
      return value.notes
    }
    expect(seen(GUEST)).toEqual({ [GUEST]: 'Bersihkan meja lab setelah praktikum.' })
    ops.forfeit(GUEST, roomId)
    expect(seen(GUEST)).toEqual({ [GUEST]: 'Bersihkan meja lab setelah praktikum.', [HOST]: 'Traktir es teh di kantin FTI.' })
    expect(seen(HOST)).toEqual({ [HOST]: 'Traktir es teh di kantin FTI.' })
  })

  it('14. orang ketiga melihat room penuh', () => {
    const roomId = lobbyWithGuest()
    expect(ops.openRoom('orang-ketiga', roomId)).toBe('full')
    expect(state.db.rooms[roomId].guestUid).toBe(GUEST)
    expect(ops.openRoom(HOST, 'tidak-ada')).toBe('invalid')
  })

  it('15. battle tidak bisa dimulai sebelum Notes 2/2 dan kedua siap', () => {
    const roomId = ops.createRoom(HOST)
    ops.openRoom(GUEST, roomId)
    ops.setNotes(HOST, roomId, 'Traktir es teh di kantin FTI.')
    expect(code(() => ops.requestStart(HOST, roomId))).toBe('permission-denied')
    ops.setNotes(GUEST, roomId, 'Bersihkan meja lab.')
    expect(code(() => ops.confirmReady(GUEST, roomId))).toBe('permission-denied')
    ops.requestStart(HOST, roomId)
    ops.confirmReady(HOST, roomId)
    expect(code(() => ops.startBattle(HOST, roomId))).toBe('permission-denied')
    ops.cancelStart(GUEST, roomId)
    expect(state.db.rooms[roomId].ready).toBeUndefined()
    expect(state.db.rooms[roomId].startRequested).toBe(false)
  })

  it('room kedaluwarsa tidak bisa memulai battle walau kedua pemain sudah siap', () => {
    const roomId = lobbyWithGuest()
    ops.requestStart(HOST, roomId)
    ops.confirmReady(HOST, roomId)
    ops.confirmReady(GUEST, roomId)
    time += NORMAL_RULES.roomTtlMs + 1
    expect(code(() => ops.startBattle(HOST, roomId))).toBe('permission-denied')
  })

  it('16. durasi dan Notes terkunci setelah battle mulai; tamu tidak bisa ubah durasi', () => {
    const roomId = lobbyWithGuest()
    expect(code(() => ops.setDuration(GUEST, roomId, 45))).toBe('permission-denied')
    ops.setDuration(HOST, roomId, 45)
    expect(code(() => ops.setNotes(HOST, roomId, 'a'.repeat(141)))).toBe('invalid-argument')
    ops.requestStart(HOST, roomId)
    ops.confirmReady(HOST, roomId)
    ops.confirmReady(GUEST, roomId)
    ops.startBattle(HOST, roomId)
    expect(code(() => ops.setDuration(HOST, roomId, 60))).toBe('permission-denied')
    expect(code(() => ops.setNotes(GUEST, roomId, 'ganti'))).toBe('permission-denied')
  })

  it('9 dan 10. vonis sebelum waktunya ditolak; dua vonis bersamaan hanya yang pertama tersimpan', () => {
    const roomId = startedRoom()
    const [first] = getCheckInWindows(state.db.rooms[roomId])
    time = first.openAt + 2_000
    ops.answerCheckIn(GUEST, roomId, first.index)
    const claim = { outcome: 'win', reason: 'missed_checkin', winnerUid: GUEST, loserUid: HOST, checkInIndex: first.index }

    expect(code(() => ops.claimResult(GUEST, roomId, claim))).toBe('permission-denied')
    time = first.deadline + 1
    expect(code(() => ops.answerCheckIn(HOST, roomId, first.index))).toBe('permission-denied')
    ops.claimResult(GUEST, roomId, claim)
    expect(code(() => ops.claimResult(HOST, roomId, claim))).toBe('already-exists')
    expect(state.db.rooms[roomId].result).toMatchObject({ ...claim, at: first.deadline })
  })

  it('12. keluar sengaja tidak bisa diklaim atas nama lawan', () => {
    const roomId = startedRoom()
    const forged = { outcome: 'win', reason: 'forfeit', winnerUid: HOST, loserUid: GUEST }
    expect(code(() => ops.claimResult(HOST, roomId, forged))).toBe('permission-denied')
    ops.forfeit(GUEST, roomId)
    expect(state.db.rooms[roomId].result).toMatchObject(forged)
  })

  it('13. poin satu room hanya sekali dan cocok dengan hasil; profil menghitung gelar', () => {
    const roomId = startedRoom()
    const { battle, meta } = state.db.rooms[roomId]
    // Keluar tepat setelah Check-In pertama dibuka, saat jendela menjawab masih terbuka
    time = battle.startedAt + battle.checkIns[0].offsetMs + 1_000
    const focusMin = Math.floor((time - battle.startedAt) / 60_000)
    const win = Math.floor((30 * focusMin) / meta.durationMin)
    const lose = Math.floor((5 * focusMin) / meta.durationMin)
    ops.forfeit(GUEST, roomId)
    expect(ops.applyPoints(HOST, roomId)).toMatchObject({ delta: win, outcome: 'win', focusMin, opponentName: 'Naufal' })
    expect(code(() => ops.applyPoints(HOST, roomId))).toBe('already-exists')
    ops.applyPoints(GUEST, roomId)
    expect(ops.getProfile(HOST)).toMatchObject({ points: win, tier: 'teralihkan', wins: 1, duelPoints: win, duelFocusMin: focusMin, soloFocusMin: 0, totalFocusMin: focusMin })
    expect(ops.getProfile(GUEST)).toMatchObject({ points: lose, losses: 1 })
  })

  it('keluar sebelum Check-In pertama dibuka: tanpa poin', () => {
    const roomId = startedRoom()
    time += 60_000
    ops.forfeit(GUEST, roomId)
    expect(ops.applyPoints(HOST, roomId)).toMatchObject({ delta: 0, outcome: 'win' })
    expect(ops.applyPoints(GUEST, roomId)).toMatchObject({ delta: 0, outcome: 'loss' })
  })

  it('mode demo: durasi 3 menit dan tanpa poin', () => {
    const roomId = ops.createRoom(HOST, { mode: 'demo' })
    expect(state.db.rooms[roomId].meta).toMatchObject({ durationMin: 3, mode: 'demo' })
    ops.openRoom(GUEST, roomId)
    ops.setNotes(HOST, roomId, 'a')
    ops.setNotes(GUEST, roomId, 'b')
    ops.requestStart(HOST, roomId)
    ops.confirmReady(HOST, roomId)
    ops.confirmReady(GUEST, roomId)
    ops.startBattle(HOST, roomId)
    expect(state.db.rooms[roomId].battle.checkIns[0].offsetMs).toBeLessThan(60_000)
    ops.forfeit(GUEST, roomId)
    expect(ops.applyPoints(HOST, roomId)).toBeNull()
  })
})

describe('Belajar Mandiri (mock)', () => {
  const MIN = 60_000
  const start = (options = {}) => ops.startSoloSession(HOST, { technique: 'pomodoro', checkIn: true, ...options })
  const makeEntry = (id, overrides = {}) => ({
    id,
    focusMin: 27,
    endedAt: time,
    completed: false,
    endReason: 'manual',
    ...overrides,
  })

  it('waktu mulai, teknik, dan Check-In diambil dari sesi berjalan, bukan dari klien', () => {
    const { id, startedAt } = start()
    time += 30 * MIN
    ops.saveSoloSession(HOST, makeEntry(id, { technique: 'block', checkIn: false, startedAt: startedAt - 600 * MIN }))
    expect(ops.listSoloSessions(HOST)[id]).toMatchObject({ technique: 'pomodoro', checkIn: true, startedAt, points: 5 })
    expect(ops.listSoloSessions(GUEST)).toEqual({})
  })

  it('menolak menit fokus melebihi waktu sejak sesi dimulai di server', () => {
    const { id } = start()
    time += 10 * MIN
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(id, { focusMin: 11 })))).toBe(ERROR_CODES.INVALID_ARGUMENT)
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(id, { focusMin: 5, endedAt: time + 60 * MIN })))).toBe(ERROR_CODES.INVALID_ARGUMENT)
    expect(ops.saveSoloSession(HOST, makeEntry(id, { focusMin: 10 }))).toBe(id)
  })

  it('sesi baru membatalkan sesi lama, jadi sesi tidak bisa berjalan paralel', () => {
    const first = start()
    const second = start()
    time += 30 * MIN
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(first.id)))).toBe(ERROR_CODES.INVALID_ARGUMENT)
    expect(ops.saveSoloSession(HOST, makeEntry(second.id))).toBe(second.id)
  })

  it('simpan ulang sesi yang sama tidak menggandakan poin', () => {
    const { id } = start()
    time += 30 * MIN
    ops.saveSoloSession(HOST, makeEntry(id))
    expect(ops.saveSoloSession(HOST, makeEntry(id))).toBe(id)
    expect(ops.getProfile(HOST)).toMatchObject({ points: 5, duelPoints: 0, soloPoints: 5, duelFocusMin: 0, soloFocusMin: 27, totalFocusMin: 27, tier: 'teralihkan' })
  })

  it('tanpa Check-In tidak ada poin, dan alasan berakhir harus sesuai', () => {
    const { id } = start({ checkIn: false })
    time += 30 * MIN
    const invalid = ERROR_CODES.INVALID_ARGUMENT
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(id, { endReason: 'missed_checkin' })))).toBe(invalid)
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(id, { endReason: 'completed' })))).toBe(invalid)
    expect(code(() => ops.saveSoloSession(HOST, makeEntry(id, { endReason: 'lain' })))).toBe(invalid)
    expect(code(() => start({ technique: 'lain' }))).toBe(invalid)
    ops.saveSoloSession(HOST, makeEntry(id, { endReason: 'left_tab' }))
    expect(ops.listSoloSessions(HOST)[id].points).toBe(0)
  })
})

describe('lawan tiruan', () => {
  it('bergabung, menjawab Check-In, dan memenangkan battle saat kamu melewatkan Check-In', () => {
    const roomId = ops.createRoom(HOST, { durationMin: 15 })
    expect(bot.join(roomId)).toBe('guest_lobby')
    bot.fillNotes(roomId)
    ops.setNotes(HOST, roomId, 'Traktir es teh di kantin FTI.')
    ops.requestStart(HOST, roomId)
    bot.ready(roomId)
    ops.confirmReady(HOST, roomId)
    ops.startBattle(HOST, roomId)
    ops.setPresence(HOST, roomId, true)

    const [first] = getCheckInWindows(state.db.rooms[roomId])
    time = first.openAt + 3_000
    bot.runBotTick()
    expect(state.db.rooms[roomId].responses[bot.BOT.uid][first.index]).toBe(time)

    time = first.deadline + 1
    bot.runBotTick()
    expect(state.db.rooms[roomId].result).toMatchObject({ outcome: 'win', winnerUid: bot.BOT.uid, loserUid: HOST })
  })

  it('melewatkan Check-In sesuai perintah panel dan memulai battle bila ia host', () => {
    const roomId = bot.createRoomAsBot()
    expect(ops.openRoom(HOST, roomId)).toBe('guest_lobby')
    bot.fillNotes(roomId)
    ops.setNotes(HOST, roomId, 'Bersihkan meja lab.')
    bot.ready(roomId) // host tiruan menekan Mulai
    bot.ready(roomId) // lalu Aku siap
    ops.confirmReady(HOST, roomId)
    bot.runBotTick()
    expect(state.db.rooms[roomId].battle).toBeDefined()

    const index = bot.skipNextCheckIn(roomId)
    const window = getCheckInWindows(state.db.rooms[roomId])[index]
    time = window.openAt + 5_000
    ops.answerCheckIn(HOST, roomId, index)
    expect(getActiveCheckIn(state.db.rooms[roomId], time)).not.toBeNull()
    bot.runBotTick()
    expect(state.db.rooms[roomId].responses[bot.BOT.uid]).toBeUndefined()
    time = window.deadline + 1
    bot.runBotTick()
    expect(state.db.rooms[roomId].result).toMatchObject({ winnerUid: HOST, reason: 'missed_checkin' })
  })
})
