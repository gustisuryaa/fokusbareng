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
import { sound, volume, audioReady, unlockSound, playCheckInChime, playFinishChime } from '@/composables/useCheckInSound'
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
const needsAudio = computed(() => stage.value === 'arena' && sound.value && volume.value > 0 && !audioReady.value)
const titles = { form: 'Coba FokusBareng', lobby: 'Room demo', loading: 'Membuka demo…' }
const resultText = computed(() => {
  const r = room.value
  if (r.result === 'loss') return r.solo ? 'Sesi terhenti' : 'Kamu kalah'
  if (r.result === 'draw') return 'Duel seri'
  return r.solo ? 'Sesi selesai' : 'Kamu menang!'
})
const reasons = { leave: 'Salah satu pemain keluar.', disconnect: 'Koneksi terputus terlalu lama.', missed_checkin: 'Ada Check-In yang terlewat.', timeup: 'Waktu fokus selesai.' }
const resultReason = computed(() => {
  const { solo, reason, result, opponent } = room.value
  if (solo && reason === 'leave') return 'Kamu mengakhiri sesi.'
  if (result === 'win' && !solo && reason === 'missed_checkin') return opponent + ' melewatkan Check-In.'
  if (result === 'win' && !solo && reason === 'disconnect') return 'Koneksi lawan terputus terlalu lama.'
  return reasons[reason]
})
let token, poll, clock, controller, syncedAt = 0
let pendingAnswer = null

// Jam lokal hanya untuk tampilan. Hasil tetap menunggu keputusan server.
function tick() {
  if (!room.value) return
  now.value = room.value.serverNow + performance.now() - syncedAt
  if (now.value >= room.value.expires) {
    reset()
    name.value = ''
    error.value = 'Demo kedaluwarsa. Silakan mulai lagi.'
  }
}

function reconnect() {
  tick()
  if (!busy.value && (restoring.value || (room.value && !room.value.result))) {
    send(pendingAnswer === null ? 'read' : 'answer')
  }
}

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
    syncedAt = performance.now()
    now.value = data.serverNow
    if (restoring.value && data.end && !data.result && sound.value) unlockSound()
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
    tick()
    if (request.signal.aborted) return // tick dapat mengakhiri sesi yang kedaluwarsa
    if (['demo-missing','demo-denied'].includes(e.code) && (room.value || restoring.value)) reset()
    error.value = room.value && e.code === 'unavailable'
      ? (pendingAnswer === null ? 'Koneksi terganggu. Mencoba tersambung kembali…' : 'Jawaban belum terkirim. Mencoba lagi…')
      : e.message || 'Koneksi terganggu. Coba lagi.'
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
  clock = setInterval(tick, 200)
  window.addEventListener('online', reconnect)
  window.addEventListener('pageshow', tick)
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
  window.removeEventListener('online', reconnect)
  window.removeEventListener('pageshow', tick)
})
useSessionScreen({ soundOn: sound, onReturn: reconnect })
function finish() {
  reset()
  router.push(home.value)
}
</script>

<template>
  <main class="demo" :class="stage">
    <header>
      <BrandLogo class="title-20" />
      <SoundSettings v-if="!active && ['form','arena','lobby'].includes(stage)" />
      <span v-else-if="stage === 'result'" class="body-14-semibold accent">Demo Expo</span>
    </header>
    <section :class="{ centered: stage !== 'form' }">
      <div class="intro">
        <p v-if="stage !== 'result'" class="body-14-semibold accent">Demo Expo</p>
        <h1 ref="heading" tabindex="-1" class="heading-28">
          {{ stage === 'arena' ? (room.solo ? 'Belajar mandiri' : room.name + ' vs ' + room.opponent) : stage === 'result' ? resultText : titles[stage] }}
        </h1>
        <template v-if="stage === 'form'">
          <p>Undang teman untuk duel atau coba sendiri. Tanpa akun, poin, atau riwayat.</p>
          <p class="caption-13-regular">Nama dan Notes terhapus otomatis.</p>
        </template>
      </div>
      <p v-if="error && stage !== 'arena' && stage !== 'form'" role="alert">{{ error }}</p>
      <AppButton v-if="restoring && error" @click="reset">Mulai ulang</AppButton>
      <template v-if="stage === 'form'">
        <form @submit.prevent="send(mode)">
          <fieldset :disabled="busy">
            <legend class="visually-hidden">Cara bermain</legend>
            <div class="choices modes">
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
            <TextField v-if="mode !== 'solo'" v-model="note" label="Notes untuk lawan (opsional)" maxlength="200" autocomplete="off" placeholder="Ceritakan satu hal baru hari ini" hint="Hanya terlihat oleh lawan jika kamu menang." />
            <p v-if="error" role="alert" class="accent">{{ error }}</p>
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
        <TimerRing :label="error ? 'Perkiraan sisa waktu' : 'Sisa waktu'" :remaining-ms="Math.max(0, room.end - now)" :total-ms="room.minutes * 60000">{{ room.answered }} dari {{ room.total }} Check-In</TimerRing>
        <div class="guidance">
          <p v-if="error && !active && !exitOpen" role="alert" class="accent">{{ error }}</p>
          <p v-else-if="room.end <= now" role="status">Menunggu hasil dari server…</p>
          <p v-if="!error && room.end > now">Tetap di tab ini. Jawab Check-In dalam {{ room.window }} detik.</p>
          <button v-if="needsAudio && !active" type="button" class="link enable" @pointerdown.stop @click="unlockSound">Aktifkan suara Check-In</button>
        </div>
        <button class="link" @click="exitOpen = true">Akhiri sesi</button>
      </template>
      <template v-if="stage === 'result'">
        <p>{{ room.answered }} dari {{ room.total }} Check-In dijawab. {{ resultReason }}</p>
        <div v-if="room.note" class="invite"><strong>Notes dari {{ room.opponent }}</strong><p>{{ room.note }}</p></div>
        <p>Demo tidak menambah poin atau riwayat.</p>
        <AppButton v-if="!authStore.user" to="/daftar">Buat akun</AppButton>
        <AppButton :variant="authStore.user ? 'primary' : 'secondary'" @click="reset">Main lagi</AppButton>
        <button class="link" @click="finish">Selesai</button>
      </template>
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
header { min-height: 44px }
header, .row { display: flex; align-items: center; justify-content: space-between; gap: 12px }
section, fieldset, .leave, .invite { display: grid; gap: 16px; min-width: 0 }
section { margin-top: clamp(24px, 5vh, 64px); grid-template-columns: minmax(0, 1fr) }
section > .link { justify-self: center }
.intro { display: grid; gap: 8px; min-width: 0 }
.form .intro { margin-bottom: 8px }
.intro .accent { letter-spacing: .02em }
.modes { margin-bottom: 4px }
.choices:not(.modes) label:has(:checked) { background: var(--bg-pressed); color: var(--accent-amber); box-shadow: inset 0 0 0 1px currentColor }
.arena .link:not(.enable) { color: var(--text-secondary); text-decoration: underline; text-underline-offset: 4px }
fieldset fieldset { gap: 6px }
.row { flex-wrap: wrap; gap: 4px 12px }
.arena section { margin-top: clamp(12px, 3dvh, 36px); gap: 12px }
.arena .intro h1 { font-size: clamp(20px, 4vw, 28px); line-height: 1.3 }
.guidance { min-height: 3.1em; font-size: 15px; text-wrap: balance }
.link.enable { margin-top: 8px; padding: 0 16px; background: var(--bg-surface); border-radius: 12px }
.result .invite { text-align: left }
.result .invite p { white-space: pre-wrap; color: var(--text-primary) }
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
.lobby .invite strong { letter-spacing: .05em; font-size: clamp(26px, 8vw, 40px) }
@media (min-width: 900px) {
  .demo { width: min(100% - 112px, 1040px); padding-top: 32px }
  section { width: min(100%, 480px); margin-inline: auto }
  .form section {
    width: 100%;
    grid-template-columns: minmax(0, 1fr) minmax(400px, 46%);
    column-gap: 8%;
    align-items: start;
    margin-top: clamp(40px, 10dvh, 120px);
  }
  .form .intro { grid-area: 1 / 1; gap: 16px; max-width: 400px }
  .form h1 { font-size: clamp(40px, 4.5vw, 52px); line-height: 1.12; letter-spacing: -.04em }
  .form .intro p:nth-of-type(2) { font-size: 18px; max-width: 32ch }
  .form form { grid-area: 1 / 2 }
  .form .row { grid-column: 2 }
  .arena section { width: min(100%, 600px) }
}
@media (max-width: 540px) {
  .demo { width: calc(100% - 32px); padding-top: 12px }
  section { margin-top: 18px; gap: 12px }
  fieldset { gap: 14px }
  .intro { gap: 4px }
  .intro p { font-size: 14px }
  .form h1 { font-size: clamp(24px, 7vw, 28px) }
  .choices label { font-size: 13px }
  header { gap: 4px }
  header .brand-logo { font-size: 17px }
}
@media (max-height: 650px) {
  .arena section { margin-top: 8px; gap: 6px }
  .arena .timer-ring { width: min(100%, 38dvh) }
}
@media (max-height: 360px) {
  .arena .timer-ring { width: 100% }
  .arena .intro .accent { display: none }
}
</style>
