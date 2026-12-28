// Dipanggil e2e-lokal.sh --sjk hanya setelah validasi Compose dan startup proyek sementara.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export async function exercise({ compose, request, log }) {
  function address() {
    const host = compose('port', 'web', '80')
    assert.match(host, /^127\.0\.0\.1:\d+$/)
    const port = Number(host.split(':')[1])
    assert(port > 1024 && port <= 65535 && ![8080, 8081].includes(port))
    return 'http://' + host
  }
  let base = address()
  async function http(path, options = {}) {
    return request(base + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) })
  }
  async function status(path, code, expected) {
    const res = await http('/api/' + path)
    assert.equal(res.status, code, path + ' HTTP ' + res.status)
    assert.equal((await res.json()).status, expected)
    log(path + ' HTTP ' + code + ' ' + expected)
  }
  async function ready() {
    await status('health', 200, 'ok')
    await status('ready', 200, 'ready')
    const page = await http('/')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /id="app"/)
  }
  async function player(name) {
    const credentials = { email: randomUUID() + '@example.com', password: randomUUID() }
    let cookie
    async function call(action, params = {}, offline = false) {
      const res = await http('/api/index.php?aksi=' + action, {
        method: 'POST', body: JSON.stringify(params),
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      })
      const json = await res.json()
      if (offline) {
        assert.equal(res.status, 503)
        assert.equal(json.error?.code, 'database-unavailable')
        log('profil_saya HTTP 503 database-unavailable')
        return
      }
      assert(res.ok && Object.hasOwn(json, 'data'), action + ' HTTP ' + res.status + ' ' + json.error?.code)
      for (const line of res.headers.getSetCookie()) {
        if (line.startsWith('PHPSESSID=') || (!cookie && line.startsWith('fb_daftar='))) cookie = line.split(';')[0]
      }
      return json.data
    }
    await call('sesi')
    const { uid } = await call('daftar', { name, ...credentials })
    assert(uid && cookie)
    async function verifyLogin() {
      cookie = undefined
      await call('sesi')
      assert.equal((await call('masuk', credentials)).uid, uid)
      assert(cookie)
    }
    async function snapshot() {
      assert.equal((await call('sesi')).uid, uid)
      const profile = await call('profil_saya')
      assert.equal(profile.name, name)
      assert.equal(profile.duelPoints, 0)
      return call('riwayat_saya')
    }
    return { call, snapshot, verifyLogin }
  }

  await ready()
  const a = await player('Latihan A')
  const b = await player('Latihan B')
  const room = { p_id: await a.call('buat_room', {p_mode:'normal', p_durasi:15}) }
  assert.equal(await b.call('buka_room', { ...room, p_pin: (await a.call('ambil_room', room)).invitePin }), 'guest_lobby')
  await a.call('simpan_notes', {...room, p_isi:'Baca buku'})
  await b.call('simpan_notes', {...room, p_isi:'Bawa buku'})
  await a.call('minta_mulai', room)
  await a.call('konfirmasi_siap', room)
  await b.call('konfirmasi_siap', room)
  await a.call('mulai_battle', room)
  await b.call('keluar_battle', room)
  const snapshot = () => Promise.all([a.snapshot(), b.snapshot()])
  const before = await snapshot()
  for (const [i, history] of before.entries()) {
    assert.deepEqual(Object.keys(history), [room.p_id])
    assert.equal(history[room.p_id].outcome, i ? 'loss' : 'win')
  }
  log('Duel latihan selesai sebelum gangguan. A menang, B keluar, satu riwayat per akun.')
  async function outage(service, verify) {
    log('Menghentikan ' + service)
    compose('stop', service)
    try {
      const stopped = compose('ps', '--all', '--status', 'exited', '--services').split('\n')
      assert(stopped.includes(service), service + ' belum berhenti')
      await verify()
    } finally {
      log('Menyalakan kembali ' + service)
      compose('start', '--wait', service)
    }
    base = address()
    await ready()
    assert.deepEqual(await snapshot(), before, 'Riwayat berubah setelah restart ' + service)
  }
  await outage('db', async () => {
    await status('health', 200, 'ok')
    await status('ready', 503, 'unavailable')
    await a.call('profil_saya', {}, true)
  })
  log('E09 lulus · MySQL pulih, sesi dan riwayat kedua pemain tetap sama')
  await outage('web', async () => {
    const count = compose('exec', '-T', 'db', 'sh', '-ec',
      'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -h 127.0.0.1 -u"$MYSQL_USER" -Nse "SELECT COUNT(*) FROM pengguna" "$MYSQL_DATABASE"')
    assert.equal(count, '2', 'MySQL harus tetap melayani dua akun latihan')
    for (const path of ['/', '/api/health']) {
      await assert.rejects(http(path), err => ['ECONNREFUSED','ECONNRESET','UND_ERR_SOCKET'].includes(err.cause?.code),
        'Koneksi harus ditolak atau ditutup saat web berhenti: ' + path)
    }
    log('Halaman dan health tidak dapat dihubungi. MySQL tetap membaca dua akun.')
  })
  await Promise.all([a.verifyLogin(), b.verifyLogin()])
  assert.deepEqual(await snapshot(), before, 'Riwayat berubah setelah login ulang')
  log('E10 lulus · web pulih, sesi lama, login ulang dan kedua riwayat terverifikasi')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const project = process.env.COMPOSE_PROJECT_NAME ?? ''
  assert.match(project, /^fbe2e-[a-f0-9]{16}$/)
  const dir = 'test-results/' + project
  mkdirSync(dir, {recursive:true})
  const log = text => {
    const line = new Date().toISOString() + ' ' + text
    console.log(line)
    appendFileSync(dir + '/hasil.txt', line + '\n')
  }
  const compose = (...args) => execFileSync('docker', [
    'compose', '--env-file', '/dev/null', '-p', project, '-f', 'docker-compose.yml',
    '-f', 'docker/compose.test.yml', ...args,
  ], {encoding:'utf8', timeout:120000, stdio:['ignore','pipe','inherit']}).trim()
  try {
    await exercise({compose, request:fetch, log})
  } catch (error) {
    log('Terhenti · ' + error.message)
    process.exitCode = 1
  } finally {
    console.log('Bukti lokal di ' + dir)
  }
}
