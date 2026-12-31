<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import TextField from '@/components/ui/TextField.vue'
import SoundSettings from '@/components/ui/SoundSettings.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import CheckInDialog from '@/components/arena/CheckInDialog.vue'
import TimerRing from '@/components/arena/TimerRing.vue'
import { expo } from '../../backend/aturan.json'
import { demoAction } from '@/services'
import { authStore } from '@/stores/authStore'
import { sound, unlockSound, playCheckInChime, playFinishChime } from '@/composables/useCheckInSound'
import { useSessionScreen } from '@/composables/useSessionScreen'
import { showToast } from '@/composables/useToast'

const route = useRoute()
const router = useRouter()
const home = computed(() => authStore.user ? '/dasbor' : '/')
const storageKey = 'fokusbareng:demo'
const code = ref(typeof route.query.room === 'string' ? route.query.room.toUpperCase() : '')
const mode = ref(code.value ? 'join' : 'create')
const modes = { create: 'Buat room', join: 'Gabung', solo: 'Mandiri' }
const minutes = ref(1)
const name = ref('')
const note = ref('')
const room = ref(null)
const busy = ref(false)
const error = ref('')
const exitOpen = ref(false)
const heading = ref(null)
const now = ref(0)
const restoring = ref(true)
const stage = computed(() => restoring.value ? 'loading' : !room.value ? 'form' : room.value.result ? 'result' : room.value.end ? 'arena' : 'lobby')
const active = computed(() => room.value?.active)
const titles = { form: 'Coba FokusBareng', lobby: 'Room demo', loading: 'Membuka demo…' }
const resultText = computed(() => {
  const r = room.value
  if (r.result === 'loss') return r.solo ? 'Sesi terhenti' : 'Kamu kalah'
  if (r.result === 'draw') return 'Duel seri'
  return r.solo ? 'Sesi selesai' : 'Kamu menang!'
})
const reasons = { leave: 'Salah satu pemain keluar.', disconnect: 'Koneksi terputus terlalu lama.', missed_checkin: 'Ada Check-In yang terlewat.', timeup: 'Waktu fokus selesai.' }
let token, poll, clock, controller, offset = 0
let pendingAnswer = null

function remember(value) {
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value))
    else sessionStorage.removeItem(storageKey)
  } catch { /* Browser privat tetap bisa bermain selama halaman terbuka. */ }
}

function reset() {
  controller?.abort()
  clearTimeout(poll)
  remember(null)
  token = null
  pendingAnswer = null
  room.value = null
  busy.value = restoring.value = exitOpen.value = false
  code.value = note.value = error.value = ''
  mode.value = 'create'
  if (route.query.room) router.replace('/demo')
}

async function send(action) {
  if (busy.value) return
  clearTimeout(poll)
  controller?.abort()
  const request = new AbortController()
  controller = request
  busy.value = action !== 'read'
  if (action !== 'read' && sound.value) unlockSound()
  if (action === 'answer') pendingAnswer = active.value.index
  if (!token) token = Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2, '0')).join('')
  try {
    const params = { action, token, code: code.value }
    if (['create','solo','join'].includes(action)) {
      Object.assign(params, { minutes: minutes.value, name: name.value.trim(), note: action === 'solo' ? '' : note.value.trim() })
    }
    if (action === 'answer') params.index = pendingAnswer
    const data = await demoAction(params, request.signal)
    if (request.signal.aborted) return
    if (data.left) return reset()
    if (action === 'answer') pendingAnswer = null
    error.value = ''
    offset = data.serverNow - performance.now()
    now.value = data.serverNow
    if (data.active && data.active.index !== active.value?.index) {
      exitOpen.value = false
      playCheckInChime()
    }
    if (data.result && !restoring.value) playFinishChime()
    if (!room.value || room.value.expires !== data.expires) {
      remember({ code: data.code, token, until: Date.now() + data.expires - data.serverNow })
    }
    if (!room.value && route.query.room) router.replace('/demo')
    code.value = data.code
    room.value = data
    restoring.value = false
    if (data.result) {
      exitOpen.value = false
      remember(null)
    }
  } catch (e) {
    if (request.signal.aborted) return
    if (['demo-missing','demo-denied'].includes(e.code) && (room.value || restoring.value)) reset()
    error.value = e.message || 'Koneksi terganggu. Coba lagi.'
  } finally {
    if (!request.signal.aborted) {
      busy.value = false
      if (restoring.value || (room.value && !room.value.result)) {
        poll = setTimeout(() => send(pendingAnswer === null ? 'read' : 'answer'), error.value ? 1500 : 900)
      }
    }
  }
}

async function copyInvite() {
  try {
    await navigator.clipboard.writeText(location.origin + '/demo?room=' + code.value)
    showToast('Tautan demo disalin.')
  } catch { showToast('Bagikan kode room yang tampil di layar.') }
}

watch(stage, async () => {
  await nextTick()
  heading.value?.focus()
})
onMounted(() => {
  clock = setInterval(() => {
    now.value = performance.now() + offset
    if (room.value && now.value >= room.value.expires) {
      reset()
      name.value = ''
      error.value = 'Demo kedaluwarsa. Silakan mulai lagi.'
    }
  }, 200)
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(storageKey)) } catch { /* Tidak ada sesi tersimpan. */ }
  if (saved?.until > Date.now() && (!code.value || saved.code === code.value)) {
    token = saved.token
    code.value = saved.code
    send('read')
  } else {
    restoring.value = false
    remember(null)
  }
})
onBeforeUnmount(() => {
  controller?.abort()
  clearTimeout(poll)
  clearInterval(clock)
})
useSessionScreen({ soundOn: sound, onReturn: () => {
  if (room.value && !room.value.result && pendingAnswer === null) send('read')
} })
function finish() {
  reset()
  router.push(home.value)
}
</script>

<template>
  <main class="demo">
    <header>
      <BrandLogo class="title-20" />
      <span class="body-14-semibold accent">Demo Expo</span>
    </header>
    <section :class="{ centered: stage !== 'form' }">
      <h1 ref="heading" tabindex="-1" class="heading-28">
        {{ stage === 'arena' ? (room.solo ? 'Belajar mandiri' : room.name + ' vs ' + room.opponent) : stage === 'result' ? resultText : titles[stage] }}
      </h1>
      <p v-if="error" role="alert">{{ error }}</p>
      <AppButton v-if="restoring && error" @click="reset">Mulai ulang</AppButton>
      <template v-if="stage === 'form'">
        <p>Tanpa akun, poin, atau riwayat. Nama dan Notes akan terhapus otomatis.</p>
        <form @submit.prevent="send(mode)">
          <fieldset :disabled="busy">
            <legend class="visually-hidden">Cara bermain</legend>
            <div class="choices">
              <label v-for="(label, key) in modes" :key="key">
                <input v-model="mode" class="visually-hidden" type="radio" name="mode" :value="key" />{{ label }}
              </label>
            </div>
            <TextField v-model="name" label="Nama panggilan" required maxlength="24" autocomplete="off" placeholder="Nama kamu" />
            <TextField v-if="mode === 'join'" v-model="code" label="Kode room demo" required pattern="[a-fA-F0-9]{8}" maxlength="8" autocomplete="off" placeholder="8 karakter dari teman" />
            <fieldset v-else>
              <legend class="body-14-semibold">Durasi fokus</legend>
              <div class="choices">
                <label v-for="n in Object.keys(expo).map(Number)" :key="n">
                  <input v-model="minutes" class="visually-hidden" type="radio" name="minutes" :value="n" />{{ n }} menit
                </label>
              </div>
              <p class="caption-13-regular">{{ expo[minutes].offsets.length }} Check-In · Jawab dalam {{ expo[minutes].seconds }} detik</p>
            </fieldset>
            <TextField v-if="mode !== 'solo'" v-model="note" label="Notes untuk lawan (opsional)" maxlength="200" autocomplete="off" placeholder="Contoh, ceritakan satu hal baru" hint="Hanya terlihat oleh lawan jika kamu menang." />
            <AppButton type="submit" block :aria-busy="busy" :disabled="busy || !demoAction">
              {{ busy ? 'Menyiapkan…' : mode === 'solo' ? 'Mulai mandiri' : mode === 'join' ? 'Gabung room demo' : 'Buat room demo' }}
            </AppButton>
            <p v-if="!demoAction">Mode tamu tersedia pada server PHP.</p>
          </fieldset>
        </form>
        <div class="row">
          <RouterLink :to="home">{{ authStore.user ? 'Kembali ke Dasbor' : 'Beranda' }}</RouterLink>
          <RouterLink v-if="!authStore.user" to="/masuk">Masuk akun pribadi</RouterLink>
        </div>
      </template>
      <template v-if="stage === 'lobby'">
        <p>{{ room.minutes }} menit · Jawab Check-In dalam {{ room.window }} detik</p>
        <div v-if="room.host" class="invite">
          <p>Bagikan kode atau tautan ke satu teman</p>
          <strong class="heading-40 accent">{{ room.code }}</strong>
          <button class="link" @click="copyInvite">Salin tautan</button>
        </div>
        <p role="status">{{ room.opponent ? room.name + ' vs ' + room.opponent : 'Menunggu teman bergabung…' }}</p>
        <AppButton v-if="room.host" :disabled="!room.opponent || busy" @click="send('start')">Mulai duel</AppButton>
        <p v-else>Menunggu host memulai duel.</p>
        <p class="caption-13-regular">Lobi berlaku 10 menit sejak dibuat.</p>
        <button class="link" :disabled="busy" @click="send('leave')">Keluar dari lobi</button>
      </template>
      <template v-if="stage === 'arena'">
        <TimerRing :remaining-ms="Math.max(0, room.end - now)" :total-ms="room.minutes * 60000">{{ room.answered }} dari {{ room.total }} Check-In</TimerRing>
        <p>Jangan pindah tab. Jawab dalam {{ room.window }} detik saat Check-In muncul.</p>
        <button class="link" @click="exitOpen = true">Akhiri sesi</button>
      </template>
      <template v-if="stage === 'result'">
        <p>{{ room.answered }} dari {{ room.total }} Check-In dijawab. {{ room.solo && room.reason === 'leave' ? 'Kamu mengakhiri sesi.' : reasons[room.reason] }}</p>
        <div v-if="room.note" class="invite"><strong>Notes dari {{ room.opponent }}</strong><p>{{ room.note }}</p></div>
        <p>Demo tidak menambah poin atau riwayat.</p>
        <AppButton v-if="!authStore.user" to="/daftar">Buat akun</AppButton>
        <AppButton :variant="authStore.user ? 'primary' : 'secondary'" @click="reset">Main lagi</AppButton>
        <button class="link" @click="finish">Selesai</button>
      </template>
      <SoundSettings v-if="!active && ['form','arena','lobby'].includes(stage)" :session="stage === 'arena'" />
    </section>
    <CheckInDialog v-if="active" :number="active.index + 1" :seconds-left="Math.max(0, Math.ceil((active.deadline-now)/1000))" :busy="busy" :status="error" @answer="send('answer')" />
    <SheetDialog v-if="!active" :open="exitOpen" labelledby="leave-demo" @close="exitOpen = false">
      <div class="leave">
        <h2 id="leave-demo" class="heading-24">Akhiri sesi demo?</h2>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="!room?.solo">Keluar sekarang berarti kalah.</p>
        <AppButton @click="exitOpen = false">Tetap fokus</AppButton>
        <AppButton variant="secondary" :disabled="busy" @click="send('leave')">Keluar sekarang</AppButton>
      </div>
    </SheetDialog>
  </main>
</template>

<style scoped>
.demo { width: min(100% - 40px, 480px); margin: auto; padding: 24px 0 max(32px, env(safe-area-inset-bottom)); overflow-wrap: anywhere }
header, .row { display: flex; align-items: center; justify-content: space-between; gap: 12px }
section, fieldset, .leave, .invite { display: grid; gap: 16px; min-width: 0 }
section { margin-top: clamp(24px, 5vh, 64px); grid-template-columns: minmax(0, 1fr) }
section > :last-child { justify-self: center }
.centered { text-align: center }
.centered > .timer-ring { justify-self: center }
fieldset { padding: 0; margin: 0; border: 0 }
legend { margin-bottom: 8px }
h1:focus { outline: none }
p { color: var(--text-secondary); line-height: 1.55 }
.link { background: transparent; border: 0 }
.accent, .link, a { color: var(--accent-amber) }
.link, a, label { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600 }
.choices { display: grid; grid-template-columns: repeat(3,1fr); gap: 4px; background: var(--bg-surface); padding: 4px; border-radius: 16px }
label { position: relative; text-align: center; cursor: pointer; border-radius: 12px }
label:has(:checked) { background: var(--accent-amber); color: var(--text-on-accent) }
label:has(:focus-visible) { outline: 2px solid var(--text-primary); outline-offset: 2px }
.invite { padding: 20px; background: var(--bg-surface); border-radius: 20px; gap: 8px }
.invite strong { letter-spacing: .06em }
</style>
