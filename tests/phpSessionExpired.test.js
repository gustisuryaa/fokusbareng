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
