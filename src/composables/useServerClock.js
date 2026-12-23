import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getServerOffset } from '@/services'

// Waktu server (ms) yang diperbarui berkala. Semua logika waktu memakai ini, bukan Date.now() mentah.
const TICK_MS = 250
// Selisih jam awal bisa 0 sebelum koneksi siap, jadi dibaca ulang berkala
const OFFSET_REFRESH_MS = 10_000

// Acuan sesi baru hanya berlaku di halaman yang menerima respons mulai.
let seed
export function seedSoloClock(id, startedAt) {
  seed = { id, origin: startedAt - performance.now() }
}

export function useServerClock(session = null, onSessionEnd) {
  const solo = Boolean(session)
  let origin = solo && seed && seed.id === session.id ? seed.origin : null
  if (solo) seed = null
  const ready = ref(!solo || origin !== null)
  const failed = ref(false)
  const read = () => origin === null ? (session?.startedAt ?? Date.now()) : Math.round(origin + performance.now())
  const now = ref(read())
  let timer = null
  let offsetTimer = null
  let unmounted = false
  let syncing = false

  async function refreshOffset() {
    if (syncing) return
    syncing = true
    try {
      const next = await getServerOffset(session?.verified ? session.id : undefined)
      if (!unmounted && Number.isFinite(next)) {
        origin = Date.now() + next - performance.now()
        ready.value = true
        failed.value = false
        now.value = read()
      }
    } catch (error) {
      if (unmounted) return
      if (error?.code === 'solo-ended') return onSessionEnd?.()
      failed.value = true
    } finally {
      syncing = false
    }
  }

  onMounted(() => {
    // Timer tetap berjalan selama sinkronisasi pertama.
    refreshOffset()
    now.value = read()
    timer = setInterval(() => (now.value = read()), TICK_MS)
    offsetTimer = setInterval(refreshOffset, OFFSET_REFRESH_MS)
  })
  onBeforeUnmount(() => {
    unmounted = true
    clearInterval(timer)
    clearInterval(offsetTimer)
  })

  return { now, read, ready, failed, refreshOffset }
}
