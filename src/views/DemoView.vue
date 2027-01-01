<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import TextField from '@/components/ui/TextField.vue'
import SoundSettings from '@/components/ui/SoundSettings.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import CheckInDialog from '@/components/arena/CheckInDialog.vue'
import TierRing from '@/components/profile/TierRing.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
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
const remaining = computed(() => Math.max(0, room.value.end - now.value))
const elapsed = computed(() => Math.max(0, 1 - remaining.value / (room.value.minutes * 60000)))
const confirmations = ref([])
const players = computed(() => room.value.solo ? [room.value.name] : [room.value.name, room.value.opponent])
function initial(player) {
  return Array.from(player || '?')[0].toUpperCase()
}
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
  confirmations.value = []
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
    // Setelah refresh hanya jumlah jawaban yang diketahui, tanpa waktu konfirmasi sebelumnya.
    const confirmed = room.value && data.answered > room.value.answered
    room.value = data
    if (confirmed) confirmations.value.push(elapsed.value)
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
    <header class="row">
      <RouterLink v-if="stage === 'form'" :to="home" :aria-label="authStore.user ? 'FokusBareng, kembali ke Dasbor' : 'FokusBareng, kembali ke Beranda'">
        <BrandLogo class="title-20 d-heading-24" />
      </RouterLink>
      <BrandLogo v-else class="title-20 d-heading-24" />
      <span v-if="stage === 'arena'" class="muted">Demo Expo · {{ room.minutes }} menit</span>
      <span v-else class="guest"><span class="avatar" aria-hidden="true">T</span>Demo Expo</span>
    </header>

    <section v-if="restoring" class="stack">
      <h1 ref="heading" tabindex="-1" class="heading-28">Membuka demo…</h1>
      <p v-if="error" role="alert">{{ error }}</p>
      <AppButton v-if="error" @click="reset">Mulai ulang</AppButton>
    </section>

    <section v-else-if="stage === 'arena'" class="arena-grid">
      <h1 ref="heading" tabindex="-1" class="visually-hidden">{{ room.solo ? 'Belajar mandiri' : room.name + ' vs ' + room.opponent }}</h1>
      <div v-for="(player, i) in players" :key="i" class="player" :class="{ self: !i, alone: room.solo }">
        <span class="avatar" aria-hidden="true">{{ initial(player) }}</span>
        <strong>{{ i ? player : 'Kamu' }}</strong>
        <span v-if="i" class="status">Lawan duel</span>
        <span v-else class="status" :class="error ? 'accent' : 'success'">
          <span class="desktop">{{ error ? 'Menghubungkan…' : 'Terhubung' }}</span>
          <span class="mobile">{{ error ? 'Terputus' : room.answered + ' Check-In' }}</span>
        </span>
        <div class="row metric"><span>{{ i ? 'Durasi' : 'Check-In dijawab' }}</span><b>{{ i ? room.minutes + ' menit' : room.answered }}</b></div>
      </div>
      <TimerRing :label="error ? 'Perkiraan sisa waktu' : 'Sisa waktu'" :remaining-ms="remaining" :total-ms="room.minutes * 60000">dari {{ room.minutes }} menit</TimerRing>
      <div class="guidance">
        <p v-if="error && !active && !exitOpen" role="alert">{{ error }}</p>
        <p v-else-if="!remaining" role="status">Menunggu hasil dari server…</p>
        <p v-else-if="needsAudio">Suara Check-In belum aktif.</p>
        <p v-else>Tetap di tab ini. Jawab Check-In dalam {{ room.window }} detik.</p>
        <p class="muted">{{ error ? 'Hasil menunggu konfirmasi server.' : room.solo ? 'Keluar akan mengakhiri sesi.' : 'Keluar dari Arena dihitung kalah.' }}</p>
        <div class="controls">
          <AppButton v-if="needsAudio && !active" @pointerdown.stop @click="unlockSound">Aktifkan suara</AppButton>
          <SoundSettings v-else-if="!active" />
          <AppButton variant="secondary" @click="exitOpen = true">Keluar dari Arena</AppButton>
        </div>
      </div>
      <div class="panel trail">
        <div class="row"><span class="muted">Jejak Check-In</span><span>{{ room.answered }} dari {{ room.total }} dijawab</span></div>
        <div class="track" aria-hidden="true">
          <div :style="{ width: elapsed * 100 + '%' }"></div>
          <i v-for="(pos, i) in confirmations" :key="i" :style="{ left: pos * 100 + '%' }"></i>
        </div>
        <div class="row muted"><span>Mulai</span>0{{ room.minutes }}:00</div>
      </div>
    </section>

    <section v-else class="split">
      <div v-if="stage === 'lobby'" class="invite">
        <p class="muted">Kode room</p>
        <strong>{{ room.code.slice(0,4) }}<span>{{ room.code.slice(4) }}</span></strong>
        <AppButton v-if="room.host" variant="secondary" @click="copyInvite">Salin tautan</AppButton>
      </div>
      <div v-else class="hero">
        <TierRing v-if="room" :progress="room.answered / room.total">
          <strong>{{ room.answered }}</strong><span class="muted">dari {{ room.total }} Check-In</span>
        </TierRing>
        <div v-else-if="mode === 'join'" class="pair" aria-hidden="true">
          <span class="avatar">{{ initial(name.trim() || 'T') }}</span><span class="avatar">?</span>
        </div>
        <TierRing v-else :progress="minutes / 5">
          <strong>{{ minutes }}</strong><span class="muted">menit</span>
        </TierRing>
        <h1 ref="heading" tabindex="-1" class="heading-28 d-heading-40">
          {{ room ? resultText : mode === 'join' ? 'Gabung duel' : mode === 'solo' ? 'Belajar mandiri' : 'Adu fokus' }}
        </h1>
        <p v-if="room" class="muted">{{ resultReason }}</p>
        <p v-else-if="mode === 'join'" class="muted">Durasi dipilih oleh pembuat room.</p>
        <p v-else class="muted" aria-live="polite">{{ expo[minutes].offsets.length }} Check-In · {{ expo[minutes].seconds }} detik untuk menjawab</p>
      </div>

      <form v-if="!room" @submit.prevent="send(mode)">
        <fieldset class="stack" :disabled="busy">
          <legend class="visually-hidden">Cara bermain</legend>
          <h2 class="desktop">Siap fokus?</h2>
          <div class="choices modes">
            <label v-for="(label, key) in modes" :key="key">
              <input v-model="mode" class="visually-hidden" type="radio" name="mode" :value="key" />{{ label }}
            </label>
          </div>
          <div class="panel stack">
            <TextField v-if="mode === 'join'" v-model="code" label="Kode room demo" required pattern="[a-fA-F0-9]{8}" maxlength="8" autocomplete="off" placeholder="8 karakter dari teman" />
            <fieldset v-else>
              <legend class="body-14-semibold">Durasi fokus</legend>
              <div class="choices">
                <label v-for="n in Object.keys(expo).map(Number)" :key="n">
                  <input v-model="minutes" class="visually-hidden" type="radio" name="minutes" :value="n" />{{ n }} menit
                </label>
              </div>
            </fieldset>
            <TextField v-model="name" label="Nama panggilan" required maxlength="24" autocomplete="off" placeholder="Nama kamu" />
            <details v-if="mode !== 'solo'">
              <summary class="row"><AppIcon name="plus" class="accent" />{{ note.trim() ? 'Edit Notes' : 'Tambahkan Notes' }}<span class="muted">Opsional</span></summary>
              <TextField v-model="note" label="Notes untuk lawan (opsional)" maxlength="200" autocomplete="off" placeholder="Ceritakan satu hal baru hari ini" hint="Hanya terlihat oleh lawan jika kamu menang." />
            </details>
          </div>
          <p v-if="error" role="alert">{{ error }}</p>
          <p v-if="!demoAction">Mode tamu tersedia pada server PHP.</p>
          <div class="actions">
            <AppButton type="submit" :aria-busy="busy" :disabled="busy || !demoAction">
              {{ busy ? 'Menyiapkan…' : mode === 'solo' ? 'Mulai mandiri' : mode === 'join' ? 'Gabung room' : 'Buat room' }}
            </AppButton>
            <SoundSettings />
            <RouterLink v-if="!authStore.user" class="mobile" to="/masuk">Masuk akun pribadi</RouterLink>
          </div>
          <p class="privacy muted">Tanpa poin atau riwayat. Nama dan Notes terhapus otomatis.</p>
          <div class="row desktop">
            <RouterLink :to="home">{{ authStore.user ? 'Kembali ke Dasbor' : 'Beranda' }}</RouterLink>
            <RouterLink v-if="!authStore.user" to="/masuk">Masuk akun pribadi</RouterLink>
          </div>
        </fieldset>
      </form>

      <div v-else-if="stage === 'lobby'" class="stack">
        <h1 ref="heading" tabindex="-1">Siap fokus?</h1>
        <div class="panel stack" role="status">
          <div class="row"><b>Pemain</b><span class="muted">{{ room.opponent ? 2 : 1 }} dari 2</span></div>
          <div v-for="(player, i) in players" :key="i" class="row" :class="{ self: !i }">
            <span class="avatar" aria-hidden="true">{{ initial(player) }}</span>
            <b class="title-20" :class="{ accent: !i }">{{ player || 'Menunggu teman…' }}</b>
            <span v-if="!i" class="muted">Kamu</span><span v-else-if="player" class="success">Siap</span>
          </div>
        </div>
        <div class="panel">
          <b class="title-20">{{ room.minutes }} menit · {{ expo[room.minutes].offsets.length }} Check-In</b>
          <p class="muted">Jawab setiap Check-In dalam {{ room.window }} detik.</p>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="!room.host" role="status">Menunggu host memulai duel.</p>
        <div class="controls">
          <AppButton v-if="room.host" :disabled="!room.opponent || busy" @click="send('start')">Mulai duel</AppButton>
          <AppButton variant="secondary" :disabled="busy" @click="send('leave')">Keluar dari lobi</AppButton>
        </div>
        <div class="row lobby-footer"><SoundSettings /><p class="muted">Lobi berlaku 10 menit sejak dibuat.</p></div>
      </div>

      <div v-else class="stack">
        <h2 class="desktop">{{ room.solo ? 'Hasil mandiri' : 'Hasil duel' }}</h2>
        <div class="panel">
          <div class="row"><b class="title-20">{{ room.solo ? 'Belajar mandiri' : 'Adu fokus' }}</b><span class="muted">{{ room.minutes }} menit</span></div>
          <div class="match">
            <div v-for="(player, i) in players" :key="i" class="row">
              <span class="avatar" aria-hidden="true">{{ initial(player) }}</span><b :class="{ accent: !i }">{{ i ? player : 'Kamu' }}</b>
            </div>
          </div>
        </div>
        <div v-if="room.note" class="panel">
          <b class="accent">Notes dari {{ room.opponent }}</b><p class="note">{{ room.note }}</p>
        </div>
        <p v-else-if="room.result === 'draw' && !room.solo" class="panel">Saat seri, Notes kalian tetap pribadi.</p>
        <p v-else-if="room.result === 'win' && !room.solo && note.trim()" class="panel">{{ room.opponent }} dapat membaca Notes darimu.</p>
        <div class="controls">
          <AppButton @click="reset">Main lagi</AppButton>
          <AppButton v-if="!authStore.user" variant="secondary" to="/daftar">Buat akun</AppButton>
          <button class="link" @click="finish">Selesai</button>
        </div>
        <p class="privacy muted">Demo tidak menambah poin atau riwayat.</p>
      </div>
    </section>
    <CheckInDialog v-if="active" :total="room.total" :number="active.index + 1" :seconds-left="Math.max(0, Math.ceil((active.deadline-now)/1000))" :busy="busy" :status="error" @answer="send('answer')" />
    <SheetDialog v-if="!active" :open="exitOpen" labelledby="leave-demo" @close="exitOpen = false">
      <div class="leave">
        <h2 id="leave-demo" class="heading-24">Akhiri sesi demo?</h2>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="!room?.solo">Keluar sekarang berarti kalah.</p>
        <AppButton data-autofocus @click="exitOpen = false">Tetap fokus</AppButton>
        <AppButton variant="secondary" :disabled="busy" @click="send('leave')">Keluar sekarang</AppButton>
      </div>
    </SheetDialog>
  </main>
</template>

<style scoped>
.demo { width: min(100% - 40px, 540px); margin: auto; padding-bottom: max(24px, env(safe-area-inset-bottom)); overflow-wrap: anywhere; font-size: 14px; line-height: 1.5 }
header { min-height: 72px }
header a { text-decoration: none }
.panel :deep(.text-field__control) { background: var(--bg-base) }
.row, .guest, .match, .controls, .actions, .pair { display: flex; align-items: center; gap: 12px }
.row { justify-content: space-between }
.row > b + span, summary span { margin-left: auto; flex-shrink: 0 }
.stack, .leave, .split { display: grid; gap: 16px; min-width: 0; grid-template-columns: minmax(0, 1fr) }
.stack { align-content: center }
.panel, .invite, .guest, .player, .modes { background: var(--bg-surface); border-radius: 24px }
.panel { padding: 18px }
.panel p, .hero p { margin-top: 8px }
.guest { padding: 6px 12px 6px 6px; gap: 8px; border-radius: var(--radius-pill); font-weight: 600 }
.avatar { display: grid; place-items: center; flex: none; width: 40px; aspect-ratio: 1; background: var(--bg-elevated); border-radius: 50%; font-size: 18px; font-weight: 700 }
.guest .avatar { width: 32px; font-size: 14px }
.self .avatar, .match > :first-child .avatar, .pair > :first-child { border: 2px solid var(--accent-amber) }
.pair { height: 168px; gap: 0 }
.pair .avatar { width: 96px; font-size: 36px }
.pair > :last-child { margin-left: -16px; box-shadow: 0 0 0 4px var(--bg-base) }
.muted, .link, .metric, .status { color: var(--text-secondary) }
.success { color: var(--status-success) }
.accent, [role=alert], .self strong { color: var(--accent-amber) }
.hero, .invite { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 10px 0 4px }
.hero { --ring-tier-m: 196px; --ring-tier-d: 320px }
.hero strong { font-size: 64px; line-height: 1.1 }
.hero h1 { margin-top: 16px }
.invite { gap: 12px; padding: 24px 8px }
.invite strong { font-size: clamp(32px,11vw,48px); line-height: 1.2 }
.invite strong span { margin-left: .18em }
h1:focus { outline: none }
fieldset { border: none; padding: 0; margin: 0; min-width: 0 }
legend { margin-bottom: 8px }
.choices { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px }
.modes { padding: 4px; border-radius: var(--radius-pill) }
label, .link, a, summary { min-height: 44px; display: flex; align-items: center; font-weight: 600; cursor: pointer }
label { position: relative; justify-content: center; border-radius: var(--radius-pill); background: var(--bg-elevated) }
label:has(:checked) { color: var(--accent-amber); background: var(--accent-amber-tint); box-shadow: inset 0 0 0 1px currentColor }
label:has(:focus-visible) { outline: 2px solid var(--text-primary); outline-offset: 2px }
.modes label { background: transparent; color: var(--text-secondary) }
.modes label:has(:checked) { background: var(--bg-pressed); box-shadow: none; color: var(--accent-amber) }
summary::-webkit-details-marker { display: none }
details[open] svg { transform: rotate(45deg) }
.desktop { display: none }
details { margin-block: -8px }
details[open] { margin-bottom: 0 }
.actions, .controls { flex-wrap: wrap; justify-content: center }
.actions { justify-content: space-between; gap: 4px }
.actions .app-button { width: 100% }
.controls .app-button { flex: 1 1 auto }
.lobby :deep(.sound-link) { white-space: nowrap }
.link { background: none; border: none; padding: 0 16px }
.privacy { text-align: center; text-wrap: balance; font-size: 13px }
.match { border-top: 1px solid var(--line-subtle); padding-top: 18px; margin-top: 18px; flex-wrap: wrap }
.match .row { flex: 1; justify-content: start }
.note { white-space: pre-wrap; font-size: 20px }
.arena-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: clamp(16px,3.7dvh,32px) 8px; align-items: center }
.player { display: grid; grid-template-columns: auto minmax(0,1fr); align-items: center; column-gap: 10px; padding: 10px; border-radius: 32px; font-size: 13px }
.player.alone, .arena-grid > :not(.player) { grid-column: 1/-1 }
.player.self { box-shadow: inset 0 0 0 1px var(--accent-amber) }
.player .avatar { grid-row: span 2 }
.player strong, .status { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.player strong { font-size: 16px }
@media (max-width: 1023px) {
  .lobby-footer { flex-direction: column; gap: 4px }
  .lobby .controls .app-button { width: 100% }
  .lobby .controls .app-button--secondary { border-color: transparent; background: transparent; color: var(--text-secondary); height: 44px }
  .result .link { width: 100%; justify-content: center }
  .status.success { color: var(--text-secondary) }
  .arena-grid { padding-top: 12px }
}
.metric { display: none }
.metric b { color: var(--text-primary) }
.timer-ring { justify-self: center; --ring-timer-m: 294px; --ring-timer-d: 392px }
.guidance { text-align: center; text-wrap: balance; font-weight: 600 }
.guidance .muted { font-weight: 400; margin: 6px 0 14px }
.guidance .app-button { flex: none; height: 46px; padding-inline: 12px; font-size: 14px }
.trail { font-size: 13px }
.track { height: 4px; background: var(--line-subtle); position: relative; margin: 18px 0 }
.track div { height: 100%; background: var(--accent-amber); position: relative }
.track div::after, .track i { content: ''; position: absolute; top: 50%; transform: translate(-50%,-50%); width: 10px; height: 10px; border-radius: 50%; background: var(--status-success) }
.track div::after { left: 100%; background: var(--accent-amber) }
@media (max-width: 370px) {
  .demo { width: calc(100% - 24px); font-size: 13px }
  .panel { padding: 14px }
  .player { padding: 8px; column-gap: 6px; font-size: 11px }
  .player .avatar { width: 32px }
  header .brand-logo { font-size: 16px }
  .controls { gap: 6px }
}
@media (max-height: 700px) {
  .arena-grid { row-gap: 10px; padding-top: 0 }
  .arena header { min-height: 52px }
  .trail { padding-block: 10px }
}
@media (min-width: 1024px) {
  .demo { width: min(100% - 80px, 1200px) }
  .desktop { display: flex }
  .mobile { display: none }
  .split { grid-template-columns: 42.33% minmax(0,1fr); gap: 24px; min-height: max(680px, 100dvh - 112px) }
  .hero, .invite { border-radius: 32px; background: var(--bg-surface); padding: 24px }
  .hero strong { font-size: 96px }
  .hero p, .guidance { font-size: 16px }
  .invite strong { font-size: min(5.2vw,68px) }
  .invite { gap: 32px }
  .invite .app-button { width: 196px }
  form { align-self: center }
  .stack { gap: 20px }
  .split h2, .lobby h1 { font-size: 48px; letter-spacing: -.02em }
  .panel { padding: 28px; border-radius: 28px }
  .panel .avatar { width: 52px; font-size: 24px }
  .choices:not(.modes) label { height: 56px; font-size: 16px }
  .actions, .controls { justify-content: start; gap: 16px }
  .actions .app-button { width: min(300px,55%) }
  .actions :deep(.sound-link) { justify-content: center; width: 34%; max-width: 184px; height: 56px; border: 1px solid var(--line-input); border-radius: var(--radius-pill); color: var(--text-primary) }
  .controls .app-button { flex: 0 1 35% }
  .privacy { margin-block: 16px; font-size: 14px }
  .match { font-size: 20px; padding-top: 24px; margin-top: 24px }
  .note { font-size: 24px }
  .arena-grid { grid-template-columns: 23.33% 1fr 23.33%; gap: 24px; padding-top: 24px }
  .player { grid-column: 3; grid-row: 1; display: flex; flex-direction: column; align-items: start; gap: 14px; padding: 28px; border-radius: 28px }
  .arena-grid .player.self { grid-column: 1 }
  .player strong { font-size: 24px; max-width: 100% }
  .player .avatar { width: 72px; font-size: 28px }
  .status { display: flex; align-items: center; border-top: 1px solid var(--line-subtle); width: 100%; padding-top: 14px }
  .status::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: currentColor }
  .metric { display: flex; width: 100%; font-size: 14px }
  .arena-grid .timer-ring { grid-area: 1/2 }
  .guidance .controls { justify-content: center }
  .guidance .app-button { flex: none }
  .trail { margin-top: 16px; padding-block: 22px }
}
</style>
