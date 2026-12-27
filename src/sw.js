// Filled in at build time. A new version waits until the app is closed, so an open
// page never loses the files it was built with.
const CACHE = 'macros-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('macros-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const key = e.request.mode === 'navigate' ? new URL('index.html', self.registration.scope).href : e.request
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit ?? fetch(e.request)))
})
