<script setup>
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: M10 Belajar Mandiri, M11 Pemilihan Teknik, D07 keduanya dalam satu layar.
// Di ponsel step menentukan bagian yang tampil; di desktop keduanya selalu tampil.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import TechniquePicker from '@/components/solo/TechniquePicker.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { readSoundPreference, saveSoundPreference, unlockSound } from '@/composables/useCheckInSound'
import { seedSoloClock, useServerClock } from '@/composables/useServerClock'
import { SOLO_RULES } from '@/config/gameRules'
import { END_REASON, buildSegments, createSession, formatDuration, getPlanMs, getTechnique, summarizeSolo } from '@/domain/solo'
import { showToast } from '@/composables/useToast'
import { listSoloSessions, startSoloSession } from '@/services'
import { setSoloSession, soloStore } from '@/stores/soloStore'

defineProps({
  step: { type: String, default: 'overview', validator: (value) => ['overview', 'technique'].includes(value) },
})

const router = useRouter()
const owner = soloStore.owner
let disposed = false
onBeforeUnmount(() => { disposed = true })
const isDesktop = useIsDesktop()
const { now } = useServerClock()

const entries = ref({})
const loading = ref(true)
const loadError = ref('')
const summary = computed(() => summarizeSolo(entries.value, now.value))

const techniqueId = ref(SOLO_RULES.defaultTechniqueId)
const blockMin = ref(SOLO_RULES.defaultBlockMin)
const checkIn = ref(SOLO_RULES.checkInDefault)
const sound = ref(readSoundPreference(SOLO_RULES.checkInSoundDefault))
watch(sound, saveSoundPreference)
const customized = computed(() => techniqueId.value !== SOLO_RULES.defaultTechniqueId ||
  blockMin.value !== SOLO_RULES.defaultBlockMin || checkIn.value !== SOLO_RULES.checkInDefault)
const responseSec = SOLO_RULES.checkIn.responseWindowMs / 1000
const toleranceSec = SOLO_RULES.leaveTabToleranceMs / 1000

const END_LABELS = {
  [END_REASON.COMPLETED]: 'Selesai',
  [END_REASON.MANUAL]: 'Diakhiri',
  [END_REASON.MISSED_CHECKIN]: 'Lewat Check-In',
  [END_REASON.LEFT_TAB]: 'Keluar tab',
}
// Sesi lama belum punya alasan berakhir
function endLabel(entry) {
  return END_LABELS[entry.endReason] ?? (entry.completed ? 'Selesai' : 'Dihentikan')
}
const pointsChip = computed(() => checkIn.value ? `1 poin per ${SOLO_RULES.minutesPerPoint} mnt` : 'Sesi tanpa poin')

const totalText = computed(() => formatDuration(getPlanMs(buildSegments(getTechnique(techniqueId.value), blockMin.value))))

const dateFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })
const historyRows = computed(() =>
  summary.value.recent.map((entry) => ({
    id: entry.id,
    name: getTechnique(entry.technique)?.name ?? entry.technique,
    meta: [
      dateFormat.format(entry.endedAt),
      endLabel(entry),
      entry.points > 0 ? `+${entry.points} poin` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    focus: `${entry.focusMin} mnt`,
  })),
)

const starting = ref(false)
const conflict = ref(null)

async function startSession(choice = {}) {
  if (starting.value) return
  starting.value = true
  // Dipanggil di dalam klik supaya peramban mengizinkan bunyi Check-In nanti
  if (checkIn.value && sound.value) unlockSound()
  try {
    const options = { technique: techniqueId.value, checkIn: checkIn.value, blockMin: blockMin.value }
    const result = await startSoloSession({ ...options, ...choice })
    if (disposed || owner !== soloStore.owner) return
    if (result.conflict) {
      conflict.value = result
      if (choice.resume || choice.replace) showToast('Sesi berubah. Periksa lagi sebelum melanjutkan.')
      return
    }
    conflict.value = null
    const { id, startedAt, checkIns } = result
    seedSoloClock(id, result.serverNow ?? startedAt)
    const session = createSession({
      id, techniqueId: result.technique ?? options.technique,
      blockMin: result.blockMin ?? options.blockMin, checkIn: result.checkIn ?? options.checkIn,
      serverSchedule: checkIns, sound: sound.value, now: startedAt,
    })
    Object.assign(session.starts, result.starts)
    Object.assign(session.answered, result.answered)
    setSoloSession(session, owner)
    router.push({ name: 'solo-session' })
  } catch (error) {
    if (!disposed && owner === soloStore.owner) showToast(error.message || 'Sesi gagal dimulai. Coba lagi.')
  } finally {
    starting.value = false
  }
}

async function loadHistory() {
  loading.value = true
  loadError.value = ''
  try {
    entries.value = await listSoloSessions()
  } catch (error) {
    loadError.value = ['unavailable', 'rate-limited'].includes(error.code) ? error.message : 'Riwayat gagal dimuat.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  // Sesi yang masih berjalan di tab ini (misalnya setelah refresh) dilanjutkan
  if (soloStore.session) {
    router.replace({ name: 'solo-session' })
    return
  }
  // Rangkuman yang belum tersimpan dibuka lagi supaya menit fokusnya tidak hilang
  if (soloStore.result && soloStore.result.status !== 'saved') {
    router.replace({ name: 'solo-summary' })
    return
  }
  loadHistory()
})
</script>

<template>
  <div class="solo" :class="`solo--${step}`">
    <header class="solo__app-header only-desktop">
      <BrandLogo class="heading-24" />
      <p class="caption-12-semibold solo__chip">Belajar mandiri · {{ pointsChip }}</p>
    </header>

    <main class="solo__body" :data-defer-update="starting || customized ? '' : undefined">
      <!-- M10 · panel kiri D07 -->
      <section class="solo__overview" aria-labelledby="solo-title">
        <div class="solo__top only-mobile">
          <RouterLink :to="{ name: 'dashboard' }" class="solo__icon-button" aria-label="Kembali ke Dasbor">
            <AppIcon name="back" />
          </RouterLink>
          <p class="solo__chip body-16-semibold">Belajar Mandiri</p>
          <p class="solo__chip caption-12-semibold">{{ pointsChip }}</p>
        </div>
        <RouterLink :to="{ name: 'dashboard' }" class="solo__icon-button solo__icon-button--panel only-desktop" aria-label="Kembali ke Dasbor">
          <AppIcon name="back" />
        </RouterLink>

        <div class="solo__intro">
          <h1 id="solo-title" class="heading-28 d-heading-48">Belajar tanpa lawan</h1>
          <p class="body-16-regular solo__muted">
            Dengan Check-In aktif, setiap {{ SOLO_RULES.minutesPerPoint }} menit fokus memberi 1 poin untuk gelarmu.
          </p>
        </div>

        <dl class="solo__stats" :class="{ 'loading-data': loading }" :aria-busy="loading">
          <div class="solo__stat">
            <dt class="caption-13-regular solo__muted">Hari ini</dt>
            <dd class="heading-24 d-angka-stat">{{ loadError ? '–' : summary.todayMin + ' mnt' }}</dd>
          </div>
          <div class="solo__stat">
            <dt class="caption-13-regular solo__muted">Minggu ini</dt>
            <dd class="heading-24 d-angka-stat">{{ loadError ? '–' : summary.weekMin + ' mnt' }}</dd>
          </div>
          <div class="solo__stat">
            <dt class="caption-13-regular solo__muted">
              <span class="only-mobile">Sesi selesai</span>
              <span class="only-desktop">Sesi</span>
            </dt>
            <dd class="heading-24 d-angka-stat">{{ loadError ? '–' : summary.completedCount }}</dd>
          </div>
        </dl>

        <section class="solo__history" aria-labelledby="history-title" :aria-busy="loading">
          <h2 id="history-title" class="caption-12-semibold solo__muted">Riwayat</h2>
          <div v-if="loading" aria-hidden="true" class="solo__history-row">
            <span class="skeleton body-16-semibold">Sesi belajar mandiri</span>
            <span class="skeleton body-16-semibold">25 mnt</span>
          </div>
          <div v-else-if="loadError" class="solo__error" role="alert">
            <p class="body-16-semibold">{{ loadError }}</p>
            <button type="button" class="solo__retry body-14-semibold" @click="loadHistory">Coba lagi</button>
          </div>
          <template v-else-if="historyRows.length === 0">
            <p class="body-16-semibold">Belum ada sesi mandiri.</p>
            <p class="caption-13-regular d-body-14-regular solo__muted">Sesi yang selesai muncul di sini dengan teknik dan durasinya.</p>
          </template>
          <ul v-else class="solo__history-list">
            <li v-for="row in historyRows" :key="row.id" class="solo__history-row">
              <span class="solo__history-text">
                <span class="body-16-semibold">{{ row.name }}</span>
                <span class="caption-13-regular solo__muted">{{ row.meta }}</span>
              </span>
              <span class="body-16-semibold">{{ row.focus }}</span>
            </li>
          </ul>
        </section>

        <AppButton block class="solo__cta only-mobile" :to="{ name: 'solo-technique' }">Pilih teknik belajar</AppButton>
      </section>

      <!-- M11 · kolom kanan D07 -->
      <section class="solo__technique" aria-labelledby="technique-title">
        <div class="solo__top only-mobile">
          <RouterLink :to="{ name: 'solo' }" class="solo__icon-button" aria-label="Kembali ke Belajar Mandiri">
            <AppIcon name="back" />
          </RouterLink>
          <p class="solo__chip body-16-semibold">Teknik belajar</p>
          <p class="solo__chip caption-12-semibold">{{ pointsChip }}</p>
        </div>

        <div class="solo__intro solo__intro--technique">
          <component :is="isDesktop ? 'h2' : 'h1'" id="technique-title" class="heading-28 d-heading-40">Pilih cara fokusmu</component>
        </div>

        <TechniquePicker v-model="techniqueId" v-model:block-min="blockMin" />

        <div class="solo__setting">
          <div class="solo__setting-text">
            <p id="checkin-setting" class="body-16-bold">Check-In acak</p>
            <p id="checkin-setting-desc" class="caption-13-regular solo__muted">
              <template v-if="checkIn">Jawab dalam {{ responseSec }} detik. Keluar tab lebih dari {{ toleranceSec }} detik saat fokus menghentikan sesi.</template>
              <template v-else>Aktifkan Check-In untuk mendapatkan poin.</template>
            </p>
          </div>
          <AppSwitch v-model="checkIn" labelledby="checkin-setting" describedby="checkin-setting-desc" />
        </div>

        <div v-if="checkIn" class="solo__setting">
          <div class="solo__setting-text">
            <p id="sound-setting" class="body-16-bold">Suara Check-In</p>
            <p id="sound-setting-desc" class="caption-13-regular solo__muted">Bunyi saat Check-In muncul dan sesi selesai.</p>
          </div>
          <AppSwitch v-model="sound" labelledby="sound-setting" describedby="sound-setting-desc" />
        </div>

        <div class="solo__footer">
          <p class="solo__total">
            <span class="solo__muted">
              <span class="only-mobile body-14-regular">Total sesi</span>
              <span class="only-desktop caption-12-semibold">Total sesi</span>
            </span>
            <span class="body-14-semibold d-heading-24">{{ totalText }}</span>
          </p>
          <AppButton class="solo__start" :disabled="starting" @click="startSession()">Mulai sesi</AppButton>
        </div>
      </section>
    </main>
    <SheetDialog :open="Boolean(conflict)" labelledby="resume-title" :dismissible="!starting" @close="conflict = null">
      <div v-if="conflict" class="solo__resume">
        <h2 id="resume-title" class="heading-24">{{ conflict.needsSummary || !conflict.canResume ? 'Sesi lama belum tersimpan' : 'Ada sesi yang belum selesai' }}</h2>
        <p v-if="conflict.startedAt">Dimulai {{ dateFormat.format(conflict.startedAt) }}.</p>
        <p v-if="!conflict.canResume">Jadwal sesi lama hanya ada di perangkat asal. Buka Belajar Mandiri di perangkat itu untuk menyimpan hasilnya.</p>
        <p v-else-if="conflict.needsSummary">Waktu sesi atau batas Check-In sudah lewat. Buka hasilnya di sini untuk menyimpan menit fokus sesuai jadwal semula.</p>
        <p v-else>Jika dilanjutkan di sini, timer tetap mengikuti jadwal semula dan perangkat sebelumnya berhenti.</p>
        <p>Mengganti sesi akan menghapus progres yang belum tersimpan.</p>
        <AppButton v-if="conflict.canResume" :disabled="starting" @click="startSession({ resume: conflict.conflict })">
          {{ conflict.needsSummary ? 'Buka hasil sesi' : 'Lanjutkan di sini' }}
        </AppButton>
        <AppButton variant="secondary" danger :disabled="starting" @click="startSession({ replace: conflict.conflict })">Ganti dengan sesi baru</AppButton>
        <AppButton variant="secondary" :data-autofocus="conflict.canResume ? undefined : true" :disabled="starting" @click="conflict = null">Batal</AppButton>
      </div>
    </SheetDialog>
  </div>
</template>

<style scoped>
.solo__resume {
  display: grid;
  gap: var(--space-16);
}

/* Ponsel dan tablet */
.solo {
  width: 100%;
  max-width: var(--container-tablet);
  min-height: 100dvh;
  margin-inline: auto;
}

.solo__body,
.solo__overview,
.solo__technique {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}

@media (min-width: 640px) and (max-width: 1023px) {
  .solo__body,
  .solo__overview,
  .solo__technique {
    min-height: auto;
  }
}

.solo__overview,
.solo__technique {
  padding: var(--page-padding-mobile);
}

.solo--overview .solo__technique,
.solo--technique .solo__overview {
  display: none;
}

.solo__muted {
  color: var(--text-secondary);
}

.solo__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-20);
}

.solo__chip {
  display: flex;
  align-items: center;
  min-height: var(--tap-min);
}

.solo__icon-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--tap-min);
  height: var(--tap-min);
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
  transition: background-color var(--motion-fast) var(--ease-out);
}

.solo__icon-button:active {
  background-color: var(--bg-pressed);
}

@media (hover: hover) {
  .solo__icon-button:hover {
    background-color: var(--bg-elevated);
  }
}

.solo__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-12);
}

.solo__retry {
  min-height: var(--tap-min);
  padding: 0 var(--space-16);
  background: transparent;
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
}

.solo__retry:active {
  background-color: var(--bg-pressed);
}

.solo__intro {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
  margin-bottom: var(--space-24);
}

.solo__intro--technique {
  margin-bottom: var(--space-20);
}

.solo__stats {
  display: flex;
  margin: 0 0 var(--space-12);
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.solo__stat {
  display: flex;
  flex: 1;
  flex-direction: column-reverse;
  gap: var(--space-4);
  min-width: 0;
}

.solo__stat dd {
  align-self: flex-start;
  margin: 0;
}

.solo__history {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.solo__history-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.solo__history-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-12);
  padding-block: var(--space-12);
}

.solo__history-row + .solo__history-row {
  border-top: var(--line-width) solid var(--bg-pressed);
}

.solo__history-text {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.solo__cta {
  margin-top: auto;
}

.solo__overview .solo__history {
  margin-bottom: var(--space-20);
}

.solo__setting {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  margin-top: var(--space-12);
  padding: var(--space-16);
  background-color: var(--bg-surface);
  border-radius: var(--radius-20);
}

.solo__setting-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.solo__footer {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin-top: auto;
  padding-top: var(--space-28);
}

.solo__total {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.solo__start {
  width: 100%;
}

/* Desktop D07: header 88 px, panel ringkasan kiri, pemilihan teknik kanan */
@media (min-width: 1024px) {
  .solo {
    display: flex;
    flex-direction: column;
    max-width: none;
    min-height: 100dvh;
  }

  .solo__app-header {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: space-between;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .solo__body {
    flex: 1;
    flex-direction: row;
    gap: var(--space-24);
    min-height: 0;
    padding: 0 var(--space-40) var(--space-40);
  }

  .solo--overview .solo__technique,
  .solo--technique .solo__overview {
    display: flex;
  }

  .solo__overview {
    flex: 0 1 var(--panel-solo-width);
    gap: var(--space-20);
    min-width: 0;
    min-height: 0;
    padding: var(--space-40);
    overflow-y: auto;
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
  }

  .solo__icon-button--panel {
    flex-shrink: 0;
    background-color: var(--bg-elevated);
  }

  .solo__intro {
    gap: var(--space-20);
    margin: 0;
  }

  .solo__stats {
    margin: 0;
    padding: var(--space-24);
    background-color: var(--bg-elevated);
  }

  .solo__stat {
    gap: var(--space-8);
  }

  /* Riwayat menempel di bawah panel, tanpa kartu */
  .solo__overview .solo__history {
    gap: var(--space-20);
    margin: auto 0 0;
    padding: 0;
    background: transparent;
  }

  .solo__technique {
    flex: 1;
    gap: clamp(var(--space-12), 1.6vh, var(--space-16));
    min-width: 0;
    min-height: 0;
    padding: 0;
    overflow-y: auto;
  }

  .solo__intro--technique {
    gap: var(--space-16);
  }

  .solo__setting {
    margin: 0;
  }

  .solo__footer {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    padding-top: var(--space-16);
  }

  .solo__total {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
  }

  .solo__start {
    width: auto;
  }
}
</style>
