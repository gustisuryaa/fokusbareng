// Nilai turunan profil (struktur-data.md bagian 3). Dihitung dari users/{uid}/history, tidak disimpan.
import { getNextTier, getTier } from '../config/gameRules.js'

// solo = daftar sesi Belajar Mandiri milik sendiri; poinnya ikut dijumlahkan ke gelar
export function summarizeHistory(history = {}, solo = {}) {
  const entries = Object.entries(history).map(([roomId, entry]) => ({ roomId, ...entry }))
  const soloEntries = Object.values(solo)
  const soloPoints = soloEntries.reduce((sum, entry) => sum + (entry.points ?? 0), 0)
  const soloFocusMin = soloEntries.reduce((sum, entry) => sum + (entry.focusMin ?? 0), 0)
  const duelPoints = entries.reduce((sum, entry) => sum + entry.delta, 0)
  const duelFocusMin = entries.reduce((sum, entry) => sum + entry.focusMin, 0)
  const count = (outcome) => entries.filter((entry) => entry.outcome === outcome).length
  const lastMatch = entries.reduce((latest, entry) => (!latest || entry.at > latest.at ? entry : latest), null)

  return completeProfile({
    duelPoints, soloPoints, duelFocusMin, soloFocusMin, lastMatch,
    wins: count('win'), draws: count('draw'), losses: count('loss'),
  })
}

export function completeProfile(stats) {
  const { duelPoints, soloPoints, duelFocusMin, soloFocusMin } = stats
  const points = duelPoints + soloPoints
  return {
    ...stats,
    points,
    tier: getTier(points).id,
    nextTier: getNextTier(points)?.id ?? null,
    totalFocusMin: duelFocusMin + soloFocusMin,
  }
}
