<script setup>
// Figma Landing v3 > Visual produk: Arena D03 dengan ponsel M04 (L01), ponsel saja di layar sempit (L02).
// Check-In di ponsel bisa dicoba pengunjung (state 1 sampai 4 di Figma). Angka dari gameRules.js.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ScaledFrame from '@/components/landing/ScaledFrame.vue'
import ArenaScreenDesktop from '@/components/landing/ArenaScreenDesktop.vue'
import CheckInScreenPhone from '@/components/landing/CheckInScreenPhone.vue'
import DevicePhone from '@/components/landing/DevicePhone.vue'
import DeviceTablet from '@/components/landing/DeviceTablet.vue'
import { NORMAL_RULES } from '@/config/gameRules'

const TOTAL_SEC = NORMAL_RULES.defaultDurationMin * 60
const RESPONSE_SEC = NORMAL_RULES.checkIn.responseWindowMs / 1000
const END_SEC = TOTAL_SEC / 2
const START_SEC = END_SEC + 4
const SHEET_DELAY_MS = 1600

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const remainingSec = ref(END_SEC)
const countdown = ref(RESPONSE_SEC)
const sheetOpen = ref(reducedMotion)
const phase = ref('active')
const answeredSec = ref(null)
const announcement = ref('')
const paused = ref(false)
const checkInArea = ref(null)
const inView = ref(false)
const visibleTab = ref(!document.hidden)
let observer

const clock = computed(() => {
  const minutes = Math.floor(remainingSec.value / 60)
  return `${minutes}:${String(remainingSec.value % 60).padStart(2, '0')}`
})
const progress = computed(() => remainingSec.value / TOTAL_SEC)

function tick() {
  countdown.value -= 1
  if (countdown.value > 0) return
  phase.value = 'timeout'
  announcement.value = 'Waktu habis. Di Arena, ini berarti kalah.'
}

// Jeda otomatis tidak boleh membatalkan pilihan Jeda dari pengguna.
const running = computed(() => !reducedMotion && inView.value && visibleTab.value && !paused.value && phase.value === 'active')

watch(running, (active, _, cleanup) => {
  if (!active || (sheetOpen.value && remainingSec.value === END_SEC)) return
  const clockTimer = window.setInterval(() => {
    if (remainingSec.value > END_SEC) remainingSec.value--
    if (remainingSec.value === END_SEC) window.clearInterval(clockTimer)
  }, 1000)
  const timer = window.setTimeout(() => { sheetOpen.value = true }, SHEET_DELAY_MS)
  cleanup(() => {
    window.clearTimeout(timer)
    window.clearInterval(clockTimer)
  })
})

watch(() => running.value && sheetOpen.value, (active, _, cleanup) => {
  if (!active) return
  const timer = window.setInterval(tick, 1000)
  cleanup(() => window.clearInterval(timer))
})

function answer() {
  if (phase.value !== 'active') return
  paused.value = false
  // Selisih hitung mundur, jadi waktu saat dijeda tidak ikut terhitung
  answeredSec.value = reducedMotion ? null : RESPONSE_SEC - countdown.value
  phase.value = 'recorded'
  announcement.value = answeredSec.value === null ? 'Tercatat. Kamu aman.' : `Tercatat dalam ${answeredSec.value} detik. Kamu aman.`
}

function retry() {
  announcement.value = ''
  countdown.value = RESPONSE_SEC
  answeredSec.value = null
  phase.value = 'active'
}

function syncVisibility() {
  visibleTab.value = !document.hidden
}

onMounted(() => {
  if (reducedMotion) return
  remainingSec.value = START_SEC
  observer = new IntersectionObserver(([entry]) => {
    inView.value = entry.intersectionRatio >= 0.75
  }, { threshold: 0.75 })
  observer.observe(checkInArea.value)
  document.addEventListener('visibilitychange', syncVisibility)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('visibilitychange', syncVisibility)
})
</script>

<template>
  <div class="preview">
    <p class="visually-hidden">
      Contoh layar Arena: dua pemain online dengan timer {{ NORMAL_RULES.defaultDurationMin }} menit. Check-In di ponsel bisa dicoba,
      jawab dalam {{ RESPONSE_SEC }} detik.
    </p>
    <div class="preview__devices">
      <DeviceTablet class="preview__tablet" aria-hidden="true">
        <ScaledFrame :width="1440" :height="900">
          <ArenaScreenDesktop :clock="clock" :progress="progress" />
        </ScaledFrame>
      </DeviceTablet>
      <DevicePhone class="preview__phone">
        <ScaledFrame :width="390" :height="844">
          <CheckInScreenPhone
            :clock="clock"
            :progress="progress"
            :seconds="countdown"
            :sheet-open="sheetOpen"
            :phase="phase"
            :answered-sec="answeredSec"
            @answer="answer"
            @retry="retry"
          />
        </ScaledFrame>
        <span ref="checkInArea" class="preview__checkin-area" aria-hidden="true" />
      </DevicePhone>
    </div>
    <div class="preview__controls">
      <p class="preview__hint body-14-semibold">
        <i class="preview__dot" aria-hidden="true" />
        <template v-if="phase === 'recorded'">Check-In tercatat. Kamu aman.</template>
        <template v-else-if="phase === 'timeout'">Waktu habis. Coba lagi di ponsel.</template>
        <template v-else-if="paused">Simulasi dijeda.</template>
        <template v-else-if="!sheetOpen">Tunggu Check-In muncul di ponsel.</template>
        <template v-else>Tekan “Masih fokus” dalam {{ RESPONSE_SEC }} detik.</template>
      </p>
      <button
        v-if="!reducedMotion"
        :class="{ 'preview__pause--hidden': phase !== 'active' || !sheetOpen }"
        type="button"
        class="preview__pause body-14-semibold"
        :aria-pressed="paused"
        @click="paused = !paused"
      >
        {{ paused ? 'Lanjutkan' : 'Jeda' }}
      </button>
    </div>
    <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
  </div>
</template>

<style scoped>
/* Ponsel saja (L02) */
.preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-16);
}

.preview__devices {
  --timer-center: 50% 38%;
  background: radial-gradient(ellipse 56% 60% at var(--timer-center),
    color-mix(in srgb, var(--accent-amber) 12%, transparent), transparent);
  display: flex;
  justify-content: center;
  width: 100%;
  padding-block: var(--space-8);
}

.preview__tablet {
  display: none;
}

.preview__phone {
  width: min(300px, 80%);
}

.preview__checkin-area {
  position: absolute;
  inset: 60% 0 0;
  pointer-events: none;
}

.preview__pause--hidden {
  visibility: hidden;
}

.preview__controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-8);
}

.preview__pause {
  display: inline-flex;
  align-items: center;
  min-width: 112px;
  justify-content: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-20);
  background: none;
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
}

.preview__pause:active {
  background-color: var(--bg-pressed);
}

.preview__pause:focus-visible {
  outline: var(--focus-ring-width) solid var(--text-primary);
  outline-offset: var(--focus-ring-offset);
}

@media (prefers-reduced-motion: no-preference) {
  .preview__pause {
    transition: background-color var(--motion-fast) var(--ease-out);
  }
}

@media (hover: hover) {
  .preview__pause:hover {
    background-color: var(--bg-elevated);
  }
}

.preview__hint {
  display: inline-flex;
  align-items: center;
  gap: var(--space-8);
  margin: 0;
  min-height: var(--tap-min);
  text-wrap: pretty;
}

.preview__dot {
  width: var(--space-8);
  height: var(--space-8);
  flex-shrink: 0;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
}

/* Tablet berisi layar Arena desktop, ponsel berdiri di depan sudut kanan bawahnya (L01) */
@media (min-width: 640px) {
  .preview {
    align-items: flex-start;
  }

  .preview__controls {
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--space-16);
    justify-content: flex-start;
  }

  .preview__devices {
    --timer-center: 47% 44%;
    position: relative;
    display: block;
    padding-block: 0 9%;
  }

  .preview__tablet {
    display: block;
    width: 94%;
  }

  .preview__phone {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 30%;
    /* Ponsel berada di depan tablet: satu-satunya bayangan di hero, penanda lapisan */
    filter: drop-shadow(var(--shadow-menu));
  }
}

/* Parallax kecil di hero: ponsel naik lebih cepat dari tablet, jadi terasa dua lapisan.
   --hero-p (0 sampai 1) diisi LandingView saat menggulir; hanya transform, mati saat kurangi gerakan. */
@media (min-width: 640px) and (prefers-reduced-motion: no-preference) {
  .preview__tablet {
    transform: translateY(calc(var(--hero-p, 0) * 8px));
  }

  .preview__phone {
    transform: translateY(calc(var(--hero-p, 0) * -16px));
  }
}
</style>
