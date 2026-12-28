import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'
import { read } from './e2e-normal.mjs'

export async function networkDuel({base, pages, both, start, timer, result, shot, record, load}) {
  const [, mobile] = pages
  const sessions = await both(p => p.context().newCDPSession(p))
  async function connection(i, offline) {
    await sessions[i].send('Network.emulateNetworkConditions', {
      offline, latency: i ? 650 : 400, downloadThroughput: 125000, uploadThroughput: 62500,
      connectionType: 'wifi',
    })
    await pages[i].waitForFunction(value => navigator.onLine === value, !offline, { timeout: 3000 })
  }
  const id = await start(true)
  const room = p => read(p, base, 'ambil_room', { p_id: id })
  const counts = [0,0]
  const failures = [0,0]
  const isAnswer = req => new URL(req.url()).searchParams.get('aksi') === 'jawab_check_in'
  // Gangguan sementara saat browser masih menganggap jaringan online.
  await pages[0].route('**/api/index.php?aksi=jawab_check_in', route => route.abort('failed'), { times: 1 })
  await both(async (p,i) => {
    p.on('request', req => { if (isAnswer(req)) record('AB'[i] + ' kirim jawaban') })
    p.on('requestfailed', req => { if (isAnswer(req)) failures[i]++ })
    await sessions[i].send('Network.enable')
    await connection(i,false)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  })
  const begin = Date.now()
  async function monitor() {
    let max = 0, samples = 0, previous = [181,181]
    while (Date.now() - begin < 175000) {
      const sampledAt = Date.now()
      const values = await both(timer)
      // Saat reload satu locator menunggu halaman baru, dua angka tidak lagi serentak.
      if (Date.now() - sampledAt > 250) {
        record('Pengambilan timer menunggu halaman ' + (Date.now() - sampledAt) + ' ms')
        continue
      }
      values.forEach((value,i) => assert(value <= previous[i], 'Timer bertambah'))
      max = Math.max(max, Math.abs(values[0]-values[1]))
      if (samples++ % 15 === 0) record('Sisa detik A/B ' + values.join('/'))
      previous = values
      await pause(1000)
    }
    record('Sampel timer ' + samples + ', selisih maksimum ' + max + ' detik')
  }
  async function play(p,i) {
    const action = p.locator('.checkin__action:visible')
    const click = () => i ? action.tap() : action.click()
    while (Date.now() - begin < 205000) {
      if (await p.locator('#result-title').isVisible()) return
      if (!await action.isVisible()) { await pause(180); continue }
      assert.equal((await action.innerText()).trim(), 'Masih fokus')
      const n = counts[i] + 1
      const bounds = await action.boundingBox()
      assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= p.viewportSize().height)
      if (n === 1) await shot(p,i,'checkin')
      if (n === (i ? 1 : 2)) {
        await connection(i,true)
        await click()
        const status = p.locator('.checkin__status')
        await status.filter({hasText:/Offline/}).waitFor({ timeout: 3000 })
        assert(await action.isDisabled())
        assert.equal(await p.locator('.toast:visible').count(),0)
        const hint = await p.locator('#checkin-desc').boundingBox()
        const message = await status.boundingBox()
        const button = await action.boundingBox()
        assert(hint.y + hint.height <= message.y && message.y + message.height <= button.y)
        assert(button.y + button.height <= p.viewportSize().height)
        await shot(p,i,'offline')
        const arena = p.url()
        const key = await p.evaluate(() => sessionStorage.getItem('fokusbareng:check-in'))
        assert.match(key, /^[a-f0-9]{64}$/)
        assert.equal((await room(p)).checkInKey, key)
        assert.notEqual((await room(pages[1-i])).checkInKey, key)
        // Tahan jalur jawaban dokumen lama hingga dokumen pengganti dimuat.
        const endpoint = '**/api/index.php?aksi=jawab_check_in'
        const block = route => route.abort('internetdisconnected')
        await p.route(endpoint, block)
        await connection(i,false)
        await p.reload({ waitUntil: 'commit' })
        assert.equal(p.url(), arena)
        const before = await room(p)
        const uid = i ? before.guestUid : before.meta.hostUid
        assert.equal(before.responses?.[uid]?.[n-1], undefined)
        assert.equal(before.checkInKey, key)
        const sent = p.waitForResponse(r => isAnswer(r.request()), { timeout: 15000 })
        await p.unroute(endpoint, block)
        assert.equal((await sent).status(), 200)
        await p.locator('.timer-ring [role=timer]').waitFor()
        const fresh = await room(p)
        assert(fresh.responses?.[uid]?.[n-1])
        assert.equal(fresh.checkInKey, undefined)
        await p.waitForFunction(() => sessionStorage.getItem('fokusbareng:check-in') === null, null, { timeout: 3000 })
        record('AB'[i] + ' Check-In ' + n + ' otomatis terkirim dari dokumen baru setelah refresh tanpa ketukan kedua')
      } else {
        const sent = p.waitForResponse(r => isAnswer(r.request()), { timeout: 14000 })
        await click()
        if (!i && n === 1) await p.getByText(/Mencoba lagi otomatis/).waitFor({ timeout: 3000 })
        assert.equal((await sent).status(), 200)
      }
      await action.waitFor({state:'hidden',timeout:5000})
      counts[i]++
      record('AB'[i] + ' Check-In ' + n + ' diterima')
    }
    throw Error('Hasil tidak muncul')
  }
  async function flap() {
    await pause(8000)
    for (let n=0;n<2;n++) {
      await connection(1,true)
      await pause(2200)
      await shot(mobile,1,'putus')
      await connection(1,false)
      await pause(3800)
    }
    await both((p,i) => shot(p,i,'pulih'))
    record('Dua kali putus singkat di Arena selesai')
  }
  await Promise.all([monitor(),flap(),both(play),load?.()])
  await both((p,i) => result(p,i,'Seri','seri'))
  const [a,b] = await both(room)
  assert.deepEqual(a.result,b.result)
  assert.equal(a.result.reason,'timeup')
  assert.equal(a.result.at-a.battle.startedAt,180000)
  assert.deepEqual(a.responses,b.responses)
  assert(failures[0] >= 1)
  const windows = Object.values(a.battle.checkIns)
  assert.deepEqual(counts,[windows.length,windows.length])
  for (const uid of [a.meta.hostUid,a.guestUid]) {
    const delays = windows.map(({offsetMs},i) => a.responses[uid][i] - a.battle.startedAt - offsetMs)
    assert(delays.every(ms => ms >= 0 && ms <= 20000))
    record('Jawaban tercatat sejak buka (ms) ' + delays.join(', '))
  }
  record('Seri 180 detik, seluruh jawaban cocok')
  const second = await start(false)
  await pause(5000)
  await connection(1,true)
  await pause(14000)
  await connection(1,false)
  await both((p,i) => result(p,i,i ? 'Kamu kalah' : 'Kamu menang','putus-lama'))
  const states = await both(p => read(p,base,'ambil_room',{p_id:second}))
  assert.deepEqual(states[0].result,states[1].result)
  assert.equal(states[0].result.reason,'disconnect')
  record('Putus 14 detik, hasil disconnect cocok pada kedua layar')
}
