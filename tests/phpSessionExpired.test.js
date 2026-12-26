import { afterEach, describe, expect, it, vi } from 'vitest'

// Sesi login habis di server saat halaman terbuka: layanan mengosongkan pengguna supaya router kembali ke Masuk.
describe('rpc saat sesi login habis', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('memberi tahu pendengar bahwa pengguna null setelah galat auth/not-signed-in', async () => {
    const user = { uid: 'u1', name: 'gusti' }
    const expired = { error: { code: 'auth/not-signed-in', message: 'Kamu perlu masuk dulu.' } }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({ json: async () => ({ data: user }) }) // sesi
        .mockResolvedValueOnce({ json: async () => expired }), // nama_pengguna
    )
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    const php = await import('../src/services/php/index.js')

    const users = []
    php.onAuthChange((current) => users.push(current))
    await vi.waitFor(() => expect(users).toEqual([user]))

    await expect(php.getProfile('u1')).rejects.toMatchObject({ code: 'auth/not-signed-in' })
    expect(users.at(-1)).toBeNull()
  })
})

describe('pemulihan layanan PHP', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('poll gagal tidak menyerupai room hilang, lalu berhenti setelah dilepas', async () => {
    vi.useFakeTimers()
    const php = await import('../src/services/php/index.js')
    const room = { meta: { hostUid: 'a' } }
    const fetchRoom = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ json: async () => ({ data: room }) })
      .mockResolvedValueOnce({ json: async () => ({ data: null }) })
    vi.stubGlobal('fetch', fetchRoom)
    const received = vi.fn()
    const started = performance.now()
    const stop = php.listenRoom('r1', received)
    await vi.advanceTimersByTimeAsync(0)
    expect(received).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(received).toHaveBeenLastCalledWith(room, started + 1000)
    await vi.advanceTimersByTimeAsync(1000)
    expect(received).toHaveBeenLastCalledWith(null)
    stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchRoom).toHaveBeenCalledTimes(3)
  })

  it('berpindah akun di tab lain menghentikan detak untuk akun lama', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('window', new EventTarget())
    const fetchData = vi.fn().mockResolvedValue({ json: async () => ({ data: { uid: 'a' } }) })
    vi.stubGlobal('fetch', fetchData)
    const php = await import('../src/services/php/index.js')
    const notify = vi.fn()
    const unsubscribe = php.onAuthChange(notify)
    await vi.advanceTimersByTimeAsync(0)
    await php.setPresence('r1', true)
    window.dispatchEvent(Object.assign(new Event('storage'), { key: 'fokusbareng:php:account', newValue: 'b' }))
    expect(notify).toHaveBeenLastCalledWith(null)
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetchData).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it('balasan sesi lama yang terlambat tidak membatalkan login baru', async () => {
    vi.useFakeTimers()
    const delayed = Promise.withResolvers()
    const fetchData = vi.fn()
      .mockResolvedValueOnce({ json: async () => ({ data: { uid: 'a' } }) })
      .mockReturnValueOnce(delayed.promise)
      .mockResolvedValueOnce({ json: async () => ({ data: { uid: 'b' } }) })
    vi.stubGlobal('fetch', fetchData)
    const php = await import('../src/services/php/index.js')
    const notify = vi.fn()
    const unsubscribe = php.onAuthChange(notify)
    await vi.advanceTimersByTimeAsync(0)
    const read = php.readRoom('r1')
    await php.signIn({ email: 'b@example.test', password: 'contoh' })
    delayed.resolve({ json: async () => ({ error: { code: 'auth/not-signed-in' } }) })
    await expect(read).rejects.toMatchObject({ code: 'auth/not-signed-in' })
    expect(notify).toHaveBeenLastCalledWith({ uid: 'b' })
    unsubscribe()
  })
})

it('permintaan membawa UID tab dan membuang data lama setelah ganti akun', async () => {
  const delayed = Promise.withResolvers()
  const fetchData = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: { uid: 'a' } }))
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValueOnce(Response.json({ data: { uid: 'b' } }))
    .mockResolvedValueOnce(Response.json({ data: null }))
  vi.stubGlobal('fetch', fetchData)
  try {
    const php = await import('../src/services/php/index.js')
    await php.signIn({ email: 'a@example.test', password: 'contoh' })
    const read = php.readRoom('r1')
    expect(fetchData.mock.calls[1][1].headers['X-FokusBareng-Uid']).toBe('a')
    await php.signIn({ email: 'b@example.test', password: 'contoh' })
    delayed.resolve(Response.json({ data: { notes: { a: 'Catatan A' } } }))
    await expect(read).rejects.toMatchObject({ code: 'auth/not-signed-in' })
    await php.signOut()
    expect(fetchData.mock.calls[3][1].headers['X-FokusBareng-Uid']).toBe('b')
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
