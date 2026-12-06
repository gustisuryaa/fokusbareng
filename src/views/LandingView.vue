<script setup>
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: Landing page v3 (section 223:1017): L01 v3 desktop 1440, L01t tablet 768, L02 v3 ponsel 390, L02m menu terbuka.
// Pengguna yang sudah masuk diarahkan router ke Dasbor.
// Angka aturan dibaca dari gameRules.js supaya ikut berubah bila angka [USULAN] diganti.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ArenaPreview from '@/components/landing/ArenaPreview.vue'
import CheckInScreenPhone from '@/components/landing/CheckInScreenPhone.vue'
import ScaledFrame from '@/components/landing/ScaledFrame.vue'
import InviteLink from '@/components/lobby/InviteLink.vue'
import NotesInput from '@/components/lobby/NotesInput.vue'
import TierBadge from '@/components/profile/TierBadge.vue'
import RhythmBar from '@/components/solo/RhythmBar.vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { NORMAL_RULES, SOLO_RULES, TIERS } from '@/config/gameRules'
import { vReveal } from '@/directives/reveal'
import { reloadFromTop } from '@/lib/reloadPage'

// Sesudah daftar atau masuk, Dasbor langsung membuat room (lihat ?buat di DashboardView)
const CREATE_ROOM_ROUTE = { name: 'register', query: { redirect: '/dasbor?buat=1' } }

const NAV_SECTIONS = [
  { id: 'cara-main', label: 'Cara main' },
  { id: 'aturan', label: 'Aturan' },
  { id: 'gelar', label: 'Gelar' },
]
// Section aktif = yang batas atasnya terakhir melewati 35% tinggi layar; tetap Gelar sampai paling bawah
const ACTIVE_LINE = 0.35
const activeId = ref(null)
const linkEls = ref({})
const indicator = ref({ x: 0, width: 0 })
const snap = ref(false)
const mobileMenuOpen = ref(false)
const menuButton = ref(null)
const mobileDrawer = ref(null)

function updateActive() {
  let current = null
  for (const { id } of NAV_SECTIONS) {
    const el = document.getElementById(id)
    if (el && el.getBoundingClientRect().top <= window.innerHeight * ACTIVE_LINE) current = id
  }
  // Dari tidak ada ke ada: langsung pindah tanpa meluncur dari kiri
  snap.value = activeId.value === null
  activeId.value = current
  moveIndicator()
}

function moveIndicator() {
  const link = linkEls.value[activeId.value]
  if (!link || link.offsetWidth === 0) return
  indicator.value = { x: link.offsetLeft, width: link.offsetWidth }
}

// Ketukan di luar menu dan tombol Menu menutup menu, fokus tidak dipindah
function onPointerDown(event) {
  if (!mobileMenuOpen.value) return
  if (mobileDrawer.value?.contains(event.target) || menuButton.value?.contains(event.target)) return
  mobileMenuOpen.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape' && mobileMenuOpen.value) {
    mobileMenuOpen.value = false
    menuButton.value?.focus()
  }
}

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const landingEl = ref(null)
const heroEl = ref(null)
const finalEl = ref(null)
const footerNavEl = ref(null)
const hudEl = ref(null)
const scrolled = ref(false)
const pageSecLeft = ref(NORMAL_RULES.defaultDurationMin * 60)
const pageEnded = ref(false)
const hudLift = ref(0)
const hudHidden = ref(false)
let scrollFrame = 0

const clamp01 = (value) => Math.min(1, Math.max(0, value))

const hudClock = computed(() => {
  const sec = pageSecLeft.value
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
})

// Satu pembaruan per frame: progres halaman, parallax hero, cincin penutup, dan chip timer
function updateScroll() {
  const viewport = window.innerHeight
  const maxScroll = document.documentElement.scrollHeight - viewport
  const pageProgress = maxScroll > 0 ? clamp01(window.scrollY / maxScroll) : 0
  landingEl.value?.style.setProperty('--scroll-p', pageProgress.toFixed(4))
  scrolled.value = window.scrollY > 24
  pageSecLeft.value = Math.round(NORMAL_RULES.defaultDurationMin * 60 * (1 - pageProgress))

  const finalTop = finalEl.value?.getBoundingClientRect().top ?? viewport
  pageEnded.value = finalTop < viewport * 0.5
  if (pageEnded.value) pageSecLeft.value = 0
  // Chip naik di atas tautan footer bila keduanya bertemu, supaya tidak ada tautan yang tertutup
  const nav = footerNavEl.value?.getBoundingClientRect()
  const hudHeight = hudEl.value?.offsetHeight ?? 0
  const hudBottom = viewport - 24
  const overlaps = nav && hudHeight && nav.top < hudBottom + 8 && nav.bottom > hudBottom - hudHeight - 8
  hudLift.value = overlaps ? Math.round(hudBottom - nav.top + 16) : 0

  if (reducedMotion) return
  const hero = heroEl.value?.getBoundingClientRect()
  if (hero) heroEl.value.style.setProperty('--hero-p', clamp01(-hero.top / hero.height).toFixed(4))
  // Cincin sejajar (1) saat tengah section penutup sampai di tengah layar, tempat tombol Buat room berada
  const finalHeight = finalEl.value?.offsetHeight ?? 0
  finalEl.value?.style.setProperty('--final-p', clamp01((viewport - finalTop) / ((viewport + finalHeight) / 2)).toFixed(4))
}

function onScroll() {
  if (scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
    updateScroll()
    updateActive()
  })
}

onMounted(async () => {
  await nextTick()
  updateScroll()
  updateActive()
  document.fonts?.ready.then(updateActive)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('pointerdown', onPointerDown)
})

onBeforeUnmount(() => {
  window.cancelAnimationFrame(scrollFrame)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('pointerdown', onPointerDown)
})

const rules = NORMAL_RULES
const isDesktop = useIsDesktop()
const responseSec = rules.checkIn.responseWindowMs / 1000
const toleranceSec = rules.disconnectToleranceMs / 1000

const durationText = computed(() => {
  const list = rules.durationsMin
  return `${list.slice(0, -1).join(', ')}, atau ${list.at(-1)} menit`
})

const steps = [
  { title: 'Buat room', body: `Pilih durasi ${durationText.value}, lalu kirim tautan undangan ke satu teman.`, preview: 'invite' },
  { title: 'Tulis Notes', body: `Masing-masing menulis taruhan, maksimal ${rules.notes.maxLength} karakter. Notes terkunci begitu battle mulai.`, preview: 'notes' },
  { title: 'Jaga fokus', body: `Layar harus tetap menyala. Check-In muncul acak dan wajib dijawab dalam ${responseSec} detik.`, preview: 'checkin' },
  { title: 'Yang kalah traktir', body: 'Yang melewatkan Check-In atau keluar dari Arena kalah, lalu membaca Notes pemenang.', preview: 'result' },
]
// Desktop: satu langkah aktif tampil di panggung. Ponsel dan tablet: semua pratinjau tampil berurutan.
const activeStep = ref(0)
// Langkah 03: sheet Check-In naik lagi setiap kali langkah itu dipilih
const stageSheetOpen = ref(true)
let stageSheetTimer = 0
watch(activeStep, (step) => {
  if (step !== 2 || reducedMotion) return
  stageSheetOpen.value = false
  window.clearTimeout(stageSheetTimer)
  stageSheetTimer = window.setTimeout(() => (stageSheetOpen.value = true), 240)
})
onBeforeUnmount(() => window.clearTimeout(stageSheetTimer))
const notesFill = computed(() => Math.min(1, sampleNotes.value.length / NORMAL_RULES.notes.maxLength))
const sampleNotes = ref('Traktir es teh di kantin FTI.')
const halfSec = (rules.defaultDurationMin * 60) / 2
const checkInClock = `${Math.floor(halfSec / 60)}:${String(halfSec % 60).padStart(2, '0')}`

const refereeRules = [
  { text: `Tidak menjawab Check-In dalam ${responseSec} detik`, outcome: 'Kalah' },
  { text: 'Keluar dari Arena sebelum timer habis', outcome: 'Kalah' },
  { text: `Terputus lebih dari ${toleranceSec} detik`, outcome: 'Kalah' },
  { text: 'Dua pemain melewatkan Check-In yang sama', outcome: 'Seri' },
  { text: 'Timer habis dan dua-duanya bertahan', outcome: 'Seri' },
]

const pointsText = `Battle penuh: menang dapat ${rules.points.win} poin, seri ${rules.points.draw}, kalah ${rules.points.lose}. Bila battle berakhir lebih cepat, poinnya sebanding dengan menit yang berjalan. Belajar mandiri dapat 1 poin tiap ${SOLO_RULES.minutesPerPoint} menit.`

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

function tierBadgeSize(tierId) {
  if (isDesktop.value) {
    if (tierId === 'jawara') return 56
    if (tierId === 'tajam' || tierId === 'teguh') return 40
    return 32
  }
  return tierId === 'jawara' ? 40 : 28
}
</script>

<template>
  <div ref="landingEl" class="landing">
    <a href="#main-content" class="landing__skip body-14-semibold">Lewati ke konten utama</a>
    <!-- Garis progres gulir, seperti sisa waktu timer; panjangnya mengikuti --scroll-p -->
    <div class="landing__progress" aria-hidden="true" />
    <header class="landing__nav" :class="{ 'is-scrolled': scrolled }">
      <a href="/" class="landing__brand" aria-label="FokusBareng, muat ulang halaman" @click="reloadFromTop">
        <BrandLogo class="title-20 d-heading-24" />
      </a>
      <nav class="landing__nav-actions" aria-label="Navigasi utama">
        <ul class="landing__links landing__wide">
          <li
            class="landing__indicator"
            :class="{ 'is-visible': activeId, 'is-snap': snap }"
            :style="{ transform: `translateX(${indicator.x}px) scaleX(${indicator.width})` }"
            aria-hidden="true"
          />
          <li v-for="section in NAV_SECTIONS" :key="section.id">
            <a
              :ref="(el) => (linkEls[section.id] = el)"
              :href="`#${section.id}`"
              class="body-14-semibold"
              :class="{ 'is-active': activeId === section.id }"
              :aria-current="activeId === section.id ? 'location' : undefined"
            >{{ section.label }}</a>
          </li>
        </ul>
        <button
          type="button"
          ref="menuButton"
          class="landing__menu-btn body-14-semibold landing__narrow"
          :aria-expanded="mobileMenuOpen"
          aria-controls="landing-mobile-nav"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          {{ mobileMenuOpen ? 'Tutup' : 'Menu' }}
        </button>
        <!-- Di ponsel Masuk pindah ke Menu supaya header muat di lebar 360 px -->
        <RouterLink :to="{ name: 'login' }" class="landing__pill landing__pill--secondary body-14-semibold landing__wide">Masuk</RouterLink>
        <RouterLink :to="{ name: 'register' }" class="landing__pill landing__pill--primary body-14-semibold">Daftar</RouterLink>
      </nav>
    </header>

    <nav
      v-if="mobileMenuOpen"
      id="landing-mobile-nav"
      ref="mobileDrawer"
      class="landing__mobile-drawer landing__narrow"
      aria-label="Navigasi bagian"
    >
      <a
        v-for="section in NAV_SECTIONS"
        :key="section.id"
        :href="`#${section.id}`"
        class="landing__mobile-link body-16-semibold"
        :class="{ 'is-active': activeId === section.id }"
        @click="mobileMenuOpen = false"
      >
        {{ section.label }}
      </a>
      <RouterLink :to="{ name: 'login' }" class="landing__mobile-link body-16-semibold">Masuk</RouterLink>
    </nav>

    <main id="main-content">
      <section ref="heroEl" class="landing__hero landing__wrap" aria-labelledby="hero-title">
        <div class="landing__hero-text">
          <h1 id="hero-title" class="heading-40 d-display-56 d-display-fluid">Fokus bareng teman. Yang lengah duluan, kalah.</h1>
          <p class="body-16-regular landing__muted landing__lead">
            Buat room, kirim tautan, lalu jaga layar tetap menyala sampai timer habis. Check-In muncul acak supaya
            kalian benar-benar belajar. Yang kalah menjalankan Notes pemenang, misalnya traktir es teh di kantin FTI.
          </p>
          <div class="landing__cta">
            <AppButton :to="CREATE_ROOM_ROUTE">Buat room</AppButton>
            <AppButton variant="secondary" :to="{ hash: '#cara-main' }">Lihat cara main</AppButton>
          </div>
          <p class="caption-13-regular landing__muted">
            Untuk mahasiswa Informatika UII. Jalan di peramban ponsel dan laptop, tanpa instal.
          </p>
        </div>
        <ArenaPreview class="landing__visual" />
      </section>

      <section id="cara-main" class="landing__band landing__band--surface landing__band--compact" aria-labelledby="steps-title">
        <div class="landing__wrap landing__stack">
          <div v-reveal class="landing__heading">
            <h2 id="steps-title" class="heading-28 d-heading-40">Empat langkah, satu timer.</h2>
          </div>
          <div v-reveal class="landing__howto">
            <template v-for="(step, index) in steps" :key="step.title">
              <div
                class="landing__step"
                :class="{ 'is-active': isDesktop && activeStep === index }"
                :style="{ '--i': index, '--row': index + 1 }"
              >
                <h3 class="landing__step-title">
                  <!-- Ponsel dan tablet menampilkan semua pratinjau berurutan (Figma L02, L01t), jadi langkah bukan tombol -->
                  <button
                    v-if="isDesktop"
                    type="button"
                    class="landing__step-btn title-20"
                    :aria-pressed="activeStep === index"
                    :aria-controls="`step-stage-${index}`"
                    @click="activeStep = index"
                  >
                    <span class="landing__step-num">{{ String(index + 1).padStart(2, '0') }}</span>
                    {{ step.title }}
                  </button>
                  <span v-else class="landing__step-label title-20">
                    <span class="landing__step-num">{{ String(index + 1).padStart(2, '0') }}</span>
                    {{ step.title }}
                  </span>
                </h3>
                <span class="landing__step-bar" aria-hidden="true">
                  <span class="landing__step-fill" :style="{ width: `${(index + 1) * 25}%` }" />
                </span>
                <p class="body-14-regular landing__muted">{{ step.body }}</p>
              </div>
              <div
                :id="`step-stage-${index}`"
                class="landing__stage"
                :class="{ 'is-active': activeStep === index }"
                :style="{ '--row': index + 1 }"
              >
                <p class="caption-13-semibold landing__amber">Contoh langkah {{ String(index + 1).padStart(2, '0') }}</p>
                <div v-if="step.preview === 'invite'" class="landing__stage-body">
                  <p class="title-20">Menunggu lawan</p>
                  <InviteLink room-id="contoh" :copyable="false" />
                  <span class="landing__stage-flag caption-13-semibold">
                    <AppIcon name="check" :size="16" />
                    Tersalin
                  </span>
                  <p class="caption-13-regular landing__muted">Tautan ini yang kamu kirim ke satu teman.</p>
                </div>
                <div v-else-if="step.preview === 'notes'" class="landing__stage-body">
                  <p :id="`step-notes-label-${index}`" class="title-20">Notes untuk lawan</p>
                  <NotesInput
                    :id="`step-notes-${index}`"
                    v-model="sampleNotes"
                    :labelledby="`step-notes-label-${index}`"
                    hint="Lawan baru bisa membaca setelah hasil keluar."
                  />
                  <span class="landing__notes-meter" aria-hidden="true">
                    <span class="landing__notes-fill" :style="{ '--fill': notesFill }" />
                  </span>
                  <span class="landing__stage-flag caption-13-semibold">Terkunci saat battle mulai</span>
                </div>
                <!-- inert: tombol di gambar ini tidak bisa difokus atau diklik; yang bisa dicoba ada di hero -->
                <div v-else-if="step.preview === 'checkin'" class="landing__stage-phone" aria-hidden="true" inert>
                  <ScaledFrame :width="390" :height="844">
                    <CheckInScreenPhone :clock="checkInClock" :progress="0.5" :seconds="responseSec" :sheet-open="stageSheetOpen" />
                  </ScaledFrame>
                </div>
                <div v-else class="landing__stage-body landing__stage-result">
                  <p class="caption-12-semibold landing__amber">Notes dari pemenang</p>
                  <p class="heading-24">Lawan menang</p>
                  <p class="landing__stage-note title-20">{{ sampleNotes || 'Traktir es teh di kantin FTI.' }}</p>
                  <p class="body-14-regular landing__muted">Ditulis lawan sebelum battle dimulai.</p>
                </div>
              </div>
            </template>
          </div>
        </div>
      </section>

      <section id="aturan" class="landing__band" aria-labelledby="rules-title">
        <div class="landing__wrap landing__split">
          <div v-reveal class="landing__heading landing__side">
            <h2 id="rules-title" class="heading-28 d-heading-40">Wasitnya otomatis, jadi tidak ada debat.</h2>
            <p class="body-14-regular d-body-16-regular landing__muted">
              Setiap jawaban Check-In dicatat dengan waktu server. Hasil battle ditentukan dari catatan itu, bukan dari
              pengakuan pemain.
            </p>
          </div>
          <div class="landing__ledger">
            <div class="landing__ledger-head caption-12-semibold landing__muted" aria-hidden="true">
              <span>Kondisi di Arena</span>
              <span>Keputusan wasit</span>
            </div>
            <ul v-reveal class="landing__rules">
              <li
                v-for="(rule, index) in refereeRules"
                :key="rule.text"
                :style="{ '--row': index }"
                class="landing__rule"
                :class="{ 'landing__rule--draw': rule.outcome === 'Seri' }"
              >
                <span class="body-16-semibold">{{ rule.text }}</span>
                <span
                  class="landing__outcome caption-12-semibold"
                  :class="rule.outcome === 'Kalah' ? 'landing__outcome--danger' : 'landing__outcome--draw'"
                >
                  <AppIcon :name="rule.outcome === 'Kalah' ? 'cross' : 'minus'" :size="16" />
                  {{ rule.outcome }}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section id="gelar" class="landing__band landing__band--surface" aria-labelledby="tiers-title">
        <div class="landing__wrap landing__stack">
          <div v-reveal class="landing__heading landing__tiers-head">
            <h2 id="tiers-title" class="heading-28 d-heading-40">
              Poin terkumpul tiap battle. <br class="only-desktop" />Gelar naik sendiri.
            </h2>
            <p class="body-14-regular d-body-16-regular landing__muted">{{ pointsText }}</p>
          </div>
          <ol v-reveal class="landing__tiers">
            <li
              v-for="(tier, index) in TIERS"
              :key="tier.id"
              class="landing__tier"
              :class="`landing__tier--${tier.id}`"
              :style="{ '--tier-step': index }"
            >
              <TierBadge :tier="tier.id" :size="tierBadgeSize(tier.id)" />
              <span class="landing__tier-text">
                <span class="body-16-semibold d-title-20" :class="{ 'landing__jawara': tier.id === 'jawara' }">{{ tier.name }}</span>
                <span class="caption-13-regular landing__muted">{{ tier.minPoints }} poin</span>
              </span>
            </li>
          </ol>
        </div>
      </section>

      <section class="landing__band landing__band--compact" aria-labelledby="solo-title">
        <div class="landing__wrap landing__split landing__split--center">
          <div v-reveal class="landing__heading landing__side">
            <h2 id="solo-title" class="heading-28 d-heading-40">Belum ada lawan? Fokus sendiri dulu.</h2>
            <p class="body-14-regular d-body-16-regular landing__muted">
              Pilih ritme belajar, nyalakan timer, dan Check-In acak tetap jalan supaya kamu jujur ke diri sendiri.
            </p>
            <div class="landing__solo-cta only-desktop">
              <AppButton variant="secondary" :to="{ name: 'register', query: { redirect: '/mandiri' } }">
                Coba belajar mandiri
              </AppButton>
            </div>
          </div>
          <div v-reveal class="landing__rhythms">
            <div
              v-for="(technique, index) in techniques"
              :key="technique.id"
              class="landing__rhythm"
              :style="{ '--i': index }"
            >
              <div class="landing__rhythm-head">
                <span class="body-16-semibold">{{ technique.name }}</span>
                <span class="caption-12-semibold landing__muted">{{ technique.caption }}</span>
              </div>
              <div class="landing__rhythm-fill">
                <RhythmBar :items="technique.items" highlight show-breaks />
              </div>
            </div>
            <div class="landing__legend caption-12-regular landing__muted" aria-hidden="true">
              <span><i class="landing__swatch landing__swatch--focus" />Fokus</span>
              <span><i class="landing__swatch landing__swatch--break" />Istirahat</span>
            </div>
            <div class="only-mobile">
              <AppButton variant="secondary" block :to="{ name: 'register', query: { redirect: '/mandiri' } }">
                Coba belajar mandiri
              </AppButton>
            </div>
          </div>
        </div>
      </section>

      <section ref="finalEl" class="landing__band landing__band--surface landing__final" aria-labelledby="final-title">
        <!-- Motif cincin fokus berpasangan seperti logo; busur amber = sisa waktu. Di bawah tombol supaya tidak melintasi teks. -->
        <svg class="landing__rings" viewBox="0 0 960 960" fill="none" aria-hidden="true">
          <g class="landing__ring-outer">
            <circle cx="480" cy="480" r="476" class="landing__ring" />
            <circle cx="480" cy="480" r="476" class="landing__ring-time" pathLength="100" stroke-dasharray="25 75" transform="rotate(-90 480 480)" />
          </g>
          <g class="landing__ring-inner">
            <circle cx="480" cy="480" r="406" class="landing__ring" />
            <circle cx="480" cy="480" r="406" class="landing__ring-time" pathLength="100" stroke-dasharray="25 75" transform="rotate(-90 480 480)" />
          </g>
        </svg>
        <div v-reveal class="landing__wrap landing__final-inner">
          <h2 id="final-title" class="heading-28 d-heading-48">Halamannya sudah habis. Timer-nya belum.</h2>
          <p class="body-14-regular d-body-16-regular landing__muted">
            Buat room sekarang dan kirim tautannya ke teman sekelas.
          </p>
          <div class="landing__final-cta">
            <AppButton :to="CREATE_ROOM_ROUTE">Buat room</AppButton>
          </div>
        </div>
      </section>
    </main>

    <!-- Chip sisa waktu halaman (desktop): metafora timer untuk progres gulir -->
    <div
      ref="hudEl"
      class="landing__hud"
      :class="{ 'is-hidden': hudHidden }"
      :style="{ transform: hudLift ? `translateY(-${hudLift}px)` : undefined }"
    >
      <span v-if="!hudHidden" class="landing__hud-time" aria-hidden="true">
        <span class="body-16-semibold landing__hud-clock">{{ hudClock }}</span>
        <span class="caption-12-regular landing__muted">{{ pageEnded ? 'Giliranmu' : 'sisa halaman' }}</span>
      </span>
      <button
        type="button"
        class="landing__hud-toggle caption-13-semibold"
        :aria-pressed="hudHidden"
        aria-label="Sembunyikan timer halaman"
        @click="hudHidden = !hudHidden"
      >
        <AppIcon v-if="!hudHidden" name="cross" :size="16" />
        <span v-else>Timer</span>
      </button>
    </div>

    <footer class="landing__footer">
      <div id="data" class="landing__footer-id">
        <BrandLogo class="title-20 d-heading-24" />
        <p class="caption-13-regular landing__muted">Proyek MPTI dan PABW · Informatika UII · 2026</p>
        <p class="caption-13-regular landing__muted">Kelompok 6 · E-Duel</p>
        <h2 class="body-14-semibold landing__footer-title">Data yang kami simpan</h2>
        <p class="caption-13-regular landing__muted landing__footer-data">
          Akunmu menyimpan nama tampilan, email, dan kata sandi dalam bentuk hash. Riwayat battle dan sesi belajar mandiri
          disimpan untuk menjalankan room dan menghitung gelar. Data disimpan di database MySQL dan hanya dipakai untuk
          FokusBareng.
        </p>
      </div>
      <nav ref="footerNavEl" class="landing__footer-nav" aria-label="Navigasi footer">
        <a v-for="section in NAV_SECTIONS" :key="section.id" :href="`#${section.id}`" class="landing__footer-link body-14-semibold">{{ section.label }}</a>
        <RouterLink :to="{ name: 'login' }" class="landing__footer-link body-14-semibold">Masuk</RouterLink>
        <RouterLink :to="{ name: 'register' }" class="landing__footer-link body-14-semibold">Daftar</RouterLink>
      </nav>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  --landing-gutter: var(--space-20);
  --landing-band: 64px;
  --landing-content: 1200px;

  min-height: 100dvh;
  background-color: var(--bg-base);
  color: var(--text-primary);
}

.landing__skip {
  position: absolute;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  top: var(--space-12);
  left: var(--space-12);
  z-index: var(--z-toast);
  padding: var(--space-12) var(--space-16);
  background-color: var(--accent-amber);
  color: var(--text-on-accent);
  border-radius: var(--radius-pill);
  text-decoration: none;
  transform: translateY(-200%);
}

.landing__skip:focus-visible {
  transform: translateY(0);
}

.landing__wrap {
  width: 100%;
  max-width: calc(var(--landing-content) + 2 * var(--landing-gutter));
  margin-inline: auto;
  padding-inline: var(--landing-gutter);
}

.landing__muted {
  color: var(--text-secondary);
}

.landing__amber {
  color: var(--accent-amber);
}

.landing__jawara {
  color: var(--accent-jawara);
}

/* Jarak dan padding header dirapatkan di ponsel supaya tetap muat di lebar 320 px; dikembalikan di desktop */
.landing__nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-8);
  padding: var(--space-16) var(--landing-gutter);
  background-color: var(--bg-base);
}

.landing__brand {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  border-radius: var(--radius-12);
  text-decoration: none;
}

.landing__nav-actions {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.landing__nav-actions .landing__pill {
  padding-inline: var(--space-12);
}

.landing__links {
  position: relative;
  display: flex;
  gap: var(--space-8);
  margin: 0 var(--space-12) 0 0;
  padding: 0;
  list-style: none;
}

.landing__links .landing__indicator {
  position: absolute;
  bottom: 4px;
  left: 0;
  /* Lebar 1 px lalu di-scaleX ke lebar tautan: transisi cukup di transform, tanpa menganimasikan width */
  width: 1px;
  height: 2px;
  transform-origin: left;
  background-color: var(--accent-amber);
  border-radius: var(--radius-pill);
  opacity: 0;
}

.landing__links .landing__indicator.is-visible {
  opacity: 1;
}

.landing__links .landing__indicator.is-snap {
  transition: none;
}

@media (prefers-reduced-motion: no-preference) {
  .landing__links .landing__indicator {
    transition:
      transform var(--motion-base) var(--ease-out),
      opacity var(--motion-fast) var(--ease-out);
  }
}

.landing__links a {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-12);
  /* Primer, bukan sekunder: di atas header kaca teks sekunder turun ke 3,3:1. Yang aktif ditandai indikator. */
  color: var(--text-primary);
  text-decoration: none;
  transition: color var(--motion-fast) var(--ease-out);
}


.landing__links a:focus-visible,
.landing__pill:focus-visible,
.landing__menu-btn:focus-visible,
.landing__mobile-link:focus-visible,
.landing__brand:focus-visible {
  outline: var(--focus-ring-width) solid var(--text-primary);
  outline-offset: var(--focus-ring-offset);
  border-radius: var(--radius-pill);
}

.landing__menu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-12);
  background: transparent;
  border: var(--line-width) solid var(--line-input);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
}

.landing__mobile-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-8) var(--landing-gutter) var(--space-16);
  background-color: var(--bg-surface);
  border-bottom: var(--line-width) solid var(--line-subtle);
}

.landing__mobile-link {
  display: flex;
  align-items: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-12);
  border-radius: var(--radius-12);
  color: var(--text-secondary);
  text-decoration: none;
}

.landing__mobile-link.is-active {
  background-color: var(--bg-elevated);
  color: var(--text-primary);
}

.landing__pill {
  display: inline-flex;
  align-items: center;
  height: var(--tap-min);
  padding-inline: var(--space-16);
  border: var(--line-width) solid transparent;
  border-radius: var(--radius-pill);
  text-decoration: none;
  white-space: nowrap;
  transition: background-color var(--motion-fast) var(--ease-out);
}

.landing__pill--primary {
  background-color: var(--accent-amber);
  color: var(--text-on-accent);
}

.landing__pill--primary:active {
  background-color: var(--accent-amber-pressed);
}

.landing__pill--secondary {
  border-color: var(--line-input);
  color: var(--text-primary);
}

.landing__pill--secondary:active,
.landing__menu-btn:active {
  background-color: var(--bg-pressed);
}

@media (hover: hover) {
  .landing__pill--primary:hover {
    background-color: var(--accent-amber-hover);
  }

  .landing__pill--secondary:hover,
  .landing__menu-btn:hover {
    background-color: var(--bg-elevated);
  }
}

.landing__hero {
  display: flex;
  flex-direction: column;
  gap: var(--space-24);
  padding-top: var(--space-28);
  padding-bottom: var(--landing-band);
}

.landing__hero-text {
  display: flex;
  flex-direction: column;
  gap: var(--space-24);
}

.landing__hero-text h1,
.landing__heading h2,
.landing__step h3 {
  margin: 0;
}

.landing__hero-text p,
.landing__heading p,
.landing__step p,
.landing__final p {
  margin: 0;
}

.landing__cta {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.landing__visual {
  margin-top: var(--space-16);
}

.landing__band {
  padding-block: var(--landing-band);
  scroll-margin-top: var(--space-16);
}

.landing__band--compact {
  padding-block: 56px;
}

.landing__band--surface {
  background-color: var(--bg-surface);
}

.landing__stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-28);
}

.landing__heading {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.landing__split {
  display: flex;
  flex-direction: column;
  gap: var(--space-28);
}

.landing__howto {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-12);
}

.landing__step {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  padding: var(--space-20);
  border: var(--line-width) solid transparent;
  border-radius: var(--radius-20);
}

.landing__step.is-active {
  background-color: var(--bg-elevated);
  border-color: var(--line-input);
}

.landing__step-title {
  margin: 0;
}

.landing__step-label {
  display: flex;
  align-items: center;
  gap: var(--space-16);
}

.landing__step-btn {
  display: flex;
  align-items: center;
  gap: var(--space-16);
  width: 100%;
  min-height: var(--tap-min);
  padding: 0;
  background: none;
  border: 0;
  color: var(--text-primary);
  text-align: left;
}

/* Seluruh kartu bisa diklik, tombolnya tetap satu elemen fokus */
.landing__step-btn::after {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-20);
  content: '';
}

.landing__step-btn:focus-visible {
  outline: none;
}

.landing__step-btn:focus-visible::after {
  outline: var(--focus-ring-width) solid var(--accent-amber);
  outline-offset: var(--focus-ring-offset);
}

.landing__step-num {
  color: var(--text-secondary);
}

.landing__step.is-active .landing__step-num {
  color: var(--accent-amber);
}

.landing__step p {
  margin: 0;
}

.landing__step-bar {
  position: relative;
  height: 4px;
  background-color: var(--line-subtle);
  border-radius: var(--radius-pill);
  overflow: hidden;
}

.landing__stage {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin-bottom: var(--space-12);
  padding: var(--space-24);
  background-color: var(--bg-base);
  border-radius: var(--radius-24);
}

.landing__stage p {
  margin: 0;
}

.landing__stage-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.landing__stage-phone {
  width: min(220px, 70%);
  margin-inline: auto;
  border-radius: var(--radius-20);
  overflow: hidden;
}

.landing__stage-flag {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-12) var(--space-4) var(--space-8);
  background-color: var(--status-success-tint);
  border-radius: var(--radius-pill);
  color: var(--status-success);
}

.landing__notes-meter {
  height: 4px;
  background-color: var(--line-subtle);
  border-radius: var(--radius-pill);
  overflow: hidden;
}

.landing__notes-fill {
  display: block;
  height: 100%;
  background-color: var(--accent-amber);
  transform: scaleX(var(--fill, 0));
  transform-origin: left;
}

.landing__stage-note {
  padding: var(--space-16) var(--space-20);
  background-color: var(--bg-elevated);
  border-radius: var(--radius-16);
}

.landing__step-fill {
  display: block;
  height: 100%;
  background-color: var(--text-secondary);
  border-radius: var(--radius-pill);
}

.landing__step.is-active .landing__step-fill {
  background-color: var(--accent-amber);
}

.landing__ledger {
  background-color: var(--bg-surface);
  border: var(--line-width) solid var(--line-subtle);
  border-radius: var(--radius-20);
  overflow: hidden;
}

.landing__ledger-head {
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-12) var(--space-24);
  background-color: var(--bg-elevated);
  border-bottom: var(--line-width) solid var(--bg-pressed);
}

.landing__rules {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.landing__rule {
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: var(--space-8);
  padding: var(--space-16) var(--space-20);
}

.landing__rule:not(:first-child) {
  border-top: var(--line-width) solid var(--bg-pressed);
}

.landing__outcome {
  display: inline-flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-12) var(--space-4) var(--space-8);
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.landing__outcome--danger {
  background-color: color-mix(in srgb, var(--status-danger) 14%, transparent);
  color: var(--status-danger);
}

.landing__outcome--draw {
  background-color: var(--bg-elevated);
  color: var(--text-secondary);
}

.landing__tiers-head {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.landing__tiers {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}

.landing__tier {
  display: flex;
  align-items: center;
  gap: var(--space-16);
  padding: var(--space-16) var(--space-20);
  background-color: var(--bg-elevated);
  border: var(--line-width) solid transparent;
  border-radius: var(--radius-16);
}

.landing__tier--teralihkan {
  background-color: var(--bg-base);
  border-color: var(--line-subtle);
}

.landing__tier--tajam {
  border-color: color-mix(in srgb, var(--accent-amber) 40%, transparent);
}

.landing__tier--jawara {
  background-color: color-mix(in srgb, var(--accent-jawara) 10%, var(--bg-elevated));
  border-width: var(--line-width-strong);
  border-color: var(--accent-jawara);
}

.landing__tier-text {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-8);
}

.landing__rhythms {
  display: flex;
  flex-direction: column;
  gap: var(--space-24);
  padding: var(--space-24);
  background-color: var(--bg-surface);
  border: var(--line-width) solid var(--line-subtle);
  border-radius: var(--radius-20);
}

.landing__rhythm {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.landing__rhythm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.landing__legend {
  display: flex;
  gap: var(--space-20);
  padding-top: var(--space-4);
}

.landing__legend span {
  display: inline-flex;
  align-items: center;
  gap: var(--space-8);
}

.landing__swatch {
  width: var(--space-8);
  height: var(--space-8);
  background-color: var(--line-input);
  border-radius: var(--radius-pill);
}

.landing__swatch--focus {
  background-color: var(--accent-amber);
}

.landing__swatch--break {
  background-color: var(--status-success);
}

.landing__final {
  position: relative;
  padding-block: 72px 160px;
  overflow: hidden;
}

.landing__final-inner {
  position: relative;
}

.landing__rings {
  position: absolute;
  left: 50%;
  bottom: calc(96px - min(960px, 150vw));
  width: min(960px, 150vw);
  height: auto;
  transform: translateX(-50%);
  pointer-events: none;
}

.landing__ring-outer,
.landing__ring-inner {
  transform-box: view-box;
  transform-origin: 480px 480px;
}

@media (prefers-reduced-motion: no-preference) {
  .landing__ring-outer {
    transform: rotate(calc((1 - var(--final-p, 1)) * -60deg));
  }

  .landing__ring-inner {
    transform: rotate(calc((1 - var(--final-p, 1)) * 60deg));
  }
}

.landing__ring {
  stroke: var(--line-subtle);
  stroke-width: 3;
}

.landing__ring-time {
  stroke: var(--accent-amber);
  stroke-width: 3;
  stroke-linecap: round;
}

.landing__final-inner {
  display: flex;
  flex-direction: column;
  gap: var(--space-16);
}

.landing__final-inner h2 {
  margin: 0;
}

.landing__final-cta {
  display: flex;
  flex-direction: column;
  padding-top: var(--space-8);
}

.landing__footer {
  display: flex;
  flex-direction: column;
  gap: var(--space-32);
  padding: var(--space-40) var(--landing-gutter);
  scroll-margin-top: var(--space-16);
}

.landing__footer p,
.landing__footer h2 {
  margin: 0;
}

.landing__footer-id {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  max-width: 560px;
}

.landing__footer-title {
  margin-top: var(--space-8);
}

.landing__footer-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
  /* Padding tautan memperbesar area ketuk; teksnya tetap sejajar tepi isi */
  margin-inline: calc(var(--space-8) * -1);
}

.landing__footer-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-min);
  padding-inline: var(--space-8);
  color: var(--text-primary);
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 4px;
  transition: text-decoration-color var(--motion-fast) var(--ease-out);
}

.landing__footer-link:active {
  color: var(--text-secondary);
}

.landing__footer-link:focus-visible {
  outline: var(--focus-ring-width) solid var(--text-primary);
  outline-offset: var(--focus-ring-offset);
}

@media (hover: hover) {
  .landing__footer-link:hover {
    text-decoration-color: currentColor;
  }
}

/* Header: ponsel memakai Menu, mulai tablet anchor dan Masuk tampil (Figma L01t) */
.landing__wide {
  display: none !important;
}

.landing__progress {
  position: fixed;
  inset: 0 0 auto;
  z-index: var(--z-toast);
  height: var(--progress-height);
  background-color: var(--accent-amber);
  transform: scaleX(var(--scroll-p, 0));
  transform-origin: left;
  pointer-events: none;
}

/* Header menempel: garis tipis muncul setelah digulir supaya header terpisah dari isi di bawahnya */
.landing__nav::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: var(--line-width);
  background-color: var(--line-subtle);
  opacity: 0;
  content: '';
}

.landing__nav.is-scrolled::after {
  opacity: 1;
}

@media (prefers-reduced-motion: no-preference) {
  .landing__nav::after {
    transition: opacity var(--motion-base) var(--ease-out);
  }
}

/* Chip timer halaman: hanya desktop, supaya tidak menutup isi di ponsel dan tablet */
.landing__hud {
  display: none;
}

@media (min-width: 1024px) {
  .landing__hud {
    position: fixed;
    right: var(--space-24);
    bottom: var(--space-24);
    z-index: var(--z-menu);
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-4) var(--space-4) var(--space-4) var(--space-20);
    background-color: var(--bg-elevated);
    border: var(--line-width) solid var(--line-input);
    border-radius: var(--radius-pill);
  }

  .landing__hud.is-hidden {
    padding-left: var(--space-4);
  }

}

@media (min-width: 1024px) and (prefers-reduced-motion: no-preference) {
  .landing__hud {
    transition: transform var(--motion-fast) var(--ease-out);
  }
}

.landing__hud-time {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.landing__hud-clock {
  font-variant-numeric: tabular-nums;
}

.landing__hud-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--tap-min);
  min-height: var(--tap-min);
  padding-inline: var(--space-12);
  background: none;
  border: 0;
  border-radius: var(--radius-pill);
  color: var(--text-primary);
}

.landing__hud-toggle:active {
  background-color: var(--bg-pressed);
}

.landing__hud-toggle:focus-visible {
  outline: var(--focus-ring-width) solid var(--text-primary);
  outline-offset: var(--focus-ring-offset);
}

@media (hover: hover) {
  .landing__hud-toggle:hover {
    background-color: var(--bg-pressed);
  }
}

@media (prefers-reduced-motion: no-preference) {
  /* Judul section: satu gerak masuk per section, bukan per elemen (design_terbaru.md bagian 7) */
  .landing__heading.reveal,
  .landing__final-inner.reveal {
    opacity: 0;
    transform: translateY(var(--space-16));
    transition:
      opacity 480ms var(--ease-out),
      transform 480ms var(--ease-out);
  }

  .landing__heading.reveal.is-visible,
  .landing__final-inner.reveal.is-visible {
    opacity: 1;
    transform: none;
  }

  /* Cara main: bar timer berjalan dari langkah 1 ke 4, tiap langkah menyala saat bar-nya terisi */
  .landing__howto.reveal .landing__step-fill {
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 640ms var(--ease-out);
    transition-delay: calc(var(--i, 0) * 260ms + 120ms);
  }

  .landing__howto.reveal.is-visible .landing__step-fill {
    transform: scaleX(1);
  }

  .landing__howto.reveal .landing__step h3,
  .landing__howto.reveal .landing__step p {
    opacity: 0.32;
    transition: opacity 420ms var(--ease-out);
    transition-delay: calc(var(--i, 0) * 260ms + 360ms);
  }

  .landing__howto.reveal.is-visible .landing__step h3,
  .landing__howto.reveal.is-visible .landing__step p {
    opacity: 1;
  }

  /* Aturan: wasit mengecap keputusan baris demi baris */
  .landing__rules.reveal .landing__outcome {
    opacity: 0;
    transform: scale(0.8);
    transition:
      opacity 220ms var(--ease-out),
      transform 360ms var(--ease-stamp);
    transition-delay: calc(var(--row, 0) * 150ms + 250ms);
  }

  .landing__rules.reveal.is-visible .landing__outcome {
    opacity: 1;
    transform: none;
  }

  /* Gelar: tangga dinaiki dari Teralihkan ke Jawara, Jawara memantul sekali di puncak */
  .landing__tiers.reveal .landing__tier {
    opacity: 0;
    transform: translateY(var(--space-24));
    transition:
      opacity 400ms var(--ease-out),
      transform 520ms var(--ease-out);
    transition-delay: calc(var(--tier-step, 0) * 120ms + 100ms);
  }

  .landing__tiers.reveal.is-visible .landing__tier {
    opacity: 1;
    transform: none;
  }

  .landing__tiers.reveal.is-visible .landing__tier--jawara :deep(img) {
    animation: landing-crown 520ms var(--ease-stamp) 1000ms both;
  }

  @keyframes landing-crown {
    40% {
      transform: scale(1.12);
    }

    100% {
      transform: none;
    }
  }

  .landing__rhythms.reveal .landing__rhythm-fill {
    clip-path: inset(0 100% 0 0);
    transition: clip-path 780ms var(--ease-out);
    transition-delay: calc(var(--i, 0) * 140ms + 100ms);
  }

  .landing__rhythms.reveal.is-visible .landing__rhythm-fill {
    clip-path: inset(0 0 0 0);
  }
}

@media (min-width: 640px) {
  .landing {
    --landing-gutter: var(--space-32);
    --landing-band: 76px;
  }

  .landing__cta,
  .landing__final-cta {
    flex-direction: row;
  }

  .landing__visual {
    max-width: 560px;
  }

  .landing__wide {
    display: flex !important;
  }

  .landing__narrow {
    display: none !important;
  }

  /* Header menempel mulai tablet supaya anchor tetap terjangkau */
  .landing__nav {
    position: sticky;
    top: 0;
    z-index: var(--z-menu);
  }

  /* Frosted: isi halaman samar terlihat di belakang header. Pengecualian glassmorphism di design_terbaru.md bagian 7. */
  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
    .landing__nav {
      background-color: var(--nav-frost-bg);
      -webkit-backdrop-filter: blur(var(--nav-frost-blur)) saturate(140%);
      backdrop-filter: blur(var(--nav-frost-blur)) saturate(140%);
    }
  }

  @media (prefers-reduced-transparency: reduce) {
    .landing__nav {
      background-color: var(--bg-base);
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }
  }

  .landing__band {
    scroll-margin-top: calc(var(--header-height-d) + var(--space-8));
  }

  /* Tablet: tiap langkah di kiri, pratinjaunya di kanan */
  .landing__howto {
    grid-template-columns: minmax(0, 1fr) minmax(0, 280px);
    align-items: center;
    column-gap: var(--space-24);
  }

  .landing__stage {
    margin-bottom: 0;
  }

  .landing__hero-text {
    max-width: 520px;
  }

  .landing__ledger-head {
    display: flex;
  }

  .landing__rule {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .landing__tiers {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .landing__tier--jawara {
    grid-column: 1 / -1;
    padding: var(--space-20) var(--space-24);
  }
}

@media (min-width: 1024px) {
  .landing {
    /* 120 px di 1440 seperti Figma, menyempit di laptop kecil supaya mockup tidak ikut mengecil */
    --landing-gutter: clamp(var(--space-40), 8.3vw, 120px);
    --landing-band: 96px;
  }

  /* 40 px di 1440 seperti L01, lalu ikut menengah di layar lebih lebar supaya sejajar dengan isi */
  .landing__nav,
  .landing__footer {
    padding-inline: max(var(--space-40), calc((100% - 1360px) / 2));
  }

  .landing__nav {
    gap: var(--space-12);
  }

  .landing__nav-actions {
    gap: var(--space-8);
  }

  .landing__nav-actions .landing__pill {
    padding-inline: var(--space-16);
  }

  .landing__nav {
    height: var(--header-height-d);
  }

  .landing__band--compact {
    padding-block: 80px;
  }

  .landing__hero {
    display: grid;
    grid-template-columns: minmax(0, 480fr) minmax(0, 664fr);
    align-items: center;
    gap: clamp(var(--space-32), 4.5vw, var(--space-56));
    padding-top: var(--space-48);
    padding-bottom: 88px;
  }

  .landing__hero-text {
    gap: var(--space-20);
  }

  .landing__lead {
    max-width: 460px;
  }

  .landing__cta {
    margin-top: var(--space-12);
    margin-bottom: var(--space-12);
  }

  .landing__visual {
    max-width: none;
    margin-top: 0;
  }

  .landing__stack {
    gap: var(--space-40);
  }

  .landing__heading {
    gap: var(--space-16);
  }

  .landing__split {
    display: grid;
    grid-template-columns: minmax(280px, 38%) minmax(0, 1fr);
    align-items: start;
    gap: clamp(var(--space-32), 5vw, 72px);
  }

  .landing__split--center {
    align-items: center;
  }

  /* Desktop: stepper di kiri, satu panggung pratinjau untuk langkah aktif di kanan */
  .landing__howto {
    grid-template-columns: minmax(0, 42fr) minmax(0, 58fr);
    align-items: start;
    column-gap: var(--space-48);
    row-gap: var(--space-8);
  }

  .landing__step {
    grid-column: 1;
    grid-row: var(--row);
    padding: var(--space-20) var(--space-24);
  }

  .landing__stage {
    display: none;
    grid-column: 2;
    grid-row: 1 / span 4;
    align-self: stretch;
    justify-content: center;
    padding: var(--space-48);
  }

  .landing__stage.is-active {
    display: flex;
  }

  .landing__stage-phone {
    width: 240px;
  }

  .landing__rule {
    padding: var(--space-20) var(--space-24);
  }


  .landing__tiers {
    grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.18fr);
    align-items: end;
    gap: var(--space-16);
  }

  .landing__tier {
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-20);
    min-height: calc(156px + var(--tier-step, 0) * var(--space-20));
    padding: var(--space-24);
    border-radius: var(--radius-20);
  }

  .landing__tier--jawara {
    grid-column: auto;
    padding: var(--space-28) var(--space-24);
  }

  .landing__tier-text {
    flex: 0 0 auto;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
  }

  .landing__solo-cta {
    padding-top: var(--space-16);
  }

  .landing__rhythms {
    gap: var(--space-28);
    padding: var(--space-32);
  }

  .landing__final {
    padding-block: 88px 180px;
  }

  .landing__final-inner {
    align-items: center;
    gap: var(--space-20);
    text-align: center;
  }

  .landing__final-cta {
    padding-top: var(--space-12);
  }

  .landing__footer {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
    padding-block: var(--space-48);
  }
}

/* Panggung Cara main (desktop): pratinjau masuk sekali setiap langkah dipilih, lalu satu gerak kecil per langkah.
   Tidak ada loop; kurangi gerakan menampilkan keadaan akhir langsung. */
@media (min-width: 1024px) and (prefers-reduced-motion: no-preference) {
  .landing__stage.is-active {
    animation: landing-stage-in var(--motion-base) var(--ease-out) both;
  }

  .landing__stage.is-active .landing__stage-flag {
    animation: landing-stamp 360ms var(--ease-stamp) 480ms both;
  }

  .landing__stage.is-active .landing__notes-fill {
    animation: landing-fill 600ms var(--ease-out) 120ms both;
  }

  .landing__stage.is-active .landing__stage-note {
    animation: landing-stamp 360ms var(--ease-stamp) 160ms both;
  }
}

@keyframes landing-stage-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@keyframes landing-stamp {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@keyframes landing-fill {
  from {
    transform: scaleX(0);
  }
}
</style>
