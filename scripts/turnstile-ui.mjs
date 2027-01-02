import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'

const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbtest-[a-f0-9]{16}$/)
assert(!['8080', '8081'].includes(new URL(base).port))
const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_BROWSERS_PATH ? undefined : 'chrome', headless: true, chromiumSandbox: true })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', e => console.error(e.message))
  await page.goto(base + '/masuk')
  await page.locator('input[type=email]').waitFor()
  assert.equal(await page.locator('[name=cf-turnstile-response]').count(), 0)
  const email = randomUUID() + '@example.test'
  await page.locator('input[type=email]').fill(email)
  await page.locator('[autocomplete=current-password]').fill(randomUUID())
  for (const status of [400, 400, 400, 403]) {
    const response = page.waitForResponse(r => r.url().endsWith('?aksi=masuk'))
    await page.locator('button[type=submit]').click()
    assert.equal((await response).status(), status)
  }
  await page.waitForFunction(() => Boolean(document.querySelector('[name=cf-turnstile-response]')?.value))
  const retry = page.waitForResponse(r => r.url().endsWith('?aksi=masuk'))
  await page.locator('button[type=submit]').click()
  assert.equal((await (await retry).json()).error.code, 'auth/invalid-credential')
  console.log('Login keempat meminta verifikasi, token diterima dan kredensial tetap diperiksa')
  const script = 'https://challenges.cloudflare.com/turnstile/v0/api.js*'
  await page.route(script, route => route.abort())
  await page.goto(base + '/lupa-sandi')
  const again = page.getByRole('button', { name: 'Coba lagi', exact: true })
  await again.waitFor()
  assert(await page.locator('button[type=submit]').isDisabled())
  await page.unroute(script)
  await again.click()
  await page.waitForFunction(() => Boolean(document.querySelector('[name=cf-turnstile-response]')?.value))
  console.log('Pemulihan widget lulus')
  for (const width of [1280, 375]) {
    const mobile = width === 375
    const client = await browser.newPage({ viewport: { width, height: 812 }, isMobile: mobile, hasTouch: mobile })
    const address = randomUUID() + '@example.test'
    const password = randomUUID()
    const submit = client.locator('button[type=submit]')
    for (const path of ['/daftar', '/masuk', '/lupa-sandi']) {
      await client.goto(base + path)
      await client.locator('input[type=email]').fill(address)
      if (path === '/daftar') await client.locator('[autocomplete=nickname]').fill('Uji Expo')
      if (path !== '/lupa-sandi') await client.locator('input[type=password]').fill(password)
      if (path !== '/masuk') {
        await client.waitForFunction(() => Boolean(document.querySelector('[name=cf-turnstile-response]')?.value))
        assert.equal(await client.locator('iframe[src*="challenges.cloudflare.com"]').evaluateAll(frames =>
          frames.some(f => f.getBoundingClientRect().height > 1 && f.getBoundingClientRect().width > 1)), false)
        assert.equal(await client.getByText('Kebijakan privasi').count(), 1)
      }
      assert(await client.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await submit.click()
      if (path === '/lupa-sandi') {
        await client.getByText('Periksa emailmu', { exact: true }).waitFor()
        const key = createHash('sha256').update(address).digest('hex')
        execFileSync('docker', ['compose', '--env-file', '/dev/null', '-p', process.env.COMPOSE_PROJECT_NAME,
          'exec', '-T', 'email', 'sh', '-ec', 'for i in $(seq 1 20); do test -s /tmp/' + key + ' && exit 0; sleep 1; done; exit 1'])
        await client.getByText('Kebijakan privasi').click()
        await client.getByRole('link', { name: 'Turnstile Privacy Addendum' }).waitFor()
      } else {
        await client.waitForURL(base + '/dasbor**')
        await client.getByRole('button', { name: 'Uji Expo' }).click()
        await client.getByText('Keluar', { exact: true }).click()
        await client.waitForURL(base + '/masuk**')
      }
      console.log(width, path, 'lulus')
    }
    await client.close()
  }
} finally {
  await browser.close()
}
