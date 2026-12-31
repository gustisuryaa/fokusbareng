<script setup>
import { ref, useId } from 'vue'
import { sound, finishSound, volume, finishVolume, audioReady, unlockSound, playCheckInChime, playFinishChime } from '@/composables/useCheckInSound'
import SheetDialog from './SheetDialog.vue'
import AppButton from './AppButton.vue'
import AppSwitch from './AppSwitch.vue'

defineProps({ session: Boolean, hiddenTrigger: Boolean })
const id = useId()
const open = ref(false)
const failed = ref(false)
async function show() {
  open.value = true
  failed.value = !await unlockSound()
}
defineExpose({ show })
async function preview(play) {
  failed.value = !await unlockSound()
  if (!failed.value) play()
}
</script>

<template>
  <button v-if="!hiddenTrigger" class="sound-link body-14-semibold" type="button" aria-haspopup="dialog" @click="show">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M3 9h4l6-5v16l-6-5H3z" />
      <path v-if="sound && volume" d="M16 8q4 4 0 8M19 5q7 7 0 14" />
      <path v-else d="m16 9 6 6m0-6-6 6" />
    </svg>
    {{ session && sound && !audioReady ? 'Aktifkan suara' : sound ? 'Volume ' + volume + '%' : 'Suara mati' }}
  </button>
  <SheetDialog :open="open" :labelledby="id" @close="open = false">
    <div class="settings">
      <h2 :id="id" class="heading-24">Pengaturan suara</h2>
      <div><span :id="id + 'all'">Suara sesi</span><AppSwitch v-model="sound" :labelledby="id + 'all'" /></div>
      <template v-if="sound">
        <label>Check-In · {{ volume }}%
          <input v-model.number="volume" type="range" min="0" max="100" :aria-valuetext="volume + '%'" />
        </label>
        <button class="sound-link" type="button" :disabled="!volume" @click="preview(playCheckInChime)">Coba suara Check-In</button>
        <div><span :id="id + 'end'">Bunyi saat sesi selesai</span><AppSwitch v-model="finishSound" :labelledby="id + 'end'" /></div>
        <template v-if="finishSound">
          <label>Sesi selesai · {{ finishVolume }}%
            <input v-model.number="finishVolume" type="range" min="0" max="100" :aria-valuetext="finishVolume + '%'" />
          </label>
          <button class="sound-link" type="button" :disabled="!finishVolume" @click="preview(playFinishChime)">Coba suara selesai</button>
        </template>
      </template>
      <p role="status" class="caption-13-regular">{{ failed ? 'Audio belum tersedia. Coba lagi atau periksa izin browser.' : 'Berlaku untuk Duel dan Mandiri di browser ini. Pastikan tab dan perangkat tidak dibisukan.' }}</p>
      <AppButton @click="open = false">Selesai</AppButton>
    </div>
  </SheetDialog>
</template>

<style scoped>
.sound-link, .settings > div { display:flex; align-items:center; gap:8px; min-height:44px }
.sound-link { background:transparent; border:0; display:inline-flex; color:var(--accent-amber); padding:0 8px }
.sound-link:disabled { color:var(--text-secondary) }
.settings { display:grid; gap:8px; text-align:left }
.settings > div { justify-content:space-between }
.settings input { display:block; width:100%; height:44px; accent-color:var(--accent-amber) }
.settings p { margin-bottom:12px }
</style>
