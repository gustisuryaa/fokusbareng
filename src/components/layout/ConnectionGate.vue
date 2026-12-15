<script setup>
import { authStore } from '@/stores/authStore'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BrandLogo from '@/components/ui/BrandLogo.vue'
import { reloadFromTop } from '@/lib/reloadPage'

// Teks dari Figma: pesan M05lx dan tombol M37. Layar ini belum ada di Figma, jadi tata letaknya [USULAN].
// Tampil saat status login belum bisa dibaca karena server atau database mati.
</script>

<template>
  <main class="gate">
    <BrandLogo class="heading-24" />
    <p class="gate__message body-16-regular" role="alert">
      <AppIcon name="alert" />
      <span>{{ authStore.issue || 'Tidak bisa terhubung ke server. Cek koneksi internet, lalu coba lagi.' }}</span>
    </p>
    <AppButton @click="reloadFromTop">Coba lagi</AppButton>
  </main>
</template>

<style scoped>
.gate {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-24);
  min-height: 100dvh;
  padding: var(--space-20);
  text-align: center;
}

.gate__message {
  display: flex;
  align-items: flex-start;
  gap: var(--space-8);
  max-width: var(--container-tablet);
  color: var(--status-danger);
  text-align: left;
  /* Hindari satu kata yatim di baris kedua */
  text-wrap: balance;
}

.gate__message .app-icon {
  flex-shrink: 0;
  margin-top: var(--space-4);
}
</style>
