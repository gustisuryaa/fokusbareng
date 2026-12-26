import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import { authStore } from '@/stores/authStore'
import routerConfig from '@/router'

vi.mock('vue-router', async (load) => {
  const original = await load()
  return { ...original, createWebHistory: original.createMemoryHistory }
})

afterEach(() => {
  authStore.user = null
  vi.unstubAllGlobals()
})

async function render(path) {
  const router = createRouter({ history: createMemoryHistory(), routes: routerConfig.options.routes })
  if (router.resolve(path).meta.requiresAuth) authStore.user = { uid: 'test', name: 'Tester' }
  await router.push(path)
  const app = createSSRApp(RouterView)
  return renderToString(app.use(router))
}

it.each(['/masuk', '/daftar'])('panel Mandiri di %s mempertahankan tujuan kedua tab', async path => {
  const html = await render(path + '?redirect=/mandiri')
  const main = await render(path)
  expect(html.match(/<aside[\s\S]*?<\/aside>/)?.[0]).toBe(main.match(/<aside[\s\S]*?<\/aside>/)?.[0])
  expect(html).toContain(path === '/masuk' ? 'Masuk ke akunmu' : 'Buat akun')
  expect(html).not.toContain('Simpan progres belajar mandirimu.')
  expect(html).toContain('/masuk?redirect=/mandiri')
  expect(html).toContain('/daftar?redirect=/mandiri')
  expect(html).toContain('versus__vs')
})

it('sesi habis tetap menampilkan panel utama dan tujuan sesi', async () => {
  const html = await render('/masuk?redirect=/mandiri/sesi&expired=1')
  expect(html).toContain('Masuk kembali')
  expect(html).toContain('auth__steps')
  expect(html).toContain('/daftar?redirect=/mandiri/sesi')
})

it.each(['/masuk', '/daftar', '/masuk?redirect=/room/abc'])('panel umum tetap tampil di %s', async path => {
  const html = await render(path)
  expect(html).toContain('versus__vs')
  expect(html).toContain('auth__steps')
  expect(html).not.toContain('rhythm__track')
  if (path.includes('room')) expect(html).toContain('Kamu diundang')
})

it('kedua tombol Mandiri di beranda menuju Daftar dengan tujuan yang sama', async () => {
  vi.stubGlobal('document', { visibilityState: 'visible' })
  vi.stubGlobal('window', { matchMedia: () => Object.assign(new EventTarget(), { matches: false }) })
  const html = await render('/')
  expect(html.match(/href="\/daftar\?redirect=\/mandiri"/g)).toHaveLength(2)
  expect(html).toContain('Pomodoro')
})

// Render awal tanpa menghubungi API. Guard sesi diuji terpisah di sessionRedirect.
it.each([
  '/lupa-sandi', '/atur-sandi', '/dasbor', '/mandiri', '/mandiri/teknik',
  '/mandiri/sesi', '/mandiri/rangkuman', '/room/abc', '/room/abc/arena', '/room/abc/hasil',
])('rute %s memuat konten awal atau indikator pemuatan', async path => {
  vi.stubGlobal('document', { visibilityState: 'visible' })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('requestAnimationFrame', vi.fn())
  const html = await render(path)
  if (path === '/mandiri/rangkuman') expect(html).toContain('href="/mandiri"')
  expect(html.replace(/<[^>]+>/g, '').trim()).not.toBe('')
})
