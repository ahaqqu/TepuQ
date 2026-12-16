# TepuQ & TariQ — Architecture

TepuQ & TariQ is a browser-first toddler game shell. "TepuQ" means *tap* and "TariQ" means *drag*. One page hosts fourteen games (TepuQ Gambar, TepuQ Cari, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Balon, TepuQ Hitung, TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis, TariQ Bentuk, and TepuQ Tembak), a shared admin mode, and an optional family cloud sync. All gameplay data lives in the browser's IndexedDB; the cloud is only a backup/sync store for custom objects and settings.

## 1. Architecture Diagram

```mermaid
flowchart LR
    subgraph B ["Browser"]
        App["TepuQ & TariQ App (index.html)<br/>Gambar · Cari · Pasang · Kata · Lari · Balon · Hitung · Musik · Taruh · Tubuh · Suara · Garis · Bentuk · Tembak · Admin"]
        DB[(IndexedDB<br/>tepuq_db v15)]
    end

    subgraph C ["Cloudflare Pages"]
        Static["Static bundle (dist/)"]
        Fn["Pages Functions /api<br/>login · logout · me · sync"]
        KV[(KV namespace<br/>TEPUQ_SYNC)]
    end

    CI["GitHub Actions<br/>tests → build → deploy → smoke"]

    App <--> DB
    Static --> B
    App <--> Fn
    Fn <--> KV
    CI --> Static
```

## 2. Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Build tool | Vite 5 | Fast dev server, single static bundle |
| Runtime | Bun | Package manager + test runner companion |
| Language | Vanilla JavaScript (ESM) + HTML + CSS | No framework; keeps the app light and simple for a toddler game |
| Local storage | IndexedDB (`tepuq_db`) | Blob storage for photos/recordings; one DB shared by all games |
| Speech | Web Speech API (`id-ID` TTS) + MediaRecorder | Default TTS; parents can record their own voice per object |
| Notes | Web Audio API (oscillators) | TepuQ Hitung's counting notes, TepuQ Musik's xylophone, TepuQ Tubuh's part motifs and TariQ Garis's car horn are synthesised, so they need no sound files |
| Sound clips | `HTMLAudioElement` (one per clip) | TepuQ Suara's nine CC0 animal and vehicle sounds are real recordings (mono MP3, under 50 KB each); the game keeps time from each clip's nominal length, so audio never blocks play |
| ZIP export/import | JSZip (npm, lazy-loaded chunk) | Backup & device migration |
| Cloud sync | Cloudflare Pages Functions + KV | Free tier, sub-ms access, zero database ops |
| Auth | Hand-rolled JWT (HS256 via Web Crypto), HttpOnly cookie | No auth library needed for a single shared family credential |
| Compression | `CompressionStream`/`DecompressionStream` (gzip) | Shrinks the sync payload before it hits KV |
| Tests | Vitest (unit) + Playwright (E2E) | BDD-style suites, run in CI before deploy |
| Deployment | GitHub Actions → Cloudflare Pages | Push to `main` = test, build, deploy |

## 3. Project Structure

```
TepuQ/
├── index.html                    # Single-page shell: Game Picker + 14 game families (15 entries) + admin
├── functions/api/                # Cloudflare Pages Functions (sync backend)
│   ├── _utils.js                 # JWT sign/verify, cookies, KV keys, JSON helpers
│   ├── login.js                  # Family credential check → JWT cookie (rate-limited)
│   ├── logout.js                 # Clears session cookie
│   ├── me.js                     # Session status for the sync UI
│   └── sync.js                   # GET (pull) / POST (push) single KV payload per family
├── scripts/run-e2e.js            # Dynamic-port E2E runner
├── scripts/build-sw.js           # Generates dist/sw.js: precache list + content-hash cache version
├── scripts/service-worker.template.js # Offline service worker source, filled in at build time
├── src/
│   ├── main.js                   # Bootstrap: admin vs game; seeds, speech init, boot storm
│   ├── pwa.js                    # Registers the generated service worker in production builds
│   ├── game-picker.js            # Top-level menu, ordered easy -> difficult; routes into Gambar (Bebas/Target), Balon, Tubuh, Cari, Suara, Hitung, Musik, Garis, Bentuk, Taruh, Pasang, Kata, Lari, or Tembak (ADR 0002, ADR 0011)
│   ├── game-picker-layout.js     # Largest picker button that fits the free room, never below PICKER_MIN_BUTTON (pure; ADR 0014)
│   ├── kiosk-mode.js             # Kiosk mode: hard to leave by accident — long-press corner, Escape, blocked keys, unload prompt, full screen (ADR 0018)
│   ├── router.js                 # Game URL routes (/tepuq/<game>): deep links, refresh, back/forward (ADR 0013)
│   ├── family-mode.js            # Public app vs the private /keluarga family entry; hides sync publicly
│   ├── config.js                 # Defaults + constants (Gambar, Kata, Cari, Pasang, Balon, Hitung, Musik, Taruh, Tubuh, Suara, Garis, Bentuk); DB_VERSION (cache-busting)
│   ├── db.js                     # IndexedDB: stores, seeding, Kata/Cari/Pasang/Balon/Hitung/Musik/Taruh/Tubuh/Suara/Garis/Bentuk adapters, migrations
│   ├── utils.js                  # Shared helpers (toast, resize, blob utils)
│   ├── speech.js                 # TTS wrapper + recorded audio, shared by all games
│   ├── sync-client.js            # Shared sync API client (login/pull/me); keep out of admin layer
│   ├── gambar-game/              # TepuQ Gambar (original card game, renamed)
│   │   ├── mode-manager.js       # TepuQ Gambar modes: initGame, startMode, backToGamePicker
│   │   ├── logic.js              # Core rules: card advancement, burst window
│   │   ├── game-state.js         # Centralized mutable game state
│   │   ├── input.js              # Keyboard/touch/pointer handlers (mobile-safe; binds kiosk mode)
│   │   ├── card.js               # Card rendering, object URLs, no-border rule
│   │   ├── animations.js         # Card animations
│   │   ├── background.js         # Background styling per settings
│   │   ├── effects.js            # Particle/burst effects
│   │   ├── fullscreen.js         # Fullscreen toggling
│   │   └── index.js              # Gambar entry point
│   ├── kata-game/                # TariQ Kata (spelling game)
│   │   ├── index.js              # Game loop + state machine wiring
│   │   ├── game-state.js         # LOADING/PLAYING/VICTORY state machine
│   │   ├── slots.js              # Pure slot derivation + snap hit-testing
│   │   ├── layout.js             # Phone layout maths: letter, target and photo sizes (pure)
│   │   ├── drag-engine.js        # Touch + mouse drag with magnetic snap + slide-to-grab
│   │   ├── renderer.js           # DOM: slots, tiles, photo, confetti, win screen
│   │   └── audio.js              # TTS letters/word + success chime
│   ├── cari-game/                # TepuQ Cari (listen-and-find game)
│   │   ├── index.js              # Game loop: rounds, timers, celebrations
│   │   ├── game-state.js         # Pool, rounds, taps, milestone (pure, no DOM)
│   │   ├── selection.js          # Release-based, single-finger selection tracker (pure, no DOM)
│   │   └── renderer.js           # DOM: speaker button, photo board, overlay, empty state
│   ├── pasang-game/              # TariQ Pasang (photo puzzle)
│   │   ├── index.js              # Game loop: pieces, hints, celebrations
│   │   ├── game-state.js         # Pool, layout, tray, drops, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: guide picture, pieces, tray, overlay, empty state
│   ├── balon-game/               # TepuQ Balon (balloon pop)
│   │   ├── index.js              # Game loop: spawns, pops, celebrations
│   │   ├── game-state.js         # Pool, balloons, pops, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: sky, touch-anywhere popping, overlay, empty state (no menu button: kiosk mode)
│   ├── play-kit/                 # SHARED by Hitung, Musik, Taruh, Tubuh, Suara, Garis and Bentuk
│   │   ├── stage.js              # Back/replay buttons, play area, celebration, empty state
│   │   ├── selection.js          # Lift-based, single-finger selection (the TepuQ Cari rule)
│   │   ├── milestone.js          # Personalised "Kamu hebat!" celebration timing
│   │   ├── timers.js             # Tracked timers, all cancelled on destroy
│   │   └── tones.js              # WebAudio notes (no sound files)
│   ├── hitung-game/              # TepuQ Hitung (count by touching)
│   │   ├── index.js              # Game loop: rounds, touch counting, celebrations
│   │   ├── game-state.js         # Rounds, counts, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: counting row, photo copies
│   ├── musik-game/               # TepuQ Musik (xylophone echo)
│   │   ├── index.js              # Game loop: tunes, echo turn, hints
│   │   ├── game-state.js         # Bars, tunes, answers, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: the five bars, the note, the glow
│   ├── taruh-game/               # TariQ Taruh (put-where-told)
│   │   ├── index.js              # Game loop: rooms, commands, drops, celebrations
│   │   ├── game-state.js         # Rooms, tasks, drops, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: room, furniture, shelf, photo
│   ├── tubuh-game/               # TepuQ Tubuh (find body parts)
│   │   ├── index.js              # Game loop: questions, finds, celebrations
│   │   ├── game-state.js         # Parts, questions, finds, milestone (pure, no DOM)
│   │   └── renderer.js           # DOM: the mascot, part reactions, the hint
│   ├── suara-game/               # TepuQ Suara (match a sound to its photo)
│   │   ├── index.js              # Game loop: rounds, taps, hints, celebrations
│   │   ├── game-state.js         # Sound pack, rotation, boards, taps, milestone (pure, no DOM)
│   │   ├── audio.js              # The nine CC0 clips (one HTMLAudioElement each)
│   │   └── renderer.js           # DOM: the photo board, card reactions, the hint
│   ├── garis-game/               # TariQ Garis (slide a car along a road)
│   │   ├── index.js              # Game loop: pointers, ghost car, hint, celebrations
│   │   ├── path.js               # Road shapes and point-on-road maths (pure, no DOM)
│   │   ├── game-state.js         # Which road, how the car follows it, hint, milestone (pure, no DOM)
│   │   ├── scribble.js           # The scribble pad (canvas)
│   │   └── renderer.js           # DOM: the SVG scene (road, trail, car, house), tools, pad
│   ├── bentuk-game/              # TariQ Bentuk (fit the shape)
│   │   ├── index.js              # Game loop: drag wiring, ghost demo, hint, celebrations
│   │   ├── game-state.js         # Boards, shapes, colours, drops, step-back, milestone (pure, no DOM)
│   │   ├── layout.js             # Board/tray row sizes per screen (pure, no DOM)
│   │   └── renderer.js           # DOM: silhouette holes, tray pieces, ghost piece
│   ├── lari-game/                # TepuQ Lari (3D runner, lazy-loaded Three.js)
│   │   ├── index.js              # initLari/destroyLari for the Game Picker
│   │   ├── markup.js             # Stage HTML template (TepuQ Lari branding)
│   │   ├── game.js               # createLariGame() Three.js runner + destroy
│   │   ├── voice.js              # Indonesian lines + TTS voice choice (pure)
│   │   └── styles.css            # Styles scoped under #lariStage
│   ├── admin/                    # SHARED admin chrome (one page, per-game tabs)
│   │   ├── index.js              # Admin shell: Objek/Sinkron + editor tabs
│   │   ├── editor.js             # Shared object editor ("Aktif di TariQ Kata" toggle)
│   │   ├── object-list.js        # Object list with Kata badge + drag reorder
│   │   ├── import-export.js      # ZIP export/import (objects carry kataEnabled)
│   │   ├── sync.js               # Cloud sync UI: login/push/pull/logout
│   │   ├── sync-serializer.js    # Payload build/parse (gzip → base64 string)
│   │   └── merge-objects.js      # Import/sync merge strategy
│   ├── gambar-admin/             # Gambar settings tab
│   │   └── settings-form.js
│   ├── kata-admin/               # Kata settings tab
│   │   └── settings-form.js      # Letter/slot/snap/session settings
│   ├── cari-admin/               # TepuQ Cari settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Photos per round + celebration interval
│   ├── pasang-admin/             # TariQ Pasang settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Pieces per picture + celebration interval
│   ├── balon-admin/              # TepuQ Balon settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Balloons on screen, rise speed + celebration interval
│   ├── hitung-admin/             # TepuQ Hitung settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Count up to + celebration interval
│   ├── musik-admin/              # TepuQ Musik settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Longest tune + celebration interval
│   ├── taruh-admin/              # TariQ Taruh settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Places + celebration interval
│   ├── tubuh-admin/              # TepuQ Tubuh settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Most parts asked for + celebration interval
│   ├── suara-admin/              # TepuQ Suara settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Celebration interval
│   ├── garis-admin/              # TariQ Garis settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Road width + celebration interval
│   ├── bentuk-admin/             # TariQ Bentuk settings tab
│   │   ├── index.js              # Tab entry point
│   │   └── settings-form.js      # Shapes per board + celebration interval
│   └── styles/                   # base / gameplay / theme / admin / kata / cari / pasang / balon / play-kit / hitung / musik / taruh / tubuh / suara / garis / bentuk CSS
├── public/
│   ├── assets/                   # Bundled CC0 starter images (WebP) + SFX + TepuQ Suara's pack (cache-busted by DB_VERSION)
│   ├── tembak/                   # TepuQ Tembak standalone Three.js marble shooter (own HTML/JS/CSS + vendored Three.js)
│   ├── orangtua/                 # Static parent guide (install, offline, admin, kiosk, share)
│   ├── privasi/                  # Static privacy policy
│   ├── screenshots/              # Manifest install screenshots (picker + Balon)
│   ├── manifest.json             # Installable web app manifest (standalone display, screenshots, maskable icon)
│   ├── parent.css                # Styles shared by the static parent pages
│   ├── og-image.png              # 1200×630 social share card
│   ├── robots.txt                # Crawler rules; keeps /keluarga out of search
│   ├── sitemap.xml               # Public pages only
│   └── _headers                  # Cloudflare Pages headers (no-cache for sw.js and manifest.json)
├── tests/
│   ├── unit/                     # Vitest (logic, slots, sync, serializers, settings…)
│   └── e2e/                      # Playwright (game, kata, cari, pasang, balon, hitung, musik, taruh, tubuh, suara, garis, bentuk, kiosk mode, tembak, admin, sync, deploy smoke)
├── docs/
│   ├── architecture.md           # This document
│   ├── adr/                      # Architecture Decision Records (0001–0023)
│   ├── agents/                   # On-demand agent references (contracts, UI, smoke, deployment)
│   ├── research/                 # Learning-game research and proposals
│   └── assets-sources.md         # Starter media provenance/licensing
├── AGENTS.md                     # Concise always-on agent guide and reference index
├── CONTEXT.md                    # Domain glossary (English)
├── .agents/skills/
│   ├── tepuq-game-change/        # Project skill: game implementation workflow
│   │   └── SKILL.md
│   └── tepuq-game-delivery/      # Project skill: orchestrated delivery of a new game with subagents
│       └── SKILL.md
└── .github/workflows/
    ├── ci.yml                    # unit tests + build on every pull request
    ├── deploy.yml                # unit tests → build → KV provision → Pages deploy
    └── deploy-smoke.yml          # Playwright smoke against https://tepuq.ahaqqu.com
```

### Key design points

- **One database, many stores.** `tepuq_db` (v15) holds `objects`, `settings`, `meta` (shared), plus `kata_settings`, `kata_progress`, `cari_settings`, `pasang_settings`, `balon_settings`, `hitung_settings`, `musik_settings`, `taruh_settings`, `tubuh_settings`, `suara_settings`, `garis_settings` and `bentuk_settings`. Since v7 there is no `kata_words` store: TariQ Kata reads its words from the shared `objects` store through `loadKataWordsFromObjects()` in `src/db.js` (ADR 0005). Each object carries `active` (Gambar, Cari, Pasang, Balon, Hitung and TariQ Taruh) and `kataEnabled` (Kata) toggles; multi-word names are auto-excluded from Kata.
- **TepuQ Cari has no content of its own.** It plays with the objects switched on for TepuQ Gambar that have a photo, and keeps only its two settings in `cari_settings` (ADR 0008). TepuQ Target (every 5th tap), TariQ Kata (end of session), TepuQ Cari (every X-th correct tap), TariQ Pasang (every X-th finished picture), TepuQ Balon (every X-th pop), TepuQ Hitung (every X-th round), TepuQ Musik (every X-th tune), TariQ Taruh (every X-th tidy room), TepuQ Tubuh (every X-th found part), TepuQ Suara (every X-th found sound), TariQ Garis (every X-th finished road) and TariQ Bentuk (every X-th finished board) celebrate the child by name.
- **TariQ Pasang has no content of its own.** It plays with the same pool as TepuQ Cari (the objects switched on for TepuQ Gambar that have a photo) and imports TariQ Kata's drag engine unchanged (ADR 0009), keeping only its two settings in `pasang_settings`.
- **TepuQ Balon has no content of its own and no fail state.** It plays with the same pool as TepuQ Cari and TariQ Pasang; photo balloons drift up as plain DOM buttons animated with CSS, escaped balloons are quietly replaced, and only its three settings live in `balon_settings` (ADR 0012). A balloon pops the moment a finger reaches it — on touch-down, when a finger slides onto it, or when it rises under a resting finger — and a pop never pauses the game (ADR 0017).
- **TepuQ Hitung, TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis and TariQ Bentuk share a play kit.** `src/play-kit/` holds what the learning games all need: stage furniture, the lift-based single-finger selection (used by TepuQ Cari, TepuQ Tubuh and TepuQ Suara), the milestone choreography, tracked timers and WebAudio tones. TepuQ Hitung has no content of its own (it counts the same pool as Cari, Pasang, Balon and Taruh, counting each copy the moment a finger reaches it — on touch-down or while a finger slides, so one swipe counts several — and rounds climb from 1 up to the parent's "hitung sampai", 1–10) and keeps its two settings in `hitung_settings` (ADR 0015, amended); TepuQ Musik needs no photo at all and keeps its two settings in `musik_settings` (ADR 0016); TariQ Taruh moves the same pool as Cari, Pasang, Balon and Hitung and keeps its two settings in `taruh_settings` (ADR 0019); TepuQ Tubuh needs no photo at all and keeps its two settings in `tubuh_settings` (ADR 0020); TariQ Bentuk needs no photo at all (its three shapes are built in) and keeps its two settings in `bentuk_settings` (ADR 0023).
- **TepuQ Suara carries its own media; TariQ Garis carries only maths.** TepuQ Suara is the one game with content of its own: a built-in pack of nine CC0 photos and nine CC0 sound clips under `public/assets/suara/` (versioned URLs, not IndexedDB), played through one `HTMLAudioElement` per clip; the loop keeps time from each clip's nominal length so audio can never stall a round, and only its "rayakan setiap" lives in `suara_settings` (ADR 0021). TariQ Garis needs no photo at all: its roads are polylines (`src/garis-game/path.js`), the car follows the road rather than the finger (`game-state.js`), and its two settings live in `garis_settings` (ADR 0022).
- **A play-kit game sets the `milestone` phase only when its celebration starts.** The play kit hides the play area while the stage's `data-phase` is `milestone`. A game that waits between the child's success and the big celebration (TepuQ Suara, TariQ Garis) keeps the stage on `celebrating` or `arrived` until then, or the screen goes blank for those seconds.
- **Some games are hard to leave on purpose (kiosk mode).** TepuQ Bebas, TepuQ Target and TepuQ Balon play in kiosk mode, and `src/kiosk-mode.js` is its only implementation: there is no menu button — the 1.5 s long-press corner `#backTrigger` and the Escape key are the ways out — Tab, the F keys and Ctrl/Alt/Meta combinations are blocked with a toast, closing or refreshing the page asks first, and play goes full screen. A game joins it with `enterKioskMode()` / `goKioskFullscreen()` / `leaveKioskMode()` and one entry in `tests/e2e/kiosk-mode.spec.js`, which runs the same checks against every kiosk game (ADR 0018).
- **TariQ Kata sizes phones separately.** On phones (shorter edge under 600 px) `src/kata-game/layout.js` computes letter, target and photo sizes together so the letters stay big enough for a small finger; tablets and desktops keep the original sizing. The shared drag engine (`drag-engine.js`) can pick up a tile from a slide that starts on empty space (`slideGrab`), used by both TariQ Kata and TariQ Pasang (ADR 0010).
- **Browser-first, and offline after the first visit.** All game data lives in IndexedDB and every asset ships with the site, so nothing needs a server. `bun run build` generates `dist/sw.js` (`scripts/build-sw.js` + `scripts/service-worker.template.js`): it precaches the whole build under a content-hash cache name, serves navigations network-first with a cached fallback (`/tepuq/*` and the admin from the shell, `/tembak/` and the parent pages from their own files), matches versioned `?v=<DB_VERSION>` media with `ignoreSearch`, and never intercepts `/api/*`. A new build installs a new worker that activates when the app is next fully closed, so a running game is never reloaded mid-play.
- **The public app has no cloud sync; the family keeps it behind `/keluarga`.** `src/family-mode.js` turns sync on only when the family opens the unlisted `/keluarga` URL once, then remembers it in `localStorage` so an installed PWA (whose manifest `start_url` is `/`) stays in family mode and canonicalises the picker URL to `/keluarga`. Public devices show no login box, no Sinkron admin tab, and the shell, admin and celebrations never call `/api/*`. This is a visibility switch, not a security boundary — the API still requires the family credentials.
- **Parent-facing content is static and public.** `/orangtua/` (install/offline/admin/kiosk/share guide) and `/privasi/` (privacy policy) are hand-written HTML with `public/parent.css`, linked only from the admin so they are not in the child's way. The shell carries description/canonical/OG/Twitter/JSON-LD metadata, `public/og-image.png` is the 1200×630 share card, `robots.txt` disallows `/keluarga`, and `sitemap.xml` lists only the public pages. Cloudflare Web Analytics is enabled from the Pages dashboard (cookieless, aggregate, no consent banner) and disclosed on the privacy page.
- **Starter media is cache-busted by `DB_VERSION`.** Starter images are served as plain URLs (`?v=<DB_VERSION>`); bumping the version in `src/config.js` invalidates stale caches for every browser on the next load.
- **One flat menu.** TepuQ Bebas and TepuQ Target are buttons on the Game Picker next to the other games; there is no second menu level (ADR 0011). `src/game-picker-layout.js` finds the largest square button that fits the free room for every possible number per row (pure maths, unit-tested), never below `PICKER_MIN_BUTTON` (60 px); only when the buttons cannot all fit at that size (a 320x360 screen) does the grid scroll instead of shrinking (ADR 0014). All fifteen buttons (ADR 0023) still fit ≥60 px without scrolling on 320×480 and up — the tighter `≤340px` column gap keeps four per row at 62 px. `src/game-picker.js` measures the room, writes it to the CSS variable `--pick`, and repeats that on every resize.
- **Every game has its own URL.** `/tepuq/<game>` (bebas, target, cari, pasang, kata, lari, balon, hitung, musik, taruh, tubuh, suara, garis, bentuk) starts that game straight from the address bar, so a shared link, a bookmark, or a refresh keeps the child inside the game; the in-game back buttons (in a kiosk game: the long-press corner and Escape) return the URL to `/` and the browser back/forward buttons work too (ADR 0013). `src/router.js` keeps the address bar in step. TepuQ Tembak is a standalone page at `/tembak/` with `/tepuq/tembak` as a permanent alias (`public/_redirects`); Cloudflare Pages serves the shell's `index.html` for the `/tepuq/*` URLs (SPA fallback, no `404.html`), as do the Vite dev and preview servers.
- **Mobile-safe input.** `src/gambar-game/input.js` only calls `preventDefault()` once the empty state is gone; the Escape and context-menu handlers are the exception (neither can activate the empty state's Admin link). The Game Picker and all native UI (forms, links, inputs) keep native click behavior. The long-press corner `#backTrigger` ignores touches unless a game is in kiosk mode (`src/kiosk-mode.js`). See `docs/agents/touch-and-ui.md`.
- **TepuQ Tembak is a standalone static page.** `public/tembak/` is a self-contained Three.js marble shooter (own canvas, HUD, audio, vendored Three.js). The Game Picker links to `/tembak/` as a real `<a>` so mobile taps navigate natively; the game's **‹ Menu** button returns to `/`. It does not use IndexedDB, speech, or the shared admin — keep that boundary.

## 4. Sync Mechanism

### Model

- **Unit of identity: the Family.** One shared username/password pair, configured as Cloudflare secrets (`TEPUQ_USER`, `TEPUQ_PASS`). There is no per-person identity (ADR 0001).
- **Exactly one Sync Store per family**: a single KV value under key `family:<username>`. The value is one string: the whole custom data set serialized to JSON, gzip-compressed, and base64-encoded (`gz:` or `raw:` prefix).
- **Push/pull are explicit and manual** — no automatic sync, so the toddler's device never mutates data behind the parent's back.

### What syncs

- Custom objects only (`source === 'custom'`), including photo Blobs and voice recordings as base64, plus each object's `kataEnabled` toggle (ADR 0005 — the shared word/photo library syncs as one unit).
- Settings (`kataEnabled` rides on objects; Kata settings live in `kata_settings` and TepuQ Cari settings in `cari_settings`, but neither is part of the sync payload; Kata progress is per-device and never syncs).
- Starter objects and per-device progress never sync; they are assumed identical on every device.

### Payload format

```jsonc
{
  "version": "3.0",
  "partial": true,
  "exportMode": "custom-only",
  "settings": { /* shared settings */ },
  "objects": [
    {
      "id": "obj_001", "name": "mama", "ttsText": "mama",
      "image": "images/obj_001.png", "imageData": "<base64>",
      "audio": "audio/obj_001.webm", "audioData": "<base64>",
      "useRecording": true, "audioType": "recording",
      "active": true, "kataEnabled": true, "order": 0, "keyBindings": [],
      "source": "custom"
    }
  ]
}
```

Built by `buildSyncPayload()` in `src/admin/sync-serializer.js:8`, compressed, and sent as a single string.

### Flow

1. **Login** — Admin "Sinkron" tab (or the Game Picker login form) POSTs `{user, pass}` to `/api/login`. The worker rate-limits by IP (10 attempts / 15 min), compares credentials in constant time, and sets a 1-year HttpOnly `SameSite=Strict` JWT cookie (`tepuq_session`).
2. **Push** — `handlePush()` loads objects/settings from IndexedDB, calls `buildSyncPayload()` (custom-only, gzip+base64), and POSTs `{payload}` to `/api/sync`. The worker validates the string (shape only for legacy plain-JSON payloads), enforces a 25 MB KV limit, and stores it at `family:<user>`.
3. **Pull** — GET `/api/sync` returns the stored payload, or 204 when the store is empty. `applyPulledData()` merges via `mergeImportedObjects()` (same strategy as ZIP import: id/name matching, starter objects preserved), writes `objects` + `settings` + `meta` in one IndexedDB transaction, then reloads the page.
4. **Session check / logout** — `/api/me` reports login state for the UI; `/api/logout` clears the cookie.

```mermaid
sequenceDiagram
    participant P as Parent (browser)
    participant F as Pages Function
    participant K as KV (TEPUQ_SYNC)

    P->>F: POST /api/login {user, pass}
    F->>F: rate-limit check, constant-time compare, sign JWT
    F-->>P: Set-Cookie: tepuq_session (HttpOnly, 1y)

    P->>P: loadData() → buildSyncPayload() (gzip + base64)
    P->>F: POST /api/sync {payload}
    F->>F: validate, size check (≤25 MB)
    F->>K: put(family:user, payload)
    F-->>P: {ok, size}

    P->>F: GET /api/sync (with cookie)
    F->>K: get(family:user)
    K-->>F: payload or null → 204
    F-->>P: {ok, payload}
    P->>P: parse → mergeImportedObjects() → IDB write → reload
```

### Security notes

- JWT is signed HS256 with `TEPUQ_JWT_SECRET` via Web Crypto; no external auth dependency.
- The cookie is `HttpOnly`, `Secure`, `SameSite=Strict` — JS can never read the token.
- Credentials live only in Cloudflare secrets, never in the repository or the bundle.
- Login is IP rate-limited in-process (per worker).
- Payload size is capped at 25 MB on the server.

### Deployment pipeline

Every pull request runs `.github/workflows/ci.yml` (unit tests and build, no
deploy). Push to `main` triggers `.github/workflows/deploy.yml`:

1. `bun install` → unit tests (`bun run test:unit`) → build (`bun run build`).
2. Wrangler provisions the `TEPUQ_SYNC` KV namespace if missing and writes its ID into `wrangler.jsonc`.
3. Wrangler sets the three sync secrets on the Pages project.
4. `wrangler pages deploy dist` publishes the build; the family-facing URL is **`https://tepuq.ahaqqu.com`** (the `tepuq.pages.dev` origin still exists as the underlying Pages host).
5. One-time dashboard step, not automated: Workers & Pages → `tepuq` → **Metrics** → **Enable** Web Analytics. Cloudflare injects the cookieless beacon on the next deployment; there is no token or code change and no consent banner.

Afterwards `.github/workflows/deploy-smoke.yml` runs Playwright smoke tests (Gambar + Cari + Pasang + Kata + Lari + Balon + Hitung + Musik + Taruh + Tubuh + Suara + Garis + Bentuk + Tembak) against `https://tepuq.ahaqqu.com` and opens a GitHub issue on failure.

The Pages project serves the family-facing custom domain **`https://tepuq.ahaqqu.com`**, which always resolves to the current production deployment. `ahaqqu.com` is hosted outside Cloudflare (Digital Registra), so that domain depends on a manually managed `CNAME` record (`tepuq` → `tepuq.pages.dev`) plus certificate issuance in the Cloudflare dashboard. No workflow creates it, and the app itself is hostname-agnostic — no `base` path, manifest, or API changes are involved.

## 5. Useful code references

Fast map of implementation entry points. Behavioural contracts live in
`docs/agents/game-contracts.md`; touch/UI rules in
`docs/agents/touch-and-ui.md`.

- Game state: `src/gambar-game/game-state.js`
- Game Picker button size maths (pure): `src/game-picker-layout.js`
- Game URL routes (deep links, refresh, back/forward): `src/router.js`
- TepuQ Gambar modes (startMode, back to the Game Picker): `src/gambar-game/mode-manager.js`
- Game input handlers: `src/gambar-game/input.js`
- Game logic: `src/gambar-game/logic.js`
- Card rendering (including border/no-border): `src/gambar-game/card.js`
- Admin shell (shared admin page): `src/admin/index.js`
- Shared object editor (incl. "Aktif di TariQ Kata" toggle): `src/admin/editor.js`
- Gambar settings tab: `src/gambar-admin/settings-form.js`
- Kata settings tab: `src/kata-admin/settings-form.js`
- Kata game loop: `src/kata-game/index.js`
- Kata photo/slot rendering: `src/kata-game/renderer.js`
- Kata phone layout maths (pure): `src/kata-game/layout.js`
- TepuQ Cari game loop: `src/cari-game/index.js`
- TepuQ Cari rounds, taps and milestone (pure logic): `src/cari-game/game-state.js`
- TepuQ Cari board rendering: `src/cari-game/renderer.js`
- TepuQ Cari release-based, single-finger selection rules (pure): `src/cari-game/selection.js`
- TepuQ Cari settings tab: `src/cari-admin/settings-form.js`
- TariQ Pasang game loop: `src/pasang-game/index.js`
- TariQ Pasang pieces, tray and milestone (pure logic): `src/pasang-game/game-state.js`
- TariQ Pasang board rendering: `src/pasang-game/renderer.js`
- Slide-to-grab drag engine (shared by Kata + Pasang): `src/kata-game/drag-engine.js`
- TariQ Pasang settings tab: `src/pasang-admin/settings-form.js`
- TepuQ Balon game loop: `src/balon-game/index.js`
- TepuQ Balon spawns, pops and milestone (pure logic): `src/balon-game/game-state.js`
- TepuQ Balon sky/balloon rendering: `src/balon-game/renderer.js`
- TepuQ Balon settings tab: `src/balon-admin/settings-form.js`
- Kiosk mode, the shared hard-to-exit way of playing (long-press corner, Escape, blocked keys, unload prompt, full screen): `src/kiosk-mode.js`; the same checks for every kiosk game: `tests/e2e/kiosk-mode.spec.js`
- Play kit, shared by TepuQ Hitung + TepuQ Musik + TariQ Taruh + TepuQ Tubuh + TepuQ Suara + TariQ Garis + TariQ Bentuk: `src/play-kit/`
- TepuQ Hitung game loop: `src/hitung-game/index.js`; rounds, counts and milestone (pure logic): `src/hitung-game/game-state.js`; board rendering: `src/hitung-game/renderer.js`; settings tab: `src/hitung-admin/settings-form.js`
- TepuQ Musik game loop: `src/musik-game/index.js`; bars, tunes, answers and milestone (pure logic): `src/musik-game/game-state.js`; board rendering: `src/musik-game/renderer.js`; settings tab: `src/musik-admin/settings-form.js`
- TariQ Taruh game loop: `src/taruh-game/index.js`; rooms, tasks, drops and milestone (pure logic): `src/taruh-game/game-state.js`; room and photo rendering: `src/taruh-game/renderer.js`; settings tab: `src/taruh-admin/settings-form.js`
- TepuQ Tubuh game loop: `src/tubuh-game/index.js`; parts, questions, finds and milestone (pure logic): `src/tubuh-game/game-state.js`; mascot and part rendering: `src/tubuh-game/renderer.js`; settings tab: `src/tubuh-admin/settings-form.js`
- TepuQ Suara game loop: `src/suara-game/index.js`; sound pack, rotation, boards, taps and milestone (pure logic): `src/suara-game/game-state.js`; the CC0 clips: `src/suara-game/audio.js`; board rendering: `src/suara-game/renderer.js`; settings tab: `src/suara-admin/settings-form.js`
- TariQ Garis game loop: `src/garis-game/index.js`; road shapes and point-on-road maths (pure logic): `src/garis-game/path.js`; which road, how the car follows it, hint and milestone (pure logic): `src/garis-game/game-state.js`; the scribble pad: `src/garis-game/scribble.js`; scene rendering: `src/garis-game/renderer.js`; settings tab: `src/garis-admin/settings-form.js`
- TariQ Bentuk game loop: `src/bentuk-game/index.js`; boards, shapes, drops, step-back and milestone (pure logic): `src/bentuk-game/game-state.js`; board/tray row sizes (pure maths): `src/bentuk-game/layout.js`; board rendering: `src/bentuk-game/renderer.js`; settings tab: `src/bentuk-admin/settings-form.js`
- Research behind the toddler games: `docs/research/`
- Objects → Kata words adapter: `loadKataWordsFromObjects()` in `src/db.js`
- TepuQ Lari entry (init/destroy): `src/lari-game/index.js`
- TepuQ Lari Three.js runner: `src/lari-game/game.js`
- TepuQ Lari Indonesian lines + voice choice (pure): `src/lari-game/voice.js`
- Import/export ZIP: `src/admin/import-export.js`
- Import/sync merge strategy: `src/admin/merge-objects.js`
- Cloud sync: `src/sync-client.js`, `src/admin/sync.js`, `functions/api/login.js`, `functions/api/me.js`, `functions/api/sync.js`, `functions/api/logout.js`
- Sync payload serializer: `src/admin/sync-serializer.js`
- Architecture decisions: `docs/adr/`; domain glossary: `CONTEXT.md`