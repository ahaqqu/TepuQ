# TepuQ & TariQ — Agent Instructions

## Project Purpose

TepuQ & TariQ is a fun and simple browser game for toddlers (15+ months) and their parents. "TepuQ" means *tap*, "Cari" means *find*, "Pasang" means *fit/assemble*, and "TariQ" means *drag*. It is a multi-game shell: **TepuQ Gambar** (the original photo-card game; its two play modes, TepuQ Bebas and TepuQ Target, are buttons on the Game Picker), **TepuQ Balon** (a balloon-pop game with no fail state for 2-year-olds), **TepuQ Tubuh** ("Tubuh" means *body*: find body parts on a mascot), **TepuQ Cari** (a listen-and-find game for 2-year-olds), **TepuQ Suara** ("Suara" means *sound*: match a sound to the photo of whatever makes it), **TepuQ Hitung** (learn to count by touching photos — taps and swipes both count), **TepuQ Musik** (listen to a tune and echo it on a xylophone), **TariQ Garis** ("Garis" means *line*: slide a car along a road, the strokes that come before holding a pencil), **TariQ Taruh** ("Taruh" means *put*: put a photo where the voice says), **TariQ Pasang** (a drag-and-assemble photo puzzle), **TariQ Kata** (a drag-and-drop spelling game), **TepuQ Lari** (a 3D endless runner), and **TepuQ Tembak** (a toy-diorama marble shooter). The main page shows a Game Picker with fourteen buttons and no second menu; picking one routes into it. Every game also has its own URL (`/tepuq/<game>`, e.g. `/tepuq/cari`; Tembak at `/tembak/`), so a link, bookmark, or refresh keeps the current game (ADR 0013). Parents configure everything through a shared admin mode with per-game tabs. An optional cloud-sync feature lets a family share custom objects, settings, and Kata words across devices.

**Core principles (do not break):**
- **Fun and simple** — keep the experience joyful and easy.
- **Default settings must work** — the game should run immediately without configuration.
- **Celebrate the child** — every game must celebrate the child's successes to encourage and appreciate them for playing. Milestone celebrations must personally mention the child by name, e.g. "Kamu hebat, Qila" (the logged-in sync username; "Kamu hebat!" when nobody is logged in).
- **Toddler fingers come in multiples** — toddlers rest a palm or a second finger on the screen while poking with another finger, and their fingers slide. Every lift-based selection or drag action must be designed for this: act when the finger is LIFTED (not on touch-down or click), act where the finger lifted (so touching empty space and sliding onto the target works), and never act while another finger is already touching the screen. This binds TepuQ Cari (selection), TariQ Kata/Pasang/Taruh (drag), TepuQ Tubuh and TepuQ Suara (lift selection). A continuous slide cannot wait for a lift, so TariQ Garis answers it with "only the finger that is on the road drives": a second finger changes nothing while the first holds the road, and a finger that has slid off the road gives way to the next touch, so a palm resting beside the road never blocks the finger that slides (`src/garis-game/index.js`, ADR 0022). TepuQ Gambar, TepuQ Balon, TepuQ Musik and TepuQ Hitung deliberately act on touch-down instead — every touch advances those games, so instant feedback matters more than lift accuracy. In TepuQ Balon a balloon pops the moment a finger reaches it: on touch-down, when a finger slides onto it, and when it rises under a resting finger. In TepuQ Hitung a copy is counted the moment a finger reaches it — on touch-down or when a finger slides onto it, so one swipe counts several copies, and each copy counts once so fingers never double-count (ADR 0015 amendment). Reference: `src/cari-game/selection.js` (selection), `src/play-kit/selection.js` (the same rule for the play-kit games), `src/kata-game/drag-engine.js` (drag, ADR 0003) and `src/hitung-game/index.js` (touch counting).
- **Some games are hard to leave on purpose (kiosk mode)** — TepuQ Bebas, TepuQ Target and TepuQ Balon play in kiosk mode (`src/kiosk-mode.js`, ADR 0018): there is no menu button, only the 1.5 s long-press corner and the Escape key let the player out, browser shortcut keys are blocked, closing or refreshing asks first, and the game plays full screen. Every game that has this mode uses that one module, so the experience is identical. Never copy or re-implement it: a game joins with `enterKioskMode()` / `goKioskFullscreen()` / `leaveKioskMode()` and one entry in `tests/e2e/kiosk-mode.spec.js`.
- **Browser-first** — all data lives in the browser (IndexedDB). Cloud sync is optional and uses a minimal backend.
- **Minimal changes** — only touch what is needed.
- **Test after changing, proportional to the change** — documentation-only changes need no test run. For code, run unit tests and the build, then run E2E last after the bulk of the implementation. Run only the E2E specs affected by the change unless the change is core or shared.

---

## Tech Stack

- **Build tool:** Vite
- **Package manager:** Bun
- **Frontend:** Vanilla JavaScript + HTML + CSS (no frameworks)
- **3D (Lari / Tembak):** Three.js — lazy-loaded npm chunk for TepuQ Lari (ADR 0007); vendored copy for TepuQ Tembak
- **Local storage:** IndexedDB in the browser
- **Cloud sync:** Cloudflare Pages Functions + KV
- **Tests:** Vitest (unit) + Playwright (E2E)
- **Deployment:** Cloudflare Pages via GitHub Actions

---

## Project Structure

```
TepuQ/
├── index.html              # Vite shell (Game Picker + Gambar + Cari + Pasang + Kata + Lari + Balon + Hitung + Musik + Taruh + Tubuh + Suara + Garis + Admin)
├── functions/              # Cloudflare Pages Functions
│   └── api/                # /api/login, /api/logout, /api/me, /api/sync
├── scripts/                # helper scripts (dynamic E2E port runner run-e2e.js; service worker generator build-sw.js + service-worker.template.js)
├── src/
│   ├── main.js             # bootstrap (admin vs game; game -> Game Picker)
│   ├── game-picker.js      # top-level Game Picker (Bebas / Target / Cari / Pasang / Kata / Lari / Balon / Hitung / Musik / Taruh / Tubuh / Suara / Garis / Tembak)
│   ├── game-picker-layout.js # largest picker button that fits the free room (pure; never below PICKER_MIN_BUTTON)
│   ├── kiosk-mode.js       # kiosk mode: hard to leave by accident — long-press corner, Escape, blocked keys, unload prompt, full screen (ADR 0018)
│   ├── router.js           # game URL routes (/tepuq/<game>): deep links, refresh, back/forward, tab titles (ADR 0013)
│   ├── family-mode.js      # public app vs the private /keluarga family entry; hides cloud sync publicly
│   ├── config.js           # defaults + constants (Gambar + Cari + Pasang + Kata + Balon + Hitung + Musik + Taruh + Tubuh + Suara + Garis)
│   ├── db.js               # IndexedDB (objects + settings + meta + kata_* / cari_settings / pasang_settings / balon_settings / hitung_settings / musik_settings / taruh_settings / tubuh_settings / suara_settings / garis_settings)
│   ├── utils.js            # helpers
│   ├── speech.js           # TTS + recorded audio (shared by all games)
│   ├── pwa.js              # registers the generated service worker (production builds only)
│   ├── gambar-game/        # TepuQ Gambar game logic modules (Gambar-only)
│   │   ├── game-state.js   # round state (mode, timers, streak, pool)
│   │   ├── mode-manager.js # TepuQ Gambar modes: initGame(state, mode), startMode, backToGamePicker
│   │   ├── input.js        # keyboard/touch/pointer input handlers (binds kiosk mode)
│   │   ├── logic.js        # core game rules and card advancement
│   │   ├── card.js         # card rendering and object URL lifecycle
│   │   ├── animations.js   # card animations
│   │   ├── background.js   # background styling per settings
│   │   ├── effects.js      # particle/burst effects
│   │   └── fullscreen.js   # fullscreen toggling
│   ├── kata-game/          # TariQ Kata (spelling game) modules (Kata-only)
│   │   ├── index.js        # game loop + state machine
│   │   ├── game-state.js   # Kata state machine (LOADING/PLAYING/VICTORY)
│   │   ├── slots.js        # slot derivation + snap hit-testing (pure)
│   │   ├── layout.js       # phone layout maths: letter, target and photo sizes (pure)
│   │   ├── drag-engine.js  # touch+mouse drag, magnetic snap, slide-to-grab (shared with TariQ Pasang)
│   │   ├── renderer.js     # DOM: slots, tiles, photo, confetti, win screen
│   │   └── audio.js        # TTS letters/word + success chime
│   ├── cari-game/          # TepuQ Cari (listen-and-find game) modules (Cari-only)
│   │   ├── index.js        # game loop: rounds, timers, celebrations
│   │   ├── game-state.js   # pool, rounds, taps, milestone (pure, no DOM)
│   │   ├── selection.js    # release-based, single-finger selection tracker (pure, no DOM)
│   │   └── renderer.js     # DOM: speaker button, photo board, overlay, empty state
│   ├── pasang-game/        # TariQ Pasang (photo puzzle) modules (Pasang-only)
│   │   ├── index.js        # game loop: pieces, hints, celebrations
│   │   ├── game-state.js   # pool, layout, tray, drops, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: guide picture, pieces, tray, overlay, empty state
│   ├── balon-game/         # TepuQ Balon (balloon pop) modules (Balon-only)
│   │   ├── index.js        # game loop: spawns, pops, celebrations
│   │   ├── game-state.js   # pool, balloons, pops, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: sky, touch-anywhere popping, overlay, empty state (no menu button: kiosk mode)
│   ├── play-kit/           # SHARED by TepuQ Hitung + TepuQ Musik + TariQ Taruh + TepuQ Tubuh + TepuQ Suara + TariQ Garis
│   │   ├── stage.js        # back/replay buttons, play area, celebration, empty state
│   │   ├── selection.js    # lift-based, single-finger selection (the TepuQ Cari rule)
│   │   ├── milestone.js    # personalised "Kamu hebat!" celebration timing
│   │   ├── timers.js       # tracked timers, all cancelled on destroy
│   │   └── tones.js        # WebAudio notes (no sound files)
│   ├── hitung-game/        # TepuQ Hitung (count by touching) modules
│   │   ├── index.js        # game loop: rounds, touch counting, celebrations
│   │   ├── game-state.js   # rounds, counts, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: counting row, photo copies
│   ├── musik-game/         # TepuQ Musik (xylophone echo) modules
│   │   ├── index.js        # game loop: tunes, echo turn, hints
│   │   ├── game-state.js   # bars, tunes, answers, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: the five bars, the note, the glow
│   ├── taruh-game/         # TariQ Taruh (put-where-told) modules
│   │   ├── index.js        # game loop: rooms, commands, drops, celebrations
│   │   ├── game-state.js   # rooms, tasks, drops, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: room, furniture, shelf, photo
│   ├── tubuh-game/         # TepuQ Tubuh (find body parts) modules
│   │   ├── index.js        # game loop: questions, finds, celebrations
│   │   ├── game-state.js   # parts, questions, finds, milestone (pure, no DOM)
│   │   └── renderer.js     # DOM: the mascot, part reactions, the hint
│   ├── suara-game/         # TepuQ Suara (match a sound to its photo) modules
│   │   ├── index.js        # game loop: rounds, taps, hints, celebrations
│   │   ├── game-state.js   # sound pack, rotation, boards, taps, milestone (pure, no DOM)
│   │   ├── audio.js        # the nine CC0 clips (one HTMLAudioElement each)
│   │   └── renderer.js     # DOM: the photo board, card reactions, the hint
│   ├── garis-game/         # TariQ Garis (slide a car along a road) modules
│   │   ├── index.js        # game loop: pointers, ghost car, hint, celebrations
│   │   ├── path.js         # road shapes and point-on-road maths (pure, no DOM)
│   │   ├── game-state.js   # which road, how the car follows it, hint, milestone (pure, no DOM)
│   │   ├── scribble.js     # the scribble pad (canvas)
│   │   └── renderer.js     # DOM: the SVG scene (road, trail, car, house), tools, pad
│   ├── lari-game/          # TepuQ Lari (3D runner) modules (Lari-only)
│   │   ├── index.js        # initLari/destroyLari for the Game Picker router
│   │   ├── markup.js       # stage HTML template (TepuQ Lari branding)
│   │   ├── game.js         # Three.js runner (createLariGame + destroy)
│   │   ├── voice.js        # Indonesian lines + TTS voice choice (pure)
│   │   └── styles.css      # styles scoped under #lariStage
│   ├── admin/              # SHARED admin: main admin page + shared word/photo library
│   │   ├── index.js        # admin shell (tabs: Objek, Sinkron; editor tabs wiring)
│   │   ├── editor.js       # shared object editor (incl. "Aktif di TariQ Kata" toggle)
│   │   ├── object-list.js  # shared object list with Kata badge + drag reorder
│   │   ├── import-export.js# shared ZIP export/import (objects carry kataEnabled; lazy-loads JSZip)
│   │   ├── sync.js         # cloud sync UI (login/push/pull/logout)
│   │   ├── sync-serializer.js # sync payload build/parse (gzip -> base64; lazy chunk)
│   │   └── merge-objects.js # shared import/sync merge strategy
│   ├── sync-client.js      # shared sync API client (main-page login, game celebrations, admin)
│   ├── gambar-admin/       # Gambar-specific admin tab ("Pengaturan Game")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js
│   ├── kata-admin/         # Kata-specific admin tab ("Pengaturan Kata")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Kata settings (letter/slot/snap/session)
│   ├── cari-admin/         # TepuQ Cari-specific admin tab ("Pengaturan TepuQ Cari")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Cari settings (photos per round, celebration every)
│   ├── pasang-admin/       # TariQ Pasang-specific admin tab ("Pengaturan TariQ Pasang")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Pasang settings (pieces per picture, celebration every)
│   ├── balon-admin/        # TepuQ Balon-specific admin tab ("Pengaturan TepuQ Balon")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Balon settings (balloons on screen, rise speed, celebration every)
│   ├── hitung-admin/       # TepuQ Hitung-specific admin tab ("Pengaturan TepuQ Hitung")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Hitung settings (count up to, celebration every)
│   ├── musik-admin/        # TepuQ Musik-specific admin tab ("Pengaturan TepuQ Musik")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Musik settings (longest tune, celebration every)
│   ├── taruh-admin/        # TariQ Taruh-specific admin tab ("Pengaturan TariQ Taruh")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Taruh settings (places, celebration every)
│   ├── tubuh-admin/        # TepuQ Tubuh-specific admin tab ("Pengaturan TepuQ Tubuh")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Tubuh settings (most parts asked for, celebration every)
│   ├── suara-admin/        # TepuQ Suara-specific admin tab ("Pengaturan TepuQ Suara")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Suara settings (celebration every)
│   ├── garis-admin/        # TariQ Garis-specific admin tab ("Pengaturan TariQ Garis")
│   │   ├── index.js        # tab entry point
│   │   └── settings-form.js # Garis settings (road width, celebration every)
│   └── styles/             # CSS: base, gameplay, theme, admin, kata, cari, pasang, balon, play-kit, hitung, musik, taruh, tubuh, suara, garis
├── public/
│   ├── assets/             # bundled CC0 starter images (WebP) + SFX
│   ├── icons/              # PWA icons
│   ├── tembak/             # TepuQ Tembak (standalone Three.js marble shooter)
│   │   ├── index.html      # game shell (own canvas/HUD/overlays)
│   │   ├── how-to-play.html # static how-to-play page (opened by the menu's "📖 How to play")
│   │   ├── game.js         # composition root (renderer, loop, input, HUD)
│   │   ├── style.css       # Tembak-only styles (scoped to its page)
│   │   ├── src/            # assets / mechanics / powers / levels / environment
│   │   └── vendor/         # vendored Three.js (MIT)
│   └── manifest.json       # web app manifest (installable, screenshots, maskable icon)
│   └── _redirects          # Cloudflare Pages redirect (/tepuq/tembak → /tembak/)
│   └── _headers            # Cloudflare Pages headers (no-cache for sw.js + manifest.json)
│   ├── orangtua/           # static parent guide (install, offline, admin, kiosk, share)
│   ├── privasi/            # static privacy policy (Indonesian)
│   ├── screenshots/        # manifest install screenshots (picker + Balon)
│   ├── parent.css          # styles shared by the static parent pages
│   ├── og-image.png        # 1200×630 social share card
│   ├── robots.txt          # crawler rules; keeps /keluarga out of search
│   └── sitemap.xml         # public pages only
├── tests/
│   ├── unit/               # Vitest tests
│   └── e2e/                # Playwright tests
├── docs/
│   ├── architecture.md     # architecture, tech stack, structure, sync mechanism
│   ├── adr/                # Architecture Decision Records (0001-0022)
│   ├── assets-sources.md   # starter media provenance + licenses
│   └── research/           # research notes behind new games (toddler-learning-games.md: findings, sources, five designs)
├── AGENTS.md               # this file
├── CONTEXT.md              # domain glossary (English)
├── package.json            # Bun scripts
├── vite.config.js
├── vitest.config.js
├── playwright.config.js
├── wrangler.jsonc          # Cloudflare Pages config
└── .github/workflows/
    ├── deploy.yml          # unit tests -> build -> KV provision -> Pages deploy
    └── deploy-smoke.yml    # Playwright smoke against https://tepuq.ahaqqu.com
```

---

## How to Run

```bash
bun install        # install dependencies
bun run dev        # start Vite dev server at http://localhost:5173
bun run build      # build static site to dist/ and generate dist/sw.js (offline precache)
bun run preview    # preview the build on port 4173
bun run test:unit  # run Vitest unit tests
bun run test:e2e   # build dist/, then run the Playwright E2E tests against it
                   # scripts/run-e2e.js finds a free port automatically, so
                   # multiple agents can run E2E concurrently and won't clash
                   # with a separate `bun run preview` on port 4173

# Override the E2E preview port manually if needed:
TEPUQ_E2E_PORT=4180 bun run test:e2e

# The suite is heavy (WebGL, confetti, rising balloons), so locally it runs on
# two workers (playwright.config.js; CI uses one): more starves long tests on a
# busy machine until they time out. Override only when the machine is idle:
bun run test:e2e --workers=4

# For cloud sync local dev (serves Pages Functions + KV from wrangler.jsonc):
bunx wrangler pages dev dist
```

**Public vs family.** `/` is the public app: no cloud login box and no Sinkron tab. Open `/keluarga` once to turn family mode on for that device. The flag persists, the Game Picker URL stays `/keluarga`, and the sync UI returns; the family URL is intentionally unlisted (never linked from the picker or parent pages, kept out of the sitemap and robots.txt).

---

## Manual Smoke Test Checklist

After any change, verify at least these default-setting flows:

1. `bun run dev`
2. Open `http://localhost:5173`
3. See the **Game Picker** with fourteen buttons, ordered from easy to difficult (see the Game Picker bullet in "What Must Not Break") — TepuQ Bebas, TepuQ Balon, TepuQ Target, TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ Hitung, TepuQ Musik, TariQ Garis, TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ Lari, and TepuQ Tembak — and no second menu. On a phone-sized viewport every button is on screen, square and at least 60 px, and none covers the Admin link (only on a screen too short for fourteen buttons does the grid scroll instead of shrinking; the login box only exists in family mode). Clicking a game puts its URL in the address bar (e.g. `/tepuq/cari`); a game's back button returns to `/`; browser Back/Forward move between the picker and the game; opening a game URL directly (or refreshing it) starts that game; an unknown path shows the picker at `/` (ADR 0013).
4. Click **TepuQ Bebas** → press any key → a card appears and audio speaks.
5. Long-press the top-left corner (or press Escape) → return straight to the Game Picker → click **TepuQ Target** → tap the card → the next card appears → press Escape → the Game Picker again. In the admin "Pengaturan Game" tab untick TepuQ Target and save → the Game Picker has no TepuQ Target button; tick it again to restore both.
6. Click **TariQ Kata** → a word appears with its shared photo, empty slots, and scattered letter tiles → drag a letter into its slot → it snaps and turns green → on a phone-sized viewport the letters are much bigger than the targets → touch empty space and slide onto a letter: it follows the finger and can be dropped into its slot.
7. Click **TepuQ Cari** → three photos pop in and a name is spoken → tap a wrong photo: it dims, a "boing" plays and the name is repeated → tap the right photo: confetti, the chime, and the next round → touch empty space and slide onto the right photo: it is selected when the finger lifts → with a finger already resting on the screen, a second finger lifting on a photo selects nothing → after five correct taps the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login).
8. Click **TariQ Pasang** → a faded guide picture appears with an empty outline for each piece and the shuffled pieces wait in a tray, and the name is spoken → drag a piece into its own place: it snaps in → drop a piece on a wrong place: it bounces back to the tray with a "boing" → finish the picture: the whole photo pops in with confetti and the chime → after three finished pictures the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → touch empty space and slide onto a piece: it follows the finger.
9. Click **TepuQ Lari** → the 3D runner start overlay appears → **MULAI!** starts a run with the HUD → **‹ Pilih Game** returns to the Game Picker.
10. Click **TepuQ Balon** → photo balloons drift up the sky → touch one: it pops the moment the finger lands, with confetti, the chime, and the photo's name, and a fresh balloon rises → slide a finger across the sky: every balloon it reaches pops → rest a finger on the sky: the next balloon that rises into it pops → after 25 pops the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login; parent setting "Rayakan Setiap", 2-25) → a balloon that drifts past the top edge is quietly replaced → there is no menu button: **hold the top-left corner for 1.5 s** (or press Escape) to return to the Game Picker.
11. Click **TepuQ Hitung** → one copy of a photo stands under the numbered slot "1" and the voice says "Ayo hitung!" → touch it: "Satu!" and it pops into its slot → the next round shows two copies → touch them one by one, or slide one finger across both in one swipe: "Satu!", "Dua!", and each copy pops into its slot → the voice says "Dua <foto>! Hebat!" → after five rounds the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → in the admin "Pengaturan TepuQ Hitung" tab "Hitung Sampai" offers 1-10 → **‹ Menu** returns to the Game Picker.
12. Click **TepuQ Musik** → the voice says "Ayo main musik!", the xylophone plays two notes, then "Giliran kamu!" → touch the same two bars in order: "Hebat!" and the next tune plays → touch a wrong bar: "Dengar lagi, ya!", the tune plays again and the next bar to touch glows → **‹ Menu** returns to the Game Picker.
13. Click **TariQ Taruh** → a room with a table and a box appears, a photo waits on the shelf and the voice says "Taruh <foto> di atas meja." → drag the photo onto the table: it lands and stays, and the voice says "<Foto> di atas meja! Hebat!" → drop a photo on the wrong place or on the floor: it glides back to the shelf and the command repeats → after four photos the room dances ("Rapi sekali!") and the next room starts → after three tidy rooms the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → touch empty space and slide onto the photo: it follows the finger → after 8 seconds without a drop the asked place pulses → **‹ Menu** returns to the Game Picker.
14. Click **TepuQ Tubuh** → a big mascot fills the screen and the voice says "Mana hidung?" → lift a finger on the nose: it honks, "Hidung! Hebat!", and the next question comes → lift a finger on another part: it reacts and is named ("Telinga."), then the question repeats → touch empty space and slide onto the asked part: it counts when the finger lifts → with a finger already resting on the screen, a second finger lifting on the asked part counts nothing → after two lifts on other parts (or 8 seconds) the asked part pulses → after five found parts the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → after six found parts the feet, the hair and the belly are asked for too → **‹ Menu** returns to the Game Picker.
15. Click **TepuQ Suara** → the voice says "Dengar!", a sound plays (a meow, a bark, a horn…) and three photos pop in → lift a finger on the photo of whatever makes the sound: it answers, confetti, "Kucing! Hebat!", then a quiet beat for the child to copy it, and the next sound → lift a finger on another photo: it plays its own sound and is named ("Anjing."), then the asked sound plays again → touch empty space and slide onto the right photo: it counts when the finger lifts → with a finger already resting on the screen, a second finger lifting on the right photo counts nothing → after two lifts on other photos (or 8 seconds) the asked photo pulses and its sound plays again → the first six rounds mix animals and vehicles, later rounds show three of one kind → after five found sounds the photo stays in view, then the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → in the admin "Pengaturan TepuQ Suara" tab "Rayakan Setiap" offers 2-10 → **‹ Menu** returns to the Game Picker.
16. Click **TariQ Garis** → a wide road runs from a car to a house and a ghost car drives the first road once → slide a finger along the road from the car: the car follows the road and paints a rainbow trail → at the house the windows light up, the horn sounds and the voice says "Sampai! Hebat!", then the next road → lift the finger half-way: the car stops and stays → touch the road far ahead of the car: it does not move; slide off the road: the car stops; come back: it goes on → with the first finger on the road, a second finger changes nothing; with a palm resting beside the road, the finger on the road still drives → after 8 seconds without progress the car pulses and the ghost car shows the way → the roads go turun, ke samping, zigzag, gelombang, lingkaran (twice each; the circle may be driven either way round), then longer ones → after three finished roads the lit house stays in view, then the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → 🖍️ swaps the road for a scribble pad: a finger paints a rainbow line, 🧽 wipes it, 🚗 brings the road back → in the admin "Pengaturan TariQ Garis" tab "Lebar Jalan" offers lebar or sedang and "Rayakan Setiap" 2-10 → **‹ Menu** returns to the Game Picker.
17. Click **TepuQ Tembak** → the marble shooter loads at `/tembak/` with a simple start overlay (islands, difficulty, **▶ START**, **📖 How to play**) → **📖 How to play** opens `/tembak/how-to-play.html` and its **‹ Back to Menu** returns → **‹ Menu** returns to the Game Picker.
18. Open `http://localhost:5173?mode=admin` → see the object list (shared library) with the Objek/Sinkron tabs and the Editor Objek / Pengaturan Game / Pengaturan Kata / Pengaturan TepuQ Cari / Pengaturan TariQ Pasang / Pengaturan TepuQ Balon / Pengaturan TepuQ Hitung / Pengaturan TepuQ Musik / Pengaturan TariQ Taruh / Pengaturan TepuQ Tubuh / Pengaturan TepuQ Suara / Pengaturan TariQ Garis editor tabs.
19. Add a new object, save it, and see it in the list; with a single-word name it is also a Kata word (🔤 badge); multi-word names are Kata-excluded automatically.
20. Export ZIP and confirm `config.json` only contains custom objects/recordings and carries the `kataEnabled` toggle per object. Import merges with defaults.
21. Open `/keluarga?mode=admin`, log in on the Sinkron tab with the shared family credentials, push, then pull; custom objects, settings, and the kataEnabled toggles round-trip across Devices.
22. Build passes: `bun run build` (it also prints the service worker's file count and cache version).
23. Unit tests pass: `bun run test:unit`.
24. PWA: `bun run build && bun run preview` → open the preview → DevTools → Application → Service Workers shows `sw.js` active and a `tepuq-…` cache → Network → Offline (or airplane mode) → reload: the Game Picker and a game URL (e.g. `/tepuq/cari`) still load → install with "Add to Home Screen" on a phone and launch it without a connection. The worker is never registered under `bun run dev`.
25. Family URL: in a fresh browser `/` shows no login box and the admin has no Sinkron tab → open `/keluarga`: the ☁️ login box appears and the URL stays `/keluarga` → open the admin page from that browser: the Sinkron tab is there → open `/` again: it returns to `/keluarga`. The family URL is absent from the picker, `/orangtua/`, `/privasi/`, `robots.txt` and `sitemap.xml`.
26. Parent pages and sharing: the admin header links open `/orangtua/` and `/privasi/`; the guide has Android and iPhone install steps and a working Bagikan/WhatsApp/copy-link row; `/privasi/` names Cloudflare Web Analytics; the shell has description/canonical/og:image metadata and `/og-image.png` is 1200×630.

---

## What Must Not Break

- Default settings in `src/config.js` (Gambar + Cari + Pasang + Kata + Balon + Hitung + Musik + Taruh + Tubuh + Suara + Garis).
- Starter objects list and seeding in `src/db.js`; each starter object's `kataEnabled` toggle.
- Game Picker: all fourteen entries (TepuQ Bebas, TepuQ Balon, TepuQ Target, TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ Hitung, TepuQ Musik, TariQ Garis, TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Tembak) must launch from the main page, with no second menu. The buttons are ordered from easy to difficult: games where every touch succeeds first (Bebas, Balon), then one targeted tap (Target) and the listen-and-find games (Tubuh, Cari, Suara, Hitung), then echoing a tune (Musik), sliding along a road (Garis) and the listen-and-drag games (Taruh, Pasang), then letters (Kata) and the real-time action games (Lari, Tembak) — anchored on `docs/research/toddler-learning-games.md` (body parts at 24 months, place words later, drag harder than tap, letters last). Keep new games in that order (the comment on `.mode-buttons` in `index.html`). The buttons are sized to the screen (`src/game-picker-layout.js`): every button must be square, at least 60 px (`PICKER_MIN_BUTTON`) and cover nothing else, from a 320x480 phone to a desktop window; only when they cannot all fit at that size (a 320x360 screen) does the grid scroll. Fourteen buttons need a tighter column gap to stay four per row on a screen up to 340 px wide (`@media (max-width: 340px)` in `kata.css`); a fifteenth button would scroll on a 320x480 phone, which needs its own decision.
- TepuQ Gambar: Bebas and Target must both work, each from its own button on the Game Picker; a mode the parent switched off has no button; Escape and the long-press corner return to the Game Picker.
- TariQ Kata: drag a letter into the correct slot snaps it; a letter dropped anywhere else stays where it was released and an encouraging sound plays; touching empty space and sliding onto a letter picks it up; on phones the letters stay big enough for a small finger; completing the session shows the win screen; each word shows its shared library photo.
- TepuQ Cari: a name is spoken and tapping its photo starts the next round; a photo is chosen where the finger LIFTS (touching empty space and sliding onto the photo works) and only when it is the only finger touching the screen — with a second finger already down, nothing is selected; a wrong tap only dims that photo; every X-th correct tap (parent setting, default 5) shows the milestone celebration; with fewer than two active photos the empty state appears and the back button still works.
- TariQ Pasang: a piece snaps only into its own place; a wrong place bounces it back to the tray; touching empty space and sliding onto a piece picks it up; a finished picture shows the photo and starts the next one; every X-th finished picture (parent setting, default 3) shows the milestone celebration; with no usable photo the empty state appears and the back button still works.
- TepuQ Lari: the 3D runner starts from the Game Picker, MULAI begins a run, and "‹ Pilih Game" returns to the Game Picker. The Three.js bundle is lazy-loaded so the shell's first paint stays light. Everything Lari says and shows is in Indonesian (`src/lari-game/voice.js`).
- TepuQ Balon: a balloon pops the moment a finger reaches it — on touch-down, when a finger slides onto it, or when it rises under a resting finger (there is no wrong answer, and a pop never pauses the game, so one drag pops several); the photo's name is spoken and a replacement balloon rises; a balloon that drifts past the top edge is quietly replaced and costs nothing; every X-th pop (parent setting, default 25) shows the milestone celebration; with no usable photo the empty state appears and the long-press corner still works.
- TepuQ Hitung: a copy is counted the moment a finger reaches it — on touch-down or when a pressed finger slides onto it (one swipe counts several; a copy counts once, so second fingers and resting palms never double-count or block); rounds count 1, then one more, up to the parent's limit (1-10, default 3), and the voice says one number word per copy and then the total; every X-th round (parent setting, default 5) shows the milestone celebration; with no usable photo the empty state appears and the back button still works.
- TepuQ Musik: a bar sounds on touch-down; the child echoes the tune; a wrong bar only replays the tune with the next bar glowing (never a punishment); tunes start at two notes and grow up to the parent's limit; every X-th tune (parent setting, default 3) shows the milestone celebration; it needs no photo.
- TariQ Taruh: the command ("Taruh bola di atas meja.") is spoken every time a photo comes; a photo lands only on the place that was asked for (di atas meja, di dalam kotak, di bawah kursi); released anywhere else it glides back to the shelf silently and the command is said again (there is never a "wrong" sound); touching empty space and sliding onto the photo picks it up; every place is asked for twice per room and a tidy room starts the next one; the first four rooms use only the table and the box, the chair joins from the fifth room when the parent allows three places; every X-th tidy room (parent setting, default 3) shows the milestone celebration; with no usable photo the empty state appears and the back button still works.
- TepuQ Tubuh: the question ("Mana hidung?") is spoken every time a part is asked for; a part is found where the finger LIFTS and only as the only finger down (touching empty space and sliding onto the part works); a lift on any other part only makes it react and names it (never a punishment), and after two such lifts or 8 seconds the asked part pulses; the questions start with five parts and grow to ten by themselves, up to the parent's "jumlah bagian" (default 10); every X-th found part (parent setting, default 5) shows the milestone celebration; it needs no photo.
- TepuQ Suara: "Dengar!" and the asked sound play every round; the photo is chosen where the finger LIFTS and only as the only finger down (touching empty space and sliding onto the photo works); a lift on another photo only makes it sound and names it, then the asked sound replays (never a punishment), and after two such lifts or 8 seconds the asked photo pulses and its sound plays again; the sound rotates through the whole nine-sound pack and is never the same twice in a row, the first six rounds mix animals and vehicles and later rounds show three of one kind; audio never blocks the game (the loop keeps time from each clip's length in `SOUND_PACK`); every X-th found sound (parent setting, default 5) shows the milestone celebration; its nine CC0 photos and clips live in `public/assets/suara/` (logged in `docs/assets-sources.md`, each clip under 50 KB, cache-busted by `DB_VERSION`).
- TariQ Garis: the car follows the road, never the finger — it moves on only while the finger is over the road and within one road's width of it, it never goes back, and lifting the finger or drifting off the road only stops it; only the finger that is on the road drives (a second finger changes nothing, and a finger off the road gives way to the next touch, so a resting palm never blocks the sliding finger); the ghost car shows the first road and comes back after 8 seconds without progress; the first ten roads are turun, ke samping, zigzag, gelombang and lingkaran twice each, the circle may be driven either way round, and from the eleventh road on (the shuffled rotation) no two roads in a row are the same; the lit house stays in view at arrival until the celebration starts; every X-th finished road (parent setting, default 3) shows the milestone celebration; the crayon swaps the road for the scribble pad and the sponge wipes it; it needs no photo.
- Play-kit milestone timing: `src/styles/play-kit.css` hides the play area while the stage's `data-phase` is `milestone`. A game that waits between the child's success and the big celebration (TepuQ Suara, TariQ Garis) must set that phase only when the celebration starts — set at the moment of success, the screen goes blank until the celebration (it is `celebrating` / `arrived` until then).
- Kiosk mode (`src/kiosk-mode.js`): TepuQ Bebas, TepuQ Target and TepuQ Balon must behave the same — no menu button; the 1.5 s long-press corner and Escape are the only ways out; Tab, the F keys and Ctrl/Alt/Meta combinations are blocked with the toast; closing or refreshing asks first; and the corner is inert on the Game Picker. A game joins it through that one module, never through a copy of it (ADR 0018).
- TepuQ Tembak: `/tembak/` loads the marble shooter start overlay; **‹ Menu** returns to the Game Picker.
- Admin mode: add/edit/delete object, settings, export/import ZIP. The object editor is the single shared library editor — the "Aktif di TariQ Kata" toggle decides which objects are Kata words.
- Import/export of images and recorded audio (shared objects).
- Key bindings (case-insensitive, Gambar).
- No-border rule when an image is set (Gambar).
- Optional cloud sync (family URL only): login, push, pull, and logout from the Sinkron tab. Push/pull carries custom objects + settings; `kataEnabled` rides on each object. The public app must not expose it.
- Celebrations in every game: TepuQ Target (every 5th tap), TariQ Kata (end of session), TepuQ Cari (every X correct taps), TariQ Pasang (every X finished pictures), TepuQ Balon (every X pops), TepuQ Hitung (every X rounds), TepuQ Musik (every X tunes), TariQ Taruh (every X tidy rooms), TepuQ Tubuh (every X found parts), TepuQ Suara (every X found sounds), TariQ Garis (every X finished roads). Each must keep firing and keep naming the logged-in child.
- Game URL routes (`src/router.js`, ADR 0013): each game's `/tepuq/<game>` URL starts that game (a deep link to a Gambar mode the parent switched off lands on the picker), a refresh keeps it, in-game backs return to `/` (in a kiosk-mode game the long-press corner and Escape are that back), browser Back/Forward sync, and unknown paths fold back to the picker. Starter photos and SFX stay root-absolute (`/assets/...`) so they load from every game URL.
- PWA / offline (`scripts/build-sw.js`, `scripts/service-worker.template.js`, `src/pwa.js`): `bun run build` generates `dist/sw.js`, which precaches the whole built app (shell, hashed bundles, every game's media, Tembak, parent pages) under a content-hash cache name and deletes older `tepuq-*` caches on activate. Navigations are network-first with a cached fallback: `/tepuq/*`, `?mode=admin`, `/`, `/keluarga` and unknown paths get `/index.html`; `/tembak/`, `/tembak/how-to-play.html`, `/orangtua/` and `/privasi/` get their own cached files; `/tepuq/tembak` maps to `/tembak/` even offline. Same-origin assets are cache-first with `ignoreSearch` so the `?v=<DB_VERSION>` starter and Suara URLs hit the precache. The worker must never intercept or cache `/api/*` (sync needs the network and must fail honestly offline), and `skipWaiting()` must stay out so a new build cannot swap lazy chunks in the middle of a game — it activates when the app is fully closed and reopened. `bun run dev` registers no worker.
- Public vs family (`src/family-mode.js`): `/` is the public app — no cloud login box, no Sinkron tab, and no `/api/*` call from the shell, admin, or celebrations. Cloud sync becomes visible only after opening the unlisted `/keluarga` URL once; the flag persists so an installed PWA (start_url `/`) stays in family mode, the picker URL is `/keluarga` on that device, and `/keluarga` must never be linked from the picker or parent pages, listed in `sitemap.xml`, or dropped from the `robots.txt` disallow. The public parent pages are `/orangtua/` and `/privasi/`, linked only from the admin; keep their install/privacy copy and the shell's description/canonical/OG metadata accurate.

---

## Rules for Agents

0. **Always end chat with sentence "Roger Sir TepuQ, this is the end."**

1. **Make minimal changes.** Do not refactor unrelated code.
2. **Run tests before finishing, proportional to the change.** Documentation-only changes need no test run. For code changes, run `bun run test:unit` and `bun run build`, and run E2E **last**, after the bulk of the implementation. Run only the E2E specs affected by the change (for example, `bunx playwright test tests/e2e/bebas.spec.js` for a TepuQ Bebas change, after building `dist/`). Run the full `bun run test:e2e` only when the change is core, shared/generic, or its blast radius is unclear. Do not run E2E for documentation-only changes.
3. **Update this file (AGENTS.md)** if you change project structure, scripts, or deployment.
4. **Do not commit, push, or create pull requests** unless explicitly asked.
5. **Keep it fun and simple.** If a feature adds complexity, propose a simpler alternative.
6. **Use `bun` and `bunx`.** This is a Bun project. Use `bun install`, `bun run ...`, and `bunx playwright ...`. Do not use `npm`, `npx`, or `yarn` unless specifically instructed.
7. **Write tests in BDD style.** E2E tests should read as `Given / When / Then` steps using Playwright `test.step`. Unit tests should describe behavior, not implementation.
8. **Avoid `page.waitForTimeout` in E2E tests.** Prefer explicit Playwright waits (e.g., `await expect(locator).toBeVisible()`, `await expect(locator).toHaveClass(...)`). If a timeout is unavoidable because the app has an async, UI-undetectable side effect (e.g., image resize before save), keep it small, comment why, and pair it with an explicit DOM assertion. Give a wait that follows one of the games' fixed pauses a budget well above it (after a 10 s milestone pause wait with `{ timeout: 18000 }`; TepuQ Lari's `#start-overlay` needs `{ timeout: 20000 }` because a lazy Three.js chunk renders it). The 5 s default is only for what should already be there: a thin budget turns a slow machine into a flaky suite.

## Pull Requests

### PR Checklist
Before creating a PR, the agent must:
1. Check if a PR already exists for the same fix. If yes, update that branch instead of creating a new PR.
2. Ensure the branch is based on the latest `origin/main` (`git fetch origin main && git rebase origin/main`).
3. Verify the PR is mergeable via `gh pr view` before declaring it ready.
4. If a replacement branch is created, close the old PR immediately and explain why.
5. Never create a second PR for the same fix unless the first one was already closed or merged.
6. **Write the PR title and description in English.** The project uses English for commit messages and PR descriptions so they are readable for all contributors. Indonesian is fine for user-facing copy inside the app.

### Updating PR title and description
- **Use `gh api --input` to update PR title/description.** Avoid `gh pr edit`; it can fail silently due to GraphQL issues. Also avoid `--field title=... --field body=...` when the body contains newlines or quotes, because the shell will send a JSON-escaped literal to GitHub and the PR description will render as broken escaped text.

   Create a JSON payload file and send it with `--input`:
   ```bash
   cat >/tmp/pr-payload.json <<'JSON'
   {
     "title": "feat: ...",
     "body": "### What changed\n- ...\n\n### Tests\n- [x] bun run test:unit"
   }
   JSON
   gh api repos/<owner>/<repo>/pulls/<number> \
     --method PATCH \
     --input /tmp/pr-payload.json
   ```
- Always verify with `gh pr view <number> --json title,body`.

### Push / PR description rule
Every time a branch is pushed after additional commits or fixes, the agent must re-read the PR description and update it so it accurately reflects the final state of the branch. Do not leave the PR description stale or referencing outdated commits/files.

---

## Development Rule: Tap / Click Must Work on Mobile

During development, whenever adding or changing interactive elements (links, buttons, forms, inputs) on the main page, ensure taps still work on mobile. The game's input handlers can silently break mobile taps:

**The trap:** `src/gambar-game/input.js`'s `onTouchStart` calls `e.preventDefault()`. On mobile, `preventDefault()` on `touchstart` cancels the browser's synthetic `click` and blocks input focus — any element that relies on native clicks (links, forms, buttons) stops working while those handlers run. TepuQ Gambar's handlers are only bound while TepuQ Bebas or TepuQ Target is running, so the Game Picker is safe; the one native control inside the game is the Admin link of the empty state ("Belum ada objek").

**Development rules (follow when touching `input.js` or adding interactive UI):**
1. Do **not** call `e.preventDefault()` while `#emptyState` is visible, so its Admin link keeps its native tap. Let normal UI interactions (links, form inputs, submit buttons) work natively. The Escape and context-menu handlers are the exception — neither can activate the link, so they may `preventDefault()` regardless.
2. Skip `INPUT`, `TEXTAREA`, and `SELECT` targets entirely so typing/focus is never blocked.
3. Keep `e.preventDefault()` only for actual gameplay touches (a mode is running and the empty state is hidden).
4. Touch on the `#backTrigger` is handled separately with its own listeners — do not rely on the document-level handler for it. The corner sits above the Game Picker, so it has `pointer-events: none` and only takes touches while a game is in kiosk mode and `enterKioskMode()` (`src/kiosk-mode.js`) has given it the `armed` class; keep it that way or it swallows taps on picker buttons. A kiosk-mode game keeps its stage below the corner's z-index (25) — TepuQ Balon's sits at 24.
5. Every game input handler must early-return when `document.body.classList.contains('admin')` — check `onTouchStart`/`onPointerDown`/`onKeyDown` guards.
6. Before finishing, verify at least the Admin link (`⚙️ Admin`), the username/password inputs and a picker button are tappable on a phone-sized viewport, and the Admin link of the empty state too (`tests/e2e/game-picker.spec.js` does all of these with real taps).

Current correct behavior lives in `onTouchStart` in `src/gambar-game/input.js`. If you restructure the input handlers, keep these rules.

---

## Cloudflare Deployment Notes

The GitHub Action in `.github/workflows/deploy.yml` deploys the `dist/` folder to Cloudflare Pages. It will create the Pages project automatically if it does not already exist. After a successful deploy, `.github/workflows/deploy-smoke.yml` runs Playwright smoke tests (Gambar + Cari + Pasang + Kata + Lari + Balon + Hitung + Musik + Taruh + Tubuh + Suara + Garis) against the live **`https://tepuq.ahaqqu.com`** site and opens a GitHub issue on failure. TepuQ Tembak has no automated E2E (the vendored Three.js page kept timing out locally — verify it by hand, smoke checklist step 17). Required repository secrets:

- `CLOUDFLARE_API_TOKEN` — with `Cloudflare Pages:Edit` permission.
- `CLOUDFLARE_ACCOUNT_ID` — from Cloudflare dashboard.
- `CLOUDFLARE_PROJECT_NAME` — optional, defaults to `tepuq`.

For cloud sync, also set these repository secrets:

- `TEPUQ_USER` — shared family sync username.
- `TEPUQ_PASS` — shared family sync password.
- `TEPUQ_JWT_SECRET` — JWT signing secret (long random string).

The GitHub Action creates the `TEPUQ_SYNC` KV namespace automatically if it is missing and writes its ID into `wrangler.jsonc` before deploying. The deploy step strips JSONC comments before parsing `wrangler.jsonc` so inline comments do not break the workflow. No manual Wrangler setup is required.

Wrangler is a pinned dev dependency (`wrangler` in `package.json`). Local data stays in the browser; the cloud deployment serves static files plus the optional sync API.

### Web Analytics

Cloudflare Web Analytics is a dashboard switch, not code: Workers & Pages → `tepuq` → **Metrics** → **Enable** under Web Analytics. Cloudflare injects the cookieless beacon on the next deployment; no token, no consent banner, and the privacy page already discloses it. Verify once with view-source on `https://tepuq.ahaqqu.com/` that `static.cloudflareinsights.com/beacon.min.js` is present. Installed PWAs pick the beacon up on their next service-worker update (the new build changes the precache).

### Custom domain

The project URL is **`https://tepuq.ahaqqu.com`** (the family-facing custom domain on the `tepuq` Pages project). `https://tepuq.pages.dev` remains the underlying Pages origin; post-deploy smoke tests target **`https://tepuq.ahaqqu.com`**.

`ahaqqu.com` is **not** a Cloudflare zone (DNS lives at Digital Registra), so the custom domain is a one-time manual setup that no workflow performs:

1. Add the domain in the Cloudflare dashboard: Workers & Pages → `tepuq` → **Custom domains** → **Set up a domain** → `tepuq.ahaqqu.com`.
2. Add a `CNAME` record at the DNS provider: name `tepuq`, target `tepuq.pages.dev`. Do the dashboard step **first** — a CNAME pointing at Pages before the domain association exists returns `522`.

The app is hostname-agnostic (relative asset paths, same-origin `/api/*` calls), so a root-level custom domain needs no `base` path, manifest, or API changes.

## Starter Assets

Default images and audio are bundled in `public/assets/` and seeded into IndexedDB on first run.

- **Images:** bright real photographs from Unsplash and CC0 sources.
- **Audio:** default uses browser Text-to-Speech; parents can record their own voice per object in admin mode.
- **SFX:** all game/menu sound effects (found on **Pixabay** or **Mixkit**) live in `public/assets/sfx/` and must stay tiny. **Every new SFX must be re-encoded to mono MP3 with silence trimmed, under 50 KB per file** (the whole SFX bundle is currently ~100 KB). Record the original asset source + license in `docs/assets-sources.md`; re-encoding/modifying is permitted by the Mixkit and Pixabay free licenses.
- **TepuQ Suara pack:** nine CC0 photos and nine CC0 sound clips (real animal and vehicle sounds) live in `public/assets/suara/`, 322 KB in total. They are not seeded into IndexedDB: the game builds their versioned URLs itself (`src/suara-game/audio.js`). The same limits apply — every clip a mono MP3 with silence trimmed, under 50 KB, its source, creator and license logged in `docs/assets-sources.md`.
- Parents can replace any starter object’s photo or recording in admin mode.

### Cache-busting rule

Starter images are served as plain HTTP URLs and cached by the browser; IndexedDB only stores the URL string. **Whenever a bundled starter image (or any `public/assets/starter/` file) changes, bump `DB_VERSION` in `src/config.js` in the same commit.** The version is baked into the stored starter URLs (`?v=<DB_VERSION>`), and `src/db.js` normalizes the URLs on every load — so the moment the new build runs, browsers request the new URL and fetch the updated file instead of serving a stale cached image. Changing an asset without bumping the version leaves browsers serving the old cached image. The same rule covers TepuQ Suara's built-in pack (`public/assets/suara/`, also served as `?v=<DB_VERSION>` URLs); when a clip is replaced, also update its length in `SOUND_PACK` (`src/suara-game/game-state.js`), which the game keeps time by.

See `docs/assets-sources.md` for the full list of files, URLs, and licenses.

---

## CSS Structure

Styles live in `src/styles/` and are imported through `src/styles/main.css`:

- `base.css` — reset, loader, shared utilities, toast message.
- `gameplay.css` — structural game CSS: layout, sizing, touch/keyboard behavior, hit areas, functional animations, card/particle shells, hints.
- `theme.css` — visual styling: colors, gradients, decorative background effects, Game Picker button look, hover/focus states. Safe to override or swap without breaking gameplay.
- `admin.css` — admin UI layout and components (shared admin + per-game tabs).
- `kata.css` — TariQ Kata gameplay styling (stage, slots, tiles, photo, win screen), and the Game Picker's spacing and button size (`--pick`).
- `cari.css` — TepuQ Cari gameplay styling (speaker button, photo board, celebration overlay, empty state).
- `pasang.css` — TariQ Pasang gameplay styling (guide picture, pieces, tray, celebration overlay, empty state).
- `balon.css` — TepuQ Balon gameplay styling (sky, balloons, rise/sway/pop animations, celebration overlay, empty state; no menu button, the game plays in kiosk mode).
- `play-kit.css` — shared stage furniture for the play-kit games (TepuQ Hitung, TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis): stage, back and replay buttons, play area, milestone celebration, empty state.
- `hitung.css` — TepuQ Hitung gameplay styling (counting row, photo copies), scoped under `#hitungStage`.
- `musik.css` — TepuQ Musik gameplay styling (rainbow bars, the note, the glow), scoped under `#musikStage`.
- `taruh.css` — TariQ Taruh gameplay styling (room, furniture, shelf, photo), scoped under `#taruhStage`.
- `tubuh.css` — TepuQ Tubuh gameplay styling (mascot, part reactions, hint), scoped under `#tubuhStage`.
- `suara.css` — TepuQ Suara gameplay styling (photo board, card reactions, hint), scoped under `#suaraStage`.
- `garis.css` — TariQ Garis gameplay styling (the SVG scene: road, rainbow trail, car, house; the tools; the scribble pad), scoped under `#garisStage`.
- `src/lari-game/styles.css` — TepuQ Lari gameplay styling, scoped under `#lariStage` so it cannot leak into the shared shell. Imported by `src/lari-game/index.js`.

When changing styling, prefer editing `theme.css`. When changing game behavior that relies on layout or animations, edit `gameplay.css`.

---

## Useful References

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
- Play kit, shared by TepuQ Hitung + TepuQ Musik + TariQ Taruh + TepuQ Tubuh + TepuQ Suara + TariQ Garis: `src/play-kit/`
- TepuQ Hitung game loop: `src/hitung-game/index.js`; rounds, counts and milestone (pure logic): `src/hitung-game/game-state.js`; board rendering: `src/hitung-game/renderer.js`; settings tab: `src/hitung-admin/settings-form.js`
- TepuQ Musik game loop: `src/musik-game/index.js`; bars, tunes, answers and milestone (pure logic): `src/musik-game/game-state.js`; board rendering: `src/musik-game/renderer.js`; settings tab: `src/musik-admin/settings-form.js`
- TariQ Taruh game loop: `src/taruh-game/index.js`; rooms, tasks, drops and milestone (pure logic): `src/taruh-game/game-state.js`; room and photo rendering: `src/taruh-game/renderer.js`; settings tab: `src/taruh-admin/settings-form.js`
- TepuQ Tubuh game loop: `src/tubuh-game/index.js`; parts, questions, finds and milestone (pure logic): `src/tubuh-game/game-state.js`; mascot and part rendering: `src/tubuh-game/renderer.js`; settings tab: `src/tubuh-admin/settings-form.js`
- TepuQ Suara game loop: `src/suara-game/index.js`; sound pack, rotation, boards, taps and milestone (pure logic): `src/suara-game/game-state.js`; the CC0 clips: `src/suara-game/audio.js`; board rendering: `src/suara-game/renderer.js`; settings tab: `src/suara-admin/settings-form.js`
- TariQ Garis game loop: `src/garis-game/index.js`; road shapes and point-on-road maths (pure logic): `src/garis-game/path.js`; which road, how the car follows it, hint and milestone (pure logic): `src/garis-game/game-state.js`; the scribble pad: `src/garis-game/scribble.js`; scene rendering: `src/garis-game/renderer.js`; settings tab: `src/garis-admin/settings-form.js`
- Research behind the toddler games (2–3-year-olds): `docs/research/toddler-learning-games.md`
- Objects → Kata words adapter: `loadKataWordsFromObjects()` in `src/db.js`
- TepuQ Lari entry (init/destroy): `src/lari-game/index.js`
- TepuQ Lari Three.js runner: `src/lari-game/game.js`
- TepuQ Lari Indonesian lines + voice choice (pure): `src/lari-game/voice.js`
- Import/export ZIP: `src/admin/import-export.js`
- Import/sync merge strategy: `src/admin/merge-objects.js`
- Cloud sync: `src/sync-client.js`, `src/admin/sync.js`, `functions/api/login.js`, `functions/api/me.js`, `functions/api/sync.js`, `functions/api/logout.js`
- Sync payload serializer: `src/admin/sync-serializer.js`
- Architecture docs: `docs/architecture.md` (diagram, tech stack, structure, sync mechanism), `docs/adr/`, `CONTEXT.md` (domain glossary)
