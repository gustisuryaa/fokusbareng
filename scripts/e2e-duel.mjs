// Jalankan melalui e2e-lokal.sh --auto. Gunakan jam, sesi dan wasit PHP asli.
import { initialScore, normalDuel } from './e2e-normal.mjs'
import { runRecovery } from './e2e-pemulihan.mjs'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { appendFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { setTimeout as pause } from 'node:timers/promises'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const base = process.argv[2]
if (base === '--check') {
  console.log('Playwright Core tersedia.')
  process.exit(0)
}
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbe2e-[a-f0-9]{16}$/)
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const run = randomBytes(6).toString('hex')
const combined = process.argv[3] === '--gabungan'
const network = combined || process.argv[3] === '--jaringan'
const recovery = process.argv[3] === '--pemulihan'
const accounts = [0,1].map(i => ({
  email: 'uji-' + run + '-' + i + '@example.com',
  password: randomBytes(16).toString('hex'),
}))
const dir = 'test-results/' + process.env.COMPOSE_PROJECT_NAME
await mkdir(dir, { recursive: true })
const browsers = []
let closing = false
const startedAt = Date.now()
function record(message) {
  const line = '[' + Math.floor((Date.now()-startedAt)/1000) + 's] ' + message
  appendFileSync(dir + '/hasil.txt', line + '\n')
  console.log(line)
}
async function launchPlayer(i) {
  const player = i ? 'B' : 'A'
  // Dua proses dengan profil sementara. Jendela tetap terpisah agar keduanya terlihat.
  const browser = network && i ? browsers[0] : await chromium.launch({
    channel: network && process.env.PLAYWRIGHT_BROWSERS_PATH ? undefined : 'chrome', headless: network, chromiumSandbox: true,
    args: ['--window-position=' + (i ? 470 : 0) + ',40', '--window-size=1080,820'],
  })
  browsers.push(browser)
  browser.on('disconnected', () => {
    if (!closing) record(player + ': koneksi Chrome terputus')
  })
  const context = await browser.newContext(network && i ? {
    viewport: {width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:2,
  } : { viewport: {width:1280,height:800} })
  const p = await context.newPage()
  p.on('crash', () => record(player + ': tab crash'))
  p.on('close', () => { if (!closing) record(player + ': tab ditutup') })
  context.on('close', () => { if (!closing) record(player + ': sesi browser ditutup') })
  record(player + ': Chrome ' + browser.version() + ' siap')
  return p
}
const pages = []
const notes = ['Baca buku A ', 'Baca buku B '].map(s => s + run)
const both = fn => Promise.all(pages.map(fn))
const button = (p, name) => p.getByRole('button', { name, exact: true })
const shot = async (p, i, label) => {
  if (label !== 'gagal') await p.locator('.app-splash').waitFor({ state: 'hidden' })
  return p.screenshot({ timeout: 5000, path: dir + '/' + label + '-' + (i ? 'B' : 'A') + '.png' })
}

async function register(p, i) {
  await p.getByPlaceholder('Nama tampilan kamu').fill(i ? 'Peserta B' : 'Peserta A')
  await p.getByPlaceholder('nama@email.com').fill(accounts[i].email)
  await p.getByPlaceholder('Kata sandi', { exact: true }).fill(accounts[i].password)
  await p.locator('button[type=submit].auth__submit').click()
}
async function score(p) {
  await p.goto(base + '/dasbor')
  await p.locator('.dashboard__body[aria-busy="false"]').waitFor()
  assert.equal(await p.locator('.dashboard__error').count(),0)
  await p.locator('.dashboard__tier .angka-hero-s').filter({ hasText: /^0$/ }).waitFor()
}
async function start(first, normal = false) {
  const [a,b] = pages
  await a.goto(base + (normal ? '/dasbor' : '/dasbor?mode=demo'))
  await button(a,'Buat room').click()
  const invite = 'http://' + (await a.locator('.invite-link__url:visible').innerText()).trim()
  assert.equal(new URL(invite).origin, base)
  assert.equal(new URL(invite).pathname, new URL(a.url()).pathname)
  if (normal) {
    await a.getByRole('radio', { name: /^15 menit/ }).click()
    await a.getByRole('radio', { name: /^15 menit/, checked:true }).waitFor()
  }
  const pin = await a.locator('[data-room-pin]').innerText()
  assert.match(pin, /^\d{6}$/)
  await b.goto(invite)
  if (first) {
    await b.locator('.auth__tabs a[href^="/daftar"]').click()
    await register(b,1)
  }
  const fieldPin = b.getByLabel('PIN room')
  if (first) {
    await fieldPin.fill(pin === '000000' ? '000001' : '000000')
    await button(b,'Gabung room').click()
    await b.getByText('PIN salah. Cek lagi dengan host.').waitFor()
    assert.equal(await a.locator('[data-room-pin]').innerText(), pin)
    assert.equal(await b.locator('#notes-inline').count(), 0)
  }
  await fieldPin.fill(pin)
  await button(b,'Gabung room').click()
  await both(async (p,i) => {
    if (network && i) {
      const setting = p.getByRole('button', {name:/Notes untuk lawan/})
      await setting.tap()
      await p.locator('#notes-sheet').fill(notes[i])
      await button(p,'Simpan Notes').tap()
      await setting.getByText('Tersimpan').waitFor()
      return
    }
    const field = p.locator('#notes-inline')
    if (normal) {
      await p.getByRole('radio', { name: /^15 menit/, checked:true }).waitFor()
      await initialScore(p, base)
    }
    await field.fill(notes[i])
    await field.blur()
    await p.locator('#notes-inline-meta').getByText('Tersimpan',{exact:true}).waitFor()
    assert.equal(new URL(p.url()).pathname, new URL(invite).pathname)
  })
  await button(a,'Mulai Adu Fokus').click()
  await both(async (p,i) => {
    await p.getByText(normal ? 'Siap fokus 15 menit?' : 'Siap fokus 3 menit?',{exact:true}).waitFor()
    assert(!(await p.locator('body').innerText()).includes(notes[1-i]))
    await button(p,'Aku siap').click()
    await p.locator('.timer-ring [role=timer]').waitFor()
  })
  if (normal || network) return new URL(invite).pathname.split('/').at(-1)
  if (first) record('E01 lulus · undangan, pendaftaran B, Notes terpisah dan demo tiga menit')
}
async function play(p,i,miss,deadline) {
  const action = p.locator('.checkin__action:visible')
  let answered = 0
  let skipped = false
  let nextLog = 0
  const player = i ? 'B' : 'A'
  while (Date.now() < deadline) {
    if (await p.locator('#result-title').isVisible()) {
      assert(miss ? skipped : answered > 0, 'Check-In belum teramati')
      return answered
    }
    if (Date.now() >= nextLog) {
      const state = await p.evaluate(() => [document.visibilityState, document.querySelector('.timer-ring [role=timer]')?.textContent])
      record(player + ': ' + state.join(' '))
      nextLog = Date.now() + 15000
    }
    if (await action.isVisible()) {
      const label = (await action.innerText()).trim()
      if (label === 'Masih fokus' && miss) {
        if (!skipped) record(player + ': sengaja melewatkan Check-In')
        skipped = true
      }
      else if (label === 'Lihat hasil' || label === 'Masih fokus') {
        await action.click()
        record(player + ': ' + label)
        if (label === 'Masih fokus') answered++
        await action.waitFor({ state:'hidden', timeout:10000 })
      }
    }
    await pause(350)
  }
  throw Error('Hasil belum muncul pada pemain ' + (i ? 'B' : 'A'))
}
async function result(p,i,title,label) {
  await p.locator('#result-title').waitFor()
  assert.equal((await p.locator('#result-title').innerText()).trim(),title)
  await p.getByText('Mode demo, poin tidak dicatat.',{exact:true}).waitFor()
  if (title === 'Kamu kalah') {
    await p.locator('#winner-notes-text').waitFor()
    assert.equal((await p.locator('#winner-notes-text').innerText()).trim(),notes[0])
  } else {
    const text = await p.locator('body').innerText()
    assert(!notes.some(note => text.includes(note)))
  }
  await shot(p,i,label)
}
async function timer(p) {
  const value = await p.locator('.timer-ring [role=timer]').innerText()
  assert.match(value,/^\d\d:\d\d$/)
  const [m,s] = value.split(':').map(Number)
  return 60*m+s
}
async function duel(a) {
  await start(true)
  const arena = a.url()
  assert.match(new URL(arena).pathname,/\/arena$/)
  const started = Date.now()
  await pause(8000)
  const before = await timer(a)
  await a.reload()
  await a.locator('.app-splash').waitFor({ state:'hidden' })
  const after = await timer(a)
  assert(before < 180 && after <= before + 1 && after >= before - 10, 'Timer tidak pulih')
  record('E04 tahap 1 · timer sebelum dan sesudah reload ' + before + ' → ' + after + ' detik')
  await both((p,i) => shot(p,i,'arena'))
  const counts = await both((p,i) => play(p,i,false,started+215000))
  assert(Date.now()-started >= 170000 && counts[0] === counts[1])
  await both((p,i) => result(p,i,'Seri','seri'))
  await a.goto(arena)
  await result(a,0,'Seri','pemulihan')
  await both(score)
  record('E02 dan E04 lulus · seri, poin nol, reload dan buka ulang Arena. Check-In per pemain ' + counts[0])
  await start(false)
  await both((p,i) => play(p,i,i===1,Date.now()+90000))
  await both((p,i) => result(p,i,i ? 'Kamu kalah' : 'Kamu menang','hasil'))
  await both(p => p.reload())
  await both((p,i) => result(p,i,i ? 'Kamu kalah' : 'Kamu menang','ulang'))
  await both(score)
  record('E03 lulus · B melewatkan Check-In, Notes A tampil untuk B, poin tetap nol')
}

try {
  for (let i=0;i<(recovery ? 1 : 2);i++) {
    const p = await launchPlayer(i)
    pages.push(p)
    p.setDefaultTimeout(20000)
    p.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
    await p.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === base || ['data:','blob:'].includes(url.protocol) ? route.continue() : route.abort()
    })
  }
  const [a] = pages
  await a.goto(base + '/daftar')
  await register(a,0)
  await a.waitForURL(base + '/dasbor')
  if (network) {
    const { networkDuel } = await import('./e2e-jaringan.mjs')
    const load = combined ? await (await import('./duel.mjs')).prepareGroup(98) : null
    await networkDuel({base, pages, both, start, timer, result, shot, record, load})
  } else if (process.argv[3] === '--normal') {
    await normalDuel({base, both, start, play, shot, record, notes})
  } else if (recovery) {
    await runRecovery(a, {base, button, register, accounts, timer, record, shot})
  } else {
    await duel(a)
  }
} catch (error) {
  record('Terhenti: ' + error.message.split('Call log:')[0].trim())
  for (const [i,browser] of browsers.entries()) {
    record((i ? 'B' : 'A') + ': browser tersambung=' + browser.isConnected() + ', tab tertutup=' + pages[i]?.isClosed())
  }
  await Promise.allSettled(pages.map((p,i) => shot(p,i,'gagal')))
  throw error
} finally {
  closing = true
  await Promise.allSettled(Array.from(new Set(browsers), browser => browser.close()))
  console.log('Bukti lokal di ' + dir)
}
