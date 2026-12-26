import { describe, expect, it } from 'vitest'
import { roomTraffic, verifySoloHistory } from '../scripts/e2e-pemulihan.mjs'

describe('E05 · lalu lintas setelah meninggalkan Lobi', () => {
  it.each([
    ['ambil_room', 'lama', undefined, true],
    ['buka_room', 'lama', undefined, true],
    ['detak_kehadiran', 'lama', true, true],
    ['detak_kehadiran', 'lama', false, false],
    ['detak_kehadiran', 'baru', true, false],
    ['ambil_room', 'baru', undefined, false],
    ['profil', 'lama', undefined, false],
  ])('%s room %s online %s', (action, id, online, expected) => {
    const req = {
      url: () => 'http://127.0.0.1/api/index.php?aksi=' + action,
      postDataJSON: () => ({ p_id: id, p_online: online }),
    }
    expect(roomTraffic(req, 'lama')).toBe(expected)
  })
})

describe('E07 · riwayat Mandiri setelah ganti akun', () => {
  const entry = 'Pomodoro · Diakhiri · 1 mnt'
  it('menerima satu sesi yang diakhiri setelah satu menit', () => {
    expect(() => verifySoloHistory([entry])).not.toThrow()
  })
  it.each([
    ['kosong', []],
    ['ganda', [entry, entry]],
    ['keluar tab', ['Keluar tab · 1 mnt']],
    ['durasi salah', ['Diakhiri · 11 mnt']],
  ])('menolak riwayat %s', (_, entries) => {
    expect(() => verifySoloHistory(entries)).toThrow()
  })
})
