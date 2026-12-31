<script setup>
import SoundSettings from '@/components/ui/SoundSettings.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: M12 dan D08 (fokus), M13 dan D08i (istirahat). Logika sesi: src/domain/solo.js.
// Saat sesi berakhir (selesai, diakhiri, Check-In terlewat, keluar tab) hasilnya dibawa ke Rangkuman (M32 sampai M38).
// Konfirmasi Akhiri sesi: M31, M31b, M31c, D31.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import CheckInDialog from '@/components/arena/CheckInDialog.vue'
import TimerRing from '@/components/arena/TimerRing.vue'
import RhythmBar from '@/components/solo/RhythmBar.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppButton from '@/components/ui/AppButton.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import { playCheckInChime, playFinishChime, sound } from '@/composables/useCheckInSound'
import { useSessionScreen } from '@/composables/useSessionScreen'
import { useServerClock } from '@/composables/useServerClock'
import { showToast } from '@/composables/useToast'
import {
  END_REASON,
  SEGMENT,
  answerCheckIn,
  buildSoloEntry,
  buildSoloSummary,
  calcSoloPoints,
  formatRemainingDuration,
  getActiveCheckIn,
  getAwayFocusMs,
  getCheckInWindows,
  getPosition,
  getStopPoint,
  getTechnique,
  hideSession,
  showSession,
  skipBreak,
} from '@/domain/solo'
import { SOLO_RULES } from '@/config/gameRules'
import { updateSoloSession } from '@/services'
import { TAB_ID, setSoloResult, setSoloSession, soloStore } from '@/stores/soloStore'

const router = useRouter()
const owner = soloStore.owner
const { now, read, ready, failed, refreshOffset } = useServerClock(soloStore.session, () => {
  if (!isActive()) return
  handedOff = true
  setSoloSession(null, owner)
  showToast('Sesi sudah selesai atau dilanjutkan di perangkat lain.')
  backToSolo()
})
const busy = ref(false)

// Salinan lokal tetap ada setelah sesi berakhir, supaya dialog "Waktu habis" masih bisa tampil
const session = ref(soloStore.session)
const ended = ref(false)
const missedWindow = ref(null)
const exitOpen = ref(false)
const syncing = computed(() => !ready.value || Boolean(session.value?.pending))
// Sesi diambil alih atau diakhiri tab lain: halaman ini keluar tanpa mengakhiri sesi
let handedOff = false
const isActive = () => Boolean(session.value) && !ended.value && !handedOff && owner === soloStore.owner
// Sesi dibuka lagi setelah tab ditutup atau dimuat ulang: aturan keluar tab berlaku walau tanpa Check-In
const visibilityLog = []
if (!ready.value) visibilityLog.push({ visible: document.visibilityState === 'visible', at: performance.now() })

const toleranceSec = SOLO_RULES.leaveTabToleranceMs / 1000

const technique = computed(() => (session.value ? getTechnique(session.value.techniqueId) : null))
const position = computed(() => (session.value ? getPosition(session.value, Math.max(now.value, session.value.startedAt)) : null))
const segment = computed(() => position.value?.segment ?? null)
const isBreak = computed(() => segment.value?.kind === SEGMENT.BREAK)
const hasBreaks = computed(() => session.value?.segments.some((item) => item.kind === SEGMENT.BREAK))

const statusText = computed(() => {
  if (!position.value || position.value.done) return ''
  const { number, count } = position.value
  return isBreak.value ? `Istirahat ${number} dari ${count}` : `Putaran ${number} dari ${count}`
})

const helperText = computed(() => {
  if (isBreak.value) return `Berdiri sebentar. Putaran ${position.value.number + 1} mulai otomatis.`
  return session.value?.checkIn
    ? `Check-In acak aktif. Keluar tab lebih dari ${toleranceSec} detik menghentikan sesi.`
    : 'Check-In acak mati. Sesi ini tidak berpoin.'
})

const rhythmItems = computed(() =>
  (position.value?.timeline ?? []).map((item) => ({
    kind: item.kind,
    ms: item.ms,
    state: item.index < segment.value.index ? 'done' : item.index === segment.value.index ? 'current' : 'future',
  })),
)
const marker = computed(() => {
  if (!position.value) return 0
  const { startedAt } = session.value
  return (Math.min(now.value, position.value.endAt) - startedAt) / (position.value.endAt - startedAt)
})

const active = computed(() => (session.value && !ended.value ? getActiveCheckIn(session.value, now.value) : null))
// Nomor Check-In sepanjang sesi, mulai dari 1
const checkInOpen = computed(() => Boolean(active.value) || missedWindow.value !== null)
const checkInNumber = computed(() => {
  const key = missedWindow.value?.key ?? active.value?.key
  return session.value && key ? getCheckInWindows(session.value).findIndex((window) => window.key === key) + 1 : 1
})
const checkInSeconds = computed(() => (active.value ? Math.max(0, Math.ceil((active.value.deadline - now.value) / 1000)) : 0))

// Isi dialog Akhiri sesi: menit dan poin bila diakhiri sekarang
const exitFocusMin = computed(() => (session.value ? buildSoloEntry(session.value, now.value, END_REASON.MANUAL).focusMin : 0))
const exitPoints = computed(() => (session.value ? calcSoloPoints(exitFocusMin.value, session.value.checkIn) : 0))
const exitText = computed(() => {
  const focusMin = exitFocusMin.value
  if (focusMin < 1) return 'Jika kamu berhenti sebelum 1 menit, sesi ini tidak masuk riwayat dan tidak mendapat poin.'
  if (!session.value?.checkIn) {
    return `Kamu sudah fokus ${focusMin} menit. Menit itu tetap tercatat, tetapi Check-In mati, jadi sesi ini tidak berpoin.`
  }
  if (exitPoints.value === 0) {
    return `Kamu baru fokus ${focusMin} menit. Poin pertama muncul di menit ke-${SOLO_RULES.minutesPerPoint}, jadi sesi ini belum dapat poin.`
  }
  return `Kamu sudah fokus ${focusMin} menit. Menit itu tetap tercatat dan kamu dapat ${exitPoints.value} poin.`
})

// Satu bunyi setiap kali Check-In baru muncul, tidak diulang selama belum dijawab
const soundOn = computed(() => sound.value && Boolean(session.value?.checkIn))
watch(
  () => active.value?.key,
  (key, previous) => {
    if (key && key !== previous && soundOn.value) playCheckInChime()
  },
)

let retryTimer
async function syncAction() {
  if (!isActive() || busy.value || !session.value.pending) return
  clearTimeout(retryTimer)
  const { action, key } = session.value.pending
  busy.value = true
  try {
    const at = await updateSoloSession(session.value.id, action, key)
    if (!isActive()) return
    const next = action === 'jawab' ? answerCheckIn(session.value, key) : skipBreak(session.value, at)
    update({ ...next, pending: null })
  } catch (error) {
    if (!isActive()) return
    if (error.code === 'invalid-argument') {
      update({ ...session.value, pending: null })
      showToast(error.message)
    } else if (error.code !== 'auth/not-signed-in') {
      retryTimer = setTimeout(syncAction, error.retryMs ?? 3000)
    }
  } finally {
    busy.value = false
  }
}

function handleAnswer() {
  if (!active.value || busy.value || session.value.pending) return
  const key = active.value.key
  if (!session.value.verified) return update(answerCheckIn(session.value, key))
  update({ ...session.value, pending: { action: 'jawab', key } })
  return syncAction()
}

function update(next) {
  if (!isActive()) return
  session.value = next
  setSoloSession(next, owner)
}

function handleSkip() {
  if (busy.value || session.value.pending || !isBreak.value) return
  if (!session.value.verified) return update(skipBreak(session.value, read()))
  update({ ...session.value, pending: { action: 'lewati', key: String(segment.value.index + 1) } })
  return syncAction()
}

// Hasil dibawa ke Rangkuman, yang menyimpannya ke database. go = false saat dialog "Waktu habis" tampil dulu.
function endSession(endedAt, endReason, { go = true, missed = null } = {}) {
  if (!isActive()) return
  ended.value = true
  const entry = buildSoloEntry(session.value, endedAt, endReason)
  setSoloSession(null, owner)
  // Sesi di bawah satu menit tidak dicatat supaya riwayat tidak berisi sesi kosong
  if (entry.focusMin < 1) {
    updateSoloSession?.(entry.id, 'batal').catch(() => showToast('Sesi belum ditutup di server. Periksa saat mulai lagi.'))
    showToast('Sesi di bawah 1 menit tidak dicatat.')
    if (go) backToSolo()
    return
  }
  const missedNumber = missed ? getCheckInWindows(session.value).findIndex((window) => window.key === missed.key) + 1 : null
  setSoloResult({ summary: buildSoloSummary(session.value, entry, { missedNumber }), status: 'saving' }, owner)
  if (go) router.replace({ name: 'solo-summary' })
}

// Check-In terlewat (dialog "Waktu habis" dulu) atau keluar tab terlalu lama (langsung ke Rangkuman)
function stopSession(stop) {
  if (!isActive()) return
  if (stop.reason === END_REASON.MISSED_CHECKIN) {
    missedWindow.value = stop.window
    endSession(stop.at, stop.reason, { go: false, missed: stop.window })
    return
  }
  endSession(stop.at, stop.reason)
}

function seeSummary() {
  router.replace(soloStore.result ? { name: 'solo-summary' } : { name: 'solo' })
}

function backToSolo() {
  router.replace({ name: 'solo' })
}

function handleEnd() {
  exitOpen.value = true
}

// Diakhiri lewat tombol maupun navigasi, hasilnya selalu ke Rangkuman supaya tersimpan
function confirmEnd() {
  if (!isActive() || syncing.value) return
  exitOpen.value = false
  const time = read()
  const stop = getStopPoint(session.value, time)
  if (stop) return stopSession(stop)
  endSession(time, END_REASON.MANUAL)
}

// Saat muat ulang, waktu sinkronisasi tidak termasuk waktu di luar tab.
watch(ready, (synced) => {
  if (!synced || !isActive()) return
  const origin = read() - performance.now()
  let resumed = session.value.hiddenAt != null
  for (const { visible, at } of visibilityLog) {
    const time = Math.round(origin + at)
    if (!visible) update(hideSession(session.value, time))
    else if (session.value.hiddenAt != null) {
      recordReturn(time, resumed)
      resumed = false
    }
  }
  visibilityLog.length = 0
})

watch(now, (time) => {
  if (!isActive() || !ready.value || busy.value || session.value.pending) return
  const stop = getStopPoint(session.value, time)
  if (stop) {
    stopSession(stop)
    return
  }
  if (session.value.absences) update({ ...session.value, absences: null })
  if (position.value?.done) {
    if (soundOn.value) playFinishChime()
    endSession(position.value.endAt, END_REASON.COMPLETED)
  }
})

// Navigasi keluar selama sesi aktif minta konfirmasi dulu, seperti Arena
onBeforeRouteLeave(() => {
  if (!isActive()) return true
  exitOpen.value = true
  return false
})

// Tab lain mengambil alih atau mengakhiri sesi ini (lewat event storage di soloStore)
watch(
  () => soloStore.session,
  (stored) => {
    if (!isActive()) return
    if (stored && stored.tabId === TAB_ID) return
    handedOff = true
    if (stored) {
      showToast('Sesi dilanjutkan di tab lain.')
      router.replace({ name: 'dashboard' })
      return
    }
    showToast('Sesi sudah berakhir di tab lain.')
    backToSolo()
  },
)

// Keluar tab dan layar tetap menyala

function onHide() {
  if (!isActive()) return
  if (!ready.value) {
    visibilityLog.push({ visible: false, at: performance.now() })
    return
  }
  update(hideSession(session.value, read()))
}

// Jadwal fokus bisa berubah setelah server mengonfirmasi lewati istirahat.
function recordReturn(time, strict = false) {
  const current = session.value
  const next = showSession(current)
  if ((strict || current.checkIn) && time - current.hiddenAt > SOLO_RULES.leaveTabToleranceMs) {
    next.absences = [...(current.absences ?? []), { hiddenAt: current.hiddenAt, until: time }]
  }
  update(next)
}

function onReturn() {
  if (!isActive()) return
  if (!ready.value) {
    visibilityLog.push({ visible: true, at: performance.now() })
    return
  }
  if (session.value.hiddenAt == null) return
  if (session.value.pending) {
    recordReturn(read())
    syncAction()
    return
  }
  const time = read()
  const stop = getStopPoint(session.value, time)
  if (stop) {
    stopSession(stop)
    return
  }
  const awaySec = Math.round(getAwayFocusMs(session.value, time) / 1000)
  update(showSession(session.value))
  if (awaySec < 1) return
  showToast(
    session.value.checkIn
      ? `Kamu keluar tab ${awaySec} detik. Lebih dari ${toleranceSec} detik saat fokus, sesi berhenti.`
      : 'Kamu keluar tab. Sesi tanpa Check-In tetap jalan dan tidak berpoin.',
  )
}

useSessionScreen({ soundOn, onHide, onReturn })

// Peramban hanya menampilkan peringatan bawaan; teks kustom diabaikan
function onBeforeUnload(event) {
  if (!isActive()) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  if (!session.value) {
    router.replace({ name: 'solo' })
    return
  }
  // Tab yang terakhir membuka sesi menjadi pemiliknya; tab lama pindah ke Dasbor.
  // hiddenAt dari tab sebelumnya dinilai di detak pertama.
  update({ ...session.value, tabId: TAB_ID })
  syncAction()
  window.addEventListener('pagehide', onHide)
  window.addEventListener('beforeunload', onBeforeUnload)
})

onBeforeUnmount(() => {
  handedOff = true
  clearTimeout(retryTimer)
  window.removeEventListener('pagehide', onHide)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <main v-if="session && session.pending" class="session__body" role="status">
    <p><AppIcon name="alert" /> Menunggu konfirmasi server. Timer tetap berjalan.</p>
    <AppButton :disabled="busy" @click="syncAction">Coba lagi</AppButton>
  </main>
  <main v-else-if="session && !ready" class="session__body" role="status">
    <p><AppIcon v-if="failed" name="alert" /> {{ failed ? 'Koneksi terputus. Waktu sesi tetap berjalan di server.' : 'Menyinkronkan waktu sesi…' }}</p>
    <AppButton v-if="failed" @click="refreshOffset">Coba lagi</AppButton>
  </main>
  <div v-else-if="session && segment" class="session">
    <header class="session__app-header only-desktop">
      <BrandLogo class="heading-24" />
      <p class="caption-12-semibold session__chip">Belajar mandiri · {{ session.checkIn ? `1 poin per ${SOLO_RULES.minutesPerPoint} mnt` : 'Sesi tanpa poin' }}</p>
    </header>

    <main class="session__body">
      <h1 class="visually-hidden">Sesi Belajar Mandiri</h1>
      <div v-if="failed && !ended" role="status">
        <p><AppIcon name="alert" /> Sinkronisasi terputus. Timer tetap berjalan.</p>
        <AppButton @click="refreshOffset">Coba lagi</AppButton>
      </div>
      <div class="session__chips">
        <p class="caption-12-semibold session__chip">{{ technique.name }}</p>
        <p class="caption-12-semibold session__chip" :class="{ 'session__chip--break': isBreak }">{{ statusText }}</p>
      </div>

      <div class="session__center">
        <TimerRing
          :remaining-ms="position.done ? 0 : position.remainingMs"
          :total-ms="segment.ms"
          :label="isBreak ? 'Istirahat' : 'Fokus'"
          :tone="isBreak ? 'break' : 'focus'"
        >
          dari {{ segment.ms / 60000 }} menit
        </TimerRing>
        <SoundSettings v-if="session.checkIn && !checkInOpen" session />
        <p class="body-14-regular d-body-16-regular session__helper" role="status">{{ helperText }}</p>
      </div>

      <div class="session__bottom">
        <section class="session__rhythm" aria-labelledby="rhythm-title">
          <div class="session__rhythm-head">
            <h2 id="rhythm-title" class="caption-12-semibold">Ritme sesi</h2>
            <p class="caption-13-regular">Sisa {{ formatRemainingDuration(position.done ? 0 : position.sessionRemainingMs) }}</p>
          </div>
          <RhythmBar :items="rhythmItems" :marker="marker" />
          <ul class="session__legend only-mobile">
            <li class="caption-12-regular"><span class="dot dot--focus" />Fokus</li>
            <li v-if="hasBreaks" class="caption-12-regular"><span class="dot dot--break" />Istirahat</li>
          </ul>
        </section>

        <div class="session__actions">
          <AppButton v-if="isBreak" :disabled="busy" class="session__skip" @click="handleSkip">Lewati istirahat</AppButton>
          <AppButton variant="secondary" class="session__end" :disabled="ended || busy" @click="handleEnd">Akhiri sesi</AppButton>
        </div>
      </div>
    </main>

    <CheckInDialog
      v-if="checkInOpen"
      :busy="busy"
      :mode="missedWindow !== null ? 'missed' : 'ask'"
      :seconds-left="checkInSeconds"
      :number="checkInNumber"
      missed-label="Lihat rangkuman"
      @answer="handleAnswer"
      @see-result="seeSummary"
    />
  </div>
  <div v-else class="session session--loading" aria-busy="true">
    <p class="body-16-regular session__muted">Memuat sesi…</p>
  </div>

  <SheetDialog
    v-if="!checkInOpen"
    :open="exitOpen && !ended"
    role="alertdialog"
    labelledby="exit-title"
    describedby="exit-desc"
    @close="exitOpen = false"
  >
    <div class="exit">
      <h2 id="exit-title" class="heading-28">Akhiri sesi sekarang?</h2>
      <p id="exit-desc" class="body-16-regular exit__muted">{{ syncing ? 'Tunggu konfirmasi server sebelum mengakhiri sesi. Timer tetap berjalan.' : exitText }}</p>
      <dl v-if="!syncing" class="exit__facts">
        <div>
          <dt class="caption-12-semibold exit__muted">Waktu fokus</dt>
          <dd class="title-20">{{ exitFocusMin }} mnt</dd>
        </div>
        <div :class="{ exit__muted: exitPoints === 0 }">
          <dt class="caption-12-semibold exit__muted">Poin</dt>
          <dd class="title-20">{{ exitPoints > 0 ? `+${exitPoints}` : 0 }}</dd>
        </div>
      </dl>
      <div class="exit__actions">
        <AppButton size="lg" block data-autofocus @click="exitOpen = false">Lanjut fokus</AppButton>
        <AppButton size="lg" variant="secondary" block :disabled="syncing" @click="confirmEnd">Akhiri sesi</AppButton>
      </div>
      <p class="body-14-regular exit__muted only-desktop">Tekan Esc untuk lanjut fokus.</p>
    </div>
  </SheetDialog>
</template>

<style scoped>
/* Ponsel dan tablet: satu layar tanpa scroll, seperti Arena */
.session {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  height: 100dvh;
  margin-inline: auto;
  padding: var(--page-padding-mobile);
  overflow: hidden;
}

.session--loading {
  align-items: center;
  justify-content: center;
}

.session__muted {
  color: var(--text-secondary);
}

.session__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.session__chips {
  display: flex;
  justify-content: space-between;
  gap: var(--space-8);
}

.session__chip {
  display: flex;
  align-items: center;
  min-height: var(--tap-min);
  color: var(--text-primary);
}

.session__chip--break {
  color: var(--status-success);
}

.session__center {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: var(--space-20);
  min-height: 0;
  /* M12: ring 48 px di bawah chip, sisa ruang di bawah teks bantu */
  padding-top: var(--space-48);
}

.session__helper {
  flex-shrink: 0;
  min-height: 1lh;
  color: var(--text-secondary);
  text-align: center;
}

.session__bottom {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.session__rhythm {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.session__rhythm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--text-secondary);
}

.session__legend {
  display: flex;
  gap: var(--space-16);
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--text-secondary);
}

.session__legend li {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.dot {
  width: var(--space-8);
  height: var(--space-8);
  border-radius: var(--radius-pill);
}

.dot--focus {
  background-color: var(--accent-amber);
}

.dot--break {
  background-color: var(--status-success);
}

.session__actions {
  display: flex;
  gap: var(--space-8);
}

.session__end {
  flex: 1;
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

.exit__facts {
  display: flex;
  width: 100%;
  margin: var(--space-12) 0 0;
  padding: var(--space-16) var(--space-20);
  text-align: left;
  background-color: var(--bg-elevated);
  border-radius: var(--radius-20);
}

.exit__facts > div {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-4);
}

.exit__facts dd {
  margin: 0;
}

.exit__actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  width: 100%;
  margin-top: var(--space-16);
}

/* Desktop D08: header, chip di atas ring, kartu Ritme sesi berisi tombol di bawah */
@media (min-width: 1024px) {
  .session {
    max-width: none;
    padding: 0;
  }

  .session__app-header {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: space-between;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .session__body {
    gap: var(--space-24);
    padding: 0 var(--space-40) var(--space-40);
  }

  .session__chips {
    justify-content: center;
    margin-top: var(--space-24);
  }

  .session__center {
    justify-content: center;
    padding-top: 0;
  }

  .session__bottom {
    flex-direction: row;
    align-items: center;
    gap: var(--space-24);
    padding: var(--space-28);
    background-color: var(--bg-surface);
    border-radius: var(--radius-24);
  }

  .session__rhythm {
    flex: 1;
    min-width: 0;
    padding: 0;
    background: transparent;
  }

  .session__end {
    flex: none;
  }
}

@media (max-height: 760px) {
  .session__center {
    justify-content: center;
    padding-top: 0;
    gap: var(--space-8);
  }

  .session__body {
    gap: var(--space-12);
  }

  .session__app-header {
    height: var(--space-56);
  }

  .session__chips {
    margin-top: 0;
  }
}

@media (max-width: 1023px) and (max-height: 760px) {
  .session {
    padding-block: var(--space-12);
  }

  .session__rhythm {
    padding-block: var(--space-12);
    gap: var(--space-8);
  }
}

@media (min-width: 480px) and (max-width: 1023px) and (max-height: 480px) {
  .session__center {
    flex-direction: row;
  }

  .session__helper {
    flex: 1;
  }
}

@media (min-width: 1024px) and (max-height: 760px) {
  .session__body {
    padding-bottom: var(--space-16);
  }

  .session__bottom {
    padding-block: var(--space-12);
  }
}

@media (max-height: 360px) and (max-width: 1023px) {
  .session {
    max-width: none;
    height: auto;
    min-height: 100dvh;
    overflow: visible;
    padding-block: var(--space-8);
  }

  .session__chip { min-height: auto; }
  .session__body, .session__bottom { gap: var(--space-4); }
  .session__rhythm { padding-block: var(--space-8); }

  .session__body,
  .session__center {
    min-height: min-content;
  }
}
</style>
