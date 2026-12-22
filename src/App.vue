<script setup>
import { defineAsyncComponent, watch } from 'vue'
import { useRoute } from 'vue-router'
import ConnectionGate from '@/components/layout/ConnectionGate.vue'
import AppToast from '@/components/ui/AppToast.vue'
import { DATA_SOURCE } from '@/services'
import { authStore } from '@/stores/authStore'

const route = useRoute()
watch(() => route.name && route.path, (_, previous) => {
  if (!previous || route.hash || document.querySelector('[aria-modal="true"]')) return
  const target = document.querySelector('#app main') ?? document.getElementById('app')
  target.tabIndex = -1
  target.focus({ preventScroll: true })
}, { flush: 'post' })

const splashStart = performance.getEntriesByName('first-paint', 'paint')[0]?.startTime ?? performance.now()

function prepareSplashExit(element) {
  // Waktu tunggu sesi dan rute sudah termasuk durasi logo.
  element.style.setProperty('--elapsed', `${performance.now() - splashStart}ms`)
}

// Panel lawan tiruan hanya ada di `npm run dev` dengan data mock, tidak ikut ke build produksi
const showDevPanel = import.meta.env.DEV && DATA_SOURCE === 'mock'
const DevOpponentPanel = showDevPanel
  ? defineAsyncComponent(() => import('@/components/dev/DevOpponentPanel.vue'))
  : null
</script>

<template>
  <ConnectionGate v-if="!authStore.ready && authStore.offline" />
  <RouterView v-else v-slot="{ Component, route }">
    <Transition name="splash" @before-leave="prepareSplashExit">
      <div v-if="!Component" class="app-splash" role="status" aria-label="Memuat FokusBareng">
        <span class="app-splash__credit caption-13-regular">dari <strong class="title-20">E-Duel</strong></span>
      </div>
    </Transition>
    <component
      :is="Component"
      v-if="!route.meta.requiresAuth || authStore.user"
      :key="route.meta.requiresAuth ? [authStore.user?.uid, route.params.id].join(':') : route.meta.recovery ? route.name : undefined"
    />
    <!-- Ganti hanya lapisan transisi agar isian Masuk/Daftar dan pilihan teknik tetap utuh. -->
    <div v-if="Component" :key="route.path" class="page-fade" aria-hidden="true"></div>
  </RouterView>
  <AppToast />
  <DevOpponentPanel v-if="showDevPanel" />
</template>

<style scoped>
.page-fade {
  position: fixed;
  inset: 0;
  z-index: var(--z-menu);
  pointer-events: none;
  background: var(--bg-base);
  opacity: 0;
}

@keyframes page-fade {
  from { opacity: 1; }
}

@media (prefers-reduced-motion: no-preference) {
  .page-fade {
    animation: page-fade var(--motion-base) var(--ease-out);
  }

  .splash-leave-active {
    --splash-exit: var(--motion-base) ease-in max(0ms, var(--motion-splash-hold) - var(--elapsed));
    transition: opacity var(--splash-exit);
  }

  .splash-leave-active::before {
    transition: transform var(--splash-exit);
  }

  .splash-leave-active .app-splash__credit {
    transition: opacity var(--splash-exit);
  }

  .splash-leave-to::before {
    transform: scale(1.5);
  }

  .splash-leave-to,
  .splash-leave-to .app-splash__credit {
    opacity: 0;
  }
}
</style>
