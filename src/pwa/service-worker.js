// Service worker (milestone M4): makes the app work with no network.
//
// The build fills in PRECACHE (every file the app needs) and VERSION (a hash
// of those files). On first visit everything is saved; after that the app,
// the catalog and the fonts load from this device. When a new version is
// deployed, the next visit with a connection saves the new files and
// removes the old ones.

const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `next-track-${VERSION}`;
const scope = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((path) => new URL(path, scope).href)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('next-track-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Page loads always get the app shell, even for paths it does not know.
      // ignoreVary: the server may vary responses by Origin or encoding, but
      // there is exactly one saved copy of each file, so always use it.
      if (request.mode === 'navigate') {
        return (await cache.match(new URL('index.html', scope).href, { ignoreVary: true })) ?? fetch(request);
      }
      const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      return cached ?? fetch(request);
    }),
  );
});
