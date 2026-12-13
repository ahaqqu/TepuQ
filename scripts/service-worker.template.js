// Service worker for TepuQ & TariQ.
//
// This file is a template: scripts/build-sw.js fills in the build version and
// the precache list, then writes dist/sw.js. Never serve or edit this file
// directly — its placeholders are not valid JavaScript.
//
// Strategy:
//   - install: precache the whole built app (shell, every game's media and
//     Tembak) under a cache named after the build's content hash. Once that
//     finishes, the installed app opens and plays with no network at all.
//   - navigation: network first, so a fresh deploy is picked up while online;
//     when offline or slow, serve the cached page. The shell routes
//     (/tepuq/*, ?mode=admin, / and unknown paths) fall back to index.html;
//     TepuQ Tembak keeps its own /tembak/ documents.
//   - same-origin assets: cache first, ignoring the ?v=<DB_VERSION> query so
//     the versioned starter and Suara URLs match the precached files.
//   - /api/*: never intercepted. Cloud sync needs the network, and a cached
//     sync payload would be worse than an honest error.
//
// The build hash becomes the cache name, so a new deploy installs a new
// worker with a new cache and activate() deletes the old one. There is no
// skipWaiting(): the new worker takes over when the app is next fully closed
// and reopened, never in the middle of a game with old lazy chunks in memory.

const VERSION = __SW_VERSION__;
const PRECACHE = __SW_PRECACHE__;

const CACHE = `tepuq-${VERSION}`;
const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // `cache: 'reload'` bypasses the HTTP cache so the precache gets the
    // bytes from this deploy rather than a stale disk copy.
    await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith('tepuq-') && name !== CACHE)
        .map((name) => caches.delete(name)),
    );
    // Take over pages that loaded before the worker was ready, so the very
    // first visit becomes offline-capable without another reload.
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request, url));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function handleNavigation(request, url) {
  // The same permanent alias as public/_redirects, kept working offline.
  if (url.pathname === '/tepuq/tembak') {
    return Response.redirect(new URL('/tembak/', self.location.origin).href, 302);
  }

  try {
    const response = await fetchWithTimeout(request, NAV_TIMEOUT_MS);
    if (response && response.ok) return response;
  } catch {
    // Offline or a slow network: fall through to the cached app.
  }

  // A directory navigation (/tembak/, /orangtua/) maps to its index.html; a
  // page such as /tembak/how-to-play.html matches itself. The slash-less form
  // (/orangtua) resolves like a static server would.
  const pagePath = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
  let direct = await caches.match(pagePath);
  if (!direct && !url.pathname.endsWith('/')) {
    direct = await caches.match(`${url.pathname}/index.html`);
  }
  if (direct) return direct;

  // Every other route is the single-page shell (the Game Picker, a game URL,
  // the admin screen, or an unknown path the router folds back to "/").
  const shell = await caches.match('/index.html');
  if (shell) return shell;

  return Response.error();
}

function fetchWithTimeout(request, ms) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('navigation timeout')), ms);
    }),
  ]);
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;

  const response = await fetch(request);
  // Cache what was not precached (a runtime extra), but never a partial
  // range response or an error page.
  if (response && response.ok && response.status !== 206) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}
