<script setup>
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: menang M09·D06 (+ M09p·D06p), kalah M15·D10 (+ M19b·D14b, M25·D25), seri M16·D11, versi tamu sama.
// Popup Notes pemenang M15n·D10n·M19·D14·M25n·D25n; teks tambahan di keputusan-aturan.md bagian 10.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RoomStatusScreen from '@/components/lobby/RoomStatusScreen.vue'
import TierBadge from '@/components/profile/TierBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import { useTierProgress } from '@/composables/useTierProgress'
import { usePlayerNames } from '@/composables/usePlayerNames'
import { showToast } from '@/composables/useToast'
import { canReadNotes, getBattleEnd, getCheckInWindows, getOpponentUid, getOutcomeFor, getRoomRules, isPlayer } from '@/domain/referee'
import { roomTag } from '@/lib/roomLabel'
import { ERROR_CODES, applyPoints, createRoom, getProfile, readRoom } from '@/services'
import { authStore } from '@/stores/authStore'

const props = defineProps({
  id: { type: String, required: true },
})

const route = useRoute()
const router = useRouter()
const { names, load: loadName } = usePlayerNames()

const uid = authStore.user.uid
const room = ref(null)
const pointsAfter = ref(null)
const delta = ref(null)
const loadingPoints = ref(false)
const issue = ref('')
const notesOpen = ref(false)
const creating = ref(false)

const rules = computed(() => getRoomRules(room.value))
const result = computed(() => room.value?.result ?? null)
const outcome = computed(() => (room.value ? getOutcomeFor(room.value, uid) : null))
const opponentUid = computed(() => (room.value ? getOpponentUid(room.value, uid) : null))
const opponentName = computed(() => names[opponentUid.value] || 'Lawan')
const winnerName = computed(() => names[result.value?.winnerUid] || 'Pemenang')
const toleranceSec = computed(() => rules.value.disconnectToleranceMs / 1000)
const awardsPoints = computed(() => rules.value.awardsPoints)

const title = computed(() => ({ win: 'Kamu menang', loss: 'Kamu kalah', draw: 'Seri' })[outcome.value] ?? '')
// Status tidak boleh hanya warna (aturan keras 7): ikon yang sama dengan label Aturan di Landing
const titleIcon = computed(() => ({ win: 'check', loss: 'cross', draw: 'minus' })[outcome.value] ?? 'minus')

const description = computed(() => {
  const value = result.value
  if (!value) return ''
  const nth = (value.checkInIndex ?? 0) + 1
  if (outcome.value === 'draw') {
    if (value.reason === 'missed_checkin') return `Kalian berdua melewatkan Check-In ke-${nth}.`
    if (value.reason === 'disconnect') return `Kalian berdua terputus lebih dari ${toleranceSec.value} detik.`
    return 'Timer habis, kalian berdua lolos semua Check-In. Tidak ada Notes yang dijalankan.'
  }
  const won = outcome.value === 'win'
  if (value.reason === 'missed_checkin') return won ? `Lawan tidak menjawab Check-In ke-${nth}.` : `Kamu tidak menjawab Check-In ke-${nth}.`
  if (value.reason === 'disconnect') {
    return won ? `Lawan terputus lebih dari ${toleranceSec.value} detik.` : `Koneksi kamu terputus lebih dari ${toleranceSec.value} detik.`
  }
  return won ? `${opponentName.value} keluar dari Arena.` : 'Kamu keluar dari Arena.'
})

// Notes pemenang hanya untuk yang kalah, dan hanya bila rules mengizinkan membacanya
const winnerNotes = computed(() => {
  if (!room.value || outcome.value !== 'loss') return ''
  return canReadNotes(room.value, uid, result.value.winnerUid) ? room.value.notes?.[result.value.winnerUid] ?? '' : ''
})

const tier = useTierProgress(computed(() => pointsAfter.value ?? 0))

const summary = computed(() => {
  if (!room.value) return null
  const end = result.value.at
  const opened = getCheckInWindows(room.value).filter((window) => window.openAt <= end)
  const answered = opened.filter((window) => {
    const at = room.value.responses?.[uid]?.[window.index]
    return typeof at === 'number' && at <= window.deadline
  }).length
  return { duration: room.value.meta.durationMin, answered, total: opened.length }
})

// Keterangan poin sesuai aturan anti farming di calcBattlePoints
const pointsNote = computed(() => {
  if (!room.value || !awardsPoints.value) return ''
  const firstCheckIn = getCheckInWindows(room.value)[0]
  if (!firstCheckIn || result.value.at < firstCheckIn.openAt) return 'Duel berakhir sebelum Check-In pertama, jadi tidak ada poin.'
  if (result.value.at < getBattleEnd(room.value)) return 'Poin sebanding dengan menit yang sudah berjalan.'
  return ''
})

// Poin dicatat sekali per room. Bila sudah tercatat (refresh), ambil dari profil.
async function recordPoints(id) {
  if (!awardsPoints.value || loadingPoints.value || inactive(id)) return
  loadingPoints.value = true
  try {
    const [entry, profile] = await Promise.all([
      applyPoints(id).catch(() => null),
      getProfile(uid).catch(() => null),
    ])
    if (inactive(id)) return
    if (profile) pointsAfter.value = profile.points
    delta.value = entry?.delta ?? (profile?.lastMatch?.roomId === id ? profile.lastMatch.delta : null)
  } finally {
    loadingPoints.value = false
  }
}

async function createAgain() {
  if (creating.value) return
  creating.value = true
  try {
    const mode = room.value?.meta.mode
    const roomId = await createRoom({ durationMin: room.value.meta.durationMin, mode })
    await router.push({ name: 'lobby', params: { id: roomId }, query: mode ? { mode } : {} })
  } catch {
    showToast('Room gagal dibuat. Coba lagi.')
  } finally {
    creating.value = false
  }
}

// Hasil sudah final. Baca sekali dan ulangi hanya jika koneksi gagal.
const problem = ref(null)
const reading = ref(false)
const controller = new AbortController()
const inactive = (id) => controller.signal.aborted || id !== props.id || authStore.user?.uid !== uid
let retryTimer

async function loadResult() {
  clearTimeout(retryTimer)
  const id = props.id
  if (inactive(id) || reading.value) return
  reading.value = true
  let value
  try {
    value = await readRoom(id, controller.signal)
  } catch (error) {
    if (inactive(id) || error.code === ERROR_CODES.NOT_SIGNED_IN) return
    if (error.code === ERROR_CODES.NOT_FOUND || error.code === ERROR_CODES.PERMISSION_DENIED) {
      problem.value = error.code
      return
    }
    problem.value = 'unavailable'
    issue.value = error.message
    retryTimer = setTimeout(loadResult, error.retryMs ?? 3000)
    return
  } finally {
    reading.value = false
  }
  if (inactive(id)) return
  if (!value || !isPlayer(value, uid)) {
    problem.value = value ? ERROR_CODES.PERMISSION_DENIED : ERROR_CODES.NOT_FOUND
    return
  }
  if (!value.result) {
    return router.replace({ name: value.battle ? 'arena' : 'lobby', params: { id }, query: route.query })
  }
  problem.value = null
  room.value = value
  loadName(value.meta.hostUid)
  loadName(value.guestUid)
  recordPoints(id)
}

onMounted(loadResult)
onBeforeUnmount(() => {
  controller.abort()
  clearTimeout(retryTimer)
})

// Popup Notes pemenang muncul sekali saat hasil kalah dibuka
watch(winnerNotes, (text, previous) => {
  if (text && !previous) notesOpen.value = true
}, { immediate: true })
</script>

<template>
  <div v-if="result" class="result" :class="`result--${outcome}`">
    <header class="result__header">
      <BrandLogo class="heading-24 only-desktop" />
      <p class="caption-12-semibold result__chip">Room {{ roomTag(id) }} · {{ room.meta.durationMin }} menit</p>
    </header>

    <main class="result__body">
      <section class="result__banner" aria-labelledby="result-title">
        <h1 id="result-title" class="heading-40 d-display-56 result__tone result__title">
          <AppIcon :name="titleIcon" class="result__title-icon" />{{ title }}
        </h1>
        <p class="body-16-regular result__muted">{{ description }}</p>

        <div class="result__points">
          <template v-if="awardsPoints">
            <p :class="{ skeleton: loadingPoints && delta === null }" class="angka-hero-m d-angka-hero-l result__points-value">{{ delta === null ? '–' : delta > 0 ? `+${delta}` : '0' }}</p>
            <p class="caption-12-semibold result__muted">{{ delta !== null ? 'Poin didapat' : loadingPoints ? 'Memuat poin…' : 'Poin belum bisa dimuat' }}</p>
            <AppButton v-if="delta === null && !loadingPoints" variant="secondary" @click="recordPoints(id)">Muat ulang poin</AppButton>
            <p v-if="summary?.total" class="only-mobile body-14-regular result__muted">
              Check-In dijawab · {{ summary.answered }} dari {{ summary.total }}
            </p>
            <p v-if="pointsNote" class="caption-13-regular result__muted result__points-note">{{ pointsNote }}</p>
          </template>
          <!-- Mode demo tanpa poin: angka utama diganti Check-In yang dijawab supaya layar tetap punya fokus -->
          <template v-else>
            <p v-if="summary?.total" class="angka-hero-m d-angka-hero-l result__points-value">{{ summary.answered }}/{{ summary.total }}</p>
            <p v-if="summary?.total" class="caption-12-semibold result__muted">Check-In dijawab</p>
            <p v-else-if="summary" class="body-16-regular result__muted">Duel berakhir sebelum Check-In pertama.</p>
            <p class="caption-13-regular result__muted result__points-note">Mode demo, poin tidak dicatat.</p>
          </template>
        </div>
      </section>

      <div class="result__side">
        <section v-if="awardsPoints && pointsAfter !== null" class="result__card" aria-labelledby="tier-label">
          <p id="tier-label" class="caption-12-semibold result__muted">Gelar saat ini</p>
          <div class="result__tier-row">
            <TierBadge :tier="tier.current.id" :size="20" class="only-mobile" />
            <TierBadge :tier="tier.current.id" :size="28" class="only-desktop" />
            <span class="title-20 d-heading-28 result__tier-name">{{ tier.current.name }}</span>
            <span class="body-16-semibold d-title-20">
              {{ pointsAfter }} poin
            </span>
          </div>
          <div class="result__progress" role="progressbar" :aria-valuenow="Math.round(tier.progress * 100)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Progres menuju ${tier.next?.name ?? 'gelar tertinggi'}`">
            <span :style="{ width: `${tier.progress * 100}%` }" />
          </div>
          <p class="body-14-regular d-body-16-regular result__muted">
            {{ tier.next ? `${tier.remaining} poin lagi menuju ${tier.next.name}` : 'Gelar tertinggi sudah kamu raih' }}
          </p>
        </section>

        <section v-if="summary" class="result__card result__summary only-desktop" aria-label="Ringkasan duel">
          <div>
            <p class="caption-12-semibold result__muted">Durasi pilihan</p>
            <p class="title-20">{{ summary.duration }} mnt</p>
          </div>
          <div v-if="awardsPoints && summary.total">
            <p class="caption-12-semibold result__muted">Check-In dijawab</p>
            <p class="title-20">{{ summary.answered }} dari {{ summary.total }}</p>
          </div>
          <div>
            <p class="caption-12-semibold result__muted">Lawan</p>
            <p class="title-20">{{ opponentName }}</p>
          </div>
        </section>

        <section v-if="winnerNotes" class="result__card" aria-labelledby="consequence-label">
          <p id="consequence-label" class="caption-12-semibold result__muted">Konsekuensi dari {{ winnerName }}</p>
          <p class="title-20">{{ winnerNotes }}</p>
        </section>

        <div class="result__actions">
          <AppButton :disabled="creating" :aria-busy="creating" @click="createAgain">{{ creating ? 'Membuat room' : 'Buat room baru' }}</AppButton>
          <AppButton variant="secondary" :to="{ name: 'dashboard' }">Ke Dasbor</AppButton>
        </div>
      </div>
    </main>

    <SheetDialog :open="notesOpen" labelledby="winner-notes-title" describedby="winner-notes-text" @close="notesOpen = false">
      <div class="winner-notes">
        <p class="caption-12-semibold winner-notes__label">Notes dari pemenang</p>
        <h2 id="winner-notes-title" class="heading-28">{{ winnerName }} menang</h2>
        <p id="winner-notes-text" class="title-20 winner-notes__text">{{ winnerNotes }}</p>
        <p class="body-16-regular result__muted">Ditulis {{ winnerName }} sebelum duel dimulai.</p>
        <AppButton size="lg" block class="winner-notes__action" data-autofocus @click="notesOpen = false">Oke, aku jalankan</AppButton>
        <p class="body-14-regular result__muted only-desktop">Tekan Enter atau klik tombol</p>
      </div>
    </SheetDialog>
  </div>

  <RoomStatusScreen
    v-else-if="problem === 'unavailable'"
    label="Hasil duel"
    title="Hasil belum bisa dimuat"
    :description="(issue || 'Koneksi bermasalah.') + ' Kami akan mencoba lagi secara otomatis.'"
    :busy="reading"
    :primary-label="reading ? 'Memuat hasil…' : 'Coba lagi'"
    @primary="loadResult"
  />
  <RoomStatusScreen
    v-else-if="problem"
    label="Hasil duel"
    :title="problem === ERROR_CODES.NOT_FOUND ? 'Room tidak ditemukan' : 'Kamu tidak punya akses'"
    :description="problem === ERROR_CODES.NOT_FOUND ? 'Periksa kembali tautan room.' : 'Hasil hanya bisa dilihat oleh kedua pemain.'"
  />
  <div v-else class="result result--loading" aria-busy="true">
    <p class="body-16-regular result__muted">Memuat hasil…</p>
  </div>
</template>

<style scoped>
/* Ponsel dan tablet */
.result {
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  min-height: 100dvh;
  margin-inline: auto;
  padding: var(--page-padding-mobile);
  color: var(--text-primary);
}

.result--loading {
  align-items: center;
  justify-content: center;
}

.result__muted {
  color: var(--text-secondary);
}

.result--win .result__tone {
  color: var(--status-success);
}

.result--loss .result__tone {
  color: var(--status-danger);
}

.result__title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-12);
}

/* Ikon mengikuti tinggi huruf judul, jadi ikut berubah di desktop */
.result__title-icon {
  width: 0.7em;
  height: 0.7em;
}

.result__header {
  display: flex;
  justify-content: center;
}

.result__chip {
  display: flex;
  align-items: center;
  min-height: var(--tap-min);
}

.result__body {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.result__banner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-8);
  margin-top: var(--space-24);
  text-align: center;
}

.result__points {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  margin-top: var(--space-20);
}

.result__points-note {
  max-width: var(--form-width);
  text-align: center;
  text-wrap: balance;
}

.result--win .result__points-value {
  color: var(--accent-amber);
}

.result__side {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-16);
  margin-top: var(--space-20);
}

.result__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.result__tier-row {
  display: flex;
  align-items: center;
  gap: var(--space-8);
}

.result__tier-name {
  flex: 1;
}

.result__progress {
  height: var(--space-8);
  overflow: hidden;
  background-color: var(--line-subtle);
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
}

.result__progress span {
  display: block;
  height: 100%;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
}

.result__actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin-top: auto;
  padding-top: var(--space-12);
}

.winner-notes {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-8);
  text-align: center;
}

.winner-notes__label {
  color: var(--accent-amber);
}

.winner-notes__text {
  width: 100%;
  margin-top: var(--space-8);
  padding: var(--space-20);
  background-color: var(--bg-elevated);
  border-radius: var(--radius-20);
}

.winner-notes__action {
  margin-top: var(--space-16);
}

/* Desktop: panel hasil kiri, kartu di kanan */
@media (min-width: 1024px) {
  .result {
    max-width: none;
    min-height: 100dvh;
    padding: 0;
  }

  .result__header {
    flex-shrink: 0;
    align-items: center;
    justify-content: space-between;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .result__body {
    flex-direction: row;
    gap: var(--space-24);
    min-height: 0;
    padding: 0 var(--space-40) var(--space-40);
  }

  .result__banner {
    flex: 0 1 var(--panel-result-width);
    align-items: flex-start;
    justify-content: center;
    gap: var(--space-12);
    margin: 0;
    padding: var(--space-56);
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
    text-align: left;
  }

  .result__points-note {
    text-align: left;
  }

  .result__points {
    align-items: flex-start;
    margin-top: var(--space-32);
  }

  .result__side {
    justify-content: center;
    gap: var(--space-24);
    min-width: 0;
    margin: 0;
    overflow-y: auto;
  }

  .result__card {
    gap: var(--space-16);
    padding: var(--space-32);
    border-radius: var(--radius-28);
  }

  .result__tier-row {
    gap: var(--space-12);
  }

  .result__summary {
    flex-direction: row;
  }

  .result__summary > div {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-4);
  }

  .result__actions {
    flex-direction: row;
    margin-top: 0;
    padding-top: 0;
  }
}
</style>
