<script setup>
import TurnstileField from '@/components/auth/TurnstileField.vue'
import { showToast } from '@/composables/useToast'
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: Masuk M05·D04 (state f, l, v, x, j), Daftar M06·D05 (state f, v), Daftar gagal M07,
// Masuk via undangan M08·D16. Satu view untuk Masuk dan Daftar, dipilih lewat prop mode.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue'
import InviteBanner from '@/components/auth/InviteBanner.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import PasswordField from '@/components/ui/PasswordField.vue'
import TextField from '@/components/ui/TextField.vue'
import { NORMAL_RULES } from '@/config/gameRules'
import { NAME_MAX_LENGTH, PASSWORD_MIN_LENGTH, isEmailValid, isNameValid, isPasswordValid } from '@/lib/validation'
import { safeRedirect } from '@/router'
import { DATA_SOURCE, ERROR_CODES, requiresActivation, signIn, signInWithGoogle, signUp } from '@/services'

const props = defineProps({
  mode: { type: String, required: true, validator: (value) => ['login', 'register'].includes(value) },
})

const turnstile = ref()
const challenge = ref(0)
const enabled = DATA_SOURCE === 'php' && Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY)
const route = useRoute()
const router = useRouter()

const isRegister = computed(() => props.mode === 'register')
const activation = ref(isRegister.value ? new URLSearchParams(route.hash.slice(1)).get('aktivasi') : null)
const requestLink = computed(() => isRegister.value && requiresActivation?.() && !activation.value)
const pending = ref(false)
const googleChoice = ref(null)
const prompt = ref(null)
watch([pending, googleChoice], () => nextTick(() => prompt.value?.focus()))
const inviteKey = 'fokusbareng:activation-destination'
// Simpan hanya tujuan belajar, tanpa fragmen dan parameter pribadi.
function activationPath(value) {
  const target = router.resolve(safeRedirect(value))
  if (!target.meta.requiresAuth) return '/dasbor'
  const query = {}
  if (target.query.mode === 'demo') query.mode = 'demo'
  if (target.name === 'dashboard' && target.query.buat === '1') query.buat = '1'
  return router.resolve({ path: target.path, query }).fullPath
}
if (activation.value) {
  let returnPath = route.query.redirect
  try {
    const saved = JSON.parse(localStorage.getItem(inviteKey))
    const now = Date.now()
    if (Number.isFinite(saved?.until) && saved.until > now && saved.until <= now + 900000) returnPath = saved.path
    localStorage.removeItem(inviteKey)
  } catch { /* Penyimpanan opsional. */ }
  router.replace({ name: 'register', query: { redirect: activationPath(returnPath) } })
}
const needsCheck = computed(() => enabled && (isRegister.value || challenge.value > 0))
const destination = computed(() => router.resolve(safeRedirect(route.query.redirect)))
const expired = computed(() => route.query.expired === '1')
const inviteRoomId = computed(() => !expired.value && destination.value.name === 'lobby' && destination.value.params.id)
const heading = computed(() => {
  if (pending.value) return ['Periksa emailmu', 'Buka tautan aktivasi untuk memilih nama dan kata sandi. Tautan berlaku 15 menit. Periksa folder spam atau minta lagi setelah 15 menit.']
  if (activation.value) return ['Selesaikan pendaftaran', 'Pilih nama tampilan dan kata sandi untuk mengaktifkan akunmu.']
  if (requestLink.value) return ['Buat akun', 'Daftar dengan email untuk menerima tautan aktivasi.']
  const { name, query } = destination.value
  if (expired.value && !isRegister.value) return ['Masuk kembali', 'Sesi masukmu telah berakhir. Masuk kembali untuk melanjutkan.']
  if (inviteRoomId.value) return [isRegister.value ? 'Buat akun' : 'Masuk untuk bergabung', '']
  if (name === 'dashboard' && query.buat === '1') return ['Siap memulai duel?', 'Setelah berhasil masuk atau mendaftar, room akan dibuat otomatis.']
  if (name === 'arena') return ['Kembali ke arena', 'Lanjutkan ke halaman duelmu.']
  if (name === 'result') return ['Hasil duel', 'Lihat hasil duelmu setelah masuk.']
  return [isRegister.value ? 'Buat akun' : 'Masuk ke akunmu', '']
})
const responseWindowSec = NORMAL_RULES.checkIn.responseWindowMs / 1000

const form = reactive({ name: '', email: '', password: '' })
const errors = reactive({ name: '', email: '', password: '' })
const formError = ref('')
const submitting = ref(false)

const nameField = ref(null)
const emailField = ref(null)
const passwordField = ref(null)

// Pindah tab Masuk/Daftar membawa query (tujuan undangan) dan membersihkan galat
const tabQuery = computed(() => ({ ...route.query }))
watch(
  () => props.mode,
  () => {
    challenge.value = 0
    activation.value = null
    pending.value = false
    googleChoice.value = null
    form.password = ''
    Object.assign(errors, { name: '', email: '', password: '' })
    formError.value = ''
  },
)

const MESSAGES = {
  nameRequired: 'Nama tampilan wajib diisi.',
  nameTooLong: `Nama tampilan maksimal ${NAME_MAX_LENGTH} karakter.`,
  email: 'Gunakan email yang valid, maksimal 100 karakter.',
  password: `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter dan maksimal 72 byte.`,
  wrongCredential: 'Email atau kata sandi salah. Coba lagi.',
  tooManyAttempts: 'Terlalu banyak percobaan masuk. Tunggu beberapa menit, lalu coba lagi.',
  emailTaken: 'Pendaftaran belum berhasil. Coba masuk atau pulihkan kata sandi.',
  network: 'Tidak bisa terhubung ke server. Cek koneksi internet, lalu coba lagi.',
  // [USULAN] Teks login Google, belum ada di Figma
  emailHasPassword: 'Gunakan cara masuk yang kamu pilih saat mendaftar.',
  useGoogle: 'Email ini terdaftar lewat Google. Gunakan tombol Google di atas. Jika belum muncul, coba muat lagi.',
  googleFailed: 'Masuk dengan Google belum berhasil. Coba lagi, atau pakai email dan kata sandi.',
  googleUnavailable: 'Masuk dengan Google sedang tidak bisa dipakai. Coba lagi nanti.',
}
const GOOGLE_ERRORS = {
  [ERROR_CODES.ACCOUNT_EXISTS_OTHER_CREDENTIAL]: MESSAGES.emailHasPassword,
  [ERROR_CODES.GOOGLE_UNAVAILABLE]: MESSAGES.googleUnavailable,
}

function validate() {
  errors.name = ''
  if (isRegister.value && !requestLink.value && !isNameValid(form.name)) {
    errors.name = form.name.trim().length === 0 ? MESSAGES.nameRequired : MESSAGES.nameTooLong
  }
  errors.email = activation.value || isEmailValid(form.email) ? '' : MESSAGES.email
  errors.password = requestLink.value || isPasswordValid(form.password, { login: !isRegister.value })
    ? '' : isRegister.value ? MESSAGES.password : 'Periksa kembali kata sandimu.'

  // Fokus ke field pertama yang salah supaya pengguna keyboard langsung tahu
  const firstInvalid = [
    [errors.name, nameField],
    [errors.email, emailField],
    [errors.password, passwordField],
  ].find(([message]) => message)
  if (firstInvalid) nextTick(() => firstInvalid[1].value?.focus())
  return !firstInvalid
}

async function submit() {
  formError.value = ''
  if (submitting.value || (needsCheck.value && !turnstile.value) || !validate()) return

  submitting.value = true
  try {
    if (isRegister.value) {
      const result = await signUp({ activation: activation.value, name: form.name.trim(), email: form.email, password: form.password, turnstile: turnstile.value })
      if (result?.pending) {
        pending.value = true
        challenge.value++
        try {
          localStorage.setItem(inviteKey, JSON.stringify({ path: activationPath(route.query.redirect), until: Date.now() + 900000 }))
        } catch { /* Undangan tetap bisa dibuka ulang. */ }
        return
      }
    } else {
      await signIn({ email: form.email, password: form.password, turnstile: turnstile.value })
      if (DATA_SOURCE === 'php' && !isPasswordValid(form.password)) showToast('Perbarui sandi lewat Lupa kata sandi agar akunmu lebih aman.')
    }
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    if (needsCheck.value || error.code === 'turnstile-required') challenge.value++
    if (['activation-invalid', 'email-unavailable'].includes(error.code)) {
      activation.value = null
      form.password = ''
      formError.value = error.message
    } else if (error.code === 'turnstile-required') {
      formError.value = 'Untuk keamanan, coba kirim ulang setelah tombol aktif.'
    } else if (error.code === ERROR_CODES.EMAIL_TAKEN) {
      errors.email = MESSAGES.emailTaken
      nextTick(() => emailField.value?.focus())
    } else if (error.code === ERROR_CODES.INVALID_EMAIL) {
      // Format lolos di klien, tetapi domainnya ditolak Supabase Auth
      errors.email = MESSAGES.email
      nextTick(() => emailField.value?.focus())
    } else if (error.code === ERROR_CODES.INVALID_ARGUMENT) {
      formError.value = error.message
    } else if (error.code === ERROR_CODES.INVALID_CREDENTIAL) {
      formError.value = MESSAGES.wrongCredential + (import.meta.env.VITE_GOOGLE_CLIENT_ID && DATA_SOURCE === 'php' ? ' Jika dulu memakai Google, pilih Masuk dengan Google.' : '')
    } else if (error.code === ERROR_CODES.TOO_MANY_ATTEMPTS) {
      formError.value = MESSAGES.tooManyAttempts
    } else if (error.code === ERROR_CODES.USE_GOOGLE) {
      formError.value = import.meta.env.VITE_GOOGLE_CLIENT_ID && DATA_SOURCE === 'php' ? MESSAGES.useGoogle : MESSAGES.googleUnavailable
    } else {
      formError.value = ['unavailable', ERROR_CODES.RATE_LIMITED].includes(error.code) ? error.message : MESSAGES.network
    }
  } finally {
    submitting.value = false
  }
}

async function submitGoogle(credential, mode = props.mode) {
  googleChoice.value = null
  formError.value = ''
  if (submitting.value) return
  submitting.value = true
  try {
    await signInWithGoogle({ credential, mode })
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    if (['auth/google-new', 'auth/google-existing'].includes(error.code)) {
      googleChoice.value = { credential, mode: error.code === 'auth/google-new' ? 'register' : 'login' }
      return
    }
    formError.value = ['unavailable', ERROR_CODES.RATE_LIMITED].includes(error.code)
      ? error.message
      : GOOGLE_ERRORS[error.code] ?? MESSAGES.googleFailed
  } finally {
    submitting.value = false
  }
}

const submitLabel = computed(() => {
  if (submitting.value) return isRegister.value ? 'Sedang mendaftar' : 'Sedang masuk'
  if (needsCheck.value && !turnstile.value) return 'Menyiapkan…'
  if (requestLink.value) return 'Kirim tautan aktivasi'
  if (activation.value) return 'Aktifkan akun'
  return isRegister.value ? 'Daftar' : 'Masuk'
})
</script>

<template>
  <div class="auth">
    <!-- Panel identitas, hanya desktop (D04 · D05 · D16) -->
    <aside class="auth__identity only-desktop">
      <RouterLink :to="{ name: 'landing' }" class="auth__brand" aria-label="Kembali ke beranda FokusBareng">
        <BrandLogo class="heading-24" />
      </RouterLink>
      <div class="auth__identity-hero" aria-hidden="true">
        <div class="versus versus--large">
          <span class="versus__self avatar-m">A</span>
          <span class="heading-24 versus__vs">VS</span>
          <span class="versus__other"><AppIcon name="user" :size="37" /></span>
        </div>
        <p class="display-56">Fokus sendiri<br />atau bersama.</p>
      </div>
      <ol class="auth__steps">
        <li><span class="caption-13-semibold">01</span><span class="body-16-regular">Pilih teknik belajar untuk fokus mandiri.</span></li>
        <li>
          <span class="caption-13-semibold">02</span>
          <span class="body-16-regular">Untuk duel, buat room dan undang teman.</span>
        </li>
        <li>
          <span class="caption-13-semibold">03</span>
          <span class="body-16-regular">Saat duel, jawab Check-In dalam {{ responseWindowSec }} detik.</span>
        </li>
      </ol>
    </aside>

    <main class="auth__main">
      <form class="auth__form" novalidate @submit.prevent="!pending && !googleChoice && submit()">
        <RouterLink :to="{ name: 'landing' }" class="auth__brand only-mobile" aria-label="Kembali ke beranda FokusBareng">
          <BrandLogo class="title-20" />
        </RouterLink>

        <InviteBanner v-if="inviteRoomId" :room-id="inviteRoomId" class="auth__banner" />
        <div class="auth__heading">
          <h1 class="heading-28">{{ heading[0] }}</h1>
          <p v-if="heading[1]" class="body-16-regular auth__muted" role="status">{{ heading[1] }}</p>
        </div>

        <div v-if="pending" class="auth__fields">
          <p ref="prompt" tabindex="-1" role="status">Tujuan pengiriman {{ form.email }}.</p>
          <AppButton type="button" @click="pending = false">Kembali ke pendaftaran</AppButton>
          <RouterLink :to="{ name: 'login', query: tabQuery }">Masuk</RouterLink>
        </div>
        <div v-else-if="googleChoice" class="auth__fields">
          <p ref="prompt" tabindex="-1" role="status">{{ googleChoice.mode === 'register' ? 'Kamu belum memiliki akun FokusBareng. Lanjut daftar dengan akun Google ini?' : 'Akun Google ini sudah terdaftar. Lanjut masuk?' }}</p>
          <a v-if="googleChoice.mode === 'register'" class="auth__data-link" href="/#data" target="_blank" rel="noopener">Kebijakan privasi (tab baru)</a>
          <AppButton type="button" @click="submitGoogle(googleChoice.credential, googleChoice.mode)">{{ googleChoice.mode === 'register' ? 'Lanjut daftar' : 'Lanjut masuk' }}</AppButton>
          <AppButton variant="secondary" @click="googleChoice = null">Batal</AppButton>
        </div>
        <template v-else>
        <div class="auth__fields">
          <nav :inert="submitting" class="auth__tabs" aria-label="Masuk atau Daftar">
            <RouterLink
              :to="{ name: 'login', query: tabQuery }"
              class="auth__tab"
              :class="isRegister ? 'body-16-semibold' : 'body-16-bold'"
              :aria-current="isRegister ? undefined : 'page'"
            >
              Masuk
            </RouterLink>
            <RouterLink
              :to="{ name: 'register', query: tabQuery }"
              class="auth__tab"
              :class="isRegister ? 'body-16-bold' : 'body-16-semibold'"
              :aria-current="isRegister ? 'page' : undefined"
            >
              Daftar
            </RouterLink>
          </nav>
          <GoogleSignInButton v-if="!activation" :text="isRegister ? 'signup_with' : 'signin_with'" :busy="submitting" @credential="submitGoogle" />

          <TextField
            v-if="isRegister && !requestLink"
            ref="nameField"
            v-model="form.name"
            label="Nama tampilan"
            placeholder="Nama tampilan kamu"
            hint="Terlihat oleh lawan di room."
            autocomplete="nickname"
            :error="errors.name"
            :disabled="submitting"
          />
          <TextField
            v-if="!activation"
            ref="emailField"
            v-model="form.email"
            @input="errors.email = ''"
            label="Email"
            type="email"
            placeholder="nama@email.com"
            autocomplete="email"
            inputmode="email"
            :error="errors.email"
            :disabled="submitting"
          />
          <RouterLink
            v-if="errors.email === MESSAGES.emailTaken"
            :to="{ name: 'login', query: tabQuery }"
            class="auth__data-link body-14-semibold"
          >Masuk dengan email ini →</RouterLink>
          <PasswordField v-if="!requestLink"
            :key="mode"
            ref="passwordField"
            v-model="form.password"
            label="Kata sandi"
            placeholder="Kata sandi"
            :hint="isRegister ? `Minimal ${PASSWORD_MIN_LENGTH} karakter.` : ''"
            :autocomplete="isRegister ? 'new-password' : 'current-password'"
            :error="errors.password"
            :disabled="submitting"
          />

          <RouterLink
            v-if="!isRegister && DATA_SOURCE === 'php'"
            :to="{ name: 'forgot', query: tabQuery }"
            class="auth__data-link auth__forgot body-14-semibold"
          >Lupa kata sandi?</RouterLink>
          <TurnstileField v-if="needsCheck" :key="mode + challenge" v-model="turnstile" :action="isRegister ? 'daftar' : 'masuk'" />
          <p v-if="formError" class="auth__alert caption-13-regular" role="alert">
            <AppIcon name="alert" />
            <span>{{ formError }}</span>
          </p>
          <RouterLink v-if="!isRegister && formError.startsWith(MESSAGES.wrongCredential)" :to="{ name: 'register', query: tabQuery }" class="auth__data-link">Belum punya akun? Daftar</RouterLink>
          <RouterLink
            v-if="isRegister && formError === MESSAGES.emailHasPassword"
            :to="{ name: 'login', query: tabQuery }"
            class="auth__data-link body-14-semibold"
          >Masuk dengan kata sandi →</RouterLink>
        </div>

        <div class="auth__spacer" />

        <AppButton type="submit" :disabled="needsCheck && !turnstile" block class="auth__submit" :class="{ 'auth__submit--busy': submitting }" :aria-busy="submitting">
          {{ submitLabel }}
        </AppButton>
        <p v-if="isRegister || needsCheck" class="auth__data caption-13-regular">
          <RouterLink :to="{ name: 'landing', hash: '#data' }" class="auth__data-link caption-13-semibold">Kebijakan privasi</RouterLink>
        </p>
        </template>
      </form>
    </main>
  </div>
</template>

<style scoped>
/* Ponsel dan tablet: satu kolom, tombol di bawah */
.auth {
  min-height: 100dvh;
}

.auth__main {
  display: flex;
  justify-content: center;
  min-height: 100dvh;
}

.auth__brand {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: var(--tap-min);
  border-radius: var(--radius-12);
  text-decoration: none;
}

.auth__form {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  padding: var(--page-padding-mobile);
}

.auth__banner { margin-top: var(--space-16); }

.versus {
  margin-top: var(--space-32);
}

.auth__heading {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
  margin-top: var(--space-20);
}

.auth__muted {
  color: var(--text-secondary);
}

.auth__fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-16);
  margin-top: var(--space-16);
}

.auth__spacer {
  min-height: var(--space-16);
}

/* Motif versus: kamu (A) melawan lawan yang belum ada */
.versus {
  display: flex;
  align-items: center;
  gap: var(--space-12);
}

.versus__self,
.versus__other {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--space-48);
  height: var(--space-48);
  border-radius: var(--radius-pill);
}

.versus__self {
  background-color: var(--bg-elevated);
  border: var(--focus-ring-width) solid var(--accent-amber);
  color: var(--text-primary);
}

.versus__other {
  border: var(--line-width-strong) dashed var(--line-input);
  color: var(--text-secondary);
}

.versus__vs {
  color: var(--text-secondary);
}

/* Tab Masuk/Daftar: tautan antarhalaman berbentuk segmented pil */
.auth__tabs {
  display: flex;
  gap: var(--space-4);
  padding: var(--space-8);
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
}

.auth__tab {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-min);
  border: var(--line-width) solid transparent;
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  text-decoration: none;
  transition: background-color var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
}

.auth__tab[aria-current='page'] {
  background-color: var(--bg-elevated);
  border-color: var(--line-input);
  color: var(--text-primary);
}

@media (hover: hover) {
  .auth__tab:not([aria-current='page']):hover {
    color: var(--text-primary);
  }
}

.auth__alert {
  display: flex;
  align-items: flex-start;
  gap: var(--space-4);
  color: var(--status-danger);
}

/* Memuat: tombol meredup (Figma M05l, opacity 60%) */
.auth__data {
  text-align: center;
  margin: var(--space-4) 0 0;
  color: var(--text-secondary);
}

.auth__data-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  color: var(--accent-amber);
  text-decoration: underline;
  text-underline-offset: var(--space-4);
}

.auth__forgot {
  align-self: flex-end;
  margin-block: calc(-1 * var(--space-8));
}

.auth__submit--busy {
  opacity: 0.6;
  pointer-events: none;
}

@media (min-width: 640px) {
  .auth__fields { margin-top: var(--space-20); }
  .auth__banner { margin-top: var(--space-32); }
}

/* Sisakan ruang form Daftar agar tab tetap sejajar saat berganti halaman di tablet. */
@media (min-width: 640px) and (max-width: 1023px) {
  .auth__main {
    min-height: min(100dvh, 800px);
  }

  .auth__form {
    max-width: 440px;
  }
}

@media (min-width: 1024px) {
  .auth {
    display: grid;
    grid-template-columns: minmax(0, var(--side-panel-width)) minmax(var(--form-width), 1fr);
    gap: var(--space-24);
    min-height: 100dvh;
    padding: var(--space-24);
  }

  .auth__identity {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: var(--space-32);
    padding: clamp(32px, 4vw, 56px);
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
    color: var(--text-primary);
  }

  .auth__identity-hero {
    display: flex;
    flex-direction: column;
    gap: var(--space-32);
  }

  .auth__identity-hero p {
    font-size: clamp(40px, 3.8vw, 56px);
  }

  .versus--large .versus__self,
  .versus--large .versus__other {
    width: var(--avatar-hero);
    height: var(--avatar-hero);
  }

  .auth__steps {
    display: flex;
    flex-direction: column;
    padding: 0;
    list-style: none;
  }

  .auth__steps li {
    display: flex;
    align-items: center;
    gap: var(--space-20);
    padding-block: var(--space-16);
  }

  .auth__steps li + li {
    border-top: var(--line-width) solid var(--bg-pressed);
  }

  .auth__steps .caption-13-semibold {
    color: var(--accent-amber);
  }

  .auth__main {
    align-items: flex-start;
    min-height: 0;
  }

  .auth__form {
    max-width: 400px;
    padding: max(0px, (100dvh - 720px) / 2) 0 0;
  }

  .auth__banner {
    margin-top: 0;
    margin-bottom: var(--space-12);
  }

  .auth__heading h1 {
    font-size: var(--font-size-32);
    line-height: 1.2;
  }

  .auth__heading {
    margin-top: 0;
  }

}
</style>
