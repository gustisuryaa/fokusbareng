import { afterEach, describe, expect, it, vi } from 'vitest'

// Server atau database mati saat halaman dibuka: status login belum diketahui.
// Layanan melapor koneksi putus (layar galat), mencoba lagi, lalu memanggil callback setelah pulih.
describe('onAuthChange saat server tidak bisa dihubungi', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('mengulang sekali saat server memperbarui cookie dan berhenti jika cookie diblokir', async () => {
    const response = { json: async () => ({ error: { code: 'cookie-required', message: 'Aktifkan cookie' } }) }
    const fetch = vi.fn().mockResolvedValue(response)
    vi.stubGlobal('fetch', fetch)
    const php = await import('../src/services/php/index.js')
    await expect(php.requestPasswordReset('uji@example.test')).rejects.toMatchObject({ code: 'cookie-required' })
    expect(fetch).toHaveBeenCalledTimes(2)
    for (const [, options] of fetch.mock.calls) {
      expect(options).toMatchObject({ mode: 'same-origin', redirect: 'error', referrerPolicy: 'strict-origin' })
    }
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
