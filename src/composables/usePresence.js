import { onBeforeUnmount } from 'vue'
import { onConnectionChange, setPresence } from '@/services'

// Online saat tab terlihat, offline saat tab disembunyikan, ditutup, atau komponen dilepas.
// Ditulis ulang setiap tersambung lagi, karena onDisconnect habis terpakai saat sambungan putus.
export function usePresence() {
  let roomId = null
  let stopConnection = null

  const write = (online) => {
    if (roomId) setPresence(roomId, online).catch(() => {})
  }
  const onVisibility = () => write(document.visibilityState === 'visible')
  const onPageHide = () => write(false)

  function start(id) {
    if (roomId === id) return
    stop()
    roomId = id
    write(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    // Status awal sudah dikirim. Tulis ulang hanya setelah tersambung kembali.
    let wasOffline = false
    stopConnection = onConnectionChange((online) => {
      if (online && wasOffline) write(document.visibilityState === 'visible')
      wasOffline = !online
    })
  }

  function stop() {
    if (!roomId) return
    write(false)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onPageHide)
    stopConnection?.()
    stopConnection = null
    roomId = null
  }

  onBeforeUnmount(stop)
  return { start, stop }
}
