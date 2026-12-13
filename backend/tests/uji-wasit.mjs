// Membandingkan keputusan wasit PHP (nilai_battle) dengan evaluateBattle di referee.js
// pada kasus yang ditulis backend/tests/uji_api.php. Dijalankan juga oleh tests/phpApi.test.js bila PHP dan MySQL tersedia.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { evaluateBattle } from '../../src/domain/referee.js'
import { NORMAL_RULES } from '../../src/config/gameRules.js'

const file = process.argv[2] ?? '/tmp/kasus-wasit.json'
const cases = JSON.parse(readFileSync(file, 'utf8'))
const STALE = NORMAL_RULES.presence.staleMs

// Server menganggap detak basi sebagai terputus; referee.js menerima presence yang sudah disesuaikan
function effective(room, now) {
  const presence = {}
  for (const [uid, p] of Object.entries(room.presence ?? {})) {
    presence[uid] = p.online && now - p.lastSeen > STALE ? { online: false, lastSeen: p.lastSeen } : p
  }
  return { ...room, presence }
}

// `at` (kapan hasil pasti) hanya dihitung server untuk poin; referee.js tidak punya padanannya
const tanpaAt = ({ at, ...sisa }) => sisa

let decided = 0
for (const { room, now, php } of cases) {
  const js = evaluateBattle(effective(room, now), now)
  assert.deepEqual(php && tanpaAt(php), js, `room ${JSON.stringify(room)} now ${now}`)
  if (php) assert.ok(Number.isInteger(php.at) && php.at <= now, `at ${php.at} harus bilangan bulat dan tidak melewati now ${now}`)
  if (js) decided++
}
console.log(`ok wasit PHP = referee.js pada ${cases.length} titik waktu (${decided} sudah ada hasil)`)
