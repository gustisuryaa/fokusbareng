import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (command === 'build' && !['php', 'supabase', 'mock'].includes(env.VITE_DATA_SOURCE)) {
    throw new Error('Tentukan VITE_DATA_SOURCE secara eksplisit (php, supabase, atau mock).')
  }
  // Back-end PHP di MAMP. /api diteruskan ke sana supaya cookie session tetap satu asal (tanpa CORS).
  const php = new URL(env.VITE_PHP_URL || 'http://localhost/fokusbareng')
  const phpBase = php.pathname.replace(/\/$/, '')

  return {
    plugins: [vue()],
    // Tab lama harus bisa menyelesaikan sesi tanpa meminta chunk yang sudah diganti saat deploy.
    build: env.VITE_DATA_SOURCE === 'php' ? {
      cssCodeSplit: false,
      rolldownOptions: { output: { codeSplitting: false } },
    } : {},
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api': { target: php.origin, rewrite: (path) => phpBase + path },
      },
    },
  }
})
