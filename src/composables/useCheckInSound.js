import { ref, watch } from 'vue'
// Bunyi pengingat Check-In dan bunyi selesai, dibuat dengan Web Audio tanpa file suara.
// Peramban baru mengizinkan suara setelah ada interaksi, jadi unlockSound dipanggil dari klik pengguna.

// Pilihan terakhir pengguna, supaya tidak perlu mematikan ulang setiap sesi
const PREF_KEY = 'fokusbareng:checkin-sound'

// Gelombang segitiga punya harmonik, jadi lebih terdengar di speaker laptop daripada sinus
const WAVE = 'triangle'
const PEAK_GAIN = 0.6
// Check-In: dua nada naik ("ting-tung"), sekali saja
const CHECK_IN_NOTES = [
  { hz: 880, at: 0, sec: 0.22 },
  { hz: 1175, at: 0.16, sec: 0.4 },
]
// Selesai: tiga nada naik C-E-G, terdengar beda dari Check-In
const FINISH_NOTES = [
  { hz: 1047, at: 0, sec: 0.25 },
  { hz: 1319, at: 0.18, sec: 0.25 },
  { hz: 1568, at: 0.36, sec: 0.7 },
]

let context = null

function preference(key, fallback, parse) {
  let initial = fallback
  try {
    const stored = localStorage.getItem(key)
    if (stored !== null) initial = parse(stored) ?? fallback
  } catch { /* Gunakan nilai bawaan. */ }
  const value = ref(initial)
  watch(value, next => {
    try {
      localStorage.setItem(key, typeof next === 'boolean' ? (next ? 'on' : 'off') : String(next))
    } catch { /* Berlaku selama tab ini terbuka. */ }
  }, { flush: 'sync' })
  return value
}

const enabled = value => value === 'on'
const percent = value => /^(100|[0-9]{1,2})$/.test(value) ? Number(value) : null
export const sound = preference(PREF_KEY, true, enabled)
export const finishSound = preference('fokusbareng:finish-sound', true, enabled)
export const volume = preference('fokusbareng:checkin-volume', 70, percent)
export const finishVolume = preference('fokusbareng:finish-volume', 70, percent)
export const audioReady = ref(false)

export async function unlockSound() {
  try {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext
    if (!AudioContextClass) return false
    if (!context || context.state === 'closed') {
      context = new AudioContextClass()
      context.onstatechange = () => { audioReady.value = context.state === 'running' }
    }
    if (context.state !== 'running') await context.resume()
    audioReady.value = context.state === 'running'
  } catch {
    audioReady.value = false
  }
  return audioReady.value
}

function playNotes(notes, level) {
  if (!sound.value || !level) return
  if (!context || context.state !== 'running') return
  const now = context.currentTime
  for (const note of notes) {
    const start = now + note.at
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = WAVE
    oscillator.frequency.value = note.hz
    // Naik cepat lalu meluruh, supaya terdengar seperti "ting" dan tidak berbunyi klik
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(PEAK_GAIN * level / 100, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.sec)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + note.sec)
  }
}

export const playCheckInChime = () => playNotes(CHECK_IN_NOTES, volume.value)
export const playFinishChime = () => finishSound.value && playNotes(FINISH_NOTES, finishVolume.value)
