<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import TierBadge from '@/components/profile/TierBadge.vue'
import { getTier } from '@/config/gameRules'
import { getLeaderboard } from '@/services'

const period = ref('week')
const board = ref(null)
const loading = ref(false)
const error = ref('')
const retry = ref(0)
const dates = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
const caption = computed(() => {
  if (period.value === 'all') return 'Akumulasi poin duel dan mandiri'
  const start = board.value.weekStart
  return dates.formatRange(new Date(start), new Date(start + 6 * 86400000))
})
const points = n => n.toLocaleString('id-ID')
const refresh = () => retry.value++
onMounted(() => window.addEventListener('online', refresh))
onUnmounted(() => window.removeEventListener('online', refresh))

watch([period, retry], async ([value], [previous], cleanup) => {
  const controller = new AbortController()
  cleanup(() => controller.abort())
  if (previous !== value) board.value = null
  loading.value = true
  error.value = ''
  try {
    const result = await getLeaderboard(value, controller.signal)
    if (!controller.signal.aborted) board.value = result
  } catch {
    if (!controller.signal.aborted) error.value = navigator.onLine ? 'Peringkat gagal dimuat.' : 'Koneksi terputus.'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <main class="ranking">
    <header>
      <BrandLogo class="title-20" />
      <RouterLink to="/dasbor" aria-label="Kembali ke dasbor" title="Kembali ke dasbor">
        <AppIcon name="back" :size="22" />
      </RouterLink>
    </header>
    <section class="controls" aria-label="Peringkat">
      <h1>Peringkat</h1>
      <div class="period">
        <button v-for="(label, key) in { week: 'Minggu ini', all: 'Sepanjang waktu' }" :key="key"
          :aria-pressed="period === key" @click="period = key">{{ label }}</button>
      </div>
    </section>
    <p v-if="error" role="alert">{{ error }} <button @click="refresh">Coba lagi</button></p>
    <div class="board" :aria-busy="loading">
      <template v-if="board?.top.length">
        <section class="stage" aria-label="Tiga besar">
          <p aria-live="polite">{{ caption }}</p>
          <div class="podium">
            <div v-for="player in board.top.slice(0, 3)" :key="player.rank" :class="'place place-' + player.rank">
              <TierBadge :tier="getTier(player.total).id" :size="56" labelled />
              <strong :title="player.name">{{ player.name }}</strong>
              <span>{{ points(player.points) }} poin</span>
              <b>{{ player.rank }}</b>
            </div>
          </div>
        </section>
        <section class="list" aria-label="50 besar">
          <header><h2>50 besar</h2><span>Poin</span></header>
          <ol start="4" tabindex="0" aria-label="Peringkat berikutnya">
            <li v-for="player in board.top.slice(3)" :key="player.rank" class="row" :class="{ mine: player.rank === board.me?.rank }">
              <span>{{ player.rank }}</span>
              <TierBadge :tier="getTier(player.total).id" :size="40" />
              <div><strong :title="player.name">{{ player.name }}</strong><small>{{ getTier(player.total).name }}</small></div>
              <b>{{ points(player.points) }}</b>
            </li>
            <li v-if="board.top.length <= 3" class="message">Belum ada pemain di luar podium.</li>
          </ol>
          <div v-if="board.me" class="row mine" aria-label="Posisi kamu">
            <span>{{ board.me.rank }}</span>
            <TierBadge :tier="getTier(board.me.total).id" :size="40" />
            <div><strong>Kamu</strong><small>{{ getTier(board.me.total).name }}</small></div>
            <b>{{ points(board.me.points) }}</b>
          </div>
          <p v-else class="message">Kamu belum mendapat poin pada periode ini.</p>
        </section>
      </template>
      <template v-else-if="loading">
        <div class="stage skeleton" role="status">Memuat peringkat…</div>
        <div class="list skeleton" aria-hidden="true"></div>
      </template>
      <p v-else-if="board" class="message" role="status">Belum ada poin pada periode ini. Selesaikan duel atau sesi Mandiri untuk masuk peringkat.</p>
    </div>
  </main>
</template>

<style scoped>
.ranking { max-width: 1120px; margin: auto; padding: 14px 16px 18px; font-size: 14px; font-weight: 700; }
header, .controls, .period, .podium { display: flex; align-items: center; justify-content: space-between; }
a, button { display: grid; place-items: center; min-height: 44px; color: var(--accent-amber); font: inherit; }
a { width: 44px; border-radius: 50%; background: var(--bg-surface); }
a:hover, a:focus-visible { background: var(--bg-pressed); }
button { background: transparent; border: 0; cursor: pointer; }
button:focus-visible { outline: 2px solid white; outline-offset: 1px; }
h1 { font-size: 28px; font-weight: 800; }
.controls { margin: 10px 0; gap: 16px; align-items: stretch; flex-direction: column; }
.period, .list, .skeleton { background: var(--bg-surface); border-radius: 22px; }
.period { padding: 3px; border-radius: 26px; }
.period button { flex: 1; color: inherit; border-radius: 22px; font-size: clamp(12px, 3.6vw, 14px); }
.period [aria-pressed=true] { background: var(--accent-amber); color: #101010; }
.board { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.stage { text-align: center; height: 254px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
p, small, .list header span { color: var(--text-secondary); font-size: 13px; font-weight: 500; }
.podium { align-items: end; justify-content: center; }
.place { min-width: 0; width: 33.333%; display: grid; justify-items: center; gap: 5px; font-size: 15px; grid-template-columns: 100%; }
.place-1 { --tone: #ffcb36; --shade: #966508; --height: 88px; }
.place-2 { order: -1; --tone: #c4cedd; --shade: #48525f; --height: 60px; }
.place-3 { --tone: #e7a478; --shade: #643d2b; --height: 45px; }
.place-1 :deep(.tier-badge) { width: 70px; height: 70px; }
strong { display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.place > span:last-of-type { color: var(--tone); font-size: 13px; }
.place b { color: var(--tone); width: calc(100% - 2px); height: var(--height); font-size: 32px; font-weight: 800; border-top: 6px solid; border-radius: 5px; background: linear-gradient(var(--shade), transparent); }
.list { overflow: hidden; display: flex; flex-direction: column; height: max(272px, 100svh - 466px); }
.list header { padding: 0 18px; min-height: 48px; }
h2, strong { font-size: 15px; }
ol { flex: 1; overflow: auto; list-style: none; margin: 0; padding: 0; }
ol:focus-visible { outline-offset: -3px; }
.row { display: grid; grid-template-columns: minmax(28px,auto) 40px minmax(0,1fr) auto; gap: 10px; align-items: center; padding: 7px 16px 7px 8px; min-height: 56px; }
.row span { text-align: center; }
.row b { font-size: 16px; }
.mine { background: #372d13; color: var(--accent-amber); }
.mine small { color: inherit; }
.message, .skeleton { padding: 20px; text-align: center; }
@media (max-width: 899px) {
  .list:not(.skeleton) { height: auto; }
  ol {
    flex: none;
    max-height: max(112px, 100svh - var(--reserved, 570px));
    max-height: max(112px, round(down, 100svh - var(--reserved, 570px), 56px));
    scroll-snap-type: y proximity;
  }
  li { scroll-snap-align: start; }
  .list > .message { padding: 10px 16px; }
}
@media (max-width: 899px) and (max-height: 740px) {
  .ranking { padding-block: 6px; }
  .controls { gap: 6px; margin: 4px 0; }
  h1 { font-size: 24px; }
  .board { gap: 8px; }
  .stage { height: 218px; }
  .place b { height: calc(var(--height) - 18px); font-size: 23px; line-height: 1; border-width: 4px; }
  .place-3 b { height: 32px; }
  .list { --reserved: 488px; height: max(162px, 100svh - 384px); }
}
@media (max-width: 899px) and (max-height: 599px) {
  .list header { min-height: 40px; }
  .row { min-height: 48px; padding-block: 4px; }
  ol { max-height: 96px; }
}
@media (min-width: 900px) {
  .ranking { padding-inline: 20px; }
  .controls { flex-direction: row; margin: 36px 0 40px; }
  h1 { font-size: 38px; }
  .period { width: 358px; }
  .board { grid-template-columns: 1fr 1fr; gap: 36px; }
  .stage, .list { height: clamp(520px, 100svh - 248px, 660px); }
  .stage { background: var(--bg-surface); border-radius: 28px; padding-top: 36px; }
  .stage p { font-size: 15px; }
  .place :deep(.tier-badge) { width: 100px; height: 100px; }
  .place-1 :deep(.tier-badge) { width: 124px; height: 124px; }
  .place strong { font-size: 21px; margin-top: 10px; }
  .place > span:last-of-type { font-size: 16px; margin-bottom: 16px; }
  .place b { height: calc(var(--height) * 2 + 40px); border-width: 10px; font-size: 72px; padding-top: 16px; }
  .row { min-height: 65px; }
}
@media (prefers-reduced-motion: no-preference) {
  .place, .list:not(.skeleton) { animation: rise 480ms ease-out 120ms backwards; }
  .place-1 { --offset: 125px; }
  .list { --offset: 36px; }
}
@keyframes rise { from { opacity: 0; transform: translateY(var(--offset, 80px)); } }
</style>
