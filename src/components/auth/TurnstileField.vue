<script>
let loading
function loadWidget() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(fail, 10000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      loading = null
      reject(new Error('Turnstile'))
    }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (window.turnstile) resolve(window.turnstile)
      else fail()
    }
    document.head.appendChild(script)
  })
  return loading
}
</script>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({ action: { type: String, required: true } })
const token = defineModel()
const box = ref(null)
const failed = ref(false)
let widget
let deadline

function failCheck() {
  clearTimeout(deadline)
  token.value = ''
  failed.value = true
}

function remove() {
  clearTimeout(deadline)
  if (widget != null) window.turnstile.remove(widget)
  widget = null
  token.value = ''
}

async function render() {
  remove()
  failed.value = false
  try {
    const api = await loadWidget()
    if (!box.value) return
    deadline = setTimeout(failCheck, 20000)
    widget = api.render(box.value, {
      sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
      action: props.action, retry: 'never', 'refresh-expired': 'manual',
      callback: value => {
        clearTimeout(deadline)
        if (!failed.value) token.value = value
      },
      'expired-callback': render,
      'error-callback': failCheck,
    })
  } catch {
    failCheck()
  }
}
onMounted(render)
onBeforeUnmount(remove)
</script>

<template>
  <div ref="box" style="display: contents"></div>
  <p v-if="failed" role="alert">Verifikasi gagal. <button type="button" @click="render">Coba lagi</button></p>

</template>
