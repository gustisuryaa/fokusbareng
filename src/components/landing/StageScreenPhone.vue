<script setup>
// Salinan layar asli untuk panggung Cara main, kanvas 390 x 844 (Figma L01 v3, panggung 01, 02, 04).
// lobby = M02 (menunggu lawan), notes = M02n (sheet Notes), result = M15n (kalah, Notes pemenang).
// Gambar saja: komponen Lobi asli tidak dipakai karena tipografinya berubah ke ukuran desktop di >= 1024.
import AppSwitch from '@/components/ui/AppSwitch.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import TierBadge from '@/components/profile/TierBadge.vue'
import { NORMAL_RULES, TIERS } from '@/config/gameRules'

defineProps({
  variant: { type: String, required: true, validator: (value) => ['lobby', 'notes', 'result'].includes(value) },
})

const rules = NORMAL_RULES
const hostNotes = 'Traktir es teh di kantin FTI.'
const winnerNotes = 'Bersihkan meja lab setelah praktikum.'
const nextTier = TIERS[1]
const losePoints = rules.points.lose
</script>

<template>
  <div class="stage-phone" aria-hidden="true">
    <template v-if="variant !== 'result'">
      <div class="stage-phone__top">
        <span class="stage-phone__icon-btn"><AppIcon name="back" :size="20" /></span>
        <span class="stage-phone__pill body-14-semibold">Lobi Room</span>
        <span class="stage-phone__pill caption-12-semibold stage-phone__muted">#XXXX</span>
      </div>

      <p class="heading-28">Menunggu lawan</p>
      <p class="body-14-regular stage-phone__muted">Bagikan tautan. Duel bisa dimulai setelah kalian berdua mengisi Notes.</p>

      <div class="stage-phone__versus">
        <span class="stage-phone__player">
          <span class="stage-phone__avatar stage-phone__avatar--self avatar-m">A</span>
          <span class="body-16-bold">Pemain A</span>
          <span class="caption-12-semibold stage-phone__online"><i class="stage-phone__dot" />Host · online</span>
        </span>
        <span class="body-14-semibold stage-phone__muted">VS</span>
        <span class="stage-phone__player">
          <span class="stage-phone__avatar stage-phone__avatar--empty"><AppIcon name="user" :size="26" /></span>
          <span class="body-16-bold">Lawan</span>
          <span class="caption-12-regular stage-phone__muted">Belum masuk</span>
        </span>
      </div>

      <div class="stage-phone__link">
        <span class="caption-13-regular stage-phone__muted">fokusbareng.my.id/room/xxxx</span>
        <span class="stage-phone__icon-btn stage-phone__icon-btn--sm"><AppIcon name="share" :size="20" /></span>
        <span class="stage-phone__icon-btn stage-phone__icon-btn--sm stage-phone__icon-btn--amber"><AppIcon name="copy" :size="20" /></span>
      </div>

      <div class="stage-phone__settings">
        <span class="stage-phone__row">
          <span class="stage-phone__row-text">
            <span class="body-16-semibold">Notes untuk lawan</span>
            <span class="caption-13-regular stage-phone__muted">Tantangan untuk yang kalah</span>
          </span>
          <span class="stage-phone__badge caption-12-semibold">Belum ditulis</span>
          <AppIcon name="chev" :size="18" />
        </span>
        <span class="stage-phone__row">
          <span class="stage-phone__row-text">
            <span class="body-16-semibold">Durasi</span>
            <span class="caption-13-regular stage-phone__muted">{{ rules.defaultDurationMin }} menit</span>
          </span>
          <span class="caption-13-semibold stage-phone__amber">Ubah</span>
          <AppIcon name="chev" :size="18" />
        </span>
        <span class="stage-phone__row">
          <span class="stage-phone__row-text">
            <span id="preview-sound" class="body-16-semibold">Suara Check-In</span>
            <span class="caption-13-regular stage-phone__muted">Bunyi saat Check-In muncul dan duel berakhir</span>
          </span>
          <AppSwitch :model-value="true" labelledby="preview-sound" />
        </span>
      </div>

      <div class="stage-phone__bottom">
        <span class="stage-phone__checks caption-13-regular stage-phone__muted">
          <span><i class="stage-phone__circle" />Lawan bergabung</span>
          <span><i class="stage-phone__circle" />Notes 0/2</span>
        </span>
        <span class="stage-phone__btn stage-phone__btn--disabled body-16-bold">Mulai Adu Fokus</span>
      </div>

      <template v-if="variant === 'notes'">
        <span class="stage-phone__scrim" />
        <div class="stage-phone__sheet">
          <i class="stage-phone__grabber" />
          <span class="caption-12-semibold stage-phone__amber">Notes untuk lawan</span>
          <span class="heading-28">Tantangan untuk yang kalah</span>
          <span class="stage-phone__textarea body-16-regular">{{ hostNotes }}</span>
          <span class="stage-phone__hint caption-12-regular stage-phone__muted">
            <span>Lawan baru bisa membaca setelah hasil keluar.</span>
            <span>{{ hostNotes.length }}/{{ rules.notes.maxLength }}</span>
          </span>
          <span class="stage-phone__btn body-16-bold">Simpan Notes</span>
        </div>
      </template>
    </template>

    <template v-else>
      <p class="caption-13-regular stage-phone__muted stage-phone__center">Room #XXXX · {{ rules.defaultDurationMin }} menit</p>
      <p class="heading-40 stage-phone__danger stage-phone__center">Kamu kalah</p>
      <p class="body-14-regular stage-phone__muted stage-phone__center">Kamu tidak menjawab Check-In ke-3.</p>
      <p class="angka-hero-m stage-phone__center">+{{ losePoints }}</p>
      <p class="caption-13-regular stage-phone__muted stage-phone__center">Poin didapat</p>
      <div class="stage-phone__tier">
        <TierBadge :tier="TIERS[0].id" :size="24" />
        <span class="stage-phone__row-text">
          <span class="body-16-semibold">{{ TIERS[0].name }}</span>
          <span class="caption-12-regular stage-phone__muted">{{ nextTier.minPoints - losePoints }} poin lagi menuju {{ nextTier.name }}</span>
        </span>
        <span class="caption-13-semibold">0 → {{ losePoints }}</span>
      </div>

      <span class="stage-phone__scrim" />
      <div class="stage-phone__sheet">
        <i class="stage-phone__grabber" />
        <span class="caption-12-semibold stage-phone__amber">Notes dari pemenang</span>
        <span class="heading-28">Pemain B menang</span>
        <span class="stage-phone__note title-20">{{ winnerNotes }}</span>
        <span class="caption-13-regular stage-phone__muted">Ditulis Pemain B sebelum duel dimulai.</span>
        <span class="stage-phone__btn body-16-bold">Oke, aku jalankan</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* Kanvas tetap 390 x 844 seperti frame Figma; ukurannya diperkecil oleh ScaledFrame */
.stage-phone {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 390px;
  height: 844px;
  padding: 56px 20px 32px;
  overflow: hidden;
  background-color: var(--bg-base);
  color: var(--text-primary);
}

.stage-phone p {
  margin: 0;
}

.stage-phone__muted {
  color: var(--text-secondary);
}

.stage-phone__amber {
  color: var(--accent-amber);
}

.stage-phone__danger {
  color: var(--status-danger);
}

.stage-phone__center {
  text-align: center;
}

.stage-phone__top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 28px;
}

.stage-phone__icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
}

.stage-phone__icon-btn--sm {
  width: 44px;
  height: 44px;
  background-color: var(--bg-elevated);
}

.stage-phone__icon-btn--amber {
  background-color: var(--accent-amber);
  color: var(--text-on-accent);
}

.stage-phone__pill {
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 16px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
}

.stage-phone__versus {
  display: flex;
  justify-content: space-around;
  align-items: center;
  margin-top: 16px;
  padding: 24px 16px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.stage-phone__player {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.stage-phone__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  background-color: var(--bg-elevated);
  border-radius: var(--radius-pill);
}

.stage-phone__avatar--self {
  border: 2px solid var(--accent-amber);
  color: var(--accent-amber);
}

.stage-phone__avatar--empty {
  border: 1px dashed var(--line-input);
  background-color: transparent;
  color: var(--text-secondary);
}

.stage-phone__online {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--status-success);
}

.stage-phone__dot {
  width: 8px;
  height: 8px;
  background-color: var(--status-success);
  border-radius: var(--radius-pill);
}

.stage-phone__link {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  padding: 6px 6px 6px 20px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
}

.stage-phone__link > span:first-child {
  flex: 1;
}

.stage-phone__settings {
  display: flex;
  flex-direction: column;
  margin-top: 4px;
  padding: 0 20px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-20);
}

.stage-phone__row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 72px;
}

.stage-phone__row + .stage-phone__row {
  border-top: 1px solid var(--line-subtle);
}

.stage-phone__row-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.stage-phone__badge {
  padding: 4px 10px;
  background-color: var(--accent-amber-tint);
  border-radius: var(--radius-pill);
  color: var(--accent-amber);
}

.stage-phone__bottom {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: auto;
}

.stage-phone__checks {
  display: flex;
  justify-content: center;
  gap: 16px;
}

.stage-phone__checks > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.stage-phone__circle {
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-radius: var(--radius-pill);
}

.stage-phone__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 56px;
  margin-top: 8px;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
  color: var(--text-on-accent);
}

.stage-phone__btn--disabled {
  background-color: var(--bg-pressed);
  color: var(--text-disabled);
}


.stage-phone__tier {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 16px 20px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-20);
}

.stage-phone__scrim {
  position: absolute;
  inset: 0;
  background-color: var(--overlay-scrim);
}

.stage-phone__sheet {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 36px 24px 32px;
  background-color: var(--bg-elevated);
  border-radius: var(--radius-28) var(--radius-28) 0 0;
}

.stage-phone__grabber {
  position: absolute;
  top: 12px;
  left: calc(50% - 20px);
  width: 40px;
  height: 4px;
  background-color: var(--line-subtle);
  border-radius: var(--radius-pill);
}

.stage-phone__textarea {
  min-height: 112px;
  margin-top: 8px;
  padding: 20px;
  border: 2px solid var(--accent-amber);
  border-radius: var(--radius-16);
}

.stage-phone__hint {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.stage-phone__note {
  margin-top: 8px;
  padding: 20px;
  background-color: var(--bg-surface);
  border-radius: var(--radius-16);
}
</style>
