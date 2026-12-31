// Jalankan lewat sh scripts/gladi.sh --demo. Hanya database uji.
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = process.argv[2]
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.match(process.env.COMPOSE_PROJECT_NAME ?? '', /^fbtest-[a-f0-9]{16}$/)
const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ channel: 'chrome', headless: false, chromiumSandbox: true, args: ['--window-size=1080,820'] })
const dir = 'test-results/' + process.env.COMPOSE_PROJECT_NAME
await mkdir(dir, { recursive: true })
const errors = []
let closing = false
browser.on('disconnected', () => { if (!closing) console.error('Chrome terputus') })
const page = async width => {
  const p = await browser.newPage({ viewport: { width, height: 820 } })
  p.setDefaultTimeout(10000)
  p.on('crash', () => console.error('Tab crash', width))
  p.on('close', () => { if (!closing) console.error('Tab ditutup', width) })
  p.on('pageerror', e => errors.push(e.message))
  return p
}
const button = (p, name) => p.getByRole('button', { name, exact: true })
const heading = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor({ timeout: 30000 })
const rpc = async (p, action, data = {}) => (await p.request.post(base + '/api/index.php?aksi=' + action, { data })).json()
const token = () => randomBytes(24).toString('hex')
const snapshot = () => execFileSync('docker', ['compose','exec','-T','db','sh','-ec',
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --compact --skip-comments --no-create-info --skip-triggers --order-by-primary --no-tablespaces --set-gtid-purged=OFF fokusbareng'])
const [a,b,s] = await Promise.all([page(375),page(1280),page(360)])
try {
  await s.goto(base + '/')
  await rpc(s, 'sesi')
  const account = (await rpc(s, 'daftar', { email:'demo@example.test', name:'Pribadi', password:token() })).data
  assert(account.uid)
  await s.goto(base + '/dasbor')
  await s.getByRole('link', {name:/Coba demo/}).click()
  await a.goto(base + '/')
  await a.getByRole('link', {name:'Coba demo',exact:true}).click()
  await b.goto(base+'/demo')
  for (const p of [a,b,s]) {
    await p.getByLabel('Nama panggilan').waitFor()
    assert(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  }
  await a.screenshot({path:dir+'/form.png',fullPage:true})
  const before = snapshot()
  const host = { token:token(), name:'Host', action:'create', minutes:3 }
  const test = async (p,data) => rpc(p, 'demo',data)
  for (const minutes of [0,2,15]) assert.equal((await test(a,{...host,minutes})).error.code,'invalid-argument')
  const lobby = (await test(a,host)).data
  const code = lobby.code
  const other = { code, token: token(), name:'Lawan' }
  assert.equal((await test(b,{...other,action:'read'})).error.code,'demo-denied')
  assert.equal((await test(b,{...other,action:'join'})).data.window,15)
  assert.equal((await test(b,{...other,action:'start'})).error.code,'demo-wait')
  assert.equal((await test(s,{...other,token:token(),action:'join'})).error.code,'demo-denied')
  assert.equal((await test(a,{...host,code,action:'start'})).data.total,3)
  assert.equal((await test(a,{...host,code,action:'answer',index:0})).data.answered,0)
  const solo = (await test(s,{...host,action:'solo',minutes:5})).data
  assert.equal(solo.total,5)
  assert.equal(solo.window,20)
  assert.equal((await test(b,{...other,code:solo.code,action:'join'})).error.code,'demo-denied')
  console.log('Validasi durasi, akses, kapasitas, jawaban dini dan sesi privat lulus.')
  await a.getByLabel('Nama panggilan').fill('Anggrek')
  await a.getByLabel(/Notes untuk/).fill('Ceritakan satu ide')
  await button(a,'Buat room demo').click()
  const invite = await a.locator('.invite strong').innerText()
  await b.goto(base+'/demo?room='+invite)
  await b.getByLabel('Nama panggilan').fill('Melati')
  assert.equal(await b.getByLabel('Kode room demo').inputValue(),invite)
  await button(b,'Gabung room demo').click()
  await button(a,'Mulai duel').click()
  await s.locator('label').filter({hasText:'Mandiri'}).click()
  await s.getByLabel('Nama panggilan').fill('Tamu')
  await button(s,'Mulai mandiri').click()
  for (const p of [a,b,s]) await p.getByRole('timer').waitFor()
  await a.reload()
  await a.getByRole('timer').waitFor()
  await a.locator('.app-splash').waitFor({state:'detached'})
  await a.screenshot({path:dir+'/arena.png',fullPage:true})
  const answer = p => button(p,'Masih fokus').click({timeout:35000})
  await Promise.all([answer(a),answer(s)])
  console.log('Check-In pertama dijawab di Duel dan Mandiri.')
  await Promise.all([heading(a,'Kamu menang!'),heading(b,'Kamu kalah')])
  await b.getByText('Ceritakan satu ide').waitFor()
  await b.screenshot({path:dir+'/hasil.png',fullPage:true})
  await button(b,'Main lagi').click()
  await heading(b,'Coba FokusBareng')
  await answer(s)
  console.log('Check-In kedua dijawab di Mandiri.')
  await heading(s,'Sesi selesai')
  await button(s,'Selesai').click()
  await s.waitForURL(base+'/dasbor')
  assert.equal((await rpc(s,'sesi')).data.uid,account.uid)
  assert.equal((await rpc(a,'sesi')).data,null)
  assert.equal((await rpc(b,'sesi')).data,null)
  assert(before.equals(snapshot()),'Data MySQL berubah saat demo')
  assert.deepEqual(errors,[])
  console.log('Duel, Notes, muat ulang, Mandiri, sesi akun dan seluruh data MySQL lulus.',dir)
} finally {
  closing = true
  await browser.close()
}
