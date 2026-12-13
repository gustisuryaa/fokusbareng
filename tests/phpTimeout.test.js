import { afterEach, describe, expect, it, vi } from 'vitest'

// Server menggantung (sinyal macet): panggilan harus gagal sebagai unavailable, bukan menunggu selamanya.
// Tanpa batas waktu, polling listenRoom yang menggantung menahan poll berikutnya dan Check-In tidak muncul.
describe('rpc saat server tidak menjawab', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('gagal sebagai unavailable tepat setelah batas waktu', async () => {
    vi.useFakeTimers()
    // fetch yang tidak pernah selesai kecuali dibatalkan lewat signal
    const hang = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })
    vi.stubGlobal('fetch', vi.fn(hang))
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    const php = await import('../src/services/php/index.js')

    let settled = false
    const call = php.getServerOffset().catch((error) => {
      settled = true
      return error
    })
    await vi.advanceTimersByTimeAsync(4999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)
    expect(await call).toMatchObject({ code: 'unavailable' })
  })
})
