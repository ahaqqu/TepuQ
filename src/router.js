// URL routes for the games. Every game has its own URL so a parent can share
// or bookmark it and a refresh keeps the child inside the game:
//   /                                                   → Game Picker
//   /tepuq/bebas | target | cari | pasang | kata | lari | balon | hitung | musik | taruh | tubuh | suara | garis → that game
// TepuQ Tembak is a standalone page at /tembak/ (ADR 0006) and already has its
// own URL; /tepuq/tembak is a permanent redirect to it (public/_redirects).
// Cloudflare Pages serves the shell's index.html for /tepuq/* (SPA fallback,
// there is no 404.html), and the Vite dev and preview servers do the same.

export const GAME_ROUTES = {
  bebas: '/tepuq/bebas',
  target: '/tepuq/target',
  cari: '/tepuq/cari',
  pasang: '/tepuq/pasang',
  kata: '/tepuq/kata',
  lari: '/tepuq/lari',
  balon: '/tepuq/balon',
  hitung: '/tepuq/hitung',
  musik: '/tepuq/musik',
  taruh: '/tepuq/taruh',
  tubuh: '/tepuq/tubuh',
  suara: '/tepuq/suara',
  garis: '/tepuq/garis',
};

// The game a pathname points at ('bebas' … 'musik'), or null for the picker.
// A trailing slash is tolerated ("/tepuq/cari/" → 'cari').
export function routeFromPath(pathname) {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  for (const [game, route] of Object.entries(GAME_ROUTES)) {
    if (path === route) return game;
  }
  return null;
}

// URL updates for the flows the Game Picker drives. Each is a no-op when the
// address bar already shows the target path (deep links, browser back/forward).
export function pushGameRoute(game) {
  const path = GAME_ROUTES[game];
  if (!path || location.pathname === path) return;
  history.pushState({}, '', path);
}

export function pushPickerRoute() {
  if (location.pathname !== '/') {
    history.pushState({}, '', '/');
  }
}

// Canonicalize the URL the shell was loaded on and return its game, if any.
// "/tepuq/cari/" becomes "/tepuq/cari"; an unknown path ("/foo") becomes "/"
// (the Game Picker). replaceState, so no extra history entry is added.
export function normalizeLoadedPath() {
  const game = routeFromPath(location.pathname);
  const canonical = game ? GAME_ROUTES[game] : '/';
  if (location.pathname !== canonical) {
    history.replaceState({}, '', canonical);
  }
  return game;
}
