<script setup>
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: Dasbor M01·D01, sesudah menang/kalah/seri M01w/k/s·D01w/k/s, menu profil M01b·D01b, Tangga gelar M01g.
// Tombol Teman tidak dirender (keputusan-aturan.md bagian 7).
import { computed, onBeforeMount, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ProfileMenu from '@/components/layout/ProfileMenu.vue'
import TierBadge from '@/components/profile/TierBadge.vue'
import TierLadder from '@/components/profile/TierLadder.vue'
import TierRing from '@/components/profile/TierRing.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { useTierProgress } from '@/composables/useTierProgress'
import { showToast } from '@/composables/useToast'
import { NORMAL_RULES, SOLO_RULES, resolveMode } from '@/config/gameRules'
import { formatDuration } from '@/domain/solo'
import { DATA_SOURCE, createRoom, ERROR_CODES, getProfile, signOut } from '@/services'
import { authStore } from '@/stores/authStore'

const route = useRoute()
const router = useRouter()
const isDesktop = useIsDesktop()

const profile = ref(null)
const loading = ref(false)
const unavailable = computed(() => !loading.value && !profile.value)
const loadError = ref('')
const creating = ref(false)
const signingOut = ref(false)
const ladderOpen = ref(false)

const tier = useTierProgress(computed(() => profile.value?.points ?? 0))
const { points: POINTS } = NORMAL_RULES

const lastMatchText = computed(() => {
  const last = profile.value?.lastMatch
  if (!last) return ''
  if (last.outcome === 'win') return `Terakhir: menang lawan ${last.opponentName}.`
  if (last.outcome === 'loss') return `Terakhir: kalah dari ${last.opponentName}. Jangan lupa jalankan Notes-nya.`
  return `Terakhir: seri dengan ${last.opponentName}.`
})

const nextTierText = computed(() => {
  if (unavailable.value) return 'Data poin belum tersedia'
  return tier.value.next ? `${tier.value.remaining} poin lagi menuju` : 'Gelar tertinggi sudah kamu raih'
})

const tierButtonLabel = computed(() => {
  if (!profile.value) return 'Gelar belum tersedia'
  return `${tier.value.current.name}, ${tier.value.points} poin. ${nextTierText.value} ${tier.value.next?.name ?? ''}. Buka tangga gelar`
})

const pointSources = computed(() => [
  { label: 'Duel', points: profile.value?.duelPoints, minutes: profile.value?.duelFocusMin },
  { label: 'Belajar mandiri', points: profile.value?.soloPoints, minutes: profile.value?.soloFocusMin },
  { label: 'Total', points: profile.value?.points, minutes: profile.value?.totalFocusMin },
])

function durationValue(minutes) {
  if (!profile.value) return statValue(minutes, ' mnt')
  return formatDuration((minutes ?? 0) * 60_000)
}

function statValue(value, suffix = '') {
  if (unavailable.value) return '–'
  return `${value ?? 0}${suffix}`
}

async function loadProfile() {
  if (loading.value || !authStore.user) return
  loading.value = true
  loadError.value = ''
  // PHP sudah membatasi waktu tunggu. Abaikan juga hasil terlambat dari layanan lain.
  let timer
  try {
    profile.value = await Promise.race([
      getProfile(authStore.user.uid),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error()), 10000)
      }),
    ])
  } catch (error) {
    if (error.code === ERROR_CODES.NOT_SIGNED_IN) {
      profile.value = null
      ladderOpen.value = false
      loadError.value = error.message
      return
    }
    loadError.value = profile.value
      ? 'Belum bisa memperbarui. Data terakhir masih ditampilkan.'
      : 'Profil belum bisa dimuat.'
    if (error.code === ERROR_CODES.RATE_LIMITED) loadError.value += ' ' + error.message
  } finally {
    clearTimeout(timer)
    loading.value = false
  }
}

// Umpan balik di tombol itu sendiri selama server membuat room (pola "Sedang masuk" di AuthView)
const createLabel = computed(() => (creating.value ? 'Membuat room' : 'Buat room'))

async function handleCreateRoom() {
  if (creating.value) return
  creating.value = true
  try {
    const mode = resolveMode(route.query)
    const roomId = await createRoom({ durationMin: NORMAL_RULES.defaultDurationMin, mode })
    await router.push({ name: 'lobby', params: { id: roomId }, query: mode === 'demo' ? { mode } : {} })
  } catch (error) {
    showToast(error.message || 'Room gagal dibuat. Coba lagi.')
  } finally {
    creating.value = false
  }
}

async function handleSignOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await signOut()
    await router.replace({ name: 'login' })
  } catch {
    showToast('Belum berhasil keluar. Periksa koneksi lalu coba lagi.')
  } finally {
    signingOut.value = false
  }
}

function refreshWhenVisible() {
  if (document.visibilityState === 'visible') loadProfile()
}

onBeforeMount(loadProfile)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refreshWhenVisible))

onMounted(() => {
  document.addEventListener('visibilitychange', refreshWhenVisible)
  // Datang dari tombol "Buat room" di Landing: buat room sekali, lalu hapus penandanya dari URL
  if (route.query.buat === '1') {
    const { buat, ...query } = route.query
    router.replace({ query }).then(handleCreateRoom)
  }
})
</script>

<template>
  <div class="dashboard" :class="{ 'loading-data': loading && !profile }">
    <header class="dashboard__header">
      <BrandLogo class="heading-24 only-desktop" />
      <RouterLink v-if="DATA_SOURCE === 'php'" to="/peringkat" class="rank-link" aria-label="Peringkat" title="Peringkat">
        <AppIcon name="podium" :size="22" />
      </RouterLink>
      <ProfileMenu class="dashboard__profile" :busy="signingOut" :name="authStore.user?.name ?? ''" :email="authStore.user?.email" @sign-out="handleSignOut" />
    </header>

    <p role="status" class="visually-hidden">{{ loading ? (profile ? 'Memperbarui…' : 'Memuat profil…') : '' }}</p>

    <p v-if="loadError" class="body-14-regular dashboard__error" role="alert">
      <AppIcon name="alert" />
      <span>{{ loadError }}</span>
      <button type="button" class="dashboard__retry body-14-semibold" @click="loadProfile">Coba lagi</button>
    </p>

    <main :aria-busy="loading" class="dashboard__body">
      <h1 v-if="!isDesktop" class="visually-hidden">Dasbor FokusBareng</h1>
      <!-- Panel gelar. Di ponsel, mengetuknya membuka sheet Tangga gelar. -->
      <section class="dashboard__tier" aria-label="Gelar">
        <component
          :is="isDesktop ? 'div' : 'button'"
          :type="isDesktop ? undefined : 'button'"
          class="dashboard__hero"
          :disabled="!isDesktop && !profile"
          :aria-haspopup="isDesktop ? undefined : 'dialog'"
          :aria-label="isDesktop ? undefined : tierButtonLabel"
          @click="!isDesktop && (ladderOpen = true)"
        >
          <TierRing :progress="profile ? tier.progress : 0">
            <span class="angka-hero-s d-angka-hero-m placeholder">{{ statValue(tier.points) }}</span>
            <span class="caption-12-semibold dashboard__muted">Poin</span>
          </TierRing>
          <span class="dashboard__tier-name placeholder">
            <TierBadge v-if="!unavailable" :tier="tier.current.id" :size="isDesktop ? 32 : 24" />
            <span class="heading-28 d-heading-40">{{ !unavailable ? tier.current.name : '–' }}</span>
          </span>
          <span class="dashboard__next body-14-regular d-body-16-regular placeholder">
            <span class="dashboard__muted dashboard__nowrap">{{ nextTierText }}</span>
            <span v-if="!unavailable && (tier.next || !isDesktop)" class="dashboard__next-tier">
              <template v-if="tier.next">
                <TierBadge :tier="tier.next.id" :size="isDesktop ? 22 : 20" />
                <span class="body-14-semibold d-body-16-semibold dashboard__accent">{{ tier.next.name }}</span>
              </template>
              <AppIcon v-if="!isDesktop" name="chev" class="dashboard__muted" />
            </span>
          </span>
        </component>
        <p v-if="lastMatchText" class="body-14-regular dashboard__muted dashboard__last">
          {{ lastMatchText }}
          <RouterLink
            v-if="profile?.lastMatch?.outcome === 'loss'"
            :to="{ name: 'result', params: { id: profile.lastMatch.roomId } }"
            class="body-14-semibold dashboard__last-link"
          >Lihat Notes</RouterLink>
        </p>
      </section>

      <div class="dashboard__mobile-actions only-mobile">
        <AppButton block :disabled="creating" :aria-busy="creating" @click="handleCreateRoom">{{ createLabel }}</AppButton>
        <AppButton block variant="secondary" :to="{ name: 'solo' }">
          <AppIcon name="book" :size="20" />
          Belajar mandiri
        </AppButton>
        <AppButton v-if="DATA_SOURCE === 'php'" variant="secondary" to="/demo">
          <AppIcon name="play" :size="20" />
          Demo · 1–5 menit
        </AppButton>
      </div>

      <div class="dashboard__side">
        <div class="dashboard__intro only-desktop">
          <h1 class="heading-48">Siap fokus?</h1>
          <div class="dashboard__desktop-actions">
            <AppButton :disabled="creating" :aria-busy="creating" @click="handleCreateRoom">
              <AppIcon name="plus" />
              {{ createLabel }}
            </AppButton>
            <AppButton variant="secondary" :to="{ name: 'solo' }">
              <AppIcon name="book" :size="20" />
              Belajar mandiri
            </AppButton>
            <AppButton v-if="DATA_SOURCE === 'php'" variant="secondary" to="/demo">
              <AppIcon name="play" :size="20" />
              Demo · 1–5 menit
            </AppButton>
          </div>
        </div>

        <section class="dashboard__record" aria-label="Rekor">
          <p class="body-14-semibold">Rekor duel</p>
          <p v-if="profile && !profile.wins && !profile.losses && !profile.draws" class="body-14-regular dashboard__muted">
            Belum ada duel. Buat room dan undang teman untuk mulai.
          </p>
          <dl v-else class="dashboard__stats">
            <div class="dashboard__stat">
              <dt class="caption-13-regular d-body-14-regular dashboard__stat-label"><span class="dot dot--win" />Menang</dt>
              <dd class="angka-stat">{{ statValue(profile?.wins) }}</dd>
            </div>
            <div class="dashboard__stat">
              <dt class="caption-13-regular d-body-14-regular dashboard__stat-label"><span class="dot dot--loss" />Kalah</dt>
              <dd class="angka-stat">{{ statValue(profile?.losses) }}</dd>
            </div>
            <div class="dashboard__stat">
              <dt class="caption-13-regular d-body-14-regular dashboard__stat-label"><span class="dot dot--draw" />Seri</dt>
              <dd class="angka-stat">{{ statValue(profile?.draws) }}</dd>
            </div>
          </dl>
        </section>

        <section class="dashboard__record dashboard__sources" aria-labelledby="sources-title">
          <h2 id="sources-title" class="body-14-semibold">Poin dan waktu fokus</h2>
          <dl class="dashboard__source-list">
            <div v-for="source in pointSources" :key="source.label" class="dashboard__source">
              <dt class="body-14-regular d-caption-12-semibold dashboard__muted">{{ source.label }}</dt>
              <dd class="body-16-semibold d-angka-stat">{{ statValue(source.points, ' poin') }}</dd>
              <dd class="body-16-semibold d-body-14-regular dashboard__source-min">
                <span class="only-mobile" aria-hidden="true">· </span>{{ durationValue(source.minutes) }}
              </dd>
            </div>
          </dl>
        </section>

        <section class="dashboard__ladder only-desktop" aria-labelledby="ladder-title">
          <div class="dashboard__ladder-head">
            <h2 id="ladder-title" class="body-14-semibold">Tangga gelar</h2>
            <button type="button" class="dashboard__points body-14-semibold" aria-haspopup="dialog" @click="ladderOpen = true">
              Cara dapat poin
              <AppIcon name="chev" />
            </button>
          </div>
          <TierLadder variant="track" :current-id="profile ? tier.current.id : ''" :reached-ids="profile ? tier.reachedIds : []" />
        </section>
      </div>

    </main>

    <SheetDialog :open="ladderOpen" labelledby="ladder-sheet-title" @close="ladderOpen = false">
      <div class="ladder-sheet">
        <h2 v-if="isDesktop" id="ladder-sheet-title" class="heading-24">Cara dapat poin</h2>
        <template v-else>
          <p class="caption-12-semibold dashboard__muted">Tangga gelar</p>
          <h2 id="ladder-sheet-title" class="heading-24">
            {{ tier.next ? `${tier.remaining} poin lagi menuju ${tier.next.name}` : 'Gelar tertinggi sudah kamu raih' }}
          </h2>
          <TierLadder :current-id="tier.current.id" :reached-ids="tier.reachedIds" />
        </template>
        <div class="ladder-sheet__rule">
          <h3 class="body-14-semibold">Duel penuh</h3>
          <p class="body-14-regular dashboard__muted">Menang +{{ POINTS.win }} · Seri +{{ POINTS.draw }} · Kalah +{{ POINTS.lose }}</p>
        </div>
        <div v-if="isDesktop" class="ladder-sheet__rule">
          <h3 class="body-14-semibold">Duel berakhir lebih awal</h3>
          <p class="body-14-regular dashboard__muted">Sebelum Check-In pertama, kedua pemain mendapat 0 poin. Setelah itu, poin mengikuti durasi duel.</p>
        </div>
        <div class="ladder-sheet__rule">
          <h3 class="body-14-semibold">Belajar mandiri</h3>
          <p class="body-14-regular dashboard__muted">Aktifkan Check-In untuk mendapat 1 poin tiap {{ SOLO_RULES.minutesPerPoint }} menit fokus.</p>
        </div>
        <AppButton variant="secondary" block @click="ladderOpen = false">Tutup</AppButton>
      </div>
    </SheetDialog>
  </div>
</template>

<style scoped>
.rank-link {
  display: grid;
  place-items: center;
  flex: 0 0 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--bg-surface);
  color: var(--accent-amber);
}

.rank-link:hover, .rank-link:focus-visible {
  background: var(--bg-pressed);
}
/* Ponsel dan tablet */
.dashboard {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  min-height: 100dvh;
  margin-inline: auto;
  padding: var(--space-24) var(--space-20) var(--space-28);
}

.dashboard__header {
  gap: var(--space-8);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dashboard__profile {
  min-width: 0;
}

.dashboard__muted {
  color: var(--text-secondary);
}

.dashboard__accent {
  color: var(--accent-amber);
}

.dashboard__error {
  display: flex;
  align-items: center;
  gap: var(--space-8);
  margin-top: var(--space-16);
  color: var(--status-danger);
}

.dashboard__retry {
  flex-shrink: 0;
  min-height: var(--tap-min);
  padding: 0 var(--space-12);
  background: transparent;
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
}

.dashboard__retry:active {
  background-color: var(--bg-pressed);
}

.dashboard__body {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.dashboard__tier {
  display: contents;
}

.dashboard__hero {
  margin-top: var(--space-20);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-12);
  width: 100%;
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: var(--radius-24);
  color: var(--text-primary);
}

/* Di ponsel hero adalah tombol yang membuka Tangga gelar */
button.dashboard__hero {
  transition: transform var(--motion-fast) var(--ease-out);
}

button.dashboard__hero:active {
  transform: scale(0.985);
}

@media (hover: hover) {
  button.dashboard__hero:hover .dashboard__muted {
    color: var(--text-primary);
  }
}

.dashboard__tier-name,
.dashboard__next {
  display: flex;
  align-items: center;
}

.dashboard__tier-name {
  gap: var(--space-8);
}

/* Di layar sempit lencana dan nama gelar turun bersama, kalimatnya tidak terpotong di tengah */
.dashboard__next {
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-4) var(--space-8);
}

.dashboard__nowrap {
  white-space: nowrap;
}

.dashboard__next-tier {
  display: inline-flex;
  align-items: center;
  gap: var(--space-4);
  white-space: nowrap;
}

.dashboard__record {
  display: flex;
  flex-direction: column;
  gap: var(--space-16);
  margin-top: var(--space-28);
  padding: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.dashboard__stats {
  display: flex;
}

.dashboard__stat {
  display: flex;
  flex: 1;
  flex-direction: column-reverse;
  align-items: center;
  gap: var(--space-4);
}

.dashboard__stat dd {
  margin: 0;
  white-space: nowrap;
}

.dashboard__stat-label {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  color: var(--text-secondary);
}

.dot {
  width: var(--dot-size);
  height: var(--dot-size);
  border-radius: var(--radius-pill);
}

.dot--win {
  background-color: var(--status-success);
}

.dot--loss {
  background-color: var(--status-danger);
}

.dot--draw {
  background-color: var(--text-secondary);
}

.dashboard__sources {
  gap: var(--space-12);
  margin-top: var(--space-12);
}

.dashboard__source-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin: 0;
}

.dashboard__source {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.dashboard__source dt {
  flex: 1;
  min-width: 0;
}

.dashboard__source dd {
  margin: 0;
  white-space: nowrap;
}

/* Total dipisah garis, seperti baris Total waktu fokus yang lama */
.dashboard__source:last-child {
  padding-top: var(--space-12);
  border-top: var(--line-width) solid var(--bg-pressed);
}

.dashboard__mobile-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  padding-top: var(--space-20);
}

.dashboard__last {
  order: 1;
  margin-top: var(--space-20);
  overflow-wrap: anywhere;
  text-align: center;
}

.dashboard__last-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-4);
  color: var(--accent-amber);
  text-decoration: underline;
  text-underline-offset: var(--space-4);
}

.dashboard__last-link:hover {
  color: var(--accent-amber-hover);
}

.ladder-sheet {
  display: flex;
  flex-direction: column;
  gap: var(--space-16);
}

.ladder-sheet__rule {
  display: grid;
  gap: var(--space-4);
}

@media (min-width: 640px) and (max-width: 1023.98px) {
  .dashboard {
    max-width: 960px;
    padding: var(--space-28);
  }

  .dashboard__body {
    display: grid;
    grid-template-columns: 2fr 3fr;
    gap: var(--space-20);
    margin-top: var(--space-24);
  }

  .dashboard__tier {
    --ring-tier-m: min(30vw, 250px);
    grid-row: span 2;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    margin: 0;
    background: var(--bg-surface);
    border-radius: var(--radius-24);
  }

  .dashboard__mobile-actions {
    padding-top: 0;
  }

  .dashboard__record:not(.dashboard__sources) {
    margin: 0;
  }

  .dashboard__last {
    padding-inline: var(--space-12);
  }
}

/* Desktop: panel gelar kiri, kolom kanan */
@media (min-width: 1024px) {
  .dashboard {
    max-width: 1520px;
    min-height: 100dvh;
    padding: 0;
  }

  .dashboard__header {
    flex-shrink: 0;
    height: var(--header-height-d);
    padding-inline: var(--space-40);
  }

  .rank-link {
    margin-left: auto;
  }

  .dashboard__error {
    margin: 0 var(--space-40) var(--space-16);
  }

  .dashboard__body {
    flex-direction: row;
    gap: var(--space-24);
    min-height: 0;
    padding: 0 var(--space-40) var(--space-40);
  }

  /* Panel gelar dan kolom kanan berbagi lebar 2 : 3, panel gelar maksimal selebar Figma (540) */
  .dashboard__tier {
    display: flex;
    --ring-tier-d: clamp(260px, 25vw, 360px);
    flex: 2 1 0;
    flex-direction: column;
    max-width: var(--panel-tier-width);
    align-items: center;
    justify-content: center;
    min-width: 0;
    margin: 0;
    padding: var(--space-32);
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
  }

  .dashboard__hero {
    gap: var(--space-16);
  }

  .dashboard__side {
    display: flex;
    flex: 3 1 0;
    flex-direction: column;
    gap: var(--space-24);
    min-width: 0;
  }

  .dashboard__intro {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .dashboard__desktop-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-12);
    margin-top: var(--space-16);
  }

  .dashboard__record,
  .dashboard__ladder {
    flex-grow: 1;
    justify-content: center;
    gap: var(--space-20);
    margin: 0;
    padding: var(--space-28);
    background-color: var(--bg-surface);
    border-radius: var(--radius-28);
  }

  .dashboard__ladder {
    display: flex;
    flex-direction: column;
  }

  .dashboard__ladder-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-12);
    color: var(--text-secondary);
  }

  .dashboard__ladder-head h2 {
    color: var(--text-primary);
    flex-shrink: 0;
  }

  .dashboard__points {
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
    min-height: var(--tap-min);
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent-amber);
  }

  .dashboard__points:hover {
    text-decoration: underline;
  }

  .dashboard__stat {
    align-items: flex-start;
    gap: var(--space-8);
  }

  .dashboard__source-list {
    flex-direction: row;
    gap: 0;
  }

  .dashboard__source {
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-8);
  }

  .dashboard__source:last-child {
    padding-top: 0;
    border-top: 0;
  }

  .dashboard__source-min {
    color: var(--text-secondary);
  }
}

@media (min-width: 1024px) and (max-width: 1199px) {
  .dashboard__desktop-actions .app-button {
    padding-inline: var(--space-12);
    font-size: 14px;
  }
}

@media (min-width: 1024px) and (max-height: 900px) {
  .dashboard__header {
    height: var(--space-64);
  }

  .dashboard__body {
    padding-bottom: var(--space-20);
  }

  .dashboard__side,
  .dashboard__record,
  .dashboard__ladder {
    gap: var(--space-12);
  }

  .dashboard__record,
  .dashboard__ladder {
    padding: var(--space-16) var(--space-24);
  }

  .dashboard__desktop-actions {
    margin-top: var(--space-4);
  }
}
@media (min-width: 640px) {
  .dashboard__hero { margin-top: 0; }
}

@media (min-width: 1024px) {
  .dashboard__last {
    max-width: 38ch;
    border-top: 1px solid var(--line-subtle);
    padding-top: var(--space-20);
  }
  .dashboard__stats,
  .dashboard__source-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-12);
  }
  .dashboard__source dd { white-space: normal; overflow-wrap: anywhere; }
}
</style>
