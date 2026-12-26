<script setup>
// Salinan M04 · Arena (Check-In) pada kanvas 390 x 844, posisi mengikuti Figma.
// Hanya tombol di sheet yang bisa dipakai; sisanya gambar (aria-hidden). Status diumumkan ArenaPreview.
import AppIcon from '@/components/ui/AppIcon.vue'
import { NORMAL_RULES } from '@/config/gameRules'

const durationMin = NORMAL_RULES.defaultDurationMin

defineProps({
  clock: { type: String, required: true },
  progress: { type: Number, required: true },
  seconds: { type: Number, required: true },
  sheetOpen: { type: Boolean, default: true },
  // active = menunggu jawaban, recorded = sudah dijawab, timeout = waktu habis (Figma L01 v3, state 2 sampai 4)
  phase: { type: String, default: 'active' },
  // Detik sampai dijawab; null bila tidak diukur (kurangi gerakan aktif)
  answeredSec: { type: Number, default: null },
})
defineEmits(['answer', 'retry'])

const players = [
  { initial: 'A', name: 'Kamu', self: true },
  { initial: 'B', name: 'Lawan', self: false },
]
</script>

<template>
  <div class="m04" :class="{ 'm04--sheet': sheetOpen }">
    <div class="m04__players" aria-hidden="true">
      <span v-for="player in players" :key="player.initial" class="m04__chip" :class="{ 'm04__chip--self': player.self }">
        <span class="m04__avatar avatar-s">{{ player.initial }}</span>
        <span class="m04__chip-text">
          <span class="body-14-semibold m04__name">{{ player.name }}</span>
          <span class="caption-12-regular m04__muted">2 Check-In</span>
        </span>
        <i class="m04__dot" />
      </span>
    </div>

    <div class="m04__ring" aria-hidden="true">
      <svg viewBox="0 0 310 310" fill="none">
        <circle cx="155" cy="155" r="150" stroke-width="10" class="m04__track" />
        <circle
          cx="155"
          cy="155"
          r="150"
          stroke-width="10"
          stroke-linecap="round"
          pathLength="100"
          class="m04__progress"
          stroke-dasharray="100 100"
          :stroke-dashoffset="100 - progress * 100"
          transform="rotate(-90 155 155)"
        />
      </svg>
      <span class="m04__ring-center">
        <span class="caption-12-semibold m04__muted">Sisa waktu</span>
        <span class="angka-timer-m">{{ clock }}</span>
        <span class="body-14-regular m04__muted">dari {{ durationMin }} menit</span>
      </span>
    </div>

    <p class="m04__hint caption-13-regular m04__muted" aria-hidden="true">Tetap di tab ini. Jawab Check-In dalam {{ NORMAL_RULES.checkIn.responseWindowMs / 1000 }} detik. Keluar dari Arena dihitung kalah.</p>
    <span class="m04__leave body-14-semibold" aria-hidden="true">Keluar dari Arena</span>

    <div class="m04__trail" aria-hidden="true">
      <span class="m04__trail-head">
        <span class="caption-12-semibold m04__muted">Jejak Check-In</span>
        <span class="caption-13-semibold m04__success">2 dijawab berdua</span>
      </span>
      <span class="m04__trail-track">
        <i class="m04__trail-line" />
        <i class="m04__trail-done" />
        <i class="m04__tick" style="left: 29.5px" />
        <i class="m04__tick" style="left: 95.5px" />
        <i class="m04__now" />
      </span>
      <span class="m04__trail-head">
        <span class="caption-12-semibold m04__muted">Mulai</span>
        <span class="caption-12-regular m04__muted">{{ durationMin }}:00</span>
      </span>
    </div>

    <span class="m04__scrim" />
    <div class="m04__sheet">
      <i class="m04__grabber" />
      <span class="caption-12-semibold m04__amber" aria-hidden="true">Check-In</span>
      <template v-if="phase === 'active'">
        <span class="heading-28" aria-hidden="true">Masih fokus?</span>
        <span class="angka-hero-m m04__amber" aria-hidden="true">{{ seconds }}</span>
        <span class="body-14-regular m04__muted" aria-hidden="true">detik untuk menjawab</span>
      </template>
      <template v-else>
        <span class="m04__title heading-28" aria-hidden="true">
          <AppIcon :name="phase === 'recorded' ? 'check' : 'cross'" :size="28" :class="phase === 'recorded' ? 'm04__success' : 'm04__danger'" />
          {{ phase === 'recorded' ? 'Tercatat' : 'Waktu habis' }}
        </span>
        <span
          v-if="phase === 'timeout' || answeredSec !== null"
          class="angka-hero-m m04__stamp"
          :class="phase === 'recorded' ? 'm04__success' : 'm04__danger'"
          aria-hidden="true"
        >{{ phase === 'recorded' ? answeredSec : 0 }}</span>
        <span class="m04__result body-14-regular m04__muted" aria-hidden="true">
          {{ phase === 'timeout' ? 'Di Arena, ini berarti kalah.' : answeredSec === null ? 'Kamu aman.' : `Tercatat dalam ${answeredSec} detik. Kamu aman.` }}
        </span>
      </template>
      <button
        type="button"
        class="m04__answer body-16-bold"
        :class="{ 'm04__answer--again': phase !== 'active' }"
        :disabled="!sheetOpen"
        @click="phase === 'active' ? $emit('answer') : $emit('retry')"
      >{{ phase === 'active' ? 'Masih fokus' : 'Coba lagi' }}</button>
    </div>
  </div>
</template>

<style scoped>
.m04 {
  position: relative;
  width: 390px;
  height: 844px;
  overflow: hidden;
  background-color: var(--bg-base);
  color: var(--text-primary);
}

.m04__muted {
  color: var(--text-secondary);
}

.m04__amber {
  color: var(--accent-amber);
}

.m04__success {
  color: var(--status-success);
}

.m04__danger {
  color: var(--status-danger);
}

.m04__players {
  position: absolute;
  top: 56px;
  left: 20px;
  display: flex;
  gap: 8px;
  width: 350px;
}

.m04__chip {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 16px 0 6px;
  background-color: var(--bg-surface);
  border: 1.5px solid transparent;
  border-radius: var(--radius-pill);
}

.m04__chip--self {
  border-color: var(--accent-amber);
}

.m04__chip--self .m04__name {
  color: var(--accent-amber);
}

.m04__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background-color: var(--bg-elevated);
  border-radius: var(--radius-pill);
}

.m04__chip-text {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.m04__dot {
  width: 8px;
  height: 8px;
  background-color: var(--status-success);
  border-radius: var(--radius-pill);
}

.m04__ring {
  position: absolute;
  top: 148px;
  left: 40px;
  width: 310px;
  height: 310px;
}

.m04__ring svg {
  position: absolute;
  inset: 0;
}

.m04__track {
  stroke: var(--bg-pressed);
}

.m04__progress {
  stroke: var(--accent-amber);
}

.m04__ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.m04__hint {
  position: absolute;
  top: 478px;
  left: 40px;
  width: 310px;
  margin: 0;
  text-align: center;
}

.m04__leave {
  position: absolute;
  top: 526px;
  left: 117px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 156px;
  height: 44px;
  border: 1px solid var(--line-input);
  border-radius: var(--radius-pill);
}

.m04__trail {
  position: absolute;
  top: 641px;
  left: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 350px;
  padding: 20px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-20);
}

.m04__trail-head {
  display: flex;
  justify-content: space-between;
}

.m04__trail-track {
  position: relative;
  height: 22px;
}

.m04__trail-line,
.m04__trail-done {
  position: absolute;
  top: 9px;
  left: 0;
  height: 4px;
  border-radius: var(--radius-pill);
}

.m04__trail-line {
  width: 100%;
  background-color: var(--bg-pressed);
}

.m04__trail-done {
  width: 50%;
  background-color: var(--line-input);
}

.m04__tick {
  position: absolute;
  top: 3px;
  width: 3px;
  height: 16px;
  background-color: var(--status-success);
  border-radius: var(--radius-pill);
}

.m04__now {
  position: absolute;
  top: 5px;
  left: calc(50% - 6px);
  width: 12px;
  height: 12px;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
}

/* Sheet Check-In: naik dari bawah seperti di Arena sungguhan */
.m04__scrim {
  position: absolute;
  inset: 0;
  background-color: var(--overlay-scrim);
  opacity: 0;
}

.m04__sheet {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  --answer-height: max(64px, calc((var(--tap-min) + 1px) / var(--frame-scale, 1)));
  height: calc(280px + var(--answer-height));
  padding: 36px 24px 0;
  background-color: var(--bg-elevated);
  border-radius: var(--radius-28) var(--radius-28) 0 0;
  transform: translateY(100%);
}

@media (prefers-reduced-motion: no-preference) {
  .m04__scrim {
    transition: opacity var(--motion-base) var(--ease-out);
  }

  .m04__sheet {
    transition: transform var(--motion-medium) var(--ease-out);
  }

  /* Cap hasil Check-In: sekali saat state berganti, bukan loop */
  .m04__title,
  .m04__stamp {
    animation: m04-stamp var(--motion-medium) var(--ease-stamp) both;
  }

  .m04__progress {
    transition: stroke-dashoffset var(--motion-tick) linear;
  }
}

@keyframes m04-stamp {
  from {
    opacity: 0;
    transform: scale(0.85);
  }
}

.m04--sheet .m04__scrim {
  opacity: 1;
}

.m04--sheet .m04__sheet {
  transform: none;
}

.m04__grabber {
  position: absolute;
  top: 12px;
  width: 40px;
  height: 4px;
  background-color: var(--line-subtle);
  border-radius: var(--radius-pill);
}

.m04__sheet .heading-28 {
  margin: 8px 0 16px;
}

.m04__answer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  flex: 0 0 var(--answer-height);
  margin-top: 24px;
  background-color: var(--accent-amber);
  border: 0;
  border-radius: var(--radius-pill);
  color: var(--text-on-accent);
}

.m04__answer:hover {
  background-color: var(--accent-amber-hover);
}

.m04__answer:active {
  background-color: var(--accent-amber-pressed);
}

.m04__answer:focus-visible {
  outline: 4px solid var(--text-primary);
  outline-offset: 4px;
}

.m04__answer--again {
  background-color: transparent;
  border: 2px solid var(--line-input);
  color: var(--text-primary);
}

.m04__answer--again:hover {
  background-color: var(--bg-pressed);
}

.m04__answer--again:active {
  background-color: var(--bg-pressed);
}

.m04__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.m04__result {
  text-align: center;
}
</style>
