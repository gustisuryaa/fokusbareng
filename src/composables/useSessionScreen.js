import { onBeforeUnmount, onMounted, unref } from 'vue'
import { unlockSound } from './useCheckInSound'

// Kunci layar dan izin suara hanya berlaku selama sesi ini.
export function useSessionScreen({ soundOn, onHide, onReturn, onUnsupported }) {
  let lock
  let requesting = false
  let stopped = false

  async function keepAwake() {
    if (requesting || stopped || lock?.released === false || !navigator.wakeLock) return
    requesting = true
    try {
      const next = await navigator.wakeLock.request('screen')
      if (stopped) await next.release()
      else lock = next
    } catch {
      // Mode hemat daya dapat menolak permintaan. Sesi tetap berjalan.
    } finally {
      requesting = false
    }
  }

  function visibility() {
    if (document.visibilityState === 'hidden') return onHide?.()
    onReturn?.()
    keepAwake()
  }

  onMounted(() => {
    if (!navigator.wakeLock) onUnsupported?.()
    keepAwake()
    if (unref(soundOn)) document.addEventListener('pointerdown', unlockSound, { once: true })
    document.addEventListener('visibilitychange', visibility)
  })
  onBeforeUnmount(() => {
    stopped = true
    document.removeEventListener('visibilitychange', visibility)
    document.removeEventListener('pointerdown', unlockSound)
    lock?.release().catch(() => {})
  })
}
