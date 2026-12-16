// URL routes for the games. Every game has its own URL so a parent can share
// or bookmark it and a refresh keeps the child inside the game:
//   /                                                   → Game Picker
//   /tepuq/bebas | target | cari | pasang | kata | lari | balon | hitung | musik | taruh | tubuh | suara | garis | bentuk → that game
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
  bentuk: '/tepuq/bentuk',
};

// The label a game shows in the browser tab and in a shared link's title.
const GAME_TITLES = {
  bebas: 'TepuQ Bebas',
  target: 'TepuQ Target',
  cari: 'TepuQ Cari',
  pasang: 'TariQ Pasang',
  kata: 'TariQ Kata',
  lari: 'TepuQ Lari',
  balon: 'TepuQ Balon',
  hitung: 'TepuQ Hitung',
  musik: 'TepuQ Musik',
  taruh: 'TariQ Taruh',
  tubuh: 'TepuQ Tubuh',
  suara: 'TepuQ Suara',
  garis: 'TariQ Garis',
  bentuk: 'TariQ Bentuk',
};

// Set the tab title for a game, or the app title for the picker (null).
export function setPageTitle(game) {
  if (typeof document === 'undefined') return;
  const label = game && GAME_TITLES[game];
  document.title = label ? `${label} · TepuQ & TariQ` : 'TepuQ & TariQ';
}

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
  setPageTitle(game);
  const path = GAME_ROUTES[game];
  if (!path || location.pathname === path) return;
  history.pushState({}, '', path);
}

// pickerPath is "/" for the public app and "/keluarga" in family mode.
export function pushPickerRoute(pickerPath = '/') {
  setPageTitle(null);
  if (location.pathname !== pickerPath) {
    history.pushState({}, '', pickerPath);
  }
}

// Canonicalize the URL the shell was loaded on and return its game, if any.
// "/tepuq/cari/" becomes "/tepuq/cari"; an unknown path ("/foo") becomes the
// picker path — "/" publicly, "/keluarga" in family mode. replaceState, so no
// extra history entry is added.
export function normalizeLoadedPath(pickerPath = '/') {
  const game = routeFromPath(location.pathname);
  const canonical = game ? GAME_ROUTES[game] : pickerPath;
  if (location.pathname !== canonical) {
    history.replaceState({}, '', canonical);
  }
  return game;
}
