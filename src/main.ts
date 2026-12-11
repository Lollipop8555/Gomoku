import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { locale, setLocale } from './i18n'

setLocale(locale.value)

createApp(App).mount('#app')

// Offline shell / installable PWA. Only in the production build: the dev
// server serves unbundled modules that should never be precached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        /* offline support is a bonus, never block the game */
      })
  })
}
