import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(process.env.COMPOSE_PROJECT_NAME, /^fbtest-[a-f0-9]+$/)
const browser = await chromium.launch({ channel: 'chrome', headless: true, chromiumSandbox: true })
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const email = 'aktivasi@example.test'
  const button = name => page.getByRole('button', { name, exact: true })
  await page.goto(base + '/daftar?redirect=' + encodeURIComponent('/mandiri?email=uji%40example.test#token=uji'))
  await page.locator('input[type=email]').fill(email)
  await button('Kirim tautan aktivasi').click()
  await page.getByText('Periksa emailmu', { exact: true }).first().waitFor()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fokusbareng:activation-destination')))
  assert.equal(saved.path, '/mandiri')
  const rpc = (action, data = {}) => page.request.post(base + '/api/index.php?aksi=' + action, { data }).then(r => r.json())
  assert.equal((await rpc('sesi')).data, null)
  assert.equal((await rpc('masuk', { email, password: 'uji-aktivasi-2027' })).error.code, 'auth/invalid-credential')
  assert.equal((await rpc('daftar', { email: email.toUpperCase() })).data.pending, true)
  const file = '/tmp/' + createHash('sha256').update(email).digest('hex')
  let link
  for (let i = 0; i < 12 && !link; i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    try {
      link = execFileSync('docker', ['compose','exec','-T','email','cat',file], { encoding: 'utf8', stdio: 'pipe' })
    } catch { /* Pengirim belum selesai. */ }
  }
  assert.match(link, /^https:\/\/fokusbareng\.my\.id\/daftar#aktivasi=[a-f0-9]{64}$/)
  await page.goto(link.replace('https://fokusbareng.my.id', base))
  await page.locator('input[autocomplete=nickname]').fill('Uji Aktivasi')
  await page.locator('input[type=password]').fill('uji-aktivasi-2027')
  await button('Aktifkan akun').click()
  await page.waitForURL(base + '/mandiri')
  assert.equal((await rpc('sesi')).data.email, email)
  assert.equal((await rpc('daftar', { activation: link.split('=')[1], name: 'Uji', password: 'uji-aktivasi-2027' })).error.code, 'activation-invalid')
  await page.setViewportSize({ width: 1366, height: 900 })
  await button('Volume 70%').click()
  await page.getByRole('slider').first().press('Home')
  await button('Coba suara selesai').click()
  await button('Selesai').click()
  await page.reload()
  await button('Volume 0%').waitFor()
  await page.goto(base + '/dasbor')
  await page.locator('.profile-menu__trigger').click()
  await page.getByRole('menuitem', { name: 'Pengaturan suara' }).click()
  await page.getByRole('slider').first().press('End')
  await button('Coba suara Check-In').click()
  await button('Selesai').click()
  await page.locator('.profile-menu__trigger').click()
  await page.getByRole('menuitem', { name: 'Keluar' }).click()
  await page.waitForURL(base + '/masuk')
  assert.equal((await rpc('daftar', { email: email.toUpperCase() })).error.code, 'auth/email-already-in-use')
  assert.equal((await rpc('sesi')).data, null)
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill('uji-aktivasi-2027')
  await button('Masuk').click()
  await page.waitForURL(base + '/dasbor')
  assert.equal((await rpc('sesi')).data.name, 'Uji Aktivasi')
  assert.deepEqual(errors, [])
  console.log('Aktivasi, undangan Mandiri, token sekali pakai dan volume lulus.')
} finally {
  await browser.close()
}
