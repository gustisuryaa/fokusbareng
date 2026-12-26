<script setup>
import { SOLO_RULES } from '@/config/gameRules'
import RhythmBar from './RhythmBar.vue'

const MINUTE = 60_000
function rhythmOf(technique) {
  const focusMin = technique.focusMin ?? SOLO_RULES.defaultBlockMin
  const items = []
  for (let round = 0; round < technique.rounds; round += 1) {
    items.push({ kind: 'focus', ms: focusMin * MINUTE })
    if (technique.breakMin > 0) items.push({ kind: 'break', ms: technique.breakMin * MINUTE })
  }
  return items
}

function techniqueCaption(technique) {
  if (technique.breakMin === 0) return 'Tanpa jeda'
  return `${technique.focusMin}/${technique.breakMin} × ${technique.rounds}`
}

const techniques = SOLO_RULES.techniques.map((technique) => ({
  id: technique.id,
  name: technique.name,
  caption: techniqueCaption(technique),
  items: rhythmOf(technique),
}))
</script>

<template>
  <div class="preview">
    <div
      v-for="(technique, index) in techniques"
      :key="technique.id"
      class="preview__rhythm"
      :style="{ '--i': index }"
    >
      <div class="preview__rhythm-head">
        <span class="body-16-semibold">{{ technique.name }}</span>
        <span class="caption-12-semibold preview__muted">{{ technique.caption }}</span>
      </div>
      <div class="preview__rhythm-fill">
        <RhythmBar :items="technique.items" highlight show-breaks />
      </div>
    </div>
    <div class="preview__legend caption-12-regular preview__muted" aria-hidden="true">
      <span><i class="preview__swatch preview__swatch--focus" />Fokus</span>
      <span><i class="preview__swatch preview__swatch--break" />Istirahat</span>
    </div>
  </div>
</template>

<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  gap: inherit;
}

.preview__muted {
  color: var(--text-secondary);
}

.preview__rhythm {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.preview__rhythm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.preview__legend {
  display: flex;
  gap: var(--space-20);
  padding-top: var(--space-4);
}

.preview__legend span {
  display: inline-flex;
  align-items: center;
  gap: var(--space-8);
}

.preview__swatch {
  width: var(--space-8);
  height: var(--space-8);
  background-color: var(--line-input);
  border-radius: var(--radius-pill);
}

.preview__swatch--focus {
  background-color: var(--accent-amber);
}

.preview__swatch--break {
  background-color: var(--status-success);
}
</style>
