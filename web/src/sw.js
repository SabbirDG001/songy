// Saves the app itself so it opens without a connection. Songs are not here: they live in IndexedDB.
// A new version waits until the app is fully closed, so files never change under someone listening.
const CACHE = 'songy-__VERSION__'
const FILES = [/* __FILES__ */]

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('songy-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  e.respondWith(caches.open(CACHE).then(async (c) =>
    (await c.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request)))
})
