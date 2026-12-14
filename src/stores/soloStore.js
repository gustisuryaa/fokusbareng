import { reactive } from 'vue'

// Kunci lama tanpa UID tidak dibaca karena pemiliknya tidak dapat dipastikan.
export const soloStore = reactive({ owner: null, session: null, result: null })

// Sesi dijalankan oleh tab yang terakhir membukanya.
export const TAB_ID = Math.random().toString(36).slice(2, 10)

function key(field) {
  return `fokusbareng:solo-${field}:${soloStore.owner}`
}

function read(field) {
  if (!soloStore.owner) return null
  try {
    return JSON.parse(localStorage.getItem(key(field)))
  } catch {
    return null
  }
}

export function selectSoloOwner(source, uid) {
  const owner = uid ? `${source}:${uid}` : null
  if (owner === soloStore.owner) return
  soloStore.owner = owner
  soloStore.session = read('session')
  soloStore.result = read('result')
}

function write(field, value, owner) {
  if (!owner || owner !== soloStore.owner) return
  soloStore[field] = value
  try {
    if (value) localStorage.setItem(key(field), JSON.stringify(value))
    else localStorage.removeItem(key(field))
  } catch {
    // Penyimpanan peramban diblokir atau penuh. Sesi tetap ada di tab ini.
  }
}

export function setSoloSession(session, owner) {
  write('session', session, owner)
}

export function setSoloResult(result, owner) {
  write('result', result, owner)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!soloStore.owner) return
    for (const field of ['session', 'result']) {
      if (event.key === null || event.key === key(field)) soloStore[field] = read(field)
    }
  })
}
