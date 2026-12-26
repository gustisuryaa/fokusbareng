// E05 dan E07 memakai profil Chrome yang sama sepanjang pengujian.
import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'

export function roomTraffic(request, id) {
  const action = new URL(request.url()).searchParams.get('aksi')
  if (!['ambil_room', 'buka_room', 'detak_kehadiran'].includes(action)) return false
  const body = request.postDataJSON()
  return body?.p_id === id && (action !== 'detak_kehadiran' || body.p_online !== false)
}

async function slowLobby(p, { base, button, record, shot }) {
  const matcher = url => url.origin === base && url.searchParams.get('aksi') === 'buka_room'
  const received = Promise.withResolvers()
  const release = Promise.withResolvers()
  const settled = Promise.withResolvers()
  const unexpected = []
  let id
  let left = false
  const monitor = req => {
    if (left && roomTraffic(req, id)) unexpected.push(new URL(req.url()).searchParams.get('aksi'))
  }
  p.on('request', monitor)
  // Tahan balasan PHP asli. Vue tetap bisa membatalkan permintaan saat meninggalkan Lobi.
  const hold = async route => {
    try {
      id = route.request().postDataJSON().p_id
      const response = await route.fetch({ timeout: 10000 })
      assert.equal(response.status(), 200)
      assert.equal((await response.json()).data, 'host_lobby')
      received.resolve()
      await release.promise
      await route.fulfill({ response })
    } catch (err) {
      received.resolve(err)
      settled.resolve(err)
      await route.abort().catch(() => {})
      return
    }
    settled.resolve()
  }
  await p.route(matcher, hold, { times: 1 })
  let timeout
  try {
    await button(p, 'Buat room').click()
    const problem = await Promise.race([received.promise, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error('E05: buka_room tidak diterima')), 15000)
    })])
    if (problem) throw problem
    assert.ok(id)
    await p.locator('.lobby--loading').waitFor()
    assert.equal(new URL(p.url()).pathname, '/room/' + id)
    await shot(p, 0, 'e05-memuat')
    await pause(1200)
    await p.goBack()
    await p.waitForURL(base + '/dasbor')
    await p.locator('.dashboard__body').waitFor()
    left = true
    release.resolve()
    const failure = await settled.promise
    if (failure) throw failure
    // Lebih dari dua siklus polling Lobi kosong dan detak kehadiran.
    await pause(5500)
    assert.equal(p.url(), base + '/dasbor')
    assert.deepEqual(unexpected, [], 'Permintaan room lama masih berjalan')
    await shot(p, 0, 'e05-dasbor')
    record('E05 lulus · tetap di Dasbor, tanpa polling atau detak online baru selama 5,5 detik')
  } finally {
    clearTimeout(timeout)
    release.resolve()
    p.off('request', monitor)
    await p.unroute(matcher, hold)
  }
}

export function verifySoloHistory(entries) {
  assert.equal(entries.length, 1, 'Riwayat A harus berisi tepat satu sesi')
  assert.match(entries[0], /Diakhiri/)
  assert.match(entries[0], /\b1 mnt\b/)
}

async function solo(p, { base, button, register, accounts, timer, record, shot }) {
  const history = p.locator('.solo__history[aria-busy="false"]')
  const rows = history.locator('li.solo__history-row')
  const empty = async () => {
    await p.waitForURL(base + '/mandiri')
    await history.getByText('Belum ada sesi mandiri.', {exact:true}).waitFor()
    assert.equal(await rows.count(), 0)
    assert.equal(await p.locator('.session__body, #summary-title').count(), 0)
  }
  const checkA = async () => {
    await p.goto(base + '/mandiri')
    await rows.first().waitFor()
    verifySoloHistory(await rows.allInnerTexts())
  }
  const logout = async () => {
    await p.goto(base + '/dasbor')
    await p.locator('.profile-menu__trigger').click()
    await p.getByRole('menuitem', { name: 'Keluar' }).click()
    await p.waitForURL(url => url.pathname === '/masuk')
  }
  await p.goto(base + '/mandiri')
  await empty()
  await button(p, 'Mulai sesi').click()
  await p.waitForURL(base + '/mandiri/sesi')
  const initial = await timer(p)
  const started = Date.now()
  await pause(8000)
  const before = await timer(p)
  await p.reload()
  await p.locator('.app-splash').waitFor({state:'hidden'})
  const after = await timer(p)
  assert(before < initial && after <= before + 1 && after >= before - 10, 'Timer Mandiri tidak pulih')
  await shot(p, 0, 'e07-pulih')
  record('E07 · timer pulih, menunggu satu menit fokus nyata')
  await pause(Math.max(0, 65000 - (Date.now() - started)))
  assert(initial - await timer(p) >= 60, 'Belum satu menit fokus')
  await p.locator('.session__end').click()
  await p.locator('.exit').getByRole('button', {name:'Akhiri sesi'}).click()
  await p.waitForURL(base + '/mandiri/rangkuman')
  await p.locator('.summary__result[aria-busy="false"]').waitFor()
  await button(p, 'Ke Dasbor').waitFor()
  await shot(p, 0, 'e07-rangkuman')
  await button(p, 'Ke Dasbor').click()
  await p.waitForURL(base + '/dasbor')
  await checkA()
  await logout()
  await p.goto(base + '/daftar')
  await register(p, 1)
  await p.waitForURL(base + '/dasbor')
  await p.locator('.profile-menu__name').filter({hasText:/^Peserta B$/}).waitFor()
  for (const path of ['/mandiri/sesi', '/mandiri/rangkuman']) {
    await p.goto(base + path)
    await empty()
  }
  await shot(p, 1, 'e07-kosong')
  await logout()
  await p.getByPlaceholder('nama@email.com').fill(accounts[0].email)
  await p.getByPlaceholder('Kata sandi', {exact:true}).fill(accounts[0].password)
  await p.locator('button[type=submit].auth__submit').click()
  await p.waitForURL(base + '/dasbor')
  await checkA()
  await shot(p, 0, 'e07-riwayat')
  record('E07 lulus · satu sesi A setelah login ulang, B tanpa timer, rangkuman dan riwayat A')
}

export async function runRecovery(p, tools) {
  await slowLobby(p, tools)
  await solo(p, tools)
}
