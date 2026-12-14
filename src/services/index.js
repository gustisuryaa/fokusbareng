// Pintu masuk services. Komponen dan store hanya mengimpor dari file ini,
// tidak pernah langsung dari mock/ atau supabase/.
// Dimuat dinamis: hanya sumber yang dipakai yang diunduh peramban (Supabase tidak ikut di build PHP)
const SOURCES = {
  mock: () => import('./mock/index.js'),
  supabase: () => import('./supabase/index.js'),
  php: () => import('./php/index.js'),
}
export const DATA_SOURCE = SOURCES[import.meta.env.VITE_DATA_SOURCE] ? import.meta.env.VITE_DATA_SOURCE : 'mock'

const services = await SOURCES[DATA_SOURCE]()

export const {
  signUp,
  signIn,
  signInWithGoogle,
  signOut,
  onAuthChange,
  getProfile,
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
  saveSoloSession,
  listSoloSessions,
} = services

export { ServiceError, ERROR_CODES } from './errors.js'
