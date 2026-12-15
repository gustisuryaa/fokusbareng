import { reactive } from 'vue'
import { getPlayerName } from '@/services'

export function usePlayerNames() {
  // Cache hanya selama layar ini aktif, agar tidak diwariskan ke pengunjung berikutnya.
  const names = reactive({})
  const pending = new Set()

  async function load(uid) {
    if (!uid || names[uid] || pending.has(uid)) return
    pending.add(uid)
    try {
      names[uid] = await getPlayerName(uid)
    } catch {
      names[uid] = ''
    } finally {
      pending.delete(uid)
    }
  }
  return { names, load }
}
