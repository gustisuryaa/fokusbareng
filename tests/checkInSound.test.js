import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('setelah muat ulang, suara baru ditandai siap jika browser mengizinkan resume', async () => {
  let allowed = false
  vi.stubGlobal('localStorage', { getItem: key => key === 'fokusbareng:checkin-volume' ? '35' : null })
  vi.stubGlobal('window', { webkitAudioContext: class {
    state = 'suspended'
    async resume() {
      if (!allowed) throw new Error('Interaksi diperlukan')
      this.state = 'running'
    }
  } })
  const audio = await import('../src/composables/useCheckInSound')
  expect(await audio.unlockSound()).toBe(false)
  expect(audio.audioReady.value).toBe(false)
  allowed = true
  expect(await audio.unlockSound()).toBe(true)
  expect(audio.audioReady.value).toBe(true)
  expect(audio.volume.value).toBe(35)
})

it('mempertahankan pilihan lama, membatasi volume dan memisahkan bunyi selesai', async () => {
  const saved = new Map([['fokusbareng:checkin-sound', 'off'], ['fokusbareng:checkin-volume', '120']])
  vi.stubGlobal('localStorage', { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) })
  const peaks = []
  vi.stubGlobal('window', { AudioContext: class {
    state = 'running'
    currentTime = 0
    createOscillator() {
      return { frequency: {}, connect: target => target, start() {}, stop() {} }
    }
    createGain() {
      return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value) {
        if (value > 0.0001) peaks.push(value)
      } } }
    }
  } })
  const audio = await import('../src/composables/useCheckInSound')
  await audio.unlockSound()
  expect(audio.volume.value).toBe(70)
  audio.playCheckInChime()
  audio.playFinishChime()
  expect(peaks).toEqual([])
  audio.sound.value = true
  audio.volume.value = 0
  audio.finishVolume.value = 50
  audio.playCheckInChime()
  audio.playFinishChime()
  expect(peaks).toEqual([0.3, 0.3, 0.3])
  audio.finishSound.value = false
  audio.playFinishChime()
  audio.volume.value = 100
  audio.playCheckInChime()
  expect(peaks.slice(3)).toEqual([0.6, 0.6])
  expect(saved.get('fokusbareng:checkin-volume')).toBe('100')
})
