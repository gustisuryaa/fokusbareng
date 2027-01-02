// Implementasi services untuk back-end PHP + MySQL (backend/api/index.php).
// Kontraknya sama dengan versi Supabase: nama aksi dan parameter p_* sama dengan fungsi SQL-nya,
// dan bentuk room yang dikirim ke layar sama dengan mock. Login memakai session PHP (cookie).

import { NORMAL_RULES } from '../../config/gameRules.js'
import { completeProfile } from '../../domain/profile.js'
import { ERROR_CODES, ServiceError } from '../errors.js'
import { END_REASON_SQL, presenceKey, withEffectivePresence } from '../supabase/mapping.js'

const API_URL = import.meta.env.VITE_API_URL || '/api/index.php'
const { heartbeatMs, staleMs } = NORMAL_RULES.presence
// Tanpa Realtime, room dibaca ulang berkala
const POLL_MS = 1000
const EMPTY_LOBBY_POLL_MS = 2500
// Panggilan yang tidak dijawab dalam batas ini dianggap gagal (unavailable). Tanpa batas, satu poll yang
// menggantung menahan poll berikutnya dan Check-In tidak muncul di layar.
const RPC_TIMEOUT_MS = 5000

let offsetMs = 0
const serverNow = () => Date.now() + offsetMs

const OFFLINE = () => new ServiceError('unavailable', 'Koneksi bermasalah. Coba lagi.')

let verifyEmail = false
export const requiresActivation = () => verifyEmail

async function rpc(aksi, params = {}, signal, retryCookie = true) {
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
      mode: 'same-origin',
      redirect: 'error',
      referrerPolicy: 'strict-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(userAtStart && aksi !== 'demo' ? { 'X-FokusBareng-Uid': userAtStart.uid } : {}),
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    })
    if (response.status === 429) {
      const payload = await response.json().catch(() => null)
      if (payload?.error?.code === ERROR_CODES.TOO_MANY_ATTEMPTS) {
        throw new ServiceError(ERROR_CODES.TOO_MANY_ATTEMPTS, payload.error.message)
      }
      const wait = Number(response.headers?.get('Retry-After'))
      const error = new ServiceError(ERROR_CODES.RATE_LIMITED, wait > 0
        ? `Terlalu banyak permintaan. Coba lagi dalam ${wait} detik.`
        : 'Terlalu banyak permintaan. Tunggu sebentar sebelum mencoba lagi.')
      error.retryMs = wait > 0 ? wait * 1000 : 10000
      throw error
    }
    if (response.status >= 500) {
      const details = await response.json().catch(() => null)
      const message = details?.error?.code === 'database-unavailable'
        ? 'Database belum siap. Coba lagi sebentar.'
        : 'Server belum bisa melayani permintaan. Coba lagi sebentar.'
      throw new ServiceError('unavailable', message)
    }
    if (aksi === 'sesi') verifyEmail = response.headers?.get('X-Verify-Email') === '1'
    body = await response.json()
    if (!body || (!body.error && !Object.hasOwn(body, 'data'))) throw OFFLINE()
  } catch (error) {
    if (error instanceof ServiceError) throw error
    throw OFFLINE()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
  if (signal?.aborted || !body) throw OFFLINE()
  if (aksi !== 'demo' && currentUser !== userAtStart) {
    throw new ServiceError(ERROR_CODES.NOT_SIGNED_IN, 'Akun berubah. Muat ulang halaman.')
  }
  if (body.error) {
    // Server memperbarui cookie kedaluwarsa sebelum menjalankan aksi.
    if (retryCookie && body.error.code === 'cookie-required') return rpc(aksi, params, signal, false)
    // Sesi login habis di server (cookie kedaluwarsa): kosongkan pengguna, router mengembalikan ke Masuk
    if (body.error.code === ERROR_CODES.NOT_SIGNED_IN && currentUser) setUser(null, false)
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
    heartbeats.forEach((task) => task.stop())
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

export async function signUp({ name, email, password, turnstile, activation }) {
  const result = await rpc('daftar', { name, email, password, turnstile, activation })
  return result.pending ? result : setUser(result)
}

export async function signIn({ email, password, turnstile }) {
  return setUser(await rpc('masuk', { email, password, turnstile }))
}

// credential = ID token dari tombol Google; server memeriksa tanda tangannya
export async function signInWithGoogle({ credential, mode }) {
  return setUser(await rpc('masuk_google', { credential, mode }))
}

export const requestPasswordReset = (email, turnstile) => rpc('minta_reset', { email, turnstile })
export const resetPassword = (token, password) => rpc('reset_sandi', { token, password })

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
  let retryTimer
  const read = () =>
    rpc('sesi')
      .then((user) => {
        if (!authListeners.has(callback)) return
        currentUser = user ?? null
        reportConnection(true)
        if (authListeners.has(callback)) callback(currentUser)
      })
      .catch((error) => {
        if (!authListeners.has(callback)) return
        if (!['unavailable', ERROR_CODES.RATE_LIMITED].includes(error.code)) return callback(currentUser)
        reportConnection(false, error.message)
        retryTimer = setTimeout(read, error.retryMs ?? AUTH_RETRY_MS)
      })
  read()
  return () => {
    clearTimeout(retryTimer)
    authListeners.delete(callback)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

// Profil

export const getPlayerName = (uid) => rpc('nama_pengguna', { p_uid: uid })

export const getLeaderboard = (period, signal) => rpc('peringkat', { period }, signal)

export async function getProfile(uid) {
  if (uid !== currentUser?.uid) return { name: await getPlayerName(uid) }
  return completeProfile(await rpc('profil_saya'))
}

// Room

export async function createRoom({ durationMin, mode } = {}) {
  return rpc('buat_room', { p_durasi: durationMin ?? null, p_mode: mode === 'demo' ? 'demo' : 'normal' })
}

export const openRoom = (roomId, signal, pin) => rpc('buka_room', { p_id: roomId, p_pin: pin }, signal)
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

function reportConnection(online, message = '') {
  if (connected === online && !message) return
  connected = online
  connectionListeners.forEach((listener) => listener(online, message))
}

export async function setPresence(roomId, online) {
  heartbeats.get(roomId)?.stop()
  heartbeats.delete(roomId)
  if (!currentUser) return
  const controller = new AbortController()
  let timer
  let sending = false
  let retryAt = 0
  const task = {
    stop() {
      clearInterval(timer)
      controller.abort()
    },
  }
  heartbeats.set(roomId, task)

  async function beat() {
    if (sending || controller.signal.aborted || Date.now() < retryAt) return
    sending = true
    try {
      await rpc('detak_kehadiran', { p_id: roomId, p_online: online }, controller.signal)
      if (online && !controller.signal.aborted) reportConnection(true)
    } catch (error) {
      if (error.retryMs) retryAt = Date.now() + error.retryMs
      if (online && !controller.signal.aborted && error.code === 'unavailable') reportConnection(false, error.message)
      throw error
    } finally {
      sending = false
      if (!online && heartbeats.get(roomId) === task) heartbeats.delete(roomId)
    }
  }

  if (online) timer = setInterval(() => beat().catch(() => {}), heartbeatMs)
  await beat()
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

export const startSoloSession = ({ technique, checkIn, blockMin, replace, resume }) =>
  rpc('mulai_sesi_mandiri', { p_teknik: technique, p_check_in: checkIn, p_blok: blockMin, p_ganti: replace, p_lanjut: resume })

export const updateSoloSession = (id, action, key) =>
  rpc('update_mandiri', { p_id: id, p_aksi: action, p_key: key })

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
export function listenRoom(roomId, callback, onRead) {
  let active = true
  const controller = new AbortController()
  let latest
  let readStarted
  let lastKey = ''
  let poll

  const emit = () => {
    if (!active || latest === undefined) return
    const room = withEffectivePresence(latest, serverNow(), staleMs)
    lastKey = presenceKey(room)
    if (room) callback(room, readStarted)
    else callback(room)
  }

  async function refresh() {
    const started = performance.now()
    let delay = POLL_MS
    try {
      latest = await readRoom(roomId, controller.signal)
      readStarted = started
    } catch (error) {
      if (!active) return
      if (['not-found', 'permission-denied'].includes(error.code)) return callback(null)
      if (error.code === ERROR_CODES.NOT_SIGNED_IN) return
      onRead?.(error)
      if (active) poll = setTimeout(refresh, error.retryMs ?? POLL_MS)
      return
    }
    if (!active) return
    if (latest?.meta?.expiresAt && !latest.guestUid && !latest.battle) delay = EMPTY_LOBBY_POLL_MS
    emit()
    if (!active) return
    onRead?.(null)
    if (!latest || latest.result) return
    poll = setTimeout(refresh, Math.max(100, delay - (performance.now() - started)))
  }

  const tick = setInterval(() => {
    if (latest && !latest.result && presenceKey(withEffectivePresence(latest, serverNow(), staleMs)) !== lastKey) emit()
  }, 1000)
  refresh()

  return () => {
    active = false
    controller.abort()
    clearTimeout(poll)
    clearInterval(tick)
  }
}

// Selisih jam perangkat dan server, dihitung dari waktu pulang-pergi satu panggilan
export async function getServerOffset(soloId) {
  const sentAt = Date.now()
  const server = Number(soloId ? await updateSoloSession(soloId, 'waktu') : await rpc('waktu_server'))
  const receivedAt = Date.now()
  offsetMs = server - Math.round((sentAt + receivedAt) / 2)
  return offsetMs
}

export const demoAction = (params, signal) => rpc('demo', params, signal)
