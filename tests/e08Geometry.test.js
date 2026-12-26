import { it, expect } from 'vitest'
import { inspectTimer } from '../scripts/e08-geometry.mjs'

const sample = {
  box: { left: 20, right: 80, top: 30, bottom: 70 },
  cx: 50, cy: 50, radius: 45, width: 100, height: 100, lines: 1, clipped: false,
}

it('menerima satu baris yang utuh di dalam lingkaran', () => {
  expect(inspectTimer(sample)).toEqual({ pass: true, gap: 8.94 })
})

it.each([
  ['sudut melampaui lingkaran', { radius: 35 }],
  ['menyentuh garis', { radius: 50, box: { ...sample.box, top: 10 } }],
  ['terpotong kontainer', { clipped: true }],
  ['di luar layar', { width: 79 }],
  ['dua baris', { lines: 2 }],
  ['tanpa lebar', { box: { ...sample.box, right: 20 } }],
])('menolak timer %s', (_, overrides) => {
  expect(inspectTimer({ ...sample, ...overrides }).pass).toBe(false)
})
