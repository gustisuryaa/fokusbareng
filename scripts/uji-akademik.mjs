// MySQL sekali pakai. Tidak membaca .env, tidak memakai Compose atau volume aplikasi.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const read = path => readFileSync(new URL('../docs/erd/akademik/' + path, import.meta.url), 'utf8')
const p20 = 'p19-p20/'
const p21 = 'p21-p22/'
const samples = read(p21 + '02_data.sql')
const strip = sql => sql.replace(/^--.*$/gm, '').trim()
assert.equal(strip(samples), strip(read(p21 + '03_isi_data.sql')))
const suites = [
  [p20, 'p20', [1062, 3819, 1048, 1452, 1062]],
  [p21, 'p21_p22', [1062, 3819, 3819, 1048, 3819, 1452, 1062, 1644, 1452, 3819]],
].map(([folder, suffix, codes]) => {
  const [seed, ...cases] = read(folder + '02_uji_kendala.sql').split(/^-- [a-j]\. .*$/gm)
  assert.equal(cases.length, codes.length)
  return { folder, suffix, codes, seed, cases }
})
const queries = read(p21 + '03_query.sql')
const [selectDb, ...checks] = queries.split(/^-- Query \d+\s*$/gm)
assert.equal(checks.length, 8)
const expectedRows = checks.map(query => {
  const count = query.match(/^-- Jumlah baris: (\d+)/m)
  assert.ok(count, 'Jumlah baris yang diharapkan belum tercantum')
  return Number(count[1])
})
console.log('Berkas latihan cocok, 15 kasus negatif dan 8 SELECT ditemukan.')
const docker = (args, input) => execFileSync('docker', args, {
  env: { ...process.env, MYSQL_ROOT_PASSWORD: randomBytes(24).toString('hex') },
  input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
}).trim()
try {
  docker(['info', '--format', '{{.ServerVersion}}'])
} catch (err) {
  console.error('Docker belum dapat diakses.', err.stderr?.trim())
  process.exit(1)
}
const id = docker(['run', '--rm', '-d', '--network', 'none', '--tmpfs', '/var/lib/mysql',
  '-e', 'MYSQL_ROOT_PASSWORD', 'mysql:8.4'])
try {
  const sql = input => docker(['exec', '-i', id, 'sh', '-c',
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -BN --default-character-set=utf8mb4'], input)
  for (let i = 0; i < 120; i++) {
    if (docker(['exec', id, 'cat', '/proc/1/comm']) === 'mysqld') {
      try { if (sql('SELECT 1') === '1') break } catch { /* server sedang mulai */ }
    }
    await wait(1000)
  }
  sql(read(p20 + 'fokusbareng-erd.sql'))
  for (const { folder, suffix, codes, seed, cases } of suites) {
    const db = 'fokusbareng_akademik_' + suffix
    sql(read(folder + '01_skema.sql'))
    sql(seed)
    cases.forEach((test, i) => {
      assert.throws(() => sql('USE ' + db + ';\n' + test),
        err => err.stderr?.includes('ERROR ' + codes[i] + ' (') === true,
        db + ' kasus ' + String.fromCharCode(97 + i))
    })
    console.log(db, codes.length, 'penolakan sesuai kode MySQL')
  }
  // Salinan terpisah agar data awal uji kendala tidak bercampur dengan contoh P21.
  const copy = input => sql(input.replaceAll('fokusbareng_akademik_p21_p22', 'fokusbareng_akademik_contoh'))
  copy(read(p21 + '01_skema.sql'))
  copy(samples)
  assert.equal(copy('USE fokusbareng_akademik_p21_p22; SELECT ' +
    ['pengguna','room','check_in','respons_check_in','sesi_mandiri'].map(t => '(SELECT COUNT(*) FROM '+t+')').join(',')),
    '6\t12\t51\t52\t9')
  checks.forEach((query, i) => {
    const output = copy(selectDb + '\n' + query)
    const rows = output ? output.split('\n').length : 0
    assert.equal(rows, expectedRows[i], `Query ${i + 1}: ${rows} baris, diharapkan ${expectedRows[i]}`)
    console.log(`Query ${i + 1} lulus (${rows} baris)`)
  })
  console.log('P19–P22 lulus, jumlah data sesuai dan 8 query berhasil dijalankan.')
} finally {
  docker(['rm', '-f', id])
}
