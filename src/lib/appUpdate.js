// Hanya halaman tanpa permainan, formulir akun, atau penyimpanan hasil.
const safePages = new Set(['landing', 'dashboard', 'solo', 'solo-technique'])

function version(doc) {
  const script = doc.querySelector('script[type="module"][src]')?.getAttribute('src')
  const style = doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')
  if (script?.startsWith('/assets/') && style?.startsWith('/assets/')) return script + style
}

export function watchAppUpdate(router) {
  const current = version(document)
  if (!current) return
  const key = 'fokusbareng:reload-target'
  let checking = false

  function safe() {
    return safePages.has(router.currentRoute.value.name) && !document.hidden && navigator.onLine &&
      !document.querySelector('[aria-modal="true"], [aria-expanded="true"], [aria-busy="true"], [data-defer-update]')
  }

  async function check() {
    if (checking || !safe()) return
    checking = true
    try {
      const response = await fetch('/index.html', { cache: 'no-store', signal: AbortSignal.timeout?.(8000) })
      if (!response.ok) return
      const latest = version(new DOMParser().parseFromString(await response.text(), 'text/html'))
      if (!latest) return
      if (latest === current) {
        sessionStorage.removeItem(key)
        return
      }
      // Pengguna bisa sudah masuk Arena saat respons tiba. Hindari loop bila HTML lama masih tersaji.
      if (!safe() || sessionStorage.getItem(key) === latest) return
      sessionStorage.setItem(key, latest)
      window.location.reload()
    } catch {
      // Koneksi atau penyimpanan tidak tersedia. Biarkan halaman tetap berjalan.
    } finally {
      checking = false
    }
  }

  window.setInterval(check, 60000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  router.afterEach((to, from, failure) => {
    if (!failure && from.name && !safePages.has(from.name) && safePages.has(to.name)) {
      window.setTimeout(check, 1000)
    }
  })
}
