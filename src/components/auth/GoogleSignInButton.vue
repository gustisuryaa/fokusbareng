<script setup>
// Tombol "Masuk dengan Google" dengan pemisah "atau". Hilang seluruhnya bila Client ID kosong, sumber data
// bukan PHP. Jika skrip gagal, pengguna bisa mencoba lagi.
// [USULAN] Belum ada frame Figma. Isi tombol dibuat Google; yang bisa diatur hanya tema, bentuk, lebar, teks, dan bahasa.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { setupGoogleIdentity } from '@/lib/googleIdentity'
import { DATA_SOURCE } from '@/services'

const props = defineProps({
  // signin_with di halaman Masuk, signup_with di halaman Daftar
  text: { type: String, default: 'signin_with' },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['credential'])

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
// Lebar terbesar yang diterima Google
const MAX_WIDTH = 400

const buttonHost = ref(null)
const enabled = CLIENT_ID && DATA_SOURCE === 'php'
const state = ref('loading')
let gsi = null
let observer
const width = ref(0)

watch([width, () => props.text], () => {
  if (!width.value || !buttonHost.value) return
  buttonHost.value.replaceChildren()
  gsi.renderButton(buttonHost.value, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    shape: 'pill',
    text: props.text,
    // hl=id di URL skrip saja belum cukup di peramban berbahasa Inggris
    locale: 'id',
    width: String(width.value),
  })
})

async function load() {
  state.value = 'loading'
  gsi = await setupGoogleIdentity(CLIENT_ID, (credential) => emit('credential', credential))
  state.value = gsi ? 'ready' : 'failed'
  if (!gsi) return
  await nextTick()
  if (!buttonHost.value) return
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.min(MAX_WIDTH, Math.floor(entry.contentRect.width))
  })
  observer.observe(buttonHost.value)
}

onMounted(() => {
  if (enabled) load()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div v-if="enabled" class="google" :inert="busy" :class="{ 'google--busy': busy }">
    <p v-if="state === 'loading'" role="status" class="google__note caption-13-regular">Memuat tombol Google…</p>
    <div v-else-if="state === 'failed'" role="status" class="google__note body-14-regular">
      Google belum bisa dimuat. Periksa koneksi internetmu.
      <button type="button" class="body-14-semibold" @click="load">Coba lagi</button>
    </div>
    <div v-else ref="buttonHost" class="google__button" />
    <!-- [USULAN] Teks belum ada di Figma -->
    <p v-if="state === 'ready' && text === 'signup_with'" class="google__note caption-13-regular">
      Kami menyimpan nama, email, dan ID Google. Sandi Google tetap pribadi.
    </p>
    <p class="google__divider caption-13-regular">atau</p>
  </div>
</template>

<style scoped>
.google {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.google button {
  color: var(--accent-amber);
  min-height: var(--tap-min);
  text-decoration: underline;
}

/* Sama seperti tombol Masuk saat memuat */
.google--busy {
  opacity: 0.6;
  pointer-events: none;
}

.google__divider {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  margin: 0;
  color: var(--text-secondary);
}

.google__divider::before,
.google__divider::after {
  content: '';
  flex: 1;
  border-top: var(--line-width) solid var(--line-input);
}

.google__note {
  margin: 0;
  color: var(--text-secondary);
}

/* Tinggi tombol dibuat Google. color-scheme light (diwarisi iframe-nya) mencegah kotak putih di tema gelap. */
.google__button {
  contain: inline-size;
  display: flex;
  justify-content: center;
  min-height: var(--tap-min);
  color-scheme: light;
}
</style>
