import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { watchAppUpdate } from './lib/appUpdate'
import { initAuth } from './stores/authStore'

import './styles/tokens.css'
import './styles/type.css'
import './styles/base.css'

initAuth()

createApp(App).use(router).mount('#app')

if (import.meta.env.PROD && import.meta.env.VITE_DATA_SOURCE === 'php') watchAppUpdate(router)
