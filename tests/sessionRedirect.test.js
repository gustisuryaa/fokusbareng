import { afterEach, expect, it, vi } from 'vitest'
import { initAuth } from '@/stores/authStore'
import { soloStore } from '@/stores/soloStore'
import router, { safeRedirect } from '@/router'

const auth = vi.hoisted(() => ({ change: null }))
vi.mock('vue-router', async (importOriginal) => {
  const original = await importOriginal()
  return { ...original, createWebHistory: original.createMemoryHistory }
})
vi.mock('@/services', () => ({
  DATA_SOURCE: 'php',
  onConnectionChange: () => () => {},
  onAuthChange: (callback) => {
    auth.change = callback
    callback({ uid: 'a' })
    return () => {}
  },
}))

afterEach(() => vi.unstubAllGlobals())

it.each([[true, 'auto'], [false, 'smooth']])('navigasi jangkar saat kurangi gerakan = %s', async (matches, behavior) => {
  vi.stubGlobal('document', { getElementById: (id) => id === 'cara-main' })
  vi.stubGlobal('window', { matchMedia: (query) => ({ matches: matches && query === '(prefers-reduced-motion: reduce)' }) })
  const scroll = await router.options.scrollBehavior({ hash: '#cara-main' }, {})
  expect(scroll).toEqual({ el: '#cara-main', behavior })
})

it.each(['/room/r1/arena?mode=demo', '/mandiri/sesi', '/room/r1/hasil'])('Masuk mengingat tujuan %s saat sesi kedaluwarsa', async (path) => {
  vi.stubGlobal('document', { title: '' })
  initAuth()
  await router.push(path)
  expect(router.currentRoute.value.fullPath).toBe(path)
  auth.change(null)
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(router.currentRoute.value.query.expired).toBe('1')
  expect(soloStore.owner).toBeNull()
  const target = safeRedirect(router.currentRoute.value.query.redirect)
  expect(target).toBe(path)
  auth.change({ uid: 'a' })
  await router.replace(target)
  expect(router.currentRoute.value.fullPath).toBe(path)
  expect(soloStore.owner).toBe('php:a')
})

it('tujuan eksternal dan karakter kontrol kembali ke dasbor', () => {
  for (const path of ['//example.test', '/\\example.test', '/\n/example.test']) {
    expect(safeRedirect(path)).toBe('/dasbor')
  }
})
