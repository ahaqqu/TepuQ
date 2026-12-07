# ADR 0013 — Game URL Routes: Every Game Has Its Own URL

**Status:** Accepted

**Date:** 2026-12-07

## Context

All games except TepuQ Tembak lived inside the one shell page (`index.html`)
behind the flat Game Picker (ADR 0011), so the address bar always showed `/`
no matter which game was running. A parent could not bookmark or share a
direct link to TepuQ Cari, and a refresh always landed the child back on the
Game Picker. The product owner asked for a URL per game — for example
`https://tepuq.ahaqqu.com/tepuq/bebas` — such that refreshing the page keeps
the current game.

## Decision

- **One shell route per game**, named after the picker button, under a shared
  `/tepuq/` prefix: `/tepuq/bebas`, `/tepuq/target`, `/tepuq/cari`,
  `/tepuq/pasang`, `/tepuq/kata`, `/tepuq/lari`, `/tepuq/balon`. `/` stays the
  Game Picker. The route table lives in `src/router.js` (pure mapping + small
  history helpers).
- **The address bar follows the child.** Picking a game pushes its URL;
  leaving a game (in-game back button, Escape, long-press corner, exiting
  fullscreen) pushes `/`. Browser back/forward syncs the screen to the URL
  via `popstate`, so the system back gesture leaves a game like the on-screen
  back button does.
- **Refresh replays the game.** On boot the shell normalizes the loaded path
  (canonical trailing slash, unknown paths fold to `/`) and starts the routed
  game instead of the picker. A route to a TepuQ Gambar mode the parent
  switched off lands on the picker, same as its hidden button.
- **No server-side changes for the shell.** Cloudflare Pages already serves
  `index.html` for unknown paths when there is no `404.html` (SPA fallback),
  and the Vite dev/preview servers behave the same, so `/tepuq/*` URLs work
  in development and production alike. The only `_redirects` entry aliases
  `/tepuq/tembak` → `/tembak/`, because TepuQ Tembak remains a standalone
  static page (ADR 0006) that already owns its URL.
- **Assets become root-absolute.** Relative bundled-asset URLs
  (`assets/starter/…`, `assets/sfx/…`) would resolve to `/tepuq/assets/…` on
  a game URL and break. Starter image URLs are stored root-absolute by
  `starterImageUrl()` (with an on-load migration for existing databases), and
  all SFX go through one `sfxUrl()` normalization in `speech.js`.
- **Audio unlock can never hang the boot.** Deep links start a game with no
  user gesture, and Chrome can leave a suspended `AudioContext`'s
  `resume()` promise pending forever. `unlockAudioContext()` now races
  `resume()` against a short timeout, so the app loader always clears.

## Alternatives Considered

- **Hash URLs** (`/#/tepuq/cari`) — no server fallback needed, but the URLs
  do not match what was asked for and defeat normal hosting behavior.
- **Separate HTML page per game** — would duplicate the shell bootstrap,
  speech, and shared-library loading, and break the flat-picker architecture
  (ADR 0011).
- **Bare paths** (`/cari`) — shorter, but they mix with real files
  (`/tembak/`) and deviate from the requested `/tepuq/<game>` scheme.

## Consequences

- Parents can bookmark, share, and re-open every game by URL; a refresh
  keeps the child inside the game.
- E2E coverage (`tests/e2e/routes.spec.js`) locks the flow: pick → URL,
  deep link → game, refresh → same game, back → picker, unknown → picker.
- New games must add their route to `GAME_ROUTES` in `src/router.js` and get
  a stage of their own in the shell; Tembak-style standalone pages keep their
  own URL and need only a `_redirects` alias.
