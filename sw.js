// Service Worker — La Cabaña PWA
// Estrategia network-first: siempre intenta traer la última versión desde la red,
// así la app instalada en el celular no se queda pegada con versiones viejas.

const VERSION = 'v3-2026-12-31'

self.addEventListener('install', (e) => {
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  // Para la navegación (cargar la página) y el app.js: red primero, sin caché.
  if (req.mode === 'navigate' ||
      (req.destination === 'script' && req.url.includes('app.js'))) {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => fetch(req))
    )
    return
  }
  // El resto pasa normal.
})
