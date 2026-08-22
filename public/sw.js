/*
 * Deliberately minimal. Chromium only offers the install prompt to a page whose
 * service worker has a fetch handler, so that is the entire job here: make the
 * app installable without changing how anything loads.
 *
 * There is no precaching and no offline shell on purpose. Every screen in this
 * app is a live read from Supabase, so a cached shell would either show stale
 * pins and plans or an empty frame — both worse than the browser's own offline
 * page. If real offline support is ever wanted it belongs behind a considered
 * cache strategy, not smuggled in here.
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {
  /* passthrough: the network handles every request exactly as before */
})
