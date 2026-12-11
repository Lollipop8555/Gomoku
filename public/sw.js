/* Offline shell for the Gomoku app. All paths are relative to the SW scope,
   so the same file works on a GitHub Pages project site. */
// Replaced at build time with a content hash of this build's assets, so every
// deploy gets a fresh cache name and the previous one is deleted on activate.
const BUILD_ID = '__BUILD_ID__'
const CACHE = `gomoku-${BUILD_ID}`
const INDEX = new URL('./index.html', self.registration.scope).href
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './precache-manifest.json',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await Promise.allSettled(CORE.map((url) => cache.add(url)))

      // The build emits the hashed JS/CSS/worker list; precache all of it so a
      // fresh install works offline without relying on the HTTP cache.
      try {
        const res = await fetch('./precache-manifest.json', { cache: 'reload' })
        if (res.ok) {
          const files = await res.json()
          if (Array.isArray(files)) {
            await Promise.allSettled(files.map((url) => cache.add(url)))
          }
        }
      } catch {
        /* offline install is best-effort */
      }

      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith('gomoku-') && key !== CACHE)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Navigations: network first so a new deploy is picked up, cache as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request)
          const cache = await caches.open(CACHE)
          cache.put(request, fresh.clone())
          return fresh
        } catch {
          const cache = await caches.open(CACHE)
          return (
            (await cache.match(request)) ||
            (await cache.match(INDEX)) ||
            new Response('Offline', { status: 503, statusText: 'Offline' })
          )
        }
      })(),
    )
    return
  }

  // Assets: cache first, revalidate in the background.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const cached = await cache.match(request)
      if (cached) {
        fetch(request)
          .then((fresh) => {
            if (fresh.ok) cache.put(request, fresh.clone())
          })
          .catch(() => {})
        return cached
      }

      try {
        const fresh = await fetch(request)
        if (fresh.ok) cache.put(request, fresh.clone())
        return fresh
      } catch {
        return new Response('Offline', { status: 503, statusText: 'Offline' })
      }
    })(),
  )
})
