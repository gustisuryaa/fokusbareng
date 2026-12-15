import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listenRoom, readRoom, setPresence, signIn, signOut } from '@/services/php'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it.each([10, 20, 50])('simulasi %i pemain dengan jaringan lambat tanpa permintaan bertumpuk', async count => {
  const active = new Set()
  const calls = new Map()
  let duplicates = 0
  vi.stubGlobal('fetch', async (url, { body }) => {
    const action = url.split('=')[1]
    const { p_id, p_online } = JSON.parse(body)
    const key = action + p_id
    if (p_id && p_online !== false) {
      if (active.has(key)) duplicates++
      active.add(key)
      calls.set(action, (calls.get(action) || 0) + 1)
      await new Promise(resolve => setTimeout(resolve, 3500))
      active.delete(key)
    }
    return Response.json({ data: { uid: 'A', meta: { hostUid: 'A' }, guestUid: 'B' } })
  })
  await signIn({ email: 'uji@example.com', password: 'dummy' })
  const ids = Array.from({ length: count }, (_, i) => 'uji' + i)
  const stops = ids.map(id => listenRoom(id, () => {}))
  const started = ids.map(id => setPresence(id, true))
  await vi.advanceTimersByTimeAsync(7500)
  await Promise.all(started)
  stops.forEach(stop => stop())
  await Promise.all(ids.map(id => setPresence(id, false)))
  await signOut()
  expect(duplicates).toBe(0)
  expect(calls.get('detak_kehadiran')).toBe(2 * count)
  expect(calls.get('ambil_room')).toBe(3 * count)
  await vi.advanceTimersByTimeAsync(10000)
  expect(active.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
})

it('Lobi kosong melambat, dua peserta dipantau tiap detik, hasil menghentikan polling', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: { meta: { expiresAt: Date.now() + 50000 } } }))
    .mockResolvedValueOnce(Response.json({ data: { guestUid: 'B' } }))
    .mockResolvedValueOnce(Response.json({ data: { result: { outcome: 'draw' } } }))
  vi.stubGlobal('fetch', fetch)
  const stop = listenRoom('uji', vi.fn())
  await vi.advanceTimersByTimeAsync(2499)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1001)
  expect(fetch).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(10000)
  expect(fetch).toHaveBeenCalledTimes(3)
  stop()
})

it('membedakan batas layanan, batas login, database dan server', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response('<html>', { status: 429, headers: { 'Retry-After': '12' } }))
    .mockResolvedValueOnce(Response.json({ error: { code: 'auth/too-many-requests' } }, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ error: { code: 'database-unavailable' } }, { status: 503 }))
    .mockResolvedValueOnce(new Response('<html>', { status: 502 })))
  await expect(readRoom('uji')).rejects.toMatchObject({ code: 'rate-limited', retryMs: 12000 })
  await expect(readRoom('uji')).rejects.toMatchObject({ code: 'auth/too-many-requests' })
  await expect(readRoom('uji')).rejects.toThrow(/Database/)
  await expect(readRoom('uji')).rejects.toThrow(/Server/)
})

it('detak menghormati Retry-After dan berhenti sesudah keluar', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: { uid: 'A' } }))
    .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '6' } }))
    .mockResolvedValueOnce(Response.json({ data: null }))
    .mockResolvedValueOnce(Response.json({ data: null }))
  vi.stubGlobal('fetch', fetch)
  await signIn({ email: 'uji@example.com', password: 'dummy' })
  await expect(setPresence('uji', true)).rejects.toMatchObject({ code: 'rate-limited' })
  await vi.advanceTimersByTimeAsync(5999)
  expect(fetch).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1)
  expect(fetch).toHaveBeenCalledTimes(3)
  await signOut()
  await vi.advanceTimersByTimeAsync(10000)
  expect(fetch).toHaveBeenCalledTimes(4)
})
