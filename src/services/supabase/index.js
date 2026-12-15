// Implementasi Supabase dari kontrak services (docs/backend-supabase.md).
// Semua penulisan memanggil fungsi SQL di supabase/migrations; server yang memeriksa aturan dan
// menulis hasil battle. Bentuk room yang dikirim ke layar sama dengan mock.

import { NORMAL_RULES } from '../../config/gameRules.js'
import { summarizeHistory } from '../../domain/profile.js'
import { ERROR_CODES, ServiceError } from '../errors.js'
import { supabase } from './client.js'
import { END_REASON_SQL, isNetworkError, presenceKey, toServiceError, withEffectivePresence } from './mapping.js'

const { heartbeatMs, staleMs } = NORMAL_RULES.presence
// Cadangan bila Realtime terlewat satu perubahan (misalnya sinyal sempat hilang)
const POLL_MS = 5000

let offsetMs = 0
const serverNow = () => Date.now() + offsetMs

async function rpc(name, params, signal) {
  const request = supabase().rpc(name, params)
  if (signal) request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw toServiceError(error)
  return data
}

async function currentUid() {
  const { data } = await supabase().auth.getSession()
  return data.session?.user.id ?? null
}

// Auth

function toUser(user) {
  if (!user) return null
  return { uid: user.id, name: user.user_metadata?.name ?? '', email: user.email ?? '' }
}

export async function signUp({ name, email, password }) {
  const cleanName = String(name ?? '').trim()
  if (cleanName.length < 1 || cleanName.length > 60) {
    throw new ServiceError(ERROR_CODES.INVALID_ARGUMENT, 'Nama harus 1 sampai 60 karakter.')
  }
  const { data, error } = await supabase().auth.signUp({
    email: String(email ?? '').trim(),
    password: String(password ?? ''),
    options: { data: { name: cleanName } },
  })
  if (error) throw toServiceError(error)
  // Konfirmasi email aktif di project: belum ada sesi
  if (!data.session) throw new ServiceError('auth/confirm-email', 'Cek email untuk konfirmasi akun, lalu masuk.')
  return toUser(data.user)
}

export async function signIn({ email, password }) {
  const { data, error } = await supabase().auth.signInWithPassword({
    email: String(email ?? '').trim(),
    password: String(password ?? ''),
  })
  if (error) throw toServiceError(error)
  return toUser(data.user)
}

export async function signOut() {
  const { error } = await supabase().auth.signOut()
  if (error) throw toServiceError(error)
}

// Callback pertama (INITIAL_SESSION) datang setelah sesi tersimpan selesai dimuat
export function onAuthChange(callback) {
  const { data } = supabase().auth.onAuthStateChange((_event, session) => callback(toUser(session?.user)))
  return () => data.subscription.unsubscribe()
}

// Profil

export const getPlayerName = (uid) => rpc('nama_pengguna', { p_uid: uid })

export async function getProfile(uid) {
  const name = await rpc('nama_pengguna', { p_uid: uid })
  // Riwayat hanya bisa dibaca pemiliknya; untuk lawan cukup nama
  const isSelf = uid === (await currentUid())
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
  const { error } = await supabase().rpc('detak_kehadiran', { p_id: roomId, p_online: online })
  if (error) {
    if (isNetworkError(error)) reportConnection(false)
    throw toServiceError(error)
  }
  reportConnection(true)
}

export async function setPresence(roomId, online) {
  clearInterval(heartbeats.get(roomId))
  heartbeats.delete(roomId)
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

// Room dikirim ulang setiap ada perubahan di tabel room (Realtime), ditambah polling cadangan.
// Presence dihitung ulang tiap detik karena detak yang berhenti tidak memicu perubahan apa pun.
export function listenRoom(roomId, callback, onRead) {
  let active = true
  let latest
  let lastKey = ''
  let fetching = false
  let again = false

  const emit = () => {
    if (!active || latest === undefined) return
    const room = withEffectivePresence(latest, serverNow(), staleMs)
    lastKey = presenceKey(room)
    callback(room)
  }

  async function refresh() {
    if (fetching) {
      again = true
      return
    }
    fetching = true
    try {
      latest = await rpc('ambil_room', { p_id: roomId })
      emit()
      if (active) onRead?.(null)
    } catch (error) {
      if (active) onRead?.(error)
      // Koneksi gagal: pertahankan data dan tunggu polling berikutnya.
      if (active && ['not-found', 'permission-denied'].includes(error.code)) callback(null)
    } finally {
      fetching = false
      if (again && active) {
        again = false
        refresh()
      }
    }
  }

  const channel = supabase()
    .channel(`room:${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room', filter: `id_room=eq.${roomId}` }, refresh)
    .subscribe()

  const poll = setInterval(refresh, POLL_MS)
  const tick = setInterval(() => {
    if (latest && presenceKey(withEffectivePresence(latest, serverNow(), staleMs)) !== lastKey) emit()
  }, 1000)
  refresh()

  return () => {
    active = false
    clearInterval(poll)
    clearInterval(tick)
    supabase().removeChannel(channel)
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
