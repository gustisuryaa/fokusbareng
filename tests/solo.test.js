import { afterEach, describe, expect, it, vi } from 'vitest'
import { SOLO_RULES } from '../src/config/gameRules.js'
import {
  CHECK_IN_STATUS,
  END_REASON,
  answerCheckIn,
  buildSegments,
  buildSoloEntry,
  buildSoloSummary,
  calcSoloPoints,
  createSession,
  describeTechnique,
  formatDuration,
  formatRemainingDuration,
  getActiveCheckIn,
  getAwayFocusMs,
  getCheckInWindows,
  getMissedCheckIn,
  getPlanMs,
  getPosition,
  getStopPoint,
  getTechnique,
  hideSession,
  showSession,
  skipBreak,
  summarizeSolo,
} from '../src/domain/solo.js'

const MIN = 60_000
const START = 1_000_000

function getPlanFocusMin(technique) {
  const focusMin = technique.focusMin ?? Math.max(...SOLO_RULES.blockOptionsMin)
  return focusMin * technique.rounds
}

it('membulatkan sisa sesi ke atas tanpa menambah durasi yang tercatat', () => {
  expect(formatRemainingDuration(115 * 60_000 - 1)).toBe('1 jam 55 mnt')
  expect(formatRemainingDuration(1)).toBe('1 mnt')
  expect(formatRemainingDuration(0)).toBe('0 mnt')
  expect(formatDuration(59_999)).toBe('0 mnt')
})

describe('rencana teknik', () => {
  it('Pomodoro: 4 fokus, 3 istirahat, total 1 jam 55 mnt (M11)', () => {
    const segments = buildSegments(getTechnique('pomodoro'))
    expect(segments.map((segment) => segment.kind)).toEqual(['focus', 'break', 'focus', 'break', 'focus', 'break', 'focus'])
    expect(formatDuration(getPlanMs(segments))).toBe('1 jam 55 mnt')
  })

  it('Satu blok memakai durasi pilihan tanpa istirahat', () => {
    const segments = buildSegments(getTechnique('block'), 45)
    expect(segments).toEqual([{ kind: 'focus', ms: 45 * MIN }])
    expect(formatDuration(getPlanMs(segments))).toBe('45 mnt')
  })

  it('deskripsi sama dengan teks Figma', () => {
    expect(describeTechnique(getTechnique('pomodoro'))).toBe('25 fokus · 5 istirahat · 4 putaran')
    expect(describeTechnique(getTechnique('long'))).toBe('50 fokus · 10 istirahat · 2 putaran')
    expect(describeTechnique(getTechnique('block'))).toBe('15, 25, 45, atau 60 menit tanpa istirahat')
  })
})

describe('posisi sesi', () => {
  const session = createSession({ techniqueId: 'pomodoro', checkIn: false, now: START })

  it('putaran 1 dari 4 dengan sisa waktu (M12)', () => {
    const position = getPosition(session, START + 6 * MIN + 40_000)
    expect(position).toMatchObject({ done: false, number: 1, count: 4, remainingMs: 18 * MIN + 20_000 })
    expect(position.segment.kind).toBe('focus')
  })

  it('istirahat 1 dari 3 setelah fokus pertama (M13)', () => {
    const position = getPosition(session, START + 25 * MIN + 48_000)
    expect(position).toMatchObject({ number: 1, count: 3, remainingMs: 4 * MIN + 12_000 })
    expect(position.segment.kind).toBe('break')
  })

  it('lewati istirahat: putaran 2 mulai saat itu dan sisa sesi berkurang', () => {
    const at = START + 26 * MIN
    const skipped = skipBreak(session, at)
    const position = getPosition(skipped, at)
    expect(position.segment.kind).toBe('focus')
    expect(position.number).toBe(2)
    expect(position.endAt).toBe(getPosition(session, at).endAt - 4 * MIN)
  })

  it('selesai setelah segmen terakhir', () => {
    expect(getPosition(session, START + 115 * MIN).done).toBe(true)
  })
})

describe('Check-In mandiri', () => {
  const fixed = () => 0
  const session = createSession({ techniqueId: 'block', blockMin: 25, checkIn: true, now: START, random: fixed })
  const [first] = getCheckInWindows(session)

  it('memakai jendela 20 detik seperti Arena', () => {
    expect(first.openAt).toBe(START + SOLO_RULES.checkIn.firstAtMs)
    expect(first.deadline - first.openAt).toBe(20_000)
    expect(getActiveCheckIn(session, first.openAt + 1)).toEqual(first)
  })

  it('terlewat: dicatat tidak selesai, menit fokus sampai Check-In dibuka', () => {
    const at = first.deadline + 1
    expect(getMissedCheckIn(session, at)).toEqual(first)
    expect(buildSoloEntry(session, first.openAt, END_REASON.MISSED_CHECKIN)).toMatchObject({
      technique: 'block',
      focusMin: 4,
      completed: false,
      endReason: 'missed_checkin',
    })
  })

  it('dijawab: tidak aktif dan tidak terlewat', () => {
    const answered = answerCheckIn(session, first.key)
    expect(getActiveCheckIn(answered, first.openAt + 1)).toBeNull()
    expect(getMissedCheckIn(answered, first.deadline + 1)).toBeNull()
  })

  it('tanpa Check-In: tidak ada jadwal', () => {
    expect(getCheckInWindows(createSession({ techniqueId: 'pomodoro', checkIn: false, now: START }))).toEqual([])
  })
})

describe('poin', () => {
  it('1 poin per 5 menit fokus, dibulatkan ke bawah', () => {
    const points = (min) => calcSoloPoints(min, true)
    expect([4, 5, 9, 15, 25, 45, 60, 100].map(points)).toEqual([0, 1, 1, 3, 5, 9, 12, 20])
  })

  it('tanpa Check-In tidak ada poin', () => {
    expect(calcSoloPoints(100, false)).toBe(0)
  })

  it('selalu bilangan bulat untuk semua pilihan durasi', () => {
    for (const min of [...SOLO_RULES.blockOptionsMin, 100]) {
      expect(Number.isInteger(calcSoloPoints(min, true))).toBe(true)
    }
  })

  it('batas menit fokus satu sesi = rencana terpanjang', () => {
    const plans = SOLO_RULES.techniques.map((technique) =>
      getPlanFocusMin(technique),
    )
    expect(SOLO_RULES.maxFocusMin).toBe(Math.max(...plans))
    expect(SOLO_RULES.maxFocusMin).toBe(100)
  })

  it('entri sesi memuat status Check-In, bukan poin', () => {
    const session = createSession({ techniqueId: 'pomodoro', checkIn: true, now: START })
    const entry = buildSoloEntry(session, START + 40 * MIN, END_REASON.MANUAL)
    expect(entry.checkIn).toBe(true)
    expect(entry).not.toHaveProperty('points')
  })
})

describe('keluar tab', () => {
  const SEC = 1000
  const tolerance = SOLO_RULES.leaveTabToleranceMs
  const fixed = () => 0
  const fresh = createSession({ techniqueId: 'pomodoro', checkIn: true, now: START, random: fixed })
  // Semua Check-In dianggap dijawab supaya yang diuji hanya aturan keluar tab
  const withCheckIn = getCheckInWindows(fresh).reduce((session, window) => answerCheckIn(session, window.key), fresh)
  const withoutCheckIn = createSession({ techniqueId: 'pomodoro', checkIn: false, now: START })

  it('toleransi sama dengan Arena', () => {
    expect(tolerance).toBe(10 * SEC)
  })

  it('kembali dalam toleransi saat Fokus: sesi lanjut', () => {
    const hidden = hideSession(withCheckIn, START + 2 * MIN)
    const back = START + 2 * MIN + tolerance
    expect(getStopPoint(hidden, back)).toBeNull()
    expect(getAwayFocusMs(hidden, back)).toBe(tolerance)
    expect(showSession(hidden).hiddenAt).toBeNull()
  })

  it('lewat toleransi saat Fokus: berhenti, menit fokus dipotong di hiddenAt', () => {
    const hidden = hideSession(withCheckIn, START + 2 * MIN)
    const stop = getStopPoint(hidden, START + 7 * MIN)
    expect(stop).toEqual({ at: START + 2 * MIN, reason: END_REASON.LEFT_TAB })
    expect(buildSoloEntry(hidden, stop.at, stop.reason)).toMatchObject({ focusMin: 2, endReason: 'left_tab', completed: false })
  })

  it('keluar tab lebih dulu daripada Check-In terlewat: alasan keluar tab', () => {
    const [first] = getCheckInWindows(fresh)
    const hidden = hideSession(fresh, START + MIN)
    expect(getStopPoint(hidden, first.deadline + 1)).toMatchObject({ at: START + MIN, reason: END_REASON.LEFT_TAB })
  })

  it('pindah tab saat Istirahat: tidak berhenti', () => {
    const hidden = hideSession(withCheckIn, START + 26 * MIN)
    expect(getStopPoint(hidden, START + 29 * MIN)).toBeNull()
    expect(getAwayFocusMs(hidden, START + 29 * MIN)).toBe(0)
  })

  it('masih di luar tab saat Fokus berikutnya mulai: dipotong di awal Fokus itu', () => {
    const hidden = hideSession(withCheckIn, START + 26 * MIN)
    const stop = getStopPoint(hidden, START + 31 * MIN)
    expect(stop).toEqual({ at: START + 30 * MIN, reason: END_REASON.LEFT_TAB })
    expect(buildSoloEntry(hidden, stop.at, stop.reason).focusMin).toBe(25)
  })

  it('tanpa Check-In: hanya peringatan, kecuali sesi dibuka lagi setelah tab ditutup', () => {
    const hidden = hideSession(withoutCheckIn, START + 2 * MIN)
    expect(getStopPoint(hidden, START + 10 * MIN)).toBeNull()
    expect(getStopPoint(hidden, START + 10 * MIN, { strict: true })).toMatchObject({ at: START + 2 * MIN })
  })

  it('hiddenAt pertama tidak tertimpa', () => {
    const hidden = hideSession(hideSession(withCheckIn, START + MIN), START + 3 * MIN)
    expect(hidden.hiddenAt).toBe(START + MIN)
  })
})

describe('soloStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  // Lingkungan tes tanpa peramban, jadi localStorage diganti tiruan sederhana
  async function loadStore(saved = {}) {
    const data = new Map(Object.entries(saved))
    vi.stubGlobal('localStorage', {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key),
    })
    let storage
    vi.stubGlobal('window', { addEventListener: (type, handler) => { if (type === 'storage') storage = handler } })
    const store = await import('../src/stores/soloStore.js')
    store.selectSoloOwner('php', 'A')
    return { data, store, storage }
  }

  it('simpan dan baca hiddenAt lewat localStorage', async () => {
    const { data, store } = await loadStore()
    const session = hideSession(createSession({ techniqueId: 'block', blockMin: 15, checkIn: true, now: START }), START + MIN)
    store.setSoloSession(session, store.soloStore.owner)
    const [key] = data.keys()

    vi.resetModules()
    const reloaded = await loadStore(Object.fromEntries(data))
    expect(reloaded.store.soloStore.session.hiddenAt).toBe(START + MIN)
    reloaded.store.setSoloSession(null, reloaded.store.soloStore.owner)
    expect(reloaded.data.has(key)).toBe(false)
  })

  it('memisahkan sesi dan rangkuman saat keluar, berganti akun, lalu kembali', async () => {
    const { store } = await loadStore({ 'fokusbareng:solo-session': '{"id":"lama"}', 'fokusbareng:solo-result': '{}' })
    const { soloStore, selectSoloOwner, setSoloSession, setSoloResult } = store
    const owner = soloStore.owner
    expect([soloStore.session, soloStore.result]).toEqual([null, null])
    setSoloSession({ id: 'a' }, owner)
    setSoloResult({ status: 'failed' }, owner)
    for (const [source, uid] of [['php', null], ['mock', 'A'], ['php', 'B']]) {
      selectSoloOwner(source, uid)
      setSoloSession({ id: 'terlambat' }, owner)
      setSoloResult({ status: 'saved' }, owner)
      expect([soloStore.session, soloStore.result]).toEqual([null, null])
    }
    setSoloSession({ id: 'b' }, soloStore.owner)
    selectSoloOwner('php', 'A')
    expect(soloStore.session.id).toBe('a')
    expect(soloStore.result.status).toBe('failed')
    selectSoloOwner('php', 'B')
    expect(soloStore.session.id).toBe('b')
  })

  it('menerima perpindahan tab hanya untuk akun dan sumber data yang sama', async () => {
    const { store, data, storage } = await loadStore()
    const { soloStore, setSoloSession, setSoloResult } = store
    setSoloSession({ tabId: store.TAB_ID }, soloStore.owner)
    setSoloResult({ status: 'saving' }, soloStore.owner)
    const [session, result] = data.keys()
    data.set(session, '{"tabId":"lain"}')
    data.set(result, '{"status":"saved"}')
    storage({ key: session.replace(':A', ':B') })
    storage({ key: result.replace('php', 'mock') })
    expect(soloStore.session.tabId).toBe(store.TAB_ID)
    expect(soloStore.result.status).toBe('saving')
    storage({ key: session })
    storage({ key: result })
    expect(soloStore.session.tabId).toBe('lain')
    expect(soloStore.result.status).toBe('saved')
    data.clear()
    storage({ key: null })
    expect([soloStore.session, soloStore.result]).toEqual([null, null])
  })

  it('setiap tab punya penanda sendiri', async () => {
    const first = (await loadStore()).store.TAB_ID
    vi.resetModules()
    const second = (await loadStore()).store.TAB_ID
    expect(first).not.toBe(second)
  })
})

describe('Rangkuman sesi', () => {
  const pomodoro = createSession({ techniqueId: 'pomodoro', checkIn: true, now: START, random: () => 0 })
  const summaryAt = (session, at, reason, options) => buildSoloSummary(session, buildSoloEntry(session, at, reason), options)

  it('selesai: 4 dari 4 putaran, 100 menit, 20 poin (M32)', () => {
    const summary = summaryAt(pomodoro, START + 115 * MIN, END_REASON.COMPLETED)
    expect(summary).toMatchObject({ techniqueName: 'Pomodoro', round: 4, roundCount: 4, blockMin: null, points: 20 })
    expect(summary.checkInStatus).toBe(CHECK_IN_STATUS.ON)
  })

  it('dihentikan di putaran 2 (M33)', () => {
    expect(summaryAt(pomodoro, START + 40 * MIN, END_REASON.MANUAL)).toMatchObject({ round: 2, points: 7 })
  })

  it('Check-In terlewat: status terlewat dan nomornya (M34)', () => {
    const summary = summaryAt(pomodoro, START + 4 * MIN, END_REASON.MISSED_CHECKIN, { missedNumber: 1 })
    expect(summary).toMatchObject({ checkInStatus: CHECK_IN_STATUS.MISSED, missedNumber: 1, round: 1 })
  })

  it('satu blok tanpa Check-In: panjang blok, poin 0 (M35)', () => {
    const block = createSession({ techniqueId: 'block', blockMin: 25, checkIn: false, now: START })
    const summary = summaryAt(block, START + 25 * MIN, END_REASON.COMPLETED)
    expect(summary).toMatchObject({ blockMin: 25, points: 0, checkInStatus: CHECK_IN_STATUS.OFF })
  })
})

describe('riwayat', () => {
  it('menit fokus tidak menghitung istirahat', () => {
    const session = createSession({ techniqueId: 'pomodoro', checkIn: false, now: START })
    expect(buildSoloEntry(session, START + 40 * MIN, END_REASON.MANUAL).focusMin).toBe(35)
    expect(buildSoloEntry(session, START + 115 * MIN, END_REASON.COMPLETED)).toMatchObject({ focusMin: 100, completed: true })
  })

  it('Hari ini, Minggu ini, dan Sesi selesai', () => {
    const now = new Date(2026, 10, 25, 20, 0).getTime() // Rabu
    const entries = {
      a: { technique: 'pomodoro', focusMin: 100, endedAt: new Date(2026, 10, 25, 9).getTime(), completed: true },
      b: { technique: 'block', focusMin: 10, endedAt: new Date(2026, 10, 24, 9).getTime(), completed: false },
      c: { technique: 'long', focusMin: 100, endedAt: new Date(2026, 10, 22, 9).getTime(), completed: true }, // Minggu lalu
    }
    const summary = summarizeSolo(entries, now)
    expect(summary).toMatchObject({ todayMin: 100, weekMin: 110, completedCount: 2 })
    expect(summary.recent.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
  })

  it('suara Check-In hanya menyala bila Check-In aktif', () => {
    expect(createSession({ techniqueId: 'pomodoro', checkIn: true, now: START }).checkInSound).toBe(true)
    expect(createSession({ techniqueId: 'pomodoro', checkIn: true, sound: false, now: START }).checkInSound).toBe(false)
    expect(createSession({ techniqueId: 'pomodoro', checkIn: false, sound: true, now: START }).checkInSound).toBe(false)
  })
})
