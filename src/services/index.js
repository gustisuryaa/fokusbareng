// Pintu masuk services. Komponen dan store hanya mengimpor dari file ini,
// tidak pernah langsung dari mock/ atau supabase/.
// Dimuat dinamis: hanya sumber yang dipakai yang diunduh peramban (Supabase tidak ikut di build PHP)
export const DATA_SOURCE = import.meta.env.VITE_DATA_SOURCE || 'php'
const services = DATA_SOURCE === 'supabase'
  ? await import('./supabase/index.js')
  : DATA_SOURCE === 'mock'
    ? await import('./mock/index.js')
    : await import('./php/index.js')

export const {
  demoAction,
  requestPasswordReset,
  resetPassword,
  requiresActivation,
  signUp,
  signIn,
  signInWithGoogle,
  signOut,
  onAuthChange,
  getProfile,
  getLeaderboard,
  getPlayerName,
  createRoom,
  openRoom,
  readRoom,
  setDuration,
  setNotes,
  requestStart,
  cancelStart,
  confirmReady,
  startBattle,
  setPresence,
  answerCheckIn,
  forfeit,
  claimResult,
  applyPoints,
  listenRoom,
  getServerOffset,
  onConnectionChange,
  startSoloSession,
  updateSoloSession,
  saveSoloSession,
  listSoloSessions,
} = services

export { ServiceError, ERROR_CODES } from './errors.js'
