<script setup>
import { defineAsyncComponent } from 'vue'
import ConnectionGate from '@/components/layout/ConnectionGate.vue'
import AppToast from '@/components/ui/AppToast.vue'
import { DATA_SOURCE } from '@/services'
import { authStore } from '@/stores/authStore'

// Panel lawan tiruan hanya ada di `npm run dev` dengan data mock, tidak ikut ke build produksi
const showDevPanel = import.meta.env.DEV && DATA_SOURCE === 'mock'
const DevOpponentPanel = showDevPanel
  ? defineAsyncComponent(() => import('@/components/dev/DevOpponentPanel.vue'))
  : null
</script>

<template>
  <ConnectionGate v-if="!authStore.ready && authStore.offline" />
  <RouterView v-else v-slot="{ Component, route }">
    <Transition name="page" mode="out-in">
      <component
        :is="Component"
        v-if="!route.meta.requiresAuth || authStore.user"
        :key="route.meta.requiresAuth ? [authStore.user?.uid, route.params.id].join(':') : undefined"
      />
    </Transition>
  </RouterView>
  <AppToast />
  <DevOpponentPanel v-if="showDevPanel" />
</template>
