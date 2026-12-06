// Pintu masuk services. Komponen dan store hanya mengimpor dari file ini,
// tidak pernah langsung dari mock/ atau supabase/.
import * as mockServices from './mock/index.js'
import * as supabaseServices from './supabase/index.js'
import * as phpServices from './php/index.js'

const SOURCES = { mock: mockServices, supabase: supabaseServices, php: phpServices }
export const DATA_SOURCE = SOURCES[import.meta.env.VITE_DATA_SOURCE] ? import.meta.env.VITE_DATA_SOURCE : 'mock'

const services = SOURCES[DATA_SOURCE]

export const {
  signUp,
  signIn,
  signOut,
  onAuthChange,
  getProfile,
  createRoom,
  openRoom,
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
