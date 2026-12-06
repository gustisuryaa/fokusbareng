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

function playNotes(notes) {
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
    gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.sec)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + note.sec)
  }
}

export const playCheckInChime = () => playNotes(CHECK_IN_NOTES)
export const playFinishChime = () => playNotes(FINISH_NOTES)
