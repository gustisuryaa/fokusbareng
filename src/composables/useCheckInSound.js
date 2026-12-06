// Bunyi pengingat Check-In: satu ketukan pendek, dibuat dengan Web Audio tanpa file suara.
// Peramban baru mengizinkan suara setelah ada interaksi, jadi unlockSound dipanggil dari klik pengguna.

// Pilihan terakhir pengguna, supaya tidak perlu mematikan ulang setiap sesi
const PREF_KEY = 'fokusbareng:checkin-sound'

const TONE_HZ = 880
const TONE_SEC = 0.35
const PEAK_GAIN = 0.25

let context = null

export function readSoundPreference(fallback) {
  try {
    const stored = localStorage.getItem(PREF_KEY)
    return stored === null ? fallback : stored === 'on'
  } catch {
    return fallback
  }
}

export function saveSoundPreference(enabled) {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off')
  } catch {
    // Penyimpanan ditolak: pilihan hanya berlaku untuk sesi ini
  }
}

export function unlockSound() {
  const AudioContextClass = window.AudioContext ?? window.webkitAudioContext
  if (!AudioContextClass) return
  context ??= new AudioContextClass()
  if (context.state === 'suspended') context.resume().catch(() => {})
}

export function playCheckInChime() {
  if (!context || context.state !== 'running') return
  const start = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = TONE_HZ
  // Naik cepat lalu meluruh, supaya terdengar seperti "ting" dan tidak berbunyi klik
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + TONE_SEC)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + TONE_SEC)
}
