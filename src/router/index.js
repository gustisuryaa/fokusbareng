import { watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { authStore, isSignedIn, waitForAuth } from '@/stores/authStore'

const routes = [
  {
    path: '/demo',
    name: 'demo',
    component: () => import('@/views/DemoView.vue'),
  },
  {
    // Halaman pertama untuk tamu (Figma: Landing page v2, L01/L02). Pemain yang sudah masuk diarahkan ke Dasbor.
    path: '/',
    name: 'landing',
    component: () => import('@/views/LandingView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/masuk',
    name: 'login',
    component: () => import('@/views/AuthView.vue'),
    props: { mode: 'login' },
    meta: { guestOnly: true },
  },
  {
    path: '/daftar',
    name: 'register',
    component: () => import('@/views/AuthView.vue'),
    props: { mode: 'register' },
    meta: { guestOnly: true },
  },
  {
    path: '/lupa-sandi',
    name: 'forgot',
    component: () => import('@/views/RecoveryView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/atur-sandi',
    name: 'reset',
    component: () => import('@/views/RecoveryView.vue'),
    meta: { recovery: true },
  },
  {
    path: '/dasbor',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/mandiri',
    name: 'solo',
    component: () => import('@/views/SoloView.vue'),
    props: { step: 'overview' },
    meta: { requiresAuth: true },
  },
  {
    // Ponsel: M11 terpisah dari M10. Desktop: keduanya satu layar (D07).
    path: '/mandiri/teknik',
    name: 'solo-technique',
    component: () => import('@/views/SoloView.vue'),
    props: { step: 'technique' },
    meta: { requiresAuth: true },
  },
  {
    path: '/mandiri/sesi',
    name: 'solo-session',
    component: () => import('@/views/SoloSessionView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/mandiri/rangkuman',
    name: 'solo-summary',
    component: () => import('@/views/SoloSummaryView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/room/:id',
    name: 'lobby',
    component: () => import('@/views/LobbyView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
  {
    path: '/room/:id/arena',
    name: 'arena',
    component: () => import('@/views/ArenaView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
  {
    path: '/room/:id/hasil',
    name: 'result',
    component: () => import('@/views/ResultView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
]

// Halaman pajangan token dan komponen, hanya ada saat `npm run dev`
if (import.meta.env.DEV) {
  routes.push({
    path: '/dev/gaya',
    name: 'dev-style',
    component: () => import('@/views/dev/StyleGuideView.vue'),
  })
  routes.push({
    path: '/dev/komponen',
    name: 'dev-components',
    component: () => import('@/views/dev/ComponentsView.vue'),
  })
}

if ((import.meta.env.VITE_DATA_SOURCE || 'php') === 'php') {
  routes.push({
    path: '/peringkat',
    name: 'leaderboard',
    component: () => import('@/views/LeaderboardView.vue'),
    meta: { requiresAuth: true },
  })
}

routes.push({ path: '/:pathMatch(.*)*', redirect: '/' })

// Dari halaman lain (misalnya Daftar ke /#data) halaman tujuan baru terpasang setelah transisi, jadi anchor ditunggu dulu
function waitForElement(hash, triesLeft = 20) {
  return new Promise((resolve) => {
    const check = (left) => {
      if (document.getElementById(hash.slice(1)) || left === 0) return resolve()
      window.setTimeout(() => check(left - 1), 50)
    }
    check(triesLeft)
  })
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // Tautan #cara-main dan sejenisnya di landing. Pindah halaman mulai dari atas, Back kembali ke posisi lama.
  scrollBehavior(to, from, savedPosition) {
    if (to.name === 'reset' || to.name === 'register') return { top: 0 }
    if (to.hash) {
      return waitForElement(to.hash).then(() => ({
        el: to.hash,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      }))
    }
    if (savedPosition) return savedPosition
    if (to.path !== from.path) return { top: 0 }
    return undefined
  },
})

// Hanya terima tujuan internal supaya ?redirect tidak bisa dipakai ke situs lain
export function safeRedirect(value) {
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !/[\\\x00-\x1f]/.test(value)) {
    return value
  }
  return '/dasbor'
}

router.beforeEach(async (to) => {
  await waitForAuth()
  const signedIn = isSignedIn()

  if (to.meta.requiresAuth && !signedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.meta.guestOnly && signedIn) {
    return safeRedirect(to.query.redirect)
  }

  return true
})

// Sesi login habis saat halaman terbuka: kembali ke Masuk, lalu ke halaman ini lagi setelah login.
// flush sync supaya keluar lewat tombol (yang lalu pindah ke Masuk sendiri) tetap menang.
watch(
  () => authStore.user,
  (user) => {
    const route = router.currentRoute.value
    if (!user && route.meta.requiresAuth) router.replace({ name: 'login', query: { redirect: route.fullPath, expired: '1' } })
  },
  { flush: 'sync' },
)

// Judul tab per halaman supaya riwayat peramban dan pembaca layar bisa membedakan halaman
const TITLES = {
  demo: 'Demo Expo',
  login: 'Masuk',
  forgot: 'Lupa kata sandi',
  reset: 'Atur kata sandi',
  register: 'Daftar',
  dashboard: 'Dasbor',
  leaderboard: 'Peringkat',
  solo: 'Belajar Mandiri',
  'solo-technique': 'Pilih Teknik Belajar',
  'solo-session': 'Sesi Belajar Mandiri',
  'solo-summary': 'Rangkuman Sesi',
  lobby: 'Lobi Room',
  arena: 'Arena',
  result: 'Hasil Battle',
}

router.afterEach((to) => {
  const page = TITLES[to.name]
  document.title = page ? `${page} · FokusBareng` : 'FokusBareng'
})

export default router
