<script setup>
// Figma: M32 sampai M38, D32, D33 (Rangkuman sesi Belajar Mandiri). State keluar tab belum ada di Figma,
// mengikuti pola M34. Sesi disimpan di sini supaya status menyimpan dan gagal bisa ditampilkan.
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { useTierProgress } from '@/composables/useTierProgress'
import { SOLO_RULES } from '@/config/gameRules'
import { CHECK_IN_STATUS, END_REASON } from '@/domain/solo'
import { ERROR_CODES, getProfile, listSoloSessions, saveSoloSession } from '@/services'
import { authStore } from '@/stores/authStore'
import { setSoloResult, soloStore } from '@/stores/soloStore'

const router = useRouter()
const owner = soloStore.owner
const uid = authStore.user.uid

const result = computed(() => (owner === soloStore.owner ? soloStore.result : null))
const summary = computed(() => result.value?.summary ?? null)
const entry = computed(() => summary.value?.entry ?? null)
const status = computed(() => result.value?.status ?? null)
const pointsAfter = ref(null)
const tier = useTierProgress(computed(() => pointsAfter.value ?? 0))

const toleranceSec = SOLO_RULES.leaveTabToleranceMs / 1000
const minutesPerPoint = SOLO_RULES.minutesPerPoint

const chipText = computed(() => `Belajar mandiri · ${summary.value.techniqueName}`)

// Label merah di atas judul
const labelText = computed(() => {
  if (status.value === 'failed') return 'Gagal menyimpan'
  if (entry.value.endReason === END_REASON.MISSED_CHECKIN) return 'Check-In terlewat'
  if (entry.value.endReason === END_REASON.LEFT_TAB) return 'Keluar tab'
  return null
})

const titleText = computed(() => {
  if (status.value === 'saving') return 'Menyimpan sesi'
  if (status.value === 'failed') return 'Belum tersimpan'
  switch (entry.value.endReason) {
    case END_REASON.COMPLETED:
      return 'Sesi selesai'
    case END_REASON.MANUAL:
      return 'Sesi dihentikan'
    default:
      return 'Sesi berhenti'
  }
})

const descriptionText = computed(() => {
  const { blockMin, missedNumber } = summary.value
  if (status.value === 'saving') return 'Tunggu sebentar. Waktu fokusmu sedang dicatat.'
  if (status.value === 'failed') return result.value.message || 'Waktu fokusmu belum tercatat. Periksa koneksi dan coba lagi.'
  switch (entry.value.endReason) {
    case END_REASON.COMPLETED:
      return blockMin === null ? 'Kamu menyelesaikan semua putaran fokus.' : 'Kamu menyelesaikan satu blok fokus.'
    case END_REASON.MISSED_CHECKIN:
      return `Check-In ke-${missedNumber} tidak dijawab. Menit fokus sebelum itu tetap dihitung.`
    case END_REASON.LEFT_TAB:
      return `Kamu meninggalkan tab lebih dari ${toleranceSec} detik saat fokus. Menit fokus sebelum itu tetap dihitung.`
    default:
      return 'Waktu fokusmu tetap tercatat meski sesi berakhir lebih awal.'
  }
})

const checkInView = computed(() => {
  switch (summary.value.checkInStatus) {
    case CHECK_IN_STATUS.MISSED:
      return { icon: 'cross', text: 'Terlewat', tone: 'danger' }
    case CHECK_IN_STATUS.OFF:
      return { icon: 'minus', text: 'Mati', tone: 'muted' }
    default:
      return { icon: 'check', text: 'Aktif', tone: 'success' }
  }
})

// Kartu Poin didapat: nilai, catatan, dan apakah gelar ditampilkan
const pointsView = computed(() => {
  const points = summary.value.points
  if (status.value === 'saving') return { value: 'Menghitung', note: 'Poin muncul setelah sesi tersimpan.', muted: true }
  if (status.value === 'failed') return { value: 'Belum dihitung', note: 'Poin dihitung setelah sesi berhasil tersimpan.', muted: true }
  if (!entry.value.checkIn) {
    return {
      value: '0',
      note: 'Check-In mati, jadi menit ini tidak jadi poin. Nyalakan Check-In di sesi berikutnya kalau kamu mau poinnya.',
      muted: true,
    }
  }
  if (points === 0) return { value: '0', note: `Poin pertama muncul di menit ke-${minutesPerPoint} fokus.`, muted: true }
  return { value: `+${points}`, note: null, muted: false, showTier: pointsAfter.value !== null }
})

async function loadPoints() {
  try {
    pointsAfter.value = (await getProfile(uid)).points
  } catch {
    // Gelar disembunyikan bila profil gagal dimuat.
  }
}

async function saveAndLoad() {
  const current = entry.value
  if (!current) return
  setSoloResult({ ...result.value, status: 'saving' }, owner)
  // Abaikan balasan lama bila akun, sesi atau status sudah berubah di tab lain.
  const pending = soloStore.result
  try {
    await saveSoloSession(current)
  } catch (error) {
    if (pending !== soloStore.result) return
    const saved = await listSoloSessions().catch(() => ({}))
    if (pending !== soloStore.result) return
    if (!saved[current.id]) {
      const invalid = error.code === ERROR_CODES.INVALID_ARGUMENT
      const message = invalid || error.code === ERROR_CODES.RATE_LIMITED || error.code === 'unavailable'
        ? error.message : 'Waktu fokusmu belum tercatat. Coba simpan lagi.'
      setSoloResult({ ...pending, status: 'failed', invalid, message }, owner)
      return
    }
  }
  if (pending !== soloStore.result) return
  setSoloResult({ ...pending, status: 'saved' }, owner)
  if (summary.value.points > 0) await loadPoints()
}

let leaving = false
function leave(route) {
  leaving = true
  setSoloResult(null, owner)
  router.replace(route)
}

watch(result, (value) => {
  if (!value && owner === soloStore.owner && !leaving) router.replace({ name: 'solo' })
})

onMounted(() => {
  if (!summary.value) {
    router.replace({ name: 'solo' })
    return
  }
  if (status.value === 'saved') {
    if (summary.value.points > 0) loadPoints()
    return
  }
  // Lanjutkan penyimpanan yang terputus saat halaman dimuat ulang.
  if (status.value === 'saving') saveAndLoad()
})
</script>

<template>
  <div v-if="summary" class="summary">
    <header class="summary__header">
      <BrandLogo class="heading-24 only-desktop" />
      <p class="caption-12-semibold summary__chip">{{ chipText }}</p>
    </header>

    <main class="summary__body">
      <section class="summary__result" aria-labelledby="summary-title" :aria-busy="status === 'saving'">
        <div class="summary__banner">
          <p v-if="labelText" class="caption-12-semibold summary__label">{{ labelText }}</p>
          <h1 id="summary-title" class="heading-40 d-display-56">{{ titleText }}</h1>
          <p class="body-16-regular summary__muted" role="status">{{ descriptionText }}</p>
        </div>
        <div class="summary__focus">
          <p class="angka-hero-m d-angka-hero-l summary__accent">{{ entry.focusMin }}</p>
          <p class="caption-12-semibold summary__muted">Menit fokus</p>
        </div>
      </section>

      <div class="summary__side">
        <dl class="summary__card summary__facts">
          <div class="summary__fact">
            <dt class="caption-12-semibold summary__muted">Teknik</dt>
            <dd class="body-16-semibold">{{ summary.techniqueName }}</dd>
          </div>
          <div class="summary__fact">
            <template v-if="summary.blockMin === null">
              <dt class="caption-12-semibold summary__muted">Putaran</dt>
              <dd class="body-16-semibold">{{ summary.round }} dari {{ summary.roundCount }}</dd>
            </template>
            <template v-else>
              <dt class="caption-12-semibold summary__muted">Blok</dt>
              <dd class="body-16-semibold">{{ summary.blockMin }} menit</dd>
            </template>
          </div>
          <div class="summary__fact">
            <dt class="caption-12-semibold summary__muted">Check-In</dt>
            <dd class="body-16-semibold summary__status">
              <AppIcon :name="checkInView.icon" :size="16" :class="`summary__icon--${checkInView.tone}`" />
              <span :class="{ 'summary__danger': checkInView.tone === 'danger' }">{{ checkInView.text }}</span>
            </dd>
          </div>
        </dl>

        <section class="summary__card summary__points" aria-labelledby="points-label">
          <div class="summary__row">
            <p id="points-label" class="caption-12-semibold summary__muted">Poin didapat</p>
            <p class="title-20" :class="pointsView.muted ? 'summary__muted' : 'summary__accent'">{{ pointsView.value }}</p>
          </div>
          <template v-if="pointsView.showTier">
            <div class="summary__row">
              <p class="title-20">{{ tier.current.name }}</p>
              <p class="body-16-semibold">{{ pointsAfter }} poin saat ini</p>
            </div>
            <div
              class="summary__progress"
              role="progressbar"
              :aria-valuenow="Math.round(tier.progress * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="`Progres menuju ${tier.next?.name ?? 'gelar tertinggi'}`"
            >
              <span :style="{ width: `${tier.progress * 100}%` }" />
            </div>
            <p class="body-14-regular summary__muted">
              {{ tier.next ? `${tier.remaining} poin lagi menuju ${tier.next.name}` : 'Gelar tertinggi sudah kamu raih' }}
            </p>
          </template>
          <p v-else-if="pointsView.note" class="body-14-regular summary__muted">{{ pointsView.note }}</p>
        </section>

        <div class="summary__actions">
          <template v-if="status === 'failed'">
            <AppButton v-if="!result.invalid" @click="saveAndLoad">Coba simpan lagi</AppButton>
            <AppButton variant="secondary" @click="leave({ name: 'dashboard' })">Ke Dasbor tanpa menyimpan</AppButton>
          </template>
          <template v-else>
            <AppButton :disabled="status === 'saving'" @click="leave({ name: 'solo-technique' })">Pilih teknik lagi</AppButton>
            <AppButton variant="secondary" :disabled="status === 'saving'" @click="leave({ name: 'dashboard' })">Ke Dasbor</AppButton>
          </template>
        </div>
      </div>
    </main>
  </div>
  <main v-else class="summary-redirect">
    <p role="status" class="body-16-regular">Membuka Belajar Mandiri…</p>
    <RouterLink :to="{ name: 'solo' }" replace class="body-14-semibold">Kembali ke Belajar Mandiri</RouterLink>
  </main>
</template>

<style scoped>
.summary-redirect {
  display: grid;
  place-content: center;
  gap: var(--space-16);
  min-height: 100dvh;
  text-align: center;
}

.summary-redirect a {
  color: var(--accent-amber);
}

/* Ponsel M32: satu kolom, tombol di bawah */
.summary {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  min-height: 100dvh;
  margin-inline: auto;
  padding: var(--space-56) var(--space-20) var(--space-28);
  color: var(--text-primary);
}

.summary__header {
  display: flex;
  align-items: center;
}

.summary__chip {
  display: flex;
  align-items: center;
  min-height: var(--tap-min);
}

.summary__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-12);
  margin-top: var(--space-20);
}

.summary__result {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.summary__banner {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
}

.summary__label,
.summary__danger {
  color: var(--status-danger);
}

.summary__muted {
  color: var(--text-secondary);
}

.summary__accent {
  color: var(--accent-amber);
}

.summary__focus {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.summary__side {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-12);
}

.summary__card {
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.summary__facts {
  display: flex;
  gap: var(--space-8);
  margin: 0;
}

.summary__fact {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.summary__fact dd {
  margin: 0;
}

.summary__status {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.summary__icon--success {
  color: var(--status-success);
}

.summary__icon--danger {
  color: var(--status-danger);
}

.summary__icon--muted {
  color: var(--text-secondary);
}

.summary__points {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.summary__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-8);
}

.summary__progress {
  height: var(--space-8);
  overflow: hidden;
  background-color: var(--line-subtle);
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
}

.summary__progress span {
  display: block;
  height: 100%;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
}

.summary__actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin-top: auto;
  padding-top: var(--space-12);
}

/* Desktop D32: kartu hasil di kiri, poin, ringkasan, dan tombol di kanan */
@media (min-width: 1024px) {
  .summary {
    max-width: none;
    height: 100dvh;
    min-height: 0;
    padding: 0;
  }

  .summary__header {
    flex-shrink: 0;
    justify-content: space-between;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .summary__body {
    flex-direction: row;
    gap: var(--space-24);
    min-height: 0;
    margin-top: 0;
    padding: 0 var(--space-40) var(--space-40);
  }

  .summary__result {
    flex: 0 0 44%;
    justify-content: center;
    gap: var(--space-40);
    padding: var(--space-56);
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
  }

  .summary__banner {
    gap: var(--space-12);
  }

  .summary__side {
    justify-content: center;
    gap: var(--space-24);
    min-width: 0;
  }

  .summary__card {
    padding: var(--space-32);
    border-radius: var(--radius-28);
  }

  .summary__points {
    order: -1;
    gap: var(--space-16);
  }

  .summary__actions {
    flex-direction: row;
    margin-top: 0;
    padding-top: 0;
  }

  .summary__actions > * {
    min-width: calc(var(--space-40) * 6);
  }
}

@media (max-width: 389px) {
  .summary__facts {
    flex-direction: column;
  }

  .summary__fact {
    flex-direction: row;
    justify-content: space-between;
    flex-wrap: wrap;
  }
}
</style>
