import { afterEach, describe, expect, it, vi } from 'vitest'

// Server atau database mati saat halaman dibuka: status login belum diketahui.
// Layanan melapor koneksi putus (layar galat), mencoba lagi, lalu memanggil callback setelah pulih.
describe('onAuthChange saat server tidak bisa dihubungi', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('melapor putus, mencoba lagi, lalu melapor tersambung dan memberi pengguna', async () => {
    vi.useFakeTimers()
    const user = { uid: 'u1', name: 'gusti' }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValue({ json: async () => ({ data: user }) }),
    )
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    const php = await import('../src/services/php/index.js')

    const states = []
    const users = []
    php.onConnectionChange((online) => states.push(online))
    php.onAuthChange((current) => users.push(current))

    await vi.advanceTimersByTimeAsync(0)
    expect(users).toEqual([])
    expect(states.at(-1)).toBe(false)

    await vi.advanceTimersByTimeAsync(3000)
    expect(users).toEqual([user])
    expect(states.at(-1)).toBe(true)
  })
})
