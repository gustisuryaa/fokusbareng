import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'vitest'

// Uji ini menulis ke database asli (data uji dihapus lagi di akhir uji_api.php).
// Dilewati bila PHP tidak terpasang atau MySQL tidak bisa dihubungi (MAMP mati).
const php = process.env.PHP_BIN || 'php'
const kasus = join(tmpdir(), 'kasus-wasit-vitest.json')
const cek = spawnSync(php, ['-r', "require 'backend/lib/db.php'; db();"], { encoding: 'utf8' })
const siap = cek.status === 0
if (!siap) console.warn(`[phpApi] dilewati: ${cek.error?.message ?? (cek.stdout + cek.stderr).trim()}`)

describe.skipIf(!siap)('back-end PHP', () => {
  it('alur API lolos', () => {
    execFileSync(php, ['backend/tests/uji_api.php', kasus], { stdio: 'pipe' })
  }, 60_000)

  it('wasit PHP sama dengan referee.js', () => {
    execFileSync('node', ['backend/tests/uji-wasit.mjs', kasus], { stdio: 'pipe' })
  }, 60_000)
})
