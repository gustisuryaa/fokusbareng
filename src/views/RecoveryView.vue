<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import PasswordField from '@/components/ui/PasswordField.vue'
import TextField from '@/components/ui/TextField.vue'
import { isEmailValid, isPasswordValid, PASSWORD_MIN_LENGTH } from '@/lib/validation'
import { requestPasswordReset, resetPassword } from '@/services'

const route = useRoute()
const router = useRouter()
const reset = route.name === 'reset'
const token = new URLSearchParams(route.hash.slice(1)).get('token') || ''
const invalid = ref(reset && !/^[0-9a-f]{64}$/.test(token))
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const done = ref(false)
const error = ref('')

onMounted(() => {
  if (reset && route.hash) router.replace({ name: 'reset' })
})

async function submit() {
  if (busy.value || done.value || invalid.value) return
  if (!reset && !isEmailValid(email.value)) return error.value = 'Masukkan alamat email yang valid.'
  if (reset && !isPasswordValid(password.value)) return error.value = `Gunakan minimal ${PASSWORD_MIN_LENGTH} karakter.`
  if (reset && password.value !== confirm.value) return error.value = 'Kedua kata sandi belum sama.'
  busy.value = true
  error.value = ''
  try {
    if (reset) await resetPassword(token, password.value)
    else await requestPasswordReset(email.value.trim())
    password.value = confirm.value = ''
    done.value = true
  } catch (e) {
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
      <BrandLogo class="title-20" />
      <template v-if="invalid">
        <h1 class="heading-28">Tautan tidak berlaku</h1>
        <p role="alert">Tautan sudah dipakai, kedaluwarsa, atau tidak lengkap.</p>
        <AppButton to="/lupa-sandi">Minta tautan baru</AppButton>
      </template>
      <template v-else-if="done">
        <h1 class="heading-28" role="status">{{ reset ? 'Kata sandi diperbarui' : 'Periksa emailmu' }}</h1>
        <p v-if="reset">Semua sesi sebelumnya telah berakhir. Masuk lagi dengan kata sandi baru.</p>
        <p v-else>Jika email ini terdaftar dengan kata sandi, kamu akan menerima tautan yang berlaku 15 menit. Periksa juga folder spam. Jika belum masuk, coba lagi setelah 15 menit.</p>
      </template>
      <template v-else>
        <h1 class="heading-28">{{ reset ? 'Buat kata sandi baru' : 'Lupa kata sandi?' }}</h1>
        <template v-if="reset">
          <PasswordField v-model="password" label="Kata sandi baru" autocomplete="new-password"
            :hint="`Minimal ${PASSWORD_MIN_LENGTH} karakter.`" :disabled="busy" />
          <PasswordField v-model="confirm" label="Ulangi kata sandi baru" autocomplete="new-password" :disabled="busy" />
        </template>
        <template v-else>
          <p>Masukkan email akunmu untuk menerima tautan pemulihan. Jika mendaftar lewat Google, gunakan tombol Google di halaman Masuk.</p>
          <TextField v-model="email" label="Email" type="email" placeholder="nama@email.com" autocomplete="email" :disabled="busy" />
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
        <AppButton type="submit" :disabled="busy">{{ busy ? 'Memproses…' : reset ? 'Simpan kata sandi' : 'Kirim tautan reset' }}</AppButton>
      </template>
      <a v-if="reset && done" href="/masuk" class="body-14-semibold">Masuk dengan kata sandi baru</a>
      <RouterLink v-else :to="{ name: 'login', query: route.query }" class="body-14-semibold">Kembali ke Masuk</RouterLink>
    </form>
  </main>
</template>

<style scoped>
.recovery {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: var(--space-20);
}
.recovery__form {
  display: flex;
  flex-direction: column;
  width: min(100%, 400px);
  gap: var(--space-20);
}
.recovery p { color: var(--text-secondary); line-height: 1.5; }
.recovery [role="alert"] { color: var(--status-danger); }
.recovery a.body-14-semibold {
  display: grid;
  place-items: center;
  min-height: var(--tap-min);
  color: var(--accent-amber);
}
</style>
