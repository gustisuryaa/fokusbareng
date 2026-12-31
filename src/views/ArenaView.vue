<script setup>
import SoundSettings from '@/components/ui/SoundSettings.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: Arena M03·D03, menjelang akhir M03b·D03b, Check-In M04·D03c, habis M14·D09, keluar M18·D12.
// Putus sinyal kamu M22·M22b·M23·D22·D23, lawan M17·M17b·M24·D13·D13b·D24. Wasit: src/domain/referee.js.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import CheckInDialog from '@/components/arena/CheckInDialog.vue'
import CheckInTrail from '@/components/arena/CheckInTrail.vue'
import PresenceChip from '@/components/arena/PresenceChip.vue'
import TimerRing from '@/components/arena/TimerRing.vue'
import AppButton from '@/components/ui/AppButton.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import { playCheckInChime, playFinishChime, sound as soundOn } from '@/composables/useCheckInSound'
import { useSessionScreen } from '@/composables/useSessionScreen'
import { useConnection } from '@/composables/useConnection'
import { usePlayerNames } from '@/composables/usePlayerNames'
import { usePresence } from '@/composables/usePresence'
import { useServerClock } from '@/composables/useServerClock'
import { showToast } from '@/composables/useToast'
import {
  evaluateBattle,
  getActiveCheckIn,
  getBattleEnd,
  getCheckInWindows,
  getOpponentUid,
  getRemainingMs,
  getRoomRules,
  isEndingSoon,
} from '@/domain/referee'
import { roomTag } from '@/lib/roomLabel'
import { DATA_SOURCE, ERROR_CODES, answerCheckIn, claimResult, forfeit, listenRoom } from '@/services'
import { authStore } from '@/stores/authStore'

const props = defineProps({
  id: { type: String, required: true },
})

const route = useRoute()
const router = useRouter()
const { now } = useServerClock()
const presence = usePresence()
const { connected } = useConnection()
const { names, load: loadName } = usePlayerNames()

const uid = authStore.user.uid
const room = ref(null)
const answering = ref(false)
const exitOpen = ref(false)
const leaving = ref(false)
const queryKeep = computed(() => (route.query.mode ? { mode: route.query.mode } : {}))

const rules = computed(() => getRoomRules(room.value))
const opponentUid = computed(() => (room.value ? getOpponentUid(room.value, uid) : null))
const battle = computed(() => room.value?.battle ?? null)
const totalMs = computed(() => (room.value ? room.value.meta.durationMin * 60_000 : 0))
const remainingMs = computed(() => (room.value?.battle ? getRemainingMs(room.value, now.value) : totalMs.value))
const endingSoon = computed(() => room.value?.battle && isEndingSoon(room.value, now.value))
const windows = computed(() => (room.value ? getCheckInWindows(room.value) : []))
const toleranceMs = computed(() => rules.value.disconnectToleranceMs)

const answeredBy = (playerUid) =>
  windows.value.filter((window) => {
    const at = room.value?.responses?.[playerUid]?.[window.index]
    return typeof at === 'number' && at >= window.openAt && at <= window.deadline
  }).length

const active = computed(() => (room.value ? getActiveCheckIn(room.value, now.value) : null))
const acceptedIndex = ref(null)
const iAnsweredActive = computed(() => active.value && (
  acceptedIndex.value === active.value.index || room.value?.responses?.[uid]?.[active.value.index] !== undefined
))

// Check-In yang sudah lewat batasnya, untuk Jejak
const marks = computed(() =>
  windows.value
    .filter((window) => window.deadline < now.value || (room.value?.result && window.openAt <= room.value.result.at))
    .map((window) => {
      const both = [uid, opponentUid.value].every((playerUid) => {
        const at = room.value?.responses?.[playerUid]?.[window.index]
        return typeof at === 'number' && at <= window.deadline
      })
      return { index: window.index, openAt: window.openAt, state: both ? 'both' : 'missed' }
    }),
)

const trailSummary = computed(() => {
  const missed = marks.value.find((mark) => mark.state === 'missed')
  if (missed) {
    const at = room.value?.responses?.[uid]?.[missed.index]
    const iMissed = typeof at !== 'number'
    return { text: `${iMissed ? 'Kamu' : 'Lawan'} melewatkan ke-${missed.index + 1}`, tone: 'danger' }
  }
  return { text: `${marks.value.length} dijawab berdua`, tone: marks.value.length ? 'success' : 'muted' }
})

// Koneksi sendiri dilihat dari sambungan ke database (bukan status jaringan peramban); lawan dari presence
const selfOfflineSince = ref(null)
const verifying = ref(false)
const roomIssue = ref('')
const selfReconnectedAt = ref(null)
const opponentReconnectedAt = ref(null)
const NOTICE_MS = 3000 // lama pesan "tersambung lagi" tampil

// Dicatat dengan jam yang sama (now) supaya hitung mundur ikut diperbarui tiap tick
watch(connected, (online) => {
  if (!online) {
    selfOfflineSince.value = room.value?.presence?.[uid]?.lastSeen ?? now.value
    selfReconnectedAt.value = null
    verifying.value = false
  } else if (selfOfflineSince.value !== null) {
    verifying.value = true
  }
}, { flush: 'sync' })

function onRoomRead(error) {
  if (error) {
    roomIssue.value = error.message || 'Status duel belum bisa diperiksa.'
    return
  }
  roomIssue.value = ''
  if (!connected.value || room.value?.result || !room.value?.battle) return
  if (selfOfflineSince.value !== null && room.value.presence?.[uid]?.online !== false) {
    selfOfflineSince.value = null
    verifying.value = false
    selfReconnectedAt.value = now.value
  }
}

const selfSecondsLeft = computed(() =>
  selfOfflineSince.value === null ? 0 : Math.max(0, Math.ceil((selfOfflineSince.value + toleranceMs.value - now.value) / 1000)),
)

const opponentPresence = computed(() => room.value?.presence?.[opponentUid.value])
const opponentOffline = computed(() => opponentPresence.value?.online === false)
const opponentSecondsLeft = computed(() =>
  opponentOffline.value
    ? Math.max(0, Math.ceil((opponentPresence.value.lastSeen + toleranceMs.value - now.value) / 1000))
    : 0,
)

// Status offline sisa dari Lobi bukan putus sinyal: "tersambung lagi" hanya setelah lawan pernah online di Arena
// Watcher ini harus di atas penanda di bawahnya supaya membaca nilai sebelum diperbarui
const opponentSeenOnline = ref(false)
watch(opponentOffline, (offline, wasOffline) => {
  if (!offline && wasOffline && opponentSeenOnline.value) opponentReconnectedAt.value = now.value
})
watch(
  () => opponentPresence.value?.online,
  (online) => {
    if (online) opponentSeenOnline.value = true
  },
  { immediate: true },
)

const responseSec = computed(() => rules.value.checkIn.responseWindowMs / 1000)
const toleranceSec = computed(() => toleranceMs.value / 1000)

const helper = computed(() => {
  if (roomIssue.value) return { text: roomIssue.value, tone: 'warn' }
  if (verifying.value) return { text: 'Memeriksa status duel…', tone: 'warn' }
  if (selfOfflineSince.value !== null) {
    return { text: 'Koneksi terputus. Mencoba menyambungkan kembali…', tone: 'warn' }
  }
  if (selfReconnectedAt.value && now.value - selfReconnectedAt.value < NOTICE_MS) {
    return { text: 'Koneksi pulih. Duel dilanjutkan.', tone: 'ok' }
  }
  if (opponentOffline.value) {
    return { text: `Koneksi lawan terputus. Lawan kalah otomatis kalau belum kembali dalam ${toleranceSec.value} detik.`, tone: 'warn' }
  }
  if (opponentReconnectedAt.value && now.value - opponentReconnectedAt.value < NOTICE_MS) {
    return { text: 'Lawan tersambung lagi.', tone: 'ok' }
  }
  return null
})

// Satu bunyi setiap Check-In baru, hanya bila belum dijawab. Pilihan diatur di Lobi.
watch(
  () => active.value?.index,
  (index, previous) => {
    if (soundOn.value && index !== undefined && index !== previous && !iAnsweredActive.value && !room.value?.result) {
      playCheckInChime()
    }
  },
)

const missedIndex = ref(null)
const checkInOpen = computed(() => missedIndex.value !== null || Boolean(active.value && !iAnsweredActive.value && !room.value?.result))
const checkInSeconds = computed(() => (active.value ? Math.max(0, Math.ceil((active.value.deadline - now.value) / 1000)) : 0))

const answerStatus = ref('')
let sending = false
let retryAt = 0

const pendingKey = 'fokusbareng:check-in'
function storeAnswer(key) {
  try {
    if (key) sessionStorage.setItem(pendingKey, key)
    else sessionStorage.removeItem(pendingKey)
  } catch {
    // Penyimpanan diblokir: pengiriman tetap berjalan selama halaman terbuka.
  }
}

function clearAnswer() {
  if (answering.value) storeAnswer(null)
  answering.value = false
  answerStatus.value = ''
  retryAt = 0
}

// Satu ketukan hanya berlaku untuk akun, room dan jendela Check-In ini.
watch([() => active.value?.index, iAnsweredActive, () => props.id, () => authStore.user?.uid], clearAnswer, { flush: 'sync' })
onBeforeUnmount(clearAnswer)

function handleAnswer() {
  if (answering.value || !active.value || iAnsweredActive.value) return
  answering.value = true
  storeAnswer(room.value.checkInKey)
  return sendAnswer()
}

async function sendAnswer() {
  if (!answering.value || sending || !active.value || iAnsweredActive.value ||
      authStore.user?.uid !== uid || now.value < retryAt) return
  if (navigator.onLine === false) {
    answerStatus.value = 'Offline. Jawaban akan dikirim saat tersambung.'
    return
  }
  const index = active.value.index
  sending = true
  answerStatus.value = 'Mengirim jawaban…'
  try {
    await answerCheckIn(props.id, index)
    if (answering.value && active.value?.index === index) acceptedIndex.value = index
  } catch (error) {
    if (!answering.value || active.value?.index !== index) return
    if (error.code === 'unavailable' || error.code === ERROR_CODES.RATE_LIMITED) {
      retryAt = now.value + (error.retryMs ?? 1500)
      answerStatus.value = 'Belum terkirim. Mencoba lagi otomatis…'
    } else {
      clearAnswer()
      answerStatus.value = error.message || 'Jawaban tidak terkirim. Coba lagi.'
    }
  } finally {
    sending = false
  }
}

watch([now, connected], sendAnswer)

function goToResult() {
  leaving.value = true
  router.replace({ name: 'result', params: { id: props.id }, query: queryKeep.value })
}

// Wasit di klien: klaim hasil saat kondisi akhir terpenuhi

// Klaim yang ditolak rules dicoba lagi setelah jeda, bukan di setiap tick
const CLAIM_RETRY_MS = 2000
let claiming = false
let nextClaimAt = 0
// PHP menilai duel saat ambil_room. Klaim per tick bisa mendahului polling hasil.
if (DATA_SOURCE !== 'php') watch(now, async (time) => {
  const current = room.value
  if (roomIssue.value || verifying.value || !connected.value || authStore.user?.uid !== uid || !current?.battle || current.result || claiming || time < nextClaimAt) return
  const verdict = evaluateBattle(current, time)
  if (!verdict) return
  claiming = true
  try {
    await claimResult(props.id, verdict)
  } catch (error) {
    // ALREADY_EXISTS: klien lain sudah menulis hasil, tinggal menunggu listener
    if (error?.code !== ERROR_CODES.ALREADY_EXISTS) nextClaimAt = time + CLAIM_RETRY_MS
  } finally {
    claiming = false
  }
})

watch(
  () => room.value?.result,
  (result) => {
    if (!result || authStore.user?.uid !== uid) return
    stopListening?.()
    presence.stop()
    if (soundOn.value) playFinishChime()
    // Kamu sendiri yang melewatkan Check-In: tampilkan "Waktu habis" dulu (M14)
    if (result.reason === 'missed_checkin' && result.loserUid === uid) {
      missedIndex.value = result.checkInIndex
      return
    }
    goToResult()
  },
)

async function confirmForfeit() {
  try {
    await forfeit(props.id)
  } catch (error) {
    showToast(error?.message || 'Gagal keluar dari Arena.')
  }
}

onBeforeRouteLeave(() => {
  if (authStore.user?.uid !== uid || leaving.value || !room.value?.battle || room.value.result) return true
  exitOpen.value = true
  return false
})

function onBeforeUnload(event) {
  if (authStore.user?.uid === uid && room.value?.battle && !room.value.result) {
    event.preventDefault()
    event.returnValue = ''
  }
}

// Layar tetap menyala

useSessionScreen({
  soundOn,
  onUnsupported: () => showToast('Layar bisa mati sendiri di perangkat ini. Matikan kunci layar otomatis selama duel.'),
})

let stopListening = null
onMounted(() => {
  stopListening = listenRoom(props.id, (value) => {
    if (authStore.user?.uid !== uid) return
    if (!value?.battle) {
      storeAnswer(null)
      room.value = null
      return router.replace({ name: 'lobby', params: { id: props.id }, query: queryKeep.value })
    }
    // Saat kembali dari Masuk, hasil yang sudah final langsung dibuka.
    if (!room.value && value.result) {
      storeAnswer(null)
      stopListening?.()
      presence.stop()
      return goToResult()
    }
    const firstRead = !room.value
    room.value = value
    if (firstRead) {
      let saved
      try { saved = sessionStorage.getItem(pendingKey) } catch { /* penyimpanan diblokir */ }
      if (saved && saved === value.checkInKey && active.value && !iAnsweredActive.value) handleAnswer()
      else if (saved) storeAnswer(null)
    }
    loadName(value.meta.hostUid)
    loadName(value.guestUid)
  }, onRoomRead)
  if (!leaving.value) presence.start(props.id)
  window.addEventListener('beforeunload', onBeforeUnload)
})

onBeforeUnmount(() => {
  stopListening?.()
  window.removeEventListener('beforeunload', onBeforeUnload)
})

const initialOf = (playerUid) => (names[playerUid] || '?').charAt(0).toUpperCase()
const opponentName = computed(() => names[opponentUid.value] || 'lawan')
</script>

<template>
  <div v-if="room?.battle" class="arena" :class="{ 'arena--ending': endingSoon }">
    <header class="arena__header only-desktop">
      <BrandLogo class="heading-24" />
      <p class="caption-12-semibold arena__chip">Room {{ roomTag(id) }} · {{ room.meta.durationMin }} menit</p>
    </header>

    <main class="arena__body">
      <h1 class="visually-hidden">Arena Adu Fokus</h1>
      <div class="arena__duel">
        <PresenceChip
          :initial="initialOf(uid)"
          name="Kamu"
          self
          :answered-count="answeredBy(uid)"
          :connection="selfOfflineSince !== null ? 'disconnected' : 'connected'"
          :seconds-left="selfSecondsLeft"
          class="arena__player arena__player--self"
        />

        <div class="arena__center">
          <TimerRing :remaining-ms="remainingMs" :total-ms="totalMs">dari {{ room.meta.durationMin }} menit</TimerRing>
          <div class="arena__helper">
            <p
              class="body-14-regular d-body-16-regular arena__helper-text"
              :class="helper ? `arena__helper-text--${helper.tone}` : ''"
              role="status"
            >
              <template v-if="helper">{{ helper.text }}</template>
              <template v-else>
                <span class="only-mobile">Tetap di tab ini. Jawab Check-In dalam {{ responseSec }} detik. Keluar dari Arena dihitung kalah.</span>
                <span class="only-desktop">
                  Tetap di tab ini. Check-In muncul acak, jawab dalam {{ responseSec }} detik. Keluar dari Arena dihitung kalah.
                </span>
              </template>
            </p>
            <div>
              <SoundSettings v-if="!checkInOpen" session />
              <button type="button" class="arena__exit body-14-semibold" @click="exitOpen = true">Keluar dari Arena</button>
            </div>
          </div>
        </div>

        <PresenceChip
          :initial="initialOf(opponentUid)"
          name="Lawan"
          :answered-count="answeredBy(opponentUid)"
          :connection="opponentOffline ? 'disconnected' : 'connected'"
          :seconds-left="opponentSecondsLeft"
          class="arena__player arena__player--opponent"
        />
      </div>

      <CheckInTrail
        :started-at="battle.startedAt"
        :end-at="getBattleEnd(room)"
        :now="Math.min(now, getBattleEnd(room))"
        :marks="marks"
        :summary="trailSummary.text"
        :summary-tone="trailSummary.tone"
        :total-label="`${String(room.meta.durationMin).padStart(2, '0')}:00`"
      />
    </main>

    <CheckInDialog
      v-if="checkInOpen"
      :mode="missedIndex !== null ? 'missed' : 'ask'"
      :seconds-left="checkInSeconds"
      :number="(missedIndex ?? active?.index ?? 0) + 1"
      :busy="answering"
      :status="answerStatus"
      @answer="handleAnswer"
      @see-result="goToResult"
    />

    <SheetDialog
      v-else
      :open="exitOpen && !room.result"
      role="alertdialog"
      labelledby="exit-title"
      describedby="exit-desc"
      @close="exitOpen = false"
    >
      <div class="exit">
        <h2 id="exit-title" class="heading-28 d-heading-40">Keluar dari Arena?</h2>
        <p id="exit-desc" class="body-16-regular exit__muted">
          Kamu langsung dihitung kalah dan Notes {{ opponentName }} berlaku.
        </p>
        <div class="exit__actions">
          <AppButton size="lg" block data-autofocus @click="exitOpen = false">Tetap fokus</AppButton>
          <AppButton size="lg" variant="secondary" danger block @click="confirmForfeit">Keluar dan kalah</AppButton>
        </div>
        <p class="body-14-regular exit__muted only-desktop">Esc untuk kembali ke Arena</p>
      </div>
    </SheetDialog>
  </div>

  <div v-else class="arena arena--loading" :aria-busy="!roomIssue">
    <p role="status" class="body-16-regular arena__muted">{{ roomIssue || 'Memuat Arena…' }}</p>
  </div>
</template>

<style scoped>
/* Ponsel dan tablet: satu layar penuh tanpa scroll */
.arena {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  height: 100dvh;
  margin-inline: auto;
  padding: var(--page-padding-mobile);
  overflow: hidden;
}

.arena--loading {
  align-items: center;
  justify-content: center;
}

.arena__muted {
  color: var(--text-secondary);
}

.arena__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.arena__duel {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: auto 1fr;
  column-gap: var(--space-8);
  flex: 1;
  min-height: 0;
}

.arena__player--self {
  grid-column: 1;
  grid-row: 1;
}

.arena__player--opponent {
  grid-column: 2;
  grid-row: 1;
}

.arena__center {
  display: flex;
  grid-column: 1 / -1;
  grid-row: 2;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-20);
  min-height: 0;
}

.arena__helper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-12);
}

/* Ruang tetap dua baris supaya tata letak tidak meloncat saat teks berganti */
.arena__helper-text {
  min-height: 2lh;
  max-width: var(--ring-timer-m);
  color: var(--text-secondary);
  text-align: center;
}

.arena__helper-text--warn {
  color: var(--accent-amber);
}

.arena__helper-text--ok {
  color: var(--status-success);
}

.arena__exit {
  min-height: var(--tap-min);
  padding: 0 var(--space-20);
  background: transparent;
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
}

.arena__exit:active {
  background-color: var(--bg-pressed);
  color: var(--text-primary);
}

@media (hover: hover) {
  .arena__exit:hover {
    border-color: var(--text-secondary);
    color: var(--text-primary);
  }
}

.exit {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-8);
  text-align: center;
  color: var(--text-primary);
}

.exit__muted {
  color: var(--text-secondary);
}

.exit__actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  width: 100%;
  margin-top: var(--space-20);
}

/* Desktop: header, kartu pemain kiri-kanan, ring di tengah, Jejak di bawah */
@media (min-width: 1024px) {
  .arena {
    max-width: none;
    padding: 0;
  }

  .arena__header {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: space-between;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .arena__chip {
    display: flex;
    align-items: center;
    min-height: var(--tap-min);
  }

  .arena__body {
    gap: var(--space-24);
    padding: 0 var(--space-40) var(--space-40);
  }

  .arena__duel {
    display: flex;
    align-items: center;
    gap: var(--space-24);
  }

  .arena__player--self {
    order: 1;
  }

  .arena__center {
    flex: 1;
    align-self: stretch;
    order: 2;
    min-width: 0;
  }

  .arena__player--opponent {
    order: 3;
  }

  .arena__helper-text {
    min-height: auto;
    max-width: none;
    text-wrap: balance;
  }
}

@media (max-height: 760px) {
  .arena__center,
  .arena__helper {
    gap: var(--space-8);
  }

  .arena__body {
    gap: var(--space-12);
  }
}

@media (max-width: 1023px) and (max-height: 760px) {
  .arena {
    padding-block: var(--space-12);
  }

  .arena__duel {
    row-gap: var(--space-8);
  }
}

@media (min-width: 480px) and (max-width: 1023px) and (max-height: 480px) {
  .arena__center {
    flex-direction: row;
  }

  .arena__helper {
    flex: 1;
  }

  .arena__helper-text {
    max-width: none;
  }
}

@media (min-width: 1024px) and (max-height: 760px) {
  .arena__header {
    height: var(--space-56);
  }

  .arena__body {
    padding-bottom: var(--space-16);
  }

  .arena__player {
    flex-basis: min(var(--arena-card-width), 22%);
    padding: var(--space-16);
    gap: var(--space-8);
  }
}

@media (min-width: 1024px) and (max-height: 480px) {
  .arena__helper {
    flex-direction: row;
  }

  .arena__exit {
    flex-shrink: 0;
  }
}

@media (max-height: 360px) and (max-width: 1023px) {
  .arena {
    max-width: none;
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }

  .arena__body,
  .arena__center,
  .arena__duel {
    min-height: min-content;
  }
}
</style>
