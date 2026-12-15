import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { afterAll, describe, it } from 'vitest'

// Hanya untuk database uji terpisah. Kegagalan koneksi harus menggagalkan CI.
const siap = process.env.FB_TEST_DB === '1'
const php = process.env.PHP_BIN || 'php'
const dir = mkdtempSync(join(tmpdir(), 'fb-wasit-'))
const kasus = join(dir, 'kasus.json')
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe.skipIf(!siap)('back-end PHP', () => {
  it('alur API lolos', () => {
    execFileSync(php, ['backend/tests/uji_api.php', kasus], { stdio: 'pipe' })
  }, 60_000)

  it('wasit PHP sama dengan referee.js', () => {
    execFileSync('node', ['backend/tests/uji-wasit.mjs', kasus], { stdio: 'pipe' })
  }, 60_000)

  // Perlu kolom google_sub: impor ulang database/fokusbareng.sql atau jalankan database/migrasi-google-login.sql
  it('masuk dengan Google lolos', () => {
    execFileSync(php, ['backend/tests/uji_google.php'], { stdio: 'pipe' })
  }, 60_000)
})
