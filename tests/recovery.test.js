import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, reactive, ssrContextKey } from 'vue'
import { authStore } from '@/stores/authStore'
import { selectSoloOwner, setSoloSession, setSoloResult, soloStore } from '@/stores/soloStore'
import { createSession } from '@/domain/solo'
import Recovery from '@/views/RecoveryView.vue'
import Arena from '@/views/ArenaView.vue'
import Lobby from '@/views/LobbyView.vue'
import Result from '@/views/ResultView.vue'
import Solo from '@/views/SoloView.vue'
import SoloSession from '@/views/SoloSessionView.vue'
import SoloSummary from '@/views/SoloSummaryView.vue'
import * as api from '@/services'

const route = vi.hoisted(() => ({ query: { mode: 'demo' }, hash: '' }))
const router = vi.hoisted(() => ({ resolve: ({ query }) => ({ href: query.redirect }), replace: vi.fn(), push: vi.fn(), guard: null }))
vi.mock('vue-router', () => ({
  useRouter: () => router,
  useRoute: () => route,
  onBeforeRouteLeave: (fn) => { router.guard = fn },
  RouterLink: {},
}))
vi.mock('@/services', async () => ({
  ...await import('@/services/errors'),
  DATA_SOURCE: 'php',
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  openRoom: vi.fn(),
  listenRoom: vi.fn(),
  readRoom: vi.fn(),
  setPresence: vi.fn(async () => {}),
  getPlayerName: vi.fn(async () => 'Tamu'),
  setNotes: vi.fn(async () => {}),
  claimResult: vi.fn(),
  answerCheckIn: vi.fn(async () => {}),
  getProfile: vi.fn(async () => ({ name: 'Tamu', points: 10 })),
  applyPoints: vi.fn(async () => ({ delta: 4 })),
  saveSoloSession: vi.fn(),
  listSoloSessions: vi.fn(async () => ({})),
  startSoloSession: vi.fn(),
  updateSoloSession: vi.fn(),
  onConnectionChange: vi.fn(() => () => {}),
  getServerOffset: vi.fn(async () => 0),
}))

// Jalankan setup dan siklus hidup asli tanpa memerlukan DOM atau pustaka tes tambahan.
const renderer = createRenderer({ createComment: () => ({}), insert() {}, remove() {}, parentNode: () => ({}), nextSibling: () => null })
let app
function mount(view, props = { id: 'r1' }) {
  let state
  const component = {
    props: view.props,
    setup(input, context) {
      state = view.setup(input, context)
      return () => null
    },
  }
  app = renderer.createApp({ render: () => h(component, { ...props }) })
  app.provide(ssrContextKey, {})
  app.mount({})
  return state
}

const running = { meta: { hostUid: 'A', durationMin: 15 }, guestUid: 'B', battle: { startedAt: Date.now() } }
const finished = {
  ...running, notes: { B: 'Bawa buku' },
  result: { outcome: 'win', winnerUid: 'B', loserUid: 'A', reason: 'forfeit', at: Date.now() },
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  authStore.user = { uid: 'A' }
  selectSoloOwner('php', 'A')
})
afterEach(() => {
  app?.unmount()
  app = null
  selectSoloOwner('php', null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('Arena tetap meminta konfirmasi biasa tetapi mengizinkan pengalihan ketika sesi habis', async () => {
  const stop = vi.fn()
  api.listenRoom.mockImplementationOnce((id, send) => { send(running); return stop })
  const state = mount(Arena)
  expect(router.guard()).toBe(false)
  state.exitOpen.value = false
  authStore.user = null
  expect(router.guard()).toBe(true)
  expect(state.exitOpen.value).toBe(false)
  app.unmount()
  app = null
  expect(stop).toHaveBeenCalled()
  expect(api.setPresence).toHaveBeenLastCalledWith('r1', false)
})

it('Arena PHP menunggu hasil polling tanpa mengirim klaim saat waktu habis', async () => {
  const state = mount(Arena)
  const [, send] = api.listenRoom.mock.calls[0]
  const battle = { startedAt: Date.now() - 899900 }
  send({ ...running, battle })
  api.onConnectionChange.mock.calls[0][0](true)
  await vi.advanceTimersByTimeAsync(1500)
  expect(state.remainingMs.value).toBe(0)
  expect(api.claimResult).not.toHaveBeenCalled()
  expect(router.replace).not.toHaveBeenCalled()
  send({ ...running, battle, result: { outcome: 'draw', reason: 'timeup', at: Date.now() } })
  await vi.advanceTimersByTimeAsync(1)
  expect(router.replace).toHaveBeenCalledTimes(1)
  expect(router.replace).toHaveBeenCalledWith(expect.objectContaining({ name: 'result' }))
})

it('Arena yang sudah diputus saat masuk ulang langsung membuka Hasil', () => {
  api.listenRoom.mockImplementationOnce((id, send) => send(finished))
  mount(Arena)
  expect(router.replace).toHaveBeenCalledWith({ name: 'result', params: { id: 'r1' }, query: { mode: 'demo' } })
})

it('Hasil mencoba lagi, membuka Notes pemenang, lalu berhenti membaca', async () => {
  api.readRoom.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(finished)
  const state = mount(Result)
  await vi.advanceTimersByTimeAsync(1)
  expect(state.problem.value).toBe('unavailable')
  expect(router.replace).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10000)
  expect(state.winnerNotes.value).toBe('Bawa buku')
  expect(state.notesOpen.value).toBe(true)
  expect(api.readRoom).toHaveBeenCalledTimes(2)
  expect(api.applyPoints).toHaveBeenCalledTimes(1)
})

it.each([[null, 'not-found'], [{ meta: { hostUid: 'B' } }, 'permission-denied']])('Hasil membedakan room hilang dan bukan peserta (%s)', async (room, code) => {
  api.readRoom.mockResolvedValueOnce(room)
  const state = mount(Result)
  await vi.advanceTimersByTimeAsync(5000)
  expect(state.problem.value).toBe(code)
  expect(api.readRoom).toHaveBeenCalledTimes(1)
  expect(api.applyPoints).not.toHaveBeenCalled()
})

it('balasan Lobi lama tidak memulai detak, polling, atau pengalihan', async () => {
  const first = Promise.withResolvers()
  const second = Promise.withResolvers()
  api.openRoom.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const props = reactive({ id: 'r1' })
  mount(Lobby, props)
  props.id = 'r2'
  await nextTick()
  expect(api.openRoom.mock.calls[0][1].aborted).toBe(true)
  first.resolve('host_lobby')
  await nextTick()
  app.unmount()
  app = null
  second.resolve('arena')
  await vi.advanceTimersByTimeAsync(5000)
  expect(api.setPresence).not.toHaveBeenCalled()
  expect(api.listenRoom).not.toHaveBeenCalled()
  expect(router.replace).not.toHaveBeenCalled()
})

it('keluar dari Lobi membatalkan percobaan ulang', async () => {
  api.openRoom.mockRejectedValueOnce({ code: 'unavailable', message: 'Coba lagi' })
  mount(Lobby)
  await vi.advanceTimersByTimeAsync(1)
  app.unmount()
  app = null
  await vi.advanceTimersByTimeAsync(5000)
  expect(api.openRoom).toHaveBeenCalledTimes(1)
})

it('Mandiri tidak menganggap sesi habis sebagai pengambilalihan tab', async () => {
  setSoloSession(createSession({ techniqueId: 'block', blockMin: 15, now: Date.now() }), soloStore.owner)
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(1)
  expect(router.guard()).toBe(false)
  state.exitOpen.value = false
  selectSoloOwner('php', null)
  authStore.user = null
  await nextTick()
  expect(router.guard()).toBe(true)
  expect(state.exitOpen.value).toBe(false)
  expect(router.replace).not.toHaveBeenCalled()
})

it('balasan penyimpanan rangkuman akun lama tidak menimpa akun baru', async () => {
  const pending = Promise.withResolvers()
  api.saveSoloSession.mockReturnValueOnce(pending.promise)
  setSoloResult({ status: 'saving', summary: { entry: { id: 'a' } } }, soloStore.owner)
  mount(SoloSummary, {})
  selectSoloOwner('php', 'B')
  authStore.user = { uid: 'B' }
  setSoloResult({ status: 'failed', summary: { entry: { id: 'b' } } }, soloStore.owner)
  pending.resolve()
  await vi.advanceTimersByTimeAsync(1)
  expect(soloStore.result).toMatchObject({ status: 'failed', summary: { entry: { id: 'b' } } })
})

it('Mandiri akun B tidak melanjutkan sesi akun A meski respons mulai tiba terlambat', async () => {
  const pending = Promise.withResolvers()
  api.startSoloSession.mockReturnValueOnce(pending.promise)
  const state = mount(Solo, {})
  const action = state.startSession()
  selectSoloOwner('php', 'B')
  authStore.user = { uid: 'B' }
  pending.resolve({ id: 'a', startedAt: Date.now() })
  await action
  expect(soloStore.session).toBeNull()
  expect(router.push).not.toHaveBeenCalled()
  expect(router.replace).not.toHaveBeenCalled()
})

it('Hasil membatalkan timer otomatis saat dicoba manual', async () => {
  api.readRoom.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(finished)
  const state = mount(Result)
  await vi.advanceTimersByTimeAsync(50)
  await state.loadResult()
  await vi.advanceTimersByTimeAsync(5000)
  expect(api.readRoom).toHaveBeenCalledTimes(2)
  expect(state.winnerNotes.value).toBe('Bawa buku')
})

it('Hasil berhenti mencoba ketika halaman ditutup', async () => {
  api.readRoom.mockRejectedValueOnce({ code: 'unavailable' })
  mount(Result)
  await vi.advanceTimersByTimeAsync(50)
  app.unmount()
  app = null
  await vi.advanceTimersByTimeAsync(5000)
  expect(api.readRoom).toHaveBeenCalledTimes(1)
})

it('timer berjalan selama sinkronisasi awal dan jawaban berhasil hanya dikirim sekali', async () => {
  const sync = Promise.withResolvers()
  api.getServerOffset.mockReturnValueOnce(sync.promise)
  const battle = { startedAt: Date.now(), checkIns: [{ offsetMs: 0 }] }
  api.listenRoom.mockImplementationOnce((id, send) => { send({ ...running, battle }); return vi.fn() })
  const state = mount(Arena)
  const initial = state.remainingMs.value
  await vi.advanceTimersByTimeAsync(4500)
  expect(state.remainingMs.value).toBe(initial - 4500)
  expect(state.checkInOpen.value).toBe(true)
  await state.handleAnswer()
  await state.handleAnswer()
  expect(api.answerCheckIn).toHaveBeenCalledTimes(1)
  expect(state.checkInOpen.value).toBe(false)
  sync.resolve(0)
})

it('pemulihan setelah 11 detik menunggu pembacaan server', async () => {
  const state = mount(Arena)
  const online = api.onConnectionChange.mock.calls[0][0]
  const [, send, onRead] = api.listenRoom.mock.calls[0]
  send(running)
  online(true)
  online(false)
  await vi.advanceTimersByTimeAsync(11000)
  online(true)
  expect(state.helper.value.text).toMatch(/Memeriksa/)
  onRead({ message: 'Database belum siap.' })
  expect(state.selfReconnectedAt.value).toBeNull()
  send(running)
  onRead(null)
  expect(state.selfReconnectedAt.value).not.toBeNull()
})

it('Hasil membedakan gagal baca, poin nol dan poin room lain', async () => {
  api.readRoom.mockResolvedValueOnce(finished)
  api.applyPoints.mockRejectedValueOnce(new Error('offline'))
  api.getProfile.mockResolvedValueOnce({ points: 80, lastMatch: { roomId: 'lain', delta: 8 } })
  const state = mount(Result)
  await vi.advanceTimersByTimeAsync(1)
  expect(state.delta.value).toBeNull()
  expect(state.pointsAfter.value).toBe(80)
  api.applyPoints.mockResolvedValueOnce({ delta: 0 })
  await state.recordPoints('r1')
  expect(state.delta.value).toBe(0)
})

it('Lobi menunggu batas permintaan dan mempertahankan draft saat gagal simpan', async () => {
  api.openRoom.mockRejectedValueOnce({ code: 'rate-limited', retryMs: 8000, message: 'Tunggu' })
    .mockResolvedValueOnce('host_lobby')
  const state = mount(Lobby)
  await vi.advanceTimersByTimeAsync(7999)
  expect(api.openRoom).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  const [, send] = api.listenRoom.mock.calls[0]
  send({ meta: { hostUid: 'A', durationMin: 15, expiresAt: Date.now() + 60000 } })
  state.notesDraft.value = 'Bawa buku'
  api.setNotes.mockRejectedValueOnce(new Error('offline'))
  const saving = state.saveDraft()
  expect(state.notesInlineHint.value).toBe('Menyimpan…')
  await saving
  expect(state.notesInlineHint.value).toContain('Belum tersimpan')
  await state.saveDraft()
  expect(state.notesInlineHint.value).toBe('Tersimpan')
})

it('Mandiri membedakan sesi yang sudah diganti dari jaringan terputus', async () => {
  api.saveSoloSession.mockRejectedValueOnce({ code: 'invalid-argument', message: 'Sesi sudah diganti.' })
  setSoloResult({ status: 'saving', summary: { entry: { id: 'lama' } } }, soloStore.owner)
  const state = mount(SoloSummary, {})
  await vi.advanceTimersByTimeAsync(1)
  expect(soloStore.result.invalid).toBe(true)
  expect(state.descriptionText.value).toBe('Sesi sudah diganti.')
})

it('Lobi mempertahankan Notes saat pindah ukuran layar dan menghentikan listener ketika keluar', async () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  const remove = vi.spyOn(media, 'removeEventListener')
  window.matchMedia = vi.fn(() => media)
  api.openRoom.mockResolvedValueOnce('host_lobby')
  const state = mount(Lobby)
  await vi.advanceTimersByTimeAsync(1)
  api.listenRoom.mock.calls[0][1]({ meta: { hostUid: 'A', durationMin: 15, expiresAt: Date.now() + 60000 } })
  expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 1024px)')
  state.openNotesSheet()
  state.notesDraft.value = 'Catatan yang belum dikirim'
  for (const width of [360, 390, 430, 768, 1024, 1440, 390]) {
    media.matches = width >= 1024
    media.dispatchEvent(Object.assign(new Event('change'), { matches: media.matches }))
    await nextTick()
    expect(state.isDesktop.value).toBe(width >= 1024)
    expect(state.notesDraft.value).toBe('Catatan yang belum dikirim')
  }
  app.unmount()
  app = null
  expect(remove).toHaveBeenCalledWith('change', expect.any(Function))
})

it('Arena melepas wake lock yang baru disetujui setelah pindah halaman', async () => {
  const lock = Promise.withResolvers()
  const release = vi.fn(async () => {})
  vi.stubGlobal('navigator', { wakeLock: { request: vi.fn(() => lock.promise) } })
  mount(Arena)
  app.unmount()
  app = null
  lock.resolve({ release })
  await nextTick()
  expect(release).toHaveBeenCalledOnce()
})

it('room penuh hanya menunjukkan status tanpa meminta detail atau nama peserta', async () => {
  api.openRoom.mockResolvedValueOnce('full')
  const state = mount(Lobby)
  await vi.advanceTimersByTimeAsync(5000)
  expect(state.entry.value).toBe('full')
  expect(api.readRoom).not.toHaveBeenCalled()
  expect(api.getPlayerName).not.toHaveBeenCalled()
  expect(api.listenRoom).not.toHaveBeenCalled()
  expect(api.setPresence).not.toHaveBeenCalled()
})

it('Mandiri menunggu jam server sebelum menilai Check-In saat jam perangkat maju', async () => {
  const sync = Promise.withResolvers()
  api.getServerOffset.mockReturnValueOnce(sync.promise)
  setSoloSession(createSession({ id: 'jam', techniqueId: 'pomodoro', checkIn: true, now: Date.now() - 900000 }), soloStore.owner)
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(850)
  expect(state.ended.value).toBe(false)
  sync.resolve(-900000)
  await vi.advanceTimersByTimeAsync(1500)
  expect(state.ready.value).toBe(true)
  expect(state.ended.value).toBe(false)
})

it('jawaban yang kehilangan respons dikonfirmasi setelah muat ulang walau batas sudah lewat', async () => {
  const session = createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
    now: Date.now() - 259000, serverSchedule: [[240000]] })
  setSoloSession(session, soloStore.owner)
  api.updateSoloSession.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(Date.now())
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  await state.handleAnswer()
  await vi.advanceTimersByTimeAsync(1500)
  expect(soloStore.session.pending.key).toBe('0-0')
  app.unmount()
  const restored = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(500)
  expect(api.updateSoloSession).toHaveBeenCalledTimes(2)
  expect(soloStore.session.answered['0-0']).toBe(true)
  expect(restored.ended.value).toBe(false)
})

it('jawaban yang tidak sampai dan ditolak setelah batas tetap dihitung terlewat', async () => {
  setSoloSession(createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
    now: Date.now() - 259000, serverSchedule: [[240000]] }), soloStore.owner)
  api.updateSoloSession.mockRejectedValueOnce({ code: 'unavailable' }).mockRejectedValueOnce({ code: 'invalid-argument' })
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  await state.handleAnswer()
  expect(router.guard()).toBe(false)
  await vi.advanceTimersByTimeAsync(3000)
  state.confirmEnd()
  expect(state.ended.value).toBe(true)
  expect(soloStore.result.summary.entry.endReason).toBe('missed_checkin')
})

it('perangkat lama berhenti saat sinkronisasi mendeteksi pengambilalihan', async () => {
  setSoloSession(createSession({ id: 's', techniqueId: 'long', now: Date.now(), serverSchedule: {} }), soloStore.owner)
  api.getServerOffset.mockRejectedValueOnce({ code: 'solo-ended' })
  mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  expect(api.getServerOffset).toHaveBeenCalledWith('s')
  expect(soloStore.session).toBeNull()
  expect(router.replace).toHaveBeenCalledWith({ name: 'solo' })
  expect(api.saveSoloSession).not.toHaveBeenCalled()
})

it('timer tetap berjalan saat sinkronisasi kedua gagal dan bisa dicoba lagi', async () => {
  setSoloSession(createSession({ id: 's', techniqueId: 'long', now: Date.now(), serverSchedule: {} }), soloStore.owner)
  api.getServerOffset.mockResolvedValueOnce(0).mockRejectedValueOnce({ code: 'unavailable' })
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(10500)
  expect(state.ready.value).toBe(true)
  expect(state.failed.value).toBe(true)
  await state.refreshOffset()
  expect(state.failed.value).toBe(false)
})

it('mengulang lewati jeda memakai waktu asli dari server', async () => {
  const start = Date.now() - 26 * 60000
  setSoloSession(createSession({ id: 's', techniqueId: 'pomodoro', now: start, serverSchedule: {} }), soloStore.owner)
  api.updateSoloSession.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(start + 26 * 60000)
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  await state.handleSkip()
  await vi.advanceTimersByTimeAsync(3500)
  expect(soloStore.session.starts[2]).toBe(start + 26 * 60000)
  expect(state.isBreak.value).toBe(false)
})

it('lanjut perangkat lain memakai teknik, jawaban dan jeda dari server', async () => {
  const now = Date.now()
  api.startSoloSession.mockResolvedValueOnce({ conflict: 'lama', canResume: true })
    .mockResolvedValueOnce({ id: 'baru', technique: 'long', startedAt: now - 3200000, serverNow: now,
      checkIn: true, checkIns: { 0: [240000], 2: [] }, answered: { '0-0': true }, starts: { 2: now - 1000 } })
  const state = mount(Solo, {})
  await state.startSession()
  expect(state.conflict.value.conflict).toBe('lama')
  await state.startSession({ resume: 'lama' })
  expect(api.startSoloSession).toHaveBeenLastCalledWith(expect.objectContaining({ resume: 'lama' }))
  expect(soloStore.session).toMatchObject({ id: 'baru', techniqueId: 'long', answered: { '0-0': true }, starts: { 2: now - 1000 } })
})

it.each([2, 10, 11])('Mandiri menghitung %i detik di luar tab tanpa waktu menunggu jawaban', async seconds => {
  const response = Promise.withResolvers()
  api.updateSoloSession.mockReturnValueOnce(response.promise)
  setSoloSession(createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
    now: Date.now() - 241000, serverSchedule: [[240000]] }), soloStore.owner)
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  const action = state.handleAnswer()
  state.onHide()
  await vi.advanceTimersByTimeAsync(seconds * 1000)
  state.onReturn()
  await vi.advanceTimersByTimeAsync(10000)
  response.resolve(Date.now())
  await action
  await vi.advanceTimersByTimeAsync(500)
  if (seconds > 10) expect(soloStore.result.summary.entry.endReason).toBe('left_tab')
  else expect(soloStore.session?.answered['0-0']).toBe(true)
})

it('muat ulang saat konfirmasi tertunda tidak memperpanjang waktu keluar tab', async () => {
  const response = Promise.withResolvers()
  api.updateSoloSession.mockRejectedValueOnce({ code: 'unavailable' }).mockReturnValueOnce(response.promise)
  setSoloSession(createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
    now: Date.now() - 241000, serverSchedule: [[240000]] }), soloStore.owner)
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  await state.handleAnswer()
  state.onHide()
  app.unmount()
  await vi.advanceTimersByTimeAsync(2000)
  mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(12000)
  response.resolve(Date.now())
  await vi.advanceTimersByTimeAsync(500)
  expect(soloStore.session?.answered['0-0']).toBe(true)
})

it.each([
  ['/room/latihan?mode=demo', 899999, '/room/latihan?mode=demo'],
  ['/room/latihan', 900000, '/masuk'],
  ['//example.test', 100, '/masuk'],
  [null, 100, '/masuk'],
])('pemulihan ulang menjaga tujuan %s sesuai waktu server (%i ms)', async (path, elapsed, expected) => {
  const storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  })
  Object.assign(route, { name: 'reset', query: {}, hash: '#token=invalid' })
  expect(mount(Recovery, {}).invalid.value).toBe(true)
  app.unmount()
  const start = 1000000
  for (const [query, serverNow] of [[{ redirect: path }, start], [{ retry: '1' }, start + 50]]) {
    Object.assign(route, { name: 'forgot', query })
    api.requestPasswordReset.mockResolvedValueOnce({ serverNow })
    const form = mount(Recovery, {})
    form.email.value = 'latihan@example.test'
    await form.submit()
    expect(form.done.value).toBe(true)
    app.unmount()
  }
  Object.assign(route, { name: 'reset', query: {}, hash: '#token=' + 'a'.repeat(64) })
  api.resetPassword.mockResolvedValueOnce({ serverNow: start + elapsed })
  const form = mount(Recovery, {})
  form.password.value = form.confirm.value = 'sandi-latihan-baru'
  await form.submit()
  expect(form.done.value).toBe(true)
  expect(form.loginUrl.value).toBe(expected)
  expect(storage.size).toBe(0)
  Object.assign(route, { name: undefined, query: { mode: 'demo' }, hash: '' })
})

it.each([[2000, 5500, false], [2000, 10000, false], [2000, 11000, true], [11000, 2000, true]])(
  'sebelum jam siap, pisahkan dua periode keluar tab (%i dan %i ms)', async (first, second, stopped) => {
    const session = createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
      now: Date.now() - 120000, serverSchedule: [[240000]] })
    setSoloSession({ ...session, hiddenAt: Date.now() - first }, soloStore.owner)
    const clock = Promise.withResolvers()
    api.getServerOffset.mockReturnValueOnce(clock.promise)
    const state = mount(SoloSession, {})
    await vi.advanceTimersByTimeAsync(3500)
    document.visibilityState = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1000)
    clock.resolve(0)
    await vi.advanceTimersByTimeAsync(second - 1000)
    document.visibilityState = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    expect(state.ended.value).toBe(stopped)
    if (stopped) expect(soloStore.result.summary.entry.endReason).toBe('left_tab')
    else expect(soloStore.session.hiddenAt).toBeNull()
  },
)

it('Kembali saat jawaban tertunda meminta konfirmasi dan menunggu hasil server', async () => {
  setSoloSession(createSession({ id: 's', techniqueId: 'block', blockMin: 15, checkIn: true,
    now: Date.now() - 299000, serverSchedule: [[290000]] }), soloStore.owner)
  api.updateSoloSession.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce(Date.now())
  const state = mount(SoloSession, {})
  await vi.advanceTimersByTimeAsync(250)
  await state.handleAnswer()
  expect(router.guard()).toBe(false)
  expect(state.exitOpen.value).toBe(true)
  state.confirmEnd()
  expect(state.ended.value).toBe(false)
  await vi.advanceTimersByTimeAsync(3500)
  expect(soloStore.session.answered['0-0']).toBe(true)
  state.confirmEnd()
  expect(soloStore.result.summary.entry.endReason).toBe('manual')
})

it.each(['tersambung', 'kedaluwarsa', 'ganti akun', 'sudah tercatat', 'keluar'])(
  'jawaban Arena yang tertunda saat %s', async (situasi) => {
    const network = { onLine: false }
    vi.stubGlobal('navigator', network)
    const battle = { startedAt: Date.now(), checkIns: [{ offsetMs: 0 }, { offsetMs: 30000 }] }
    const state = mount(Arena)
    const [, send] = api.listenRoom.mock.calls[0]
    send({ ...running, battle })
    await nextTick()
    await state.handleAnswer()
    await state.handleAnswer()
    expect(api.answerCheckIn).not.toHaveBeenCalled()
    expect(state.answerStatus.value).toMatch(/Offline/)
    if (situasi === 'kedaluwarsa') await vi.advanceTimersByTimeAsync(31000)
    if (situasi === 'ganti akun') {
      authStore.user = { uid: 'B' }
      await nextTick()
      authStore.user = { uid: 'A' }
    }
    if (situasi === 'sudah tercatat') send({ ...running, battle, responses: { A: { 0: Date.now() } } })
    if (situasi === 'keluar') {
      app.unmount()
      app = null
    }
    await nextTick()
    network.onLine = true
    await vi.advanceTimersByTimeAsync(3000)
    expect(api.answerCheckIn).toHaveBeenCalledTimes(situasi === 'tersambung' ? 1 : 0)
    if (situasi === 'tersambung') expect(api.answerCheckIn).toHaveBeenCalledWith('r1', 0)
  },
)

it('Arena menunggu Retry-After dan berhenti saat server menolak jawaban', async () => {
  const state = mount(Arena)
  const battle = { startedAt: Date.now(), checkIns: [{ offsetMs: 0 }] }
  api.listenRoom.mock.calls[0][1]({ ...running, battle })
  await nextTick()
  api.answerCheckIn.mockRejectedValueOnce({ code: 'rate-limited', retryMs: 3000 })
    .mockRejectedValueOnce({ code: 'permission-denied', message: 'Ditolak' })
  await state.handleAnswer()
  await vi.advanceTimersByTimeAsync(2750)
  expect(api.answerCheckIn).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(5000)
  expect(api.answerCheckIn).toHaveBeenCalledTimes(2)
  expect(state.answerStatus.value).toBe('Ditolak')
})

it.each(['cocok', 'diubah', 'tanpa ketukan', 'kedaluwarsa', 'tercatat', 'selesai', 'belum dibuka'])(
  'refresh Arena memeriksa penanda pada pembacaan pertama: %s', async (situasi) => {
    const storage = new Map()
    const key = 'fokusbareng:check-in'
    vi.stubGlobal('sessionStorage', {
      getItem: k => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
      removeItem: k => storage.delete(k),
    })
    if (situasi !== 'tanpa ketukan') storage.set(key, situasi === 'diubah' ? 'lain' : 'aktif')
    const state = mount(Arena)
    const [, send] = api.listenRoom.mock.calls[0]
    const battle = { startedAt: Date.now() - (situasi === 'kedaluwarsa' ? 21000 : 0), checkIns: [{ offsetMs: 0 }] }
    expect(api.answerCheckIn).not.toHaveBeenCalled()
    send({
      ...running, battle, checkInKey: situasi === 'belum dibuka' ? undefined : 'aktif',
      responses: situasi === 'tercatat' ? { A: { 0: Date.now() } } : {},
      result: situasi === 'selesai' ? finished.result : null,
    })
    await vi.advanceTimersByTimeAsync(1000)
    if (situasi === 'belum dibuka') send({ ...running, battle, checkInKey: 'aktif' })
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.answerCheckIn).toHaveBeenCalledTimes(situasi === 'cocok' ? 1 : 0)
    expect(storage.has(key)).toBe(false)
    if (situasi === 'cocok') expect(state.checkInOpen.value).toBe(false)
  },
)
