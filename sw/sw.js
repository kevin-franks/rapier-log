// Service worker (SPEC 5, offline). Plain JS: the browser runs this file as-is.
// The build (scripts/sw-plugin.ts) replaces the two placeholders below with the
// list of built files and a version that changes whenever any of them change.
//
// Strategy: save every app file on install, then always answer from the saved
// copy (fast, and works with no signal at an event). When a new version is
// deployed, the browser notices sw.js changed, installs the new files in the
// background, and the next launch uses them.

const VERSION = '__SW_VERSION__'
const PRECACHE = /** @type {string[]} */ (__SW_PRECACHE__)
const CACHE = `sca-tracker-${VERSION}`

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)))
  self.skipWaiting() // don't wait for every tab to close
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('sca-tracker-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (
    request.method !== 'GET' ||
    new URL(request.url).origin !== self.location.origin
  ) {
    return // let the browser handle it
  }
  // Page loads get the saved app shell; there's one page, so always index.html.
  // ignoreVary: some servers send "Vary: Origin", and module scripts are requested
  // with an Origin header the install-time request didn't have, so a strict match
  // would miss and the app would go blank offline. Saved files are static, so
  // ignoring Vary is safe.
  const lookup =
    request.mode === 'navigate'
      ? new URL('index.html', self.registration.scope).href
      : request
  event.respondWith(
    caches
      .match(lookup, { ignoreVary: true })
      .then((saved) => saved ?? fetch(request)),
  )
})
