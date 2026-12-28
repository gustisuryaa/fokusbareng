<script setup>
import TurnstileField from '@/components/auth/TurnstileField.vue'
import { nextTick, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import PasswordField from '@/components/ui/PasswordField.vue'
import TextField from '@/components/ui/TextField.vue'
import { isEmailValid, isPasswordValid, PASSWORD_MIN_LENGTH } from '@/lib/validation'
import { DATA_SOURCE, requestPasswordReset, resetPassword } from '@/services'

const turnstile = ref()
const challenge = ref(0)
const enabled = DATA_SOURCE === 'php' && Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY)
const route = useRoute()
const router = useRouter()
const reset = route.name === 'reset'
const needsCheck = enabled && !reset
const token = new URLSearchParams(route.hash.slice(1)).get('token') || ''
const invalid = ref(reset && !/^[0-9a-f]{64}$/.test(token))
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const done = ref(false)
const delayed = ref(false)
const error = ref('')
const field = ref('')
const emailInput = ref(null)
const passwordInput = ref(null)
const confirmInput = ref(null)
function warn(name, input, message) {
  field.value = name
  error.value = message
  nextTick(() => input.value?.focus())
}
const googleEnabled = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)
const loginUrl = ref('/masuk')
const inviteTtlMs = 15 * 60_000
const inviteKey = 'fokusbareng:reset-room'

// Hanya simpan tujuan room sebentar. Token dan email tidak disalin ke penyimpanan browser.
function rememberInvite(serverNow) {
  try {
    if (!reset && validInvite(route.query.redirect)) {
      localStorage.setItem(inviteKey, JSON.stringify({ path: route.query.redirect, until: serverNow + inviteTtlMs }))
      return
    }
    const saved = JSON.parse(localStorage.getItem(inviteKey))
    const valid = validInvite(saved?.path) && Number.isFinite(saved.until)
      && saved.until > serverNow && saved.until <= serverNow + inviteTtlMs
    if (!reset && route.query.retry === '1' && valid) return
    localStorage.removeItem(inviteKey)
    if (reset && valid) {
      loginUrl.value = router.resolve({ name: 'login', query: { redirect: saved.path } }).href
    }
  } catch {
    // Pengguna bisa membuka ulang undangan asli saat penyimpanan diblokir.
  }
}

function validInvite(path) {
  return typeof path === 'string' && /^\/room\/[a-zA-Z0-9_-]+(?:\?mode=demo)?$/.test(path)
}

onMounted(() => {
  if (reset && route.hash) router.replace({ name: 'reset' })
})

async function submit() {
  if ((needsCheck && !turnstile.value) || busy.value || done.value || invalid.value) return
  if (!reset && !isEmailValid(email.value)) return warn('email', emailInput, 'Masukkan email yang valid, maksimal 100 karakter.')
  if (reset && !isPasswordValid(password.value)) return warn('password', passwordInput, `Gunakan minimal ${PASSWORD_MIN_LENGTH} karakter dan maksimal 72 byte.`)
  if (reset && password.value !== confirm.value) return warn('confirm', confirmInput, 'Kedua kata sandi belum sama.')
  field.value = ''
  busy.value = true
  error.value = ''
  try {
    const result = reset ? await resetPassword(token, password.value) : await requestPasswordReset(email.value.trim(), turnstile.value)
    delayed.value = Boolean(result?.delayed)
    password.value = confirm.value = ''
    if (Number.isFinite(result?.serverNow)) rememberInvite(result.serverNow)
    done.value = true
  } catch (e) {
    if (needsCheck) challenge.value++
    if (e.code === 'reset-invalid') invalid.value = true
    else error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="recovery">
    <form class="recovery__form" novalidate @submit.prevent="submit">
      <RouterLink :to="{ name: 'landing' }" class="recovery__brand" aria-label="Kembali ke beranda FokusBareng">
        <BrandLogo class="title-20" />
      </RouterLink>
      <template v-if="invalid">
        <h1 class="heading-28">Tautan tidak berlaku</h1>
        <p role="alert">Tautan sudah dipakai, kedaluwarsa, atau tidak lengkap. Jika kamu memuat ulang halaman, buka kembali tautan dari email.</p>
        <AppButton :to="{ name: 'forgot', query: { retry: '1' } }">Minta tautan baru</AppButton>
      </template>
      <template v-else-if="done">
        <h1 class="heading-28" role="status">{{ reset ? 'Kata sandi diperbarui' : 'Periksa emailmu' }}</h1>
        <p v-if="reset">Semua sesi sebelumnya telah berakhir. Masuk lagi dengan kata sandi baru. Jika room belum terbuka, buka kembali undangan asli.</p>
        <p v-else-if="delayed" role="status">Pengiriman sedang terlambat. Periksa kotak masuk dan spam. Jika tautan belum tiba dalam 15 menit, minta lagi.</p>
        <p v-else>Jika akunmu menggunakan kata sandi, tautan pemulihan akan dikirim ke emailmu. Tautan berlaku 15 menit. Periksa folder spam atau coba lagi setelah 15 menit.</p>
      </template>
      <template v-else>
        <h1 class="heading-28">{{ reset ? 'Buat kata sandi baru' : 'Lupa kata sandi?' }}</h1>
        <template v-if="reset">
          <PasswordField ref="passwordInput" v-model="password" :error="field === 'password' ? error : ''" label="Kata sandi baru" autocomplete="new-password"
            :hint="`Minimal ${PASSWORD_MIN_LENGTH} karakter.`" :disabled="busy" />
          <PasswordField ref="confirmInput" v-model="confirm" :error="field === 'confirm' ? error : ''" label="Konfirmasi kata sandi baru" autocomplete="new-password" :disabled="busy" />
        </template>
        <template v-else>
          <p>Masukkan email akunmu untuk menerima tautan pemulihan. <span v-if="googleEnabled">Jika mendaftar lewat Google, gunakan tombol Google di halaman Masuk.</span><span v-else>Akun Google tidak memiliki kata sandi FokusBareng.</span></p>
          <TextField ref="emailInput" v-model="email" :error="field === 'email' ? error : ''" label="Email" type="email" placeholder="nama@email.com" autocomplete="email" :disabled="busy" />
        </template>
        <TurnstileField v-if="needsCheck" :key="challenge" v-model="turnstile" action="minta_reset" />
        <p v-if="error && !field" role="alert">{{ error }}</p>
        <AppButton type="submit" :disabled="busy || (needsCheck && !turnstile)">{{ busy ? 'Memproses…' : needsCheck && !turnstile ? 'Menyiapkan…' : reset ? 'Simpan kata sandi' : 'Kirim tautan pemulihan' }}</AppButton>
      </template>
      <a v-if="reset && done" :href="loginUrl" class="body-14-semibold">Masuk dengan kata sandi baru</a>
      <RouterLink v-else :to="{ name: 'login', query: route.query }" class="body-14-semibold">Kembali ke halaman masuk</RouterLink>
      <RouterLink v-if="needsCheck" :to="{ name: 'landing', hash: '#data' }" class="recovery__privacy caption-13-semibold">Kebijakan privasi</RouterLink>
    </form>
  </main>
</template>

<style scoped>
.recovery {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: var(--page-padding-mobile);
}
.recovery__form {
  display: flex;
  flex-direction: column;
  width: min(100%, 400px);
  gap: var(--space-16);
}
.recovery__brand {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  min-height: var(--tap-min);
  margin-bottom: var(--space-4);
  text-decoration: none;
}
.recovery h1 + p { margin-top: calc(-1 * var(--space-8)); }
@media (max-width: 639px) {
  .recovery { align-items: start; }
}
@media (min-width: 1024px) {
  .recovery h1 { font-size: var(--font-size-32); }
}
.recovery__privacy {
  margin-top: calc(-1 * var(--space-12));
}
.recovery p { color: var(--text-secondary); line-height: 1.5; text-wrap: pretty; }
.recovery [role="alert"] { color: var(--status-danger); }
.recovery a.body-14-semibold,
.recovery__privacy {
  display: grid;
  place-items: center;
  min-height: var(--tap-min);
  color: var(--accent-amber);
  text-underline-offset: var(--space-4);
}
</style>
