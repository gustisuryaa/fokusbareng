<script setup>
import TextField from '@/components/ui/TextField.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
// Figma: Lobi host M02 (a, b, r, n, d, c, sh) · D02 (a, r, c), tamu M21 (r, n) · D21 (r).
// Konfirmasi M20 · M20g · D15 · D20g, gagal M26 · M27 · D26 · D27. Alur: keputusan-aturan.md bagian 2 dan 7.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FocusConfirm from '@/components/lobby/FocusConfirm.vue'
import InviteLink from '@/components/lobby/InviteLink.vue'
import NotesInput from '@/components/lobby/NotesInput.vue'
import RoomStatusScreen from '@/components/lobby/RoomStatusScreen.vue'
import StartChecklist from '@/components/lobby/StartChecklist.vue'
import VersusCard from '@/components/lobby/VersusCard.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import RadioGroup from '@/components/ui/RadioGroup.vue'
import SheetDialog from '@/components/ui/SheetDialog.vue'
import { readSoundPreference, saveSoundPreference, unlockSound } from '@/composables/useCheckInSound'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { usePlayerNames } from '@/composables/usePlayerNames'
import { usePresence } from '@/composables/usePresence'
import { useServerClock } from '@/composables/useServerClock'
import { showToast } from '@/composables/useToast'
import {
  ROOM_ROUTE,
  ROOM_STATUS,
  canRequestStart,
  canStartBattle,
  countNotes,
  getRoomRules,
  getRoomStatus,
  validateNotes,
} from '@/domain/referee'
import { roomTag } from '@/lib/roomLabel'
import {
  ERROR_CODES,
  cancelStart,
  confirmReady,
  createRoom,
  getProfile,
  listenRoom,
  openRoom,
  requestStart,
  setDuration,
  setNotes,
  startBattle,
} from '@/services'
import { authStore } from '@/stores/authStore'

const props = defineProps({
  id: { type: String, required: true },
})

const route = useRoute()
const router = useRouter()
const isDesktop = useIsDesktop()
const { now } = useServerClock()
const presence = usePresence()
const { names, load: loadName } = usePlayerNames()

const uid = authStore.user.uid
const pin = ref('')
let submitPin
// 'loading' | 'pin' | 'lobby' | 'full' | 'invalid'
const entry = ref('loading')
const room = ref(null)
const myPoints = ref(null)
const busy = ref(false)

const status = computed(() => (room.value ? getRoomStatus(room.value, now.value) : null))
const rules = computed(() => getRoomRules(room.value))
const isHost = computed(() => room.value?.meta.hostUid === uid)
const hostUid = computed(() => room.value?.meta.hostUid)
const guestUid = computed(() => room.value?.guestUid ?? null)
const hostName = computed(() => names[hostUid.value] || 'Host')
const guestName = computed(() => {
  if (!guestUid.value) return null
  return isHost.value ? names[guestUid.value] || 'Lawan' : 'Kamu'
})
const isOnline = (playerUid) => room.value?.presence?.[playerUid]?.online !== false
const myNotes = computed(() => room.value?.notes?.[uid] ?? '')
const notesCount = computed(() => (room.value ? countNotes(room.value) : 0))
const pendingDuration = ref(null)
let durationSavedAt = -1
const durationMin = computed(() => pendingDuration.value ?? room.value?.meta.durationMin ?? rules.value.defaultDurationMin)
const tag = computed(() => roomTag(props.id))
const queryKeep = computed(() => (route.query.mode ? { mode: route.query.mode } : {}))

const durationOptions = computed(() =>
  rules.value.durationsMin.map((minutes) => ({
    value: minutes,
    label: `${minutes} menit`,
    recommended: minutes === rules.value.defaultDurationMin,
    hint: minutes === rules.value.defaultDurationMin ? 'disarankan' : undefined,
  })),
)

const heading = computed(() => {
  const hostDisplay = hostName.value
  if (!isHost.value) {
    return myNotes.value
      ? { title: 'Menunggu host', sub: `Notes kamu tersimpan. ${hostDisplay} yang memulai Adu Fokus.` }
      : { title: 'Tulis Notes dulu', sub: `Kamu diundang ${hostDisplay}. Notes kamu baru terbaca lawan kalau dia kalah.` }
  }
  if (!guestUid.value) {
    return {
      title: 'Menunggu lawan',
      sub: room.value?.invitePin ? 'Bagikan tautan dan PIN secara terpisah.' : 'Bagikan tautan. Duel bisa dimulai setelah kalian berdua mengisi Notes.',
    }
  }
  if (notesCount.value === 2) return { title: 'Siap mulai', sub: 'Lawan sudah masuk dan Notes kalian berdua tersimpan.' }
  if (myNotes.value) {
    return {
      title: 'Lawan sudah masuk',
      sub: 'Tunggu lawan menyimpan Notes-nya.',
      subDesktop: 'Notes kamu tersimpan. Tunggu lawan menyimpan Notes-nya.',
    }
  }
  return { title: 'Lawan sudah masuk', sub: 'Tulis Notes kamu, lalu mulai saat Notes 2/2.' }
})

const checklist = computed(() => [
  { label: 'Lawan bergabung', done: Boolean(guestUid.value) },
  { label: `Notes ${notesCount.value}/2`, done: notesCount.value === 2 },
])

const canStart = computed(() => pendingDuration.value === null && isHost.value && room.value && canRequestStart(room.value, now.value))
const confirmOpen = computed(() => room.value?.startRequested === true && !room.value.battle)
const iConfirmed = computed(() => room.value?.ready?.[uid] === true)

async function run(action, failMessage) {
  if (busy.value) return false
  busy.value = true
  try {
    await action()
    return true
  } catch (error) {
    showToast(error?.message || failMessage)
    return false
  } finally {
    busy.value = false
  }
}

// Notes: sheet di ponsel, panel langsung di desktop (disimpan saat keluar dari kolom)
const notesSheetOpen = ref(false)
const notesDraft = ref('')
const notesDraftValid = computed(() => validateNotes(notesDraft.value, rules.value))

function openNotesSheet() {
  if (failedDraft.value !== notesDraft.value) notesDraft.value = myNotes.value
  notesSheetOpen.value = true
}

const savingNotes = ref(false)
const failedDraft = ref(null)
const roomIssue = ref('')

async function saveDraft() {
  if (busy.value || !notesDraftValid.value) return false
  const id = props.id
  const draft = notesDraft.value
  if (draft === myNotes.value) return true
  savingNotes.value = true
  const saved = await run(() => setNotes(id, draft), 'Notes gagal disimpan.')
  savingNotes.value = false
  if (id !== props.id) return false
  failedDraft.value = saved ? null : draft
  if (saved && room.value) room.value.notes = { ...room.value.notes, [uid]: draft }
  return saved
}

async function saveNotesFromSheet() {
  if (await saveDraft()) notesSheetOpen.value = false
}

const notesInlineHint = computed(() => {
  if (savingNotes.value) return 'Menyimpan…'
  if (!notesDraft.value) return ''
  if (notesDraft.value === myNotes.value) return 'Tersimpan'
  if (failedDraft.value === notesDraft.value) return 'Belum tersimpan. Coba simpan lagi.'
  return 'Disimpan otomatis saat kamu keluar dari kotak ini.'
})

// Durasi: sheet di ponsel, segmented langsung di desktop (host saja)
const startRequestedBusy = ref(false)
const durationSheetOpen = ref(false)
const durationDraft = ref(durationMin.value)

function openDurationSheet() {
  durationDraft.value = durationMin.value
  durationSheetOpen.value = true
}

// Tampilkan pilihan langsung, lalu kirim berurutan agar klik terakhir selalu menang.
async function saveDuration(minutes) {
  if (!isHost.value || confirmOpen.value || startRequestedBusy.value) return
  if (pendingDuration.value !== null) {
    pendingDuration.value = minutes
    return
  }
  if (minutes === durationMin.value) return true
  const id = props.id
  pendingDuration.value = minutes
  while (pendingDuration.value !== null) {
    const selected = pendingDuration.value
    try {
      await setDuration(id, selected)
      if (props.id !== id || !room.value || pendingDuration.value === null) return
      durationSavedAt = performance.now()
      room.value.meta.durationMin = selected
    } catch (error) {
      if (props.id !== id || !room.value || pendingDuration.value === null) return
      if (pendingDuration.value !== selected) continue
      pendingDuration.value = null
      showToast(error?.message || 'Durasi gagal disimpan.')
      return false
    }
    if (pendingDuration.value === selected) pendingDuration.value = null
  }
  return true
}

async function saveDurationFromSheet() {
  if (await saveDuration(durationDraft.value)) durationSheetOpen.value = false
}

async function handleStart() {
  startRequestedBusy.value = true
  await run(() => requestStart(props.id), 'Adu Fokus gagal dimulai.')
  startRequestedBusy.value = false
}

function handleConfirm() {
  run(() => confirmReady(props.id), 'Konfirmasi gagal. Coba lagi.')
}

function handleCancel() {
  run(() => cancelStart(props.id), 'Gagal membatalkan.')
}

async function createOwnRoom() {
  await run(async () => {
    const roomId = await createRoom({ durationMin: rules.value.defaultDurationMin, mode: route.query.mode })
    await router.push({ name: 'lobby', params: { id: roomId }, query: queryKeep.value })
  }, 'Room gagal dibuat. Coba lagi.')
}

const ENTRY_RETRY_MS = 3000

watch(() => props.id, (id, previous, onCleanup) => {
  const controller = new AbortController()
  const inactive = () => controller.signal.aborted || authStore.user?.uid !== uid || props.id !== id
  let retryTimer
  let stopListening
  const stopStatus = watch(entry, (status) => {
    if (status === 'invalid') {
      stopListening?.()
      presence.stop()
    }
  })
  onCleanup(() => {
    pendingDuration.value = null
    controller.abort()
    stopStatus()
    clearTimeout(retryTimer)
    stopListening?.()
    presence.stop()
  })

  pin.value = ''
  submitPin = () => {
    if (entry.value !== 'pin') return
    entry.value = 'loading'
    roomIssue.value = ''
    enter()
  }
  entry.value = 'loading'
  durationSavedAt = -1
  room.value = null
  notesSheetOpen.value = durationSheetOpen.value = false
  notesDraft.value = ''
  failedDraft.value = null
  myPoints.value = null
  roomIssue.value = ''

  async function enter() {
    if (inactive()) return
    let target
    try {
      target = await openRoom(id, controller.signal, pin.value || undefined)
    } catch (error) {
      if (inactive()) return
      if (pin.value && ['unavailable', ERROR_CODES.RATE_LIMITED].includes(error.code)) {
        entry.value = 'pin'
        roomIssue.value = error.message
        return
      }
      if (error.code === 'unavailable' || error.code === ERROR_CODES.RATE_LIMITED) {
        roomIssue.value = error.message
        retryTimer = setTimeout(enter, error.retryMs ?? ENTRY_RETRY_MS)
        return
      }
      target = ROOM_ROUTE.INVALID
    }

    if (inactive()) return
    if (target === 'pin_required' || target === 'pin_invalid') {
      entry.value = 'pin'
      roomIssue.value = target === 'pin_invalid' ? 'PIN salah. Cek lagi dengan host.' : ''
      pin.value = ''
      return
    }
    pin.value = ''
    if (target === ROOM_ROUTE.ARENA || target === ROOM_ROUTE.RESULT) {
      return router.replace({ name: target, params: { id }, query: queryKeep.value })
    }
    if (target === ROOM_ROUTE.INVALID || target === ROOM_ROUTE.FULL) {
      entry.value = target
      return
    }

    entry.value = 'lobby'
    stopListening = listenRoom(id, (value, readStarted) => {
      if (inactive()) return
      // Respons polling yang dimulai sebelum penyimpanan bisa tiba belakangan.
      if (value && room.value && readStarted < durationSavedAt && !value.startRequested && !value.battle) {
        value.meta.durationMin = room.value.meta.durationMin
      }
      room.value = value
      if (!value) entry.value = 'invalid'
    }, (error) => {
      if (!inactive()) roomIssue.value = error?.message || ''
    })
    if (entry.value === 'lobby') presence.start(id)
    getProfile(uid).then((profile) => {
      if (!inactive()) myPoints.value = profile.points
    }).catch(() => {})
  }
  enter()
}, { immediate: true })

// Pilihan suara Check-In per perangkat, sama dengan Belajar Mandiri
const sound = ref(readSoundPreference(true))
watch(sound, saveSoundPreference)
// Peramban baru mengizinkan bunyi setelah ada sentuhan, misalnya saat menekan "Aku siap"
function onFirstTouch() {
  if (sound.value) unlockSound()
}

onMounted(() => {
  document.addEventListener('pointerdown', onFirstTouch)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onFirstTouch)
})

watch([room, status], ([value, currentStatus]) => {
  if (entry.value !== 'lobby' || authStore.user?.uid !== uid) return
  if (!value || currentStatus === ROOM_STATUS.EXPIRED) {
    entry.value = 'invalid'
    return
  }
  if (confirmOpen.value) notesSheetOpen.value = durationSheetOpen.value = false
  loadName(value.meta.hostUid)
  loadName(value.guestUid)

  if (value.battle) {
    router.replace({ name: value.result ? 'result' : 'arena', params: { id: props.id }, query: queryKeep.value })
    return
  }
  // Host menulis battle begitu kedua pemain menekan "Aku siap" (langkah 9)
  if (isHost.value && canStartBattle(value) && !busy.value) {
    run(() => startBattle(props.id), 'Adu Fokus gagal dimulai.')
  }
})

watch(myNotes, (saved, previous) => {
  if (!notesSheetOpen.value && (!notesDraft.value || notesDraft.value === previous || notesDraft.value === saved)) notesDraft.value = saved
}, { immediate: true })

</script>

<template>
  <form v-if="entry === 'pin'" class="lobby lobby--pin" @submit.prevent="submitPin()">
    <h1 class="heading-24">Masuk ke Room {{ tag }}</h1>
    <TextField v-model="pin" label="PIN room" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"
      required autocomplete="off" hint="Minta 6 digit PIN dari host." :error="roomIssue" />
    <AppButton type="submit" block :disabled="!/^[0-9]{6}$/.test(pin)">Gabung room</AppButton>
    <RouterLink :to="{ name: 'dashboard', query: queryKeep }">Kembali ke Dasbor</RouterLink>
  </form>
  <RoomStatusScreen
    v-else-if="entry === 'invalid'"
    label="Room tidak ditemukan"
    title="Tautan room tidak berlaku"
    description="Room ini sudah selesai, atau tautannya salah ketik. Minta tautan baru ke temanmu."
    :primary-label="isHost ? 'Buat room baru' : ''"
    :busy="busy"
    @primary="createOwnRoom"
  />
  <RoomStatusScreen
    v-else-if="entry === 'full'"
    :label="`Room ${tag}`"
    title="Room sudah penuh"
    description="Dua pemain sudah bergabung. Buat room sendiri untuk mengajak teman bermain."
    primary-label="Buat room sendiri"
    :busy="busy"
    @primary="createOwnRoom"
  />

  <div v-else-if="entry === 'lobby' && room" class="lobby">
    <header class="lobby__app-header only-desktop">
      <BrandLogo class="heading-24" />
      <p class="lobby__app-header-right caption-13-regular lobby__muted">
        <span class="body-14-semibold lobby__player-name">{{ authStore.user?.name }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ myPoints ?? '–' }} poin</span>
      </p>
    </header>

    <header class="lobby__top only-mobile">
      <RouterLink :to="{ name: 'dashboard', query: queryKeep }" class="lobby__icon-button" aria-label="Kembali ke Dasbor">
        <AppIcon name="back" />
      </RouterLink>
      <p class="lobby__chip body-16-semibold">Lobi Room</p>
      <p class="lobby__chip caption-12-semibold" :aria-label="`Room ${tag}`">{{ tag }}</p>
    </header>

    <p v-if="roomIssue" role="status" class="body-14-regular lobby__muted">{{ roomIssue }}</p>
    <main class="lobby__body">
      <!-- Panel versus: di ponsel menjadi bagian kolom tunggal -->
      <section class="lobby__versus-panel" aria-label="Pemain">
        <div class="lobby__panel-top only-desktop">
          <RouterLink :to="{ name: 'dashboard', query: queryKeep }" class="lobby__icon-button lobby__icon-button--elevated" aria-label="Kembali ke Dasbor">
            <AppIcon name="back" />
          </RouterLink>
          <p class="caption-12-semibold lobby__muted">Room {{ tag }}</p>
        </div>

        <div class="lobby__heading only-mobile">
          <h1 class="heading-28">{{ heading.title }}</h1>
          <p class="body-16-regular lobby__muted">{{ heading.sub }}</p>
        </div>

        <div class="lobby__versus">
          <VersusCard
            :host-name="hostName"
            :host-online="isOnline(hostUid)"
            :guest-name="guestName"
            :guest-online="isOnline(guestUid)"
            :self-is-host="isHost"
          />
        </div>

        <!-- Tamu ponsel tidak melihat tautan (M21); tamu desktop melihatnya tanpa tombol (D21) -->
        <div class="lobby__invite" :class="{ 'only-desktop': !isHost }">
          <p class="caption-12-semibold lobby__muted only-desktop">
            {{ isHost ? 'Undang lawan' : `Tautan room dari ${hostName}` }}
          </p>
          <p v-if="isHost && room.invitePin" class="body-14-semibold">
            PIN room <strong data-room-pin>{{ room.invitePin }}</strong> · Berikan terpisah ke lawanmu.
          </p>
          <InviteLink :room-id="id" :copyable="isHost" />
        </div>

        <!-- Pengaturan ponsel: baris Notes dan Durasi yang membuka sheet -->
        <div class="lobby__settings only-mobile">
          <button type="button" class="lobby__setting" aria-haspopup="dialog" @click="openNotesSheet">
            <span class="lobby__setting-text">
              <span class="body-16-semibold">Notes untuk lawan</span>
              <span class="caption-13-regular lobby__muted">Tantangan untuk yang kalah</span>
            </span>
            <span class="caption-12-semibold lobby__badge" :class="{ 'lobby__badge--saved': myNotes }">
              {{ myNotes ? 'Tersimpan' : 'Belum ditulis' }}
            </span>
            <AppIcon name="chev" class="lobby__muted" :size="18" />
          </button>
          <button v-if="isHost" type="button" class="lobby__setting" aria-haspopup="dialog" @click="openDurationSheet">
            <span class="lobby__setting-text">
              <span class="body-16-semibold">Durasi</span>
              <span class="caption-13-regular lobby__muted">{{ durationMin }} menit</span>
            </span>
            <span class="body-14-semibold lobby__accent">Ubah</span>
            <AppIcon name="chev" class="lobby__muted" :size="18" />
          </button>
          <div v-else class="lobby__setting lobby__setting--static">
            <span class="lobby__setting-text">
              <span class="body-16-semibold">Durasi</span>
              <span class="caption-13-regular lobby__muted">{{ durationMin }} menit, diatur host</span>
            </span>
          </div>
          <div class="lobby__setting lobby__setting--static">
            <span class="lobby__setting-text">
              <span id="sound-setting-m" class="body-16-semibold">Suara Check-In</span>
              <span id="sound-setting-m-desc" class="caption-13-regular lobby__muted">Bunyi saat Check-In muncul dan duel berakhir</span>
            </span>
            <AppSwitch v-model="sound" labelledby="sound-setting-m" describedby="sound-setting-m-desc" />
          </div>
        </div>
      </section>

      <!-- Kolom pengaturan desktop -->
      <section class="lobby__side only-desktop" aria-labelledby="lobby-title">
        <div class="lobby__heading">
          <h1 id="lobby-title" class="heading-48">{{ heading.title }}</h1>
          <p class="body-16-regular lobby__muted">{{ heading.subDesktop ?? heading.sub }}</p>
        </div>

        <div class="lobby__field">
          <p id="duration-label" class="caption-12-semibold lobby__muted">
            {{ isHost ? 'Durasi' : 'Durasi · diatur host' }}
            <span role="status">{{ pendingDuration !== null ? ' · Menyimpan…' : '' }}</span>
          </p>
          <RadioGroup
            v-if="isDesktop"
            :model-value="durationMin"
            @update:model-value="saveDuration"
            :options="durationOptions"
            :label="isHost ? 'Durasi' : 'Durasi, diatur host'"
            :disabled="isHost && startRequestedBusy"
            :readonly="!isHost"
          />
          <p v-else class="body-16-semibold">{{ durationMin }} menit</p>
        </div>

        <div class="lobby__field">
          <p id="notes-label-d" class="caption-12-semibold lobby__muted">Notes untuk lawan</p>
          <NotesInput
            v-if="isDesktop"
            id="notes-inline"
            v-model="notesDraft"
            labelledby="notes-label-d"
            :disabled="busy"
            :hint="notesInlineHint"
            @blur="saveDraft"
          />
          <AppButton
            v-if="isDesktop && failedDraft === notesDraft && notesDraft !== myNotes"
            variant="secondary"
            :disabled="busy"
            @click="saveDraft"
          >Coba simpan lagi</AppButton>
        </div>

        <div class="lobby__field lobby__sound">
          <span class="lobby__setting-text">
            <span id="sound-setting-d" class="caption-12-semibold lobby__muted">Suara Check-In</span>
            <span id="sound-setting-d-desc" class="body-14-regular">Bunyi saat Check-In muncul dan duel berakhir</span>
          </span>
          <AppSwitch v-model="sound" labelledby="sound-setting-d" describedby="sound-setting-d-desc" />
        </div>

        <div class="lobby__spacer" />
      </section>

      <div class="lobby__footer">
        <StartChecklist :items="checklist" />
        <AppButton v-if="isHost" block :disabled="!canStart || busy" @click="handleStart">Mulai Adu Fokus</AppButton>
        <AppButton v-else block disabled>Menunggu host memulai</AppButton>
      </div>
    </main>

    <SheetDialog :open="notesSheetOpen && !isDesktop" labelledby="notes-sheet-title" @close="notesSheetOpen = false">
      <div class="lobby__sheet">
        <p class="caption-12-semibold lobby__accent">Notes untuk lawan</p>
        <h2 id="notes-sheet-title" class="heading-24">Tantangan untuk yang kalah</h2>
        <NotesInput
          id="notes-sheet"
          v-model="notesDraft"
          labelledby="notes-sheet-title"
          :disabled="savingNotes"
          :hint="failedDraft === notesDraft ? 'Belum tersimpan. Coba simpan lagi.' : 'Lawan baru bisa membaca setelah hasil keluar.'"
          data-autofocus
        />
        <AppButton block class="lobby__sheet-action" :disabled="!notesDraftValid || busy" @click="saveNotesFromSheet">
          {{ savingNotes ? 'Menyimpan…' : 'Simpan Notes' }}
        </AppButton>
      </div>
    </SheetDialog>

    <SheetDialog :open="durationSheetOpen && !isDesktop" labelledby="duration-sheet-title" @close="durationSheetOpen = false">
      <div class="lobby__sheet">
        <p class="caption-12-semibold lobby__accent">Durasi</p>
        <h2 id="duration-sheet-title" class="heading-24">Berapa lama fokusnya?</h2>
        <RadioGroup v-model="durationDraft" :disabled="pendingDuration !== null" :options="durationOptions" label="Durasi" />
        <AppButton block class="lobby__sheet-action" :disabled="busy || pendingDuration !== null" @click="saveDurationFromSheet">Simpan durasi</AppButton>
      </div>
    </SheetDialog>

    <FocusConfirm
      :open="confirmOpen"
      :duration-min="durationMin"
      :response-window-sec="rules.checkIn.responseWindowMs / 1000"
      :confirmed="iConfirmed"
      :busy="busy"
      @confirm="handleConfirm"
      @cancel="handleCancel"
    />
  </div>

  <div v-else class="lobby lobby--loading" :aria-busy="!roomIssue">
    <p role="status" class="body-16-regular lobby__muted">{{ roomIssue || 'Membuka room…' }}</p>
  </div>
</template>

<style scoped>
/* Ponsel dan tablet: satu kolom */
.lobby {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--container-tablet);
  min-height: 100dvh;
  margin-inline: auto;
  padding: var(--page-padding-mobile);
}

.lobby--pin {
  max-width: 420px;
  justify-content: center;
  gap: var(--space-20);
}

.lobby--loading {
  align-items: center;
  justify-content: center;
}

.lobby__muted {
  color: var(--text-secondary);
}

.lobby__accent {
  color: var(--accent-amber);
}

.lobby__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.lobby__chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-8);
  min-height: var(--tap-min);
  color: var(--text-primary);
}

.lobby__icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--tap-min);
  height: var(--tap-min);
  background-color: var(--bg-surface);
  border-radius: var(--radius-pill);
  color: var(--text-primary);
  transition: background-color var(--motion-fast) var(--ease-out);
}

.lobby__icon-button:active {
  background-color: var(--bg-pressed);
}

@media (hover: hover) {
  .lobby__icon-button:hover {
    background-color: var(--bg-elevated);
  }
}

.lobby__icon-button--elevated {
  background-color: var(--bg-elevated);
}

.lobby__body {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.lobby__versus-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.lobby__heading {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
  margin: var(--space-28) 0 var(--space-12);
}

.lobby__versus {
  padding: var(--space-24) var(--space-16);
  background-color: var(--bg-surface);
  border-radius: var(--radius-28);
}

.lobby__settings {
  display: flex;
  flex-direction: column;
  padding-inline: var(--space-20);
  background-color: var(--bg-surface);
  border-radius: var(--radius-24);
}

.lobby__setting {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  width: 100%;
  padding: var(--space-16) 0;
  background: transparent;
  border: 0;
  color: var(--text-primary);
  text-align: left;
}

@media (hover: hover) {
  button.lobby__setting:hover .body-16-semibold {
    color: var(--accent-amber);
  }
}

.lobby__setting + .lobby__setting {
  border-top: var(--line-width) solid var(--bg-pressed);
}

.lobby__setting-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.lobby__badge {
  padding: var(--space-4) var(--space-12);
  background-color: var(--accent-amber-tint);
  border-radius: var(--radius-pill);
  color: var(--accent-amber);
}

.lobby__badge--saved {
  background-color: var(--status-success-tint);
  color: var(--status-success);
}

.lobby__footer {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
  margin-top: auto;
  padding-top: var(--space-24);
}

.lobby__sheet {
  display: flex;
  flex-direction: column;
  gap: var(--space-12);
}

.lobby__sheet-action {
  margin-top: var(--space-8);
}

/* Desktop: header, panel versus kiri, kolom pengaturan kanan */
@media (min-width: 1024px) {
  .lobby:not(.lobby--pin) {
    display: grid;
    grid-template-rows: var(--header-height-d) 1fr;
    max-width: none;
    height: 100dvh;
    padding: 0;
  }

  .lobby__app-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-inline: var(--space-40);
  }

  .lobby__app-header-right {
    display: flex;
    align-items: center;
    gap: var(--space-8);
  }

  .lobby__player-name {
    max-width: 35vw;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--text-primary);
  }

  .lobby__body {
    display: grid;
    grid-template-columns: minmax(0, min(49%, var(--panel-versus-width))) minmax(0, 1fr);
    grid-template-rows: 1fr auto;
    column-gap: var(--space-24);
    min-height: 0;
    padding: 0 var(--space-40) var(--space-40);
  }

  .lobby__versus-panel {
    grid-row: 1 / span 2;
    justify-content: space-between;
    padding: var(--space-40);
    background-color: var(--bg-surface);
    border-radius: var(--radius-32);
  }

  .lobby__panel-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .lobby__versus {
    padding: 0;
    background: transparent;
  }

  .lobby__invite {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }

  .lobby__side {
    display: flex;
    flex-direction: column;
    gap: var(--space-24);
    min-height: 0;
    overflow-y: auto;
  }

  .lobby__side .lobby__heading {
    margin: 0;
  }

  .lobby__field {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }

  .lobby__sound {
    flex-direction: row;
    align-items: center;
  }

  .lobby__footer {
    grid-column: 2;
    gap: var(--space-16);
    padding-top: var(--space-24);
  }
}

@media (min-width: 1024px) and (max-height: 760px) {
  .lobby:not(.lobby--pin) {
    grid-template-rows: var(--space-64) 1fr;
    --notes-height-d: var(--space-64);
  }

  .lobby__body { padding-bottom: var(--space-16); }
  .lobby__side { gap: var(--space-12); }
  .lobby__field { gap: var(--space-8); }
  .lobby__footer { padding-top: var(--space-12); }
}
</style>
