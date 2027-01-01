import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import router, { safeRedirect } from '@/router'
import { expo } from '../backend/aturan.json'
import { NORMAL_RULES } from '@/config/gameRules'
import LandingView from '@/views/LandingView.vue'

vi.mock('vue-router', async (original) => {
  const api = await original()
  return { ...api, createWebHistory: api.createMemoryHistory }
})
vi.mock('@/services', () => ({ DATA_SOURCE: 'php' }))
vi.mock('@/stores/authStore', () => ({
  authStore: { user: null },
  isSignedIn: () => false,
  waitForAuth: async () => {},
}))

afterEach(() => vi.unstubAllGlobals())

test('tautan landing PHP mempertahankan tujuan tamu dan tujuan setelah daftar', async () => {
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener() {} }) })
  await router.push('/')
  const html = await renderToString(createSSRApp(LandingView).use(router))
  expect(html).toContain(`Di duel biasa, kamu punya ${NORMAL_RULES.checkIn.responseWindowMs / 1000} detik`)
  expect(html).toContain(`Di demo satu menit, kamu punya ${expo[1].seconds} detik`)
  const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, href, body]) => ({ href, label: body.replace(/<[^>]*>/g, '').trim() }))
  function target(label) {
    const link = links.find(item => item.label === label)
    expect(link, label).toBeDefined()
    return router.resolve(link.href)
  }
  for (const label of ['Coba demo', 'Coba demo sekarang']) {
    const demo = target(label)
    expect(demo.name).toBe('demo')
    expect(demo.meta.requiresAuth).toBeFalsy()
  }
  expect(target('Masuk').name).toBe('login')
  expect(target('Daftar').name).toBe('register')
  expect(target('Lihat cara main').hash).toBe('#cara-main')
  for (const [label, path] of [['Buat room', '/dasbor?buat=1'], ['Coba belajar mandiri', '/mandiri']]) {
    const entry = target(label)
    expect(entry.name).toBe('register')
    expect(safeRedirect(entry.query.redirect)).toBe(path)
    await router.push(path)
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe(path)
  }
})
