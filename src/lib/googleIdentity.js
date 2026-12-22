// Memuat skrip Google Identity Services (tombol "Masuk dengan Google") dan menyiapkannya sekali per halaman.
// Hasilnya null bila skrip gagal dimuat (diblokir, offline) atau tidak selesai dalam batas waktu:
// tombol Google bisa dimuat ulang dan form email dan kata sandi tetap jalan.
const SCRIPT_URL = 'https://accounts.google.com/gsi/client?hl=id'
const LOAD_TIMEOUT_MS = 8000

let loading = null
let initialized = false
let handleCredential = () => {}

export function loadGoogleIdentity(doc = document, win = window) {
  // Skrip yang terlambat selesai setelah batas waktu ikut terpakai saat dicoba lagi
  if (win.google?.accounts?.id) return Promise.resolve(win.google.accounts.id)
  loading ??= new Promise((resolve) => {
    const script = doc.createElement('script')
    const finish = (value) => {
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), LOAD_TIMEOUT_MS)
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => finish(win.google?.accounts?.id ?? null)
    script.onerror = () => finish(null)
    doc.head.append(script)
  }).then((gsi) => {
    // Gagal: izinkan percobaan ulang saat tombol dipasang lagi
    if (!gsi) loading = null
    return gsi
  })
  return loading
}

// Google hanya memakai konfigurasi initialize() terakhir dan meminta dipanggil sekali,
// jadi dipanggil sekali; komponen yang sedang aktif mengganti penerima token lewat onCredential.
export async function setupGoogleIdentity(clientId, onCredential, doc, win) {
  const gsi = await loadGoogleIdentity(doc, win)
  if (!gsi) return null
  handleCredential = onCredential
  if (!initialized) {
    gsi.initialize({ client_id: clientId, callback: (response) => handleCredential(response.credential) })
    initialized = true
  }
  return gsi
}
