// Implementasi services untuk back-end PHP + MySQL (backend/api/index.php).
// Kontraknya sama dengan versi Supabase: nama aksi dan parameter p_* sama dengan fungsi SQL-nya,
// dan bentuk room yang dikirim ke layar sama dengan mock. Login memakai session PHP (cookie).

import { NORMAL_RULES } from '../../config/gameRules.js'
import { summarizeHistory } from '../../domain/profile.js'
import { ServiceError } from '../errors.js'
import { END_REASON_SQL, presenceKey, withEffectivePresence } from '../supabase/mapping.js'

const API_URL = import.meta.env.VITE_API_URL || '/api/index.php'
const { heartbeatMs, staleMs } = NORMAL_RULES.presence
// Tanpa Realtime, room dibaca ulang berkala
const POLL_MS = 1000
// Panggilan yang tidak dijawab dalam batas ini dianggap gagal (unavailable). Tanpa batas, satu poll yang
// menggantung menahan poll berikutnya dan Check-In tidak muncul di layar.
const RPC_TIMEOUT_MS = 5000

let offsetMs = 0
const serverNow = () => Date.now() + offsetMs

const OFFLINE = () => new ServiceError('unavailable', 'Koneksi bermasalah. Coba lagi.')

async function rpc(aksi, params = {}, signal) {
  const userAtStart = currentUser
  // AbortController, bukan AbortSignal.timeout: yang kedua tidak ada di iOS Safari sebelum 16
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, RPC_TIMEOUT_MS)
  let body
  try {
    const response = await fetch(`${API_URL}?aksi=${aksi}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    })
    body = await response.json()
  } catch {
    throw OFFLINE()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
  if (signal?.aborted || !body) throw OFFLINE()
  if (body.error) {
    // Sesi login habis di server (cookie kedaluwarsa): kosongkan pengguna, router mengembalikan ke Masuk
    if (body.error.code === 'auth/not-signed-in' && currentUser && currentUser === userAtStart) setUser(null)
    throw new ServiceError(body.error.code, body.error.message)
  }
  return body.data
}

// Auth

let currentUser = null
const authListeners = new Set()

// Cookie PHP dibagi antar tab. Hentikan sesi lama bila tab lain keluar atau berganti akun.
const AUTH_KEY = 'fokusbareng:php:account'

function setUser(user, broadcast = true) {
  if (currentUser?.uid !== user?.uid) {
    heartbeats.forEach((timer) => clearInterval(timer))
    heartbeats.clear()
    if (broadcast) {
      try {
        localStorage.setItem(AUTH_KEY, user?.uid ?? '')
      } catch {
        // Jika storage diblokir, status sesi tetap diperiksa server pada setiap aksi.
      }
    }
  }
  currentUser = user ?? null
  authListeners.forEach((listener) => listener(currentUser))
  return currentUser
}

export async function signUp({ name, email, password }) {
  return setUser(await rpc('daftar', { name, email, password }))
}

export async function signIn({ email, password }) {
  return setUser(await rpc('masuk', { email, password }))
}

// credential = ID token dari tombol Google; server memeriksa tanda tangannya
export async function signInWithGoogle({ credential }) {
  return setUser(await rpc('masuk_google', { credential }))
}

export async function signOut() {
  await rpc('keluar')
  setUser(null)
}

const AUTH_RETRY_MS = 3000

// Callback pertama datang setelah status login dibaca dari server. Selama server atau database
// tidak bisa dihubungi, status login belum diketahui: coba lagi, jangan dianggap keluar.
export function onAuthChange(callback) {
  authListeners.add(callback)
  const onStorage = (event) => {
    if (event.key === AUTH_KEY && currentUser && event.newValue !== currentUser.uid) setUser(null, false)
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  const read = () =>
    rpc('sesi')
      .then((user) => {
        currentUser = user ?? null
        reportConnection(true)
        if (authListeners.has(callback)) callback(currentUser)
      })
      .catch((error) => {
        if (!authListeners.has(callback)) return
        if (error.code !== 'unavailable') return callback(currentUser)
        reportConnection(false)
        setTimeout(read, AUTH_RETRY_MS)
      })
  read()
  return () => {
    authListeners.delete(callback)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

// Profil

export async function getProfile(uid) {
  const name = await rpc('nama_pengguna', { p_uid: uid })
  // Riwayat hanya bisa dibaca pemiliknya; untuk lawan cukup nama
  const isSelf = uid === currentUser?.uid
  const [history, solo] = isSelf ? await Promise.all([rpc('riwayat_saya'), rpc('daftar_sesi_mandiri')]) : [{}, {}]
  return { name, ...summarizeHistory(history, solo) }
}

// Room

export async function createRoom({ durationMin, mode } = {}) {
  return rpc('buat_room', { p_durasi: durationMin ?? null, p_mode: mode === 'demo' ? 'demo' : 'normal' })
}

export const openRoom = (roomId, signal) => rpc('buka_room', { p_id: roomId }, signal)
export const readRoom = (roomId, signal) => rpc('ambil_room', { p_id: roomId }, signal)
export const setDuration = (roomId, durationMin) => rpc('atur_durasi', { p_id: roomId, p_durasi: durationMin })
export const setNotes = (roomId, text) => rpc('simpan_notes', { p_id: roomId, p_isi: text })
export const requestStart = (roomId) => rpc('minta_mulai', { p_id: roomId })
export const cancelStart = (roomId) => rpc('batal_mulai', { p_id: roomId })
export const confirmReady = (roomId) => rpc('konfirmasi_siap', { p_id: roomId })
export const startBattle = (roomId) => rpc('mulai_battle', { p_id: roomId })
export const answerCheckIn = (roomId, index) => rpc('jawab_check_in', { p_id: roomId, p_indeks: index })
export const forfeit = (roomId) => rpc('keluar_battle', { p_id: roomId })
// Server menilai sendiri; isi klaim dari klien tidak dipakai
export const claimResult = (roomId) => rpc('klaim_hasil', { p_id: roomId })
export const applyPoints = (roomId) => rpc('poin_room', { p_id: roomId })

// Kehadiran: detak berkala selama halaman terlihat

const heartbeats = new Map()
const connectionListeners = new Set()
let connected = typeof navigator === 'undefined' ? true : navigator.onLine

function reportConnection(online) {
  if (connected === online) return
  connected = online
  connectionListeners.forEach((listener) => listener(online))
}

async function beat(roomId, online) {
  try {
    await rpc('detak_kehadiran', { p_id: roomId, p_online: online })
  } catch (error) {
    if (error.code === 'unavailable') reportConnection(false)
    throw error
  }
  reportConnection(true)
}

export async function setPresence(roomId, online) {
  clearInterval(heartbeats.get(roomId))
  heartbeats.delete(roomId)
  if (!currentUser) return
  if (online) {
    heartbeats.set(roomId, setInterval(() => beat(roomId, true).catch(() => {}), heartbeatMs))
  }
  await beat(roomId, online)
}

export function onConnectionChange(callback) {
  if (typeof window === 'undefined') {
    callback(true)
    return () => {}
  }
  const onOnline = () => reportConnection(true)
  const onOffline = () => reportConnection(false)
  connectionListeners.add(callback)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  callback(connected)
  return () => {
    connectionListeners.delete(callback)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}

// Belajar Mandiri

export const startSoloSession = ({ technique, checkIn }) =>
  rpc('mulai_sesi_mandiri', { p_teknik: technique, p_check_in: checkIn })

export async function saveSoloSession(entry) {
  return rpc('simpan_sesi_mandiri', {
    p_id: entry.id,
    p_menit: entry.focusMin,
    p_selesai: entry.endedAt,
    p_penuh: entry.completed,
    p_alasan: END_REASON_SQL[entry.endReason],
  })
}

export const listSoloSessions = () => rpc('daftar_sesi_mandiri')

// Room dibaca ulang setiap POLL_MS. Presence dihitung ulang tiap detik karena detak yang berhenti
// tidak mengubah apa pun di server.
export function listenRoom(roomId, callback) {
  let active = true
  const controller = new AbortController()
  let latest
  let lastKey = ''
  let fetching = false

  const emit = () => {
    if (!active || latest === undefined) return
    const room = withEffectivePresence(latest, serverNow(), staleMs)
    lastKey = presenceKey(room)
    callback(room)
  }

  async function refresh() {
    if (fetching) return
    fetching = true
    try {
      latest = await readRoom(roomId, controller.signal)
      emit()
    } catch (error) {
      // Koneksi gagal: pertahankan data dan tunggu polling berikutnya.
      if (active && ['not-found', 'permission-denied'].includes(error.code)) callback(null)
    } finally {
      fetching = false
    }
  }

  const poll = setInterval(refresh, POLL_MS)
  const tick = setInterval(() => {
    if (latest && presenceKey(withEffectivePresence(latest, serverNow(), staleMs)) !== lastKey) emit()
  }, 1000)
  refresh()

  return () => {
    active = false
    controller.abort()
    clearInterval(poll)
    clearInterval(tick)
  }
}

// Selisih jam perangkat dan server, dihitung dari waktu pulang-pergi satu panggilan
export async function getServerOffset() {
  const sentAt = Date.now()
  const server = Number(await rpc('waktu_server'))
  const receivedAt = Date.now()
  offsetMs = server - Math.round((sentAt + receivedAt) / 2)
  return offsetMs
}
