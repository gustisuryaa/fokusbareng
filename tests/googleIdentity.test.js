import { afterEach, describe, expect, it, vi } from 'vitest'

// Skrip Google dimuat lewat tag script. Dokumen dan window tiruan: tanpa jaringan dan tanpa DOM.
function fakePage() {
  const scripts = []
  const doc = { createElement: () => ({}), head: { append: (script) => scripts.push(script) } }
  return { doc, win: {}, scripts }
}
const fakeGsi = () => ({ initialize: vi.fn() })
// Modul menyimpan status (sedang memuat, sudah initialize): muat baru di tiap uji
const load = async () => {
  vi.resetModules()
  return import('../src/lib/googleIdentity.js')
}

describe('loadGoogleIdentity', () => {
  afterEach(() => vi.useRealTimers())

  it('memberi objek Google setelah skrip selesai, dan hanya memasang satu skrip', async () => {
    const { loadGoogleIdentity } = await load()
    const { doc, win, scripts } = fakePage()
    const first = loadGoogleIdentity(doc, win)
    const second = loadGoogleIdentity(doc, win)
    expect(scripts).toHaveLength(1)
    expect(scripts[0].src).toContain('https://accounts.google.com/gsi/client')
    win.google = { accounts: { id: fakeGsi() } }
    scripts[0].onload()
    expect(await first).toBe(win.google.accounts.id)
    expect(await second).toBe(win.google.accounts.id)
  })

  it('memberi null saat skrip gagal, lalu boleh dicoba lagi', async () => {
    const { loadGoogleIdentity } = await load()
    const { doc, win, scripts } = fakePage()
    const failed = loadGoogleIdentity(doc, win)
    scripts[0].onerror()
    expect(await failed).toBeNull()
    const retry = loadGoogleIdentity(doc, win)
    expect(scripts).toHaveLength(2)
    win.google = { accounts: { id: fakeGsi() } }
    scripts[1].onload()
    expect(await retry).toBe(win.google.accounts.id)
  })

  it('memberi null bila skrip tidak selesai dalam 8 detik', async () => {
    vi.useFakeTimers()
    const { loadGoogleIdentity } = await load()
    const { doc, win } = fakePage()
    let settled = false
    const pending = loadGoogleIdentity(doc, win).then((value) => {
      settled = true
      return value
    })
    await vi.advanceTimersByTimeAsync(7999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await pending).toBeNull()
  })

  it('memakai skrip yang terlambat selesai saat dicoba lagi, tanpa memasang skrip kedua', async () => {
    vi.useFakeTimers()
    const { loadGoogleIdentity } = await load()
    const { doc, win, scripts } = fakePage()
    const timedOut = loadGoogleIdentity(doc, win)
    await vi.advanceTimersByTimeAsync(8000)
    expect(await timedOut).toBeNull()
    win.google = { accounts: { id: fakeGsi() } }
    expect(await loadGoogleIdentity(doc, win)).toBe(win.google.accounts.id)
    expect(scripts).toHaveLength(1)
  })
})

describe('setupGoogleIdentity', () => {
  it('memanggil initialize sekali, token masuk ke penerima terbaru', async () => {
    const { setupGoogleIdentity } = await load()
    const { doc, win, scripts } = fakePage()
    const gsi = fakeGsi()
    win.google = { accounts: { id: gsi } }
    const old = vi.fn()
    const current = vi.fn()
    await setupGoogleIdentity('client-1', old, doc, win)
    await setupGoogleIdentity('client-1', current, doc, win)
    expect(gsi.initialize).toHaveBeenCalledTimes(1)
    expect(gsi.initialize.mock.calls[0][0].client_id).toBe('client-1')
    gsi.initialize.mock.calls[0][0].callback({ credential: 'token-1' })
    expect(current).toHaveBeenCalledWith('token-1')
    expect(old).not.toHaveBeenCalled()
    expect(scripts).toHaveLength(0)
  })

  it('memberi null dan tidak memanggil initialize bila skrip gagal', async () => {
    const { setupGoogleIdentity } = await load()
    const { doc, win, scripts } = fakePage()
    const setup = setupGoogleIdentity('client-1', vi.fn(), doc, win)
    scripts[0].onerror()
    expect(await setup).toBeNull()
  })
})
