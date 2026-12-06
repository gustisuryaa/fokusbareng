import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  // Back-end PHP di MAMP. /api diteruskan ke sana supaya cookie session tetap satu asal (tanpa CORS).
  const php = new URL(loadEnv(mode, process.cwd(), '').VITE_PHP_URL || 'http://localhost/fokusbareng')
  const phpBase = php.pathname.replace(/\/$/, '')

  return {
    plugins: [vue()],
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
