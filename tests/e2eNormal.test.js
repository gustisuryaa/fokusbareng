import { it, expect } from 'vitest'
import { verifyDraw, verifyScore } from '../scripts/e2e-normal.mjs'

function room() {
  return {
    meta: {durationMin:15, hostUid:'a'}, guestUid:'b',
    battle: {startedAt:1000, checkIns:{0:{offsetMs:250000},1:{offsetMs:610000}}},
    result: {outcome:'draw', reason:'timeup', at:901000},
    responses: {a:{0:253000,1:614000}, b:{0:254000,1:615000}},
  }
}
it('menerima seri penuh dengan dua Check-In per pemain', () => {
  expect(() => verifyDraw(room(), [2,2])).not.toThrow()
})
it.each([
  ['demo', r => { r.meta.mode = 'demo' }],
  ['seri karena putus', r => { r.result.reason = 'disconnect' }],
  ['seri karena Check-In', r => { r.result.reason = 'missed_checkin' }],
  ['durasi kurang', r => { r.result.at-- }],
  ['respons B hilang', r => { delete r.responses.b[1] }],
  ['pilihan 25 menit', r => { r.meta.durationMin = 25 }],
])('menolak duel E06 dengan %s', (_, change) => {
  const data = room()
  change(data)
  expect(() => verifyDraw(data, [2,2])).toThrow()
})
it('menolak jumlah klik yang berbeda dari jadwal', () => {
  expect(() => verifyDraw(room(), [2,1])).toThrow()
})
it('menolak poin ganda atau riwayat yang berubah saat reload', () => {
  const profile = {duelPoints:15, draws:1, lastMatch:{roomId:'r'}}
  const entry = {delta:15,outcome:'draw',focusMin:15,opponentName:'B',at:901000}
  const check = (p,h) => verifyScore(p,h,'r',901000,'B')
  check(profile,{r:entry})
  expect(() => check({...profile,duelPoints:30},{r:entry})).toThrow()
  expect(() => check(profile,{r:entry,other:entry})).toThrow()
  expect(() => check(profile,{r:{...entry,delta:0}})).toThrow()
})
