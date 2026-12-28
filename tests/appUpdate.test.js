import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watchAppUpdate } from '../src/lib/appUpdate.js'

function page(css) {
  return {
    querySelector: (selector) => {
      if (selector.startsWith('script')) return { getAttribute: () => '/assets/index.js' }
      if (selector.startsWith('link')) return { getAttribute: () => css }
      return null
    },
  }
}

const route = { name: 'dashboard' }
const reload = vi.fn()
beforeEach(() => {
  route.name = 'dashboard'
  vi.useFakeTimers()
  vi.stubGlobal('window', { setInterval, location: { reload }, addEventListener: vi.fn() })
  vi.stubGlobal('document', { ...page('/assets/old.css'), addEventListener: vi.fn() })
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('DOMParser', class { parseFromString(css) { return page(css) } })
  const store = new Map()
  vi.stubGlobal('sessionStorage', { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '/assets/new.css' }))
  watchAppUpdate({ currentRoute: { value: route }, afterEach: vi.fn() })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('memuat ulang sekali untuk perubahan CSS meskipun server terus mengirim versi yang sama', async () => {
  await vi.advanceTimersByTimeAsync(120000)
  expect(reload).toHaveBeenCalledTimes(1)
})

it('menunda pembaruan selama permainan, penyimpanan hasil, dan formulir', async () => {
  for (const name of ['lobby', 'arena', 'result', 'solo-session', 'solo-summary', 'login', 'register', 'forgot', 'reset']) {
    route.name = name
    await vi.advanceTimersByTimeAsync(60000)
  }
  expect(fetch).not.toHaveBeenCalled()
  expect(reload).not.toHaveBeenCalled()
})

it.each(['arena', 'solo-session'])('membatalkan reload bila respons tiba setelah masuk %s', async name => {
  fetch.mockImplementationOnce(async () => {
    route.name = name
    return { ok: true, text: async () => '/assets/new.css' }
  })
  await vi.advanceTimersByTimeAsync(60000)
  expect(fetch).toHaveBeenCalledOnce()
  expect(reload).not.toHaveBeenCalled()
})
