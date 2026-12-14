import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, reactive, ssrContextKey } from 'vue'
import { authStore } from '@/stores/authStore'
import { selectSoloOwner, setSoloSession, setSoloResult, soloStore } from '@/stores/soloStore'
import { createSession } from '@/domain/solo'
import Arena from '@/views/ArenaView.vue'
import Lobby from '@/views/LobbyView.vue'
import Result from '@/views/ResultView.vue'
import Solo from '@/views/SoloView.vue'
import SoloSession from '@/views/SoloSessionView.vue'
import SoloSummary from '@/views/SoloSummaryView.vue'
import * as api from '@/services'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), guard: null }))
vi.mock('vue-router', () => ({
  useRouter: () => router,
  useRoute: () => ({ query: { mode: 'demo' } }),
  onBeforeRouteLeave: (fn) => { router.guard = fn },
  RouterLink: {},
}))
vi.mock('@/services', async () => ({
  ...await import('@/services/errors'),
  DATA_SOURCE: 'php',
  openRoom: vi.fn(),
  listenRoom: vi.fn(),
  readRoom: vi.fn(),
  setPresence: vi.fn(async () => {}),
  getProfile: vi.fn(async () => ({ name: 'Tamu', points: 10 })),
  applyPoints: vi.fn(async () => ({ delta: 4 })),
  saveSoloSession: vi.fn(),
  listSoloSessions: vi.fn(async () => ({})),
  startSoloSession: vi.fn(),
  onConnectionChange: () => () => {},
  getServerOffset: async () => 0,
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
