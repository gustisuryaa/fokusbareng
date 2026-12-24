// PHP tidak bisa membaca gameRules.js, jadi angkanya ditulis ulang di backend/aturan.json dan skema MySQL.
// Tes ini gagal bila salah satu diubah tanpa yang lain.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEMO_RULES, NORMAL_RULES, SOLO_RULES } from '../src/config/gameRules.js'

const aturan = JSON.parse(readFileSync(new URL('../backend/aturan.json', import.meta.url), 'utf8'))
const skema = readFileSync(new URL('../database/fokusbareng.sql', import.meta.url), 'utf8')

function expected(rules) {
  return {
    durationsMin: rules.durationsMin,
    defaultDurationMin: rules.defaultDurationMin,
    roomTtlMs: rules.roomTtlMs,
    responseWindowMs: rules.checkIn.responseWindowMs,
    firstAtMs: rules.checkIn.firstAtMs,
    intervalMinMs: rules.checkIn.intervalMinMs,
    intervalMaxMs: rules.checkIn.intervalMaxMs,
    quietEndMs: rules.checkIn.quietEndMs,
    disconnectToleranceMs: rules.disconnectToleranceMs,
    staleMs: rules.presence.staleMs,
    notesMaxLength: rules.notes.maxLength,
    awardsPoints: rules.awardsPoints,
    points: rules.points,
  }
}

describe('angka di backend/aturan.json sama dengan gameRules.js', () => {
  it('mode normal', () => expect(aturan.normal).toEqual(expected(NORMAL_RULES)))
  it('mode demo', () => expect(aturan.demo).toEqual(expected(DEMO_RULES)))
  it('Belajar Mandiri', () => {
    expect(aturan.solo).toEqual({ serverGraceMs: SOLO_RULES.serverGraceMs, minutesPerPoint: SOLO_RULES.minutesPerPoint, maxFocusMin: SOLO_RULES.maxFocusMin,
      techniques: Object.fromEntries(SOLO_RULES.techniques.map(t => [t.id, [t.focusMin, t.breakMin, t.rounds]])),
    })
  })
})

describe('CHECK di database/fokusbareng.sql sama dengan gameRules.js', () => {
  it('durasi room', () => {
    expect(skema).toContain(`durasi_menit IN (${NORMAL_RULES.durationsMin.join(', ')})`)
    expect(skema).toContain(`durasi_menit = ${DEMO_RULES.durationsMin[0]}`)
  })
  it('poin sesi mandiri', () => expect(skema).toContain(`menit_fokus DIV ${SOLO_RULES.minutesPerPoint} ELSE 0`))
})

it('status lobi sama pada instalasi baru dan migrasi', () => {
  const migration = readFileSync(new URL('../database/migrasi-status-room.sql', import.meta.url), 'utf8')
  expect(skema).toContain(migration.trim())
})
