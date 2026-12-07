# TepuQ & TariQ — Agent Instructions

## Project Purpose

TepuQ & TariQ is a fun and simple browser game for toddlers (15+ months) and their parents. "TepuQ" means *tap*, "Cari" means *find*, "Pasang" means *fit/assemble*, and "TariQ" means *drag*. It is a multi-game shell: **TepuQ Gambar** (the original photo-card game; its two play modes, TepuQ Bebas and TepuQ Target, are buttons on the Game Picker), **TepuQ Cari** (a listen-and-find game for 2-year-olds), **TariQ Pasang** (a drag-and-assemble photo puzzle), **TariQ Kata** (a drag-and-drop spelling game), **TepuQ Lari** (a 3D endless runner), **TepuQ Balon** (a balloon-pop game with no fail state for 2-year-olds), and **TepuQ Tembak** (a toy-diorama marble shooter). The main page shows a Game Picker with eight buttons and no second menu; picking one routes into it. Every game also has its own URL (`/tepuq/<game>`, e.g. `/tepuq/cari`; Tembak at `/tembak/`), so a link, bookmark, or refresh keeps the current game (ADR 0013). Parents configure everything through a shared admin mode with per-game tabs. An optional cloud-sync feature lets a family share custom objects, settings, and Kata words across devices.

**Core principles (do not break):**
- **Fun and simple** — keep the experience joyful and easy.
- **Default settings must work** — the game should run immediately without configuration.
- **Celebrate the child** — every game must celebrate the child's successes to encourage and appreciate them for playing. Milestone celebrations must personally mention the child by name, e.g. "Kamu hebat, Qila" (the logged-in sync username; "Kamu hebat!" when nobody is logged in).
- **Toddler fingers come in multiples** — toddlers rest a palm or a second finger on the screen while poking with another finger, and their fingers slide. Every lift-based selection or drag action must be designed for this: act when the finger is LIFTED (not on touch-down or click), act where the finger lifted (so touching empty space and sliding onto the target works), and never act while another finger is already touching the screen. This binds TepuQ Cari (selection) and TariQ Kata/Pasang (drag). TepuQ Gambar and TepuQ Balon deliberately act on touch-down instead — every touch advances those games, so instant feedback matters more than lift accuracy. Reference: `src/cari-game/selection.js` (selection) and `src/kata-game/drag-engine.js` (drag, ADR 0003).
- **Browser-first** — all data lives in the browser (IndexedDB). Cloud sync is optional and uses a minimal backend.
- **Minimal changes** — only touch what is needed.
- **Test after changing** — run unit and E2E tests before finishing.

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
├── index.html              # Vite shell (Game Picker + Gambar + Cari + Pasang + Kata + Lari + Balon + Admin)
├── functions/              # Cloudflare Pages Functions
│   └── api/                # /api/login, /api/logout, /api/me, /api/sync
├── scripts/                # helper scripts (e.g. dynamic E2E port runner run-e2e.js)
├── src/
│   ├── main.js             # bootstrap (admin vs game; game -> Game Picker)
│   ├── game-picker.js      # top-level Game Picker (Bebas / Target / Cari / Pasang / Kata / Lari / Balon / Tembak)
│   ├── game-picker-layout.js # largest picker button that fits the free room (pure)
│   ├── router.js           # game URL routes (/tepuq/<game>): deep links, refresh, back/forward (ADR 0013)
│   ├── config.js           # defaults + constants (Gambar + Cari + Pasang + Kata + Balon)
│   ├── db.js               # IndexedDB (objects + settings + meta + kata_* / cari_settings / pasang_settings / balon_settings)
│   ├── utils.js            # helpers
│   ├── speech.js           # TTS + recorded audio (shared by all games)
│   ├── gambar-game/        # TepuQ Gambar game logic modules (Gambar-only)
│   │   ├── game-state.js   # round state (mode, timers, streak, pool)
│   │   ├── mode-manager.js # TepuQ Gambar modes: initGame(state, mode), startMode, backToGamePicker
│   │   ├── input.js        # keyboard/touch/pointer input handlers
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
│   │   └── renderer.js     # DOM: sky, balloons, overlay, empty state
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
│   └── styles/             # CSS: base, gameplay, theme, admin, kata, cari, pasang, balon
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
│   └── manifest.json       # web app manifest
│   └── _redirects          # Cloudflare Pages redirect (/tepuq/tembak → /tembak/)
├── tests/
│   ├── unit/               # Vitest tests
│   └── e2e/                # Playwright tests
├── docs/
│   ├── architecture.md     # architecture, tech stack, structure, sync mechanism
│   ├── adr/                # Architecture Decision Records (0001-0013)
│   └── assets-sources.md   # starter media provenance + licenses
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
bun run build      # build static site to dist/
bun run preview    # preview the build on port 4173
bun run test:unit  # run Vitest unit tests
bun run test:e2e   # run Playwright E2E tests against the current dist/
                   # scripts/run-e2e.js finds a free port automatically, so
                   # multiple agents can run E2E concurrently and won't clash
                   # with a separate `bun run preview` on port 4173

# Override the E2E preview port manually if needed:
TEPUQ_E2E_PORT=4180 bun run test:e2e

# For cloud sync local dev (serves Pages Functions + KV from wrangler.jsonc):
bunx wrangler pages dev dist
```

---

## Manual Smoke Test Checklist

After any change, verify at least these default-setting flows:

1. `bun run dev`
2. Open `http://localhost:5173`
3. See the **Game Picker** with eight buttons — TepuQ Bebas, TepuQ Target, TepuQ Cari, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Balon, and TepuQ Tembak — and no second menu. On a phone-sized viewport every button is on screen and none covers the Admin link or the login box. Clicking a game puts its URL in the address bar (e.g. `/tepuq/cari`); a game's back button returns to `/`; browser Back/Forward move between the picker and the game; opening a game URL directly (or refreshing it) starts that game; an unknown path shows the picker at `/` (ADR 0013).
4. Click **TepuQ Bebas** → press any key → a card appears and audio speaks.
5. Long-press the top-left corner (or press Escape) → return straight to the Game Picker → click **TepuQ Target** → tap the card → the next card appears → press Escape → the Game Picker again. In the admin "Pengaturan Game" tab untick TepuQ Target and save → the Game Picker has no TepuQ Target button; tick it again to restore both.
6. Click **TariQ Kata** → a word appears with its shared photo, empty slots, and scattered letter tiles → drag a letter into its slot → it snaps and turns green → on a phone-sized viewport the letters are much bigger than the targets → touch empty space and slide onto a letter: it follows the finger and can be dropped into its slot.
7. Click **TepuQ Cari** → three photos pop in and a name is spoken → tap a wrong photo: it dims, a "boing" plays and the name is repeated → tap the right photo: confetti, the chime, and the next round → touch empty space and slide onto the right photo: it is selected when the finger lifts → with a finger already resting on the screen, a second finger lifting on a photo selects nothing → after five correct taps the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login).
8. Click **TariQ Pasang** → a faded guide picture appears with an empty outline for each piece and the shuffled pieces wait in a tray, and the name is spoken → drag a piece into its own place: it snaps in → drop a piece on a wrong place: it bounces back to the tray with a "boing" → finish the picture: the whole photo pops in with confetti and the chime → after three finished pictures the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → touch empty space and slide onto a piece: it follows the finger.
9. Click **TepuQ Lari** → the 3D runner start overlay appears → **MULAI!** starts a run with the HUD → **‹ Pilih Game** returns to the Game Picker.
10. Click **TepuQ Balon** → photo balloons drift up the sky → tap one: it pops with confetti, the chime, and the photo's name → a fresh balloon rises → after five pops the big celebration shows and says "Kamu hebat!" (with the child's name after a cloud login) → a balloon that drifts past the top edge is quietly replaced → **‹ Menu** returns to the Game Picker.
11. Click **TepuQ Tembak** → the marble shooter loads at `/tembak/` with a simple start overlay (islands, difficulty, **▶ START**, **📖 How to play**) → **📖 How to play** opens `/tembak/how-to-play.html` and its **‹ Back to Menu** returns → **‹ Menu** returns to the Game Picker.
12. Open `http://localhost:5173?mode=admin` → see the object list (shared library) with the Objek/Sinkron tabs and the Editor Objek / Pengaturan Game / Pengaturan Kata / Pengaturan TepuQ Cari / Pengaturan TariQ Pasang / Pengaturan TepuQ Balon editor tabs.
13. Add a new object, save it, and see it in the list; with a single-word name it is also a Kata word (🔤 badge); multi-word names are Kata-excluded automatically.
14. Export ZIP and confirm `config.json` only contains custom objects/recordings and carries the `kataEnabled` toggle per object. Import merges with defaults.
15. Open admin, log in with the shared family credentials, push, then pull; custom objects, settings, and the kataEnabled toggles round-trip across Devices.
16. Build passes: `bun run build`.
17. Unit tests pass: `bun run test:unit`.

---

## What Must Not Break

- Default settings in `src/config.js` (Gambar + Cari + Pasang + Kata + Balon).
- Starter objects list and seeding in `src/db.js`; each starter object's `kataEnabled` toggle.
- Game Picker: all eight entries (TepuQ Bebas, TepuQ Target, TepuQ Cari, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Balon, TepuQ Tembak) must launch from the main page, with no second menu. The buttons are sized to the screen (`src/game-picker-layout.js`): every button must stay on screen and cover nothing else, from a 320x480 phone to a desktop window.
- TepuQ Gambar: Bebas and Target must both work, each from its own button on the Game Picker; a mode the parent switched off has no button; Escape and the long-press corner return to the Game Picker.
- TariQ Kata: drag a letter into the correct slot snaps it; a letter dropped anywhere else stays where it was released and an encouraging sound plays; touching empty space and sliding onto a letter picks it up; on phones the letters stay big enough for a small finger; completing the session shows the win screen; each word shows its shared library photo.
- TepuQ Cari: a name is spoken and tapping its photo starts the next round; a photo is chosen where the finger LIFTS (touching empty space and sliding onto the photo works) and only when it is the only finger touching the screen — with a second finger already down, nothing is selected; a wrong tap only dims that photo; every X-th correct tap (parent setting, default 5) shows the milestone celebration; with fewer than two active photos the empty state appears and the back button still works.
- TariQ Pasang: a piece snaps only into its own place; a wrong place bounces it back to the tray; touching empty space and sliding onto a piece picks it up; a finished picture shows the photo and starts the next one; every X-th finished picture (parent setting, default 3) shows the milestone celebration; with no usable photo the empty state appears and the back button still works.
- TepuQ Lari: the 3D runner starts from the Game Picker, MULAI begins a run, and "‹ Pilih Game" returns to the Game Picker. The Three.js bundle is lazy-loaded so the shell's first paint stays light. Everything Lari says and shows is in Indonesian (`src/lari-game/voice.js`).
- TepuQ Balon: every tap on a balloon pops it (there is no wrong answer); the photo's name is spoken and a replacement balloon rises; a balloon that drifts past the top edge is quietly replaced and costs nothing; every X-th pop (parent setting, default 5) shows the milestone celebration; with no usable photo the empty state appears and the back button still works.
- TepuQ Tembak: `/tembak/` loads the marble shooter start overlay; **‹ Menu** returns to the Game Picker.
- Admin mode: add/edit/delete object, settings, export/import ZIP. The object editor is the single shared library editor — the "Aktif di TariQ Kata" toggle decides which objects are Kata words.
- Import/export of images and recorded audio (shared objects).
- Key bindings (case-insensitive, Gambar).
- No-border rule when an image is set (Gambar).
- Optional cloud sync: login, push, pull, and logout. Push/pull carries custom objects + settings; `kataEnabled` rides on each object.
- Celebrations in every game: TepuQ Target (every 5th tap), TariQ Kata (end of session), TepuQ Cari (every X correct taps), TariQ Pasang (every X finished pictures), TepuQ Balon (every X pops). Each must keep firing and keep naming the logged-in child.
- Game URL routes (`src/router.js`, ADR 0013): each game's `/tepuq/<game>` URL starts that game (a deep link to a Gambar mode the parent switched off lands on the picker), a refresh keeps it, in-game backs return to `/`, browser Back/Forward sync, and unknown paths fold back to the picker. Starter photos and SFX stay root-absolute (`/assets/...`) so they load from every game URL.

---

## Rules for Agents

0. **Always end chat with sentence "Roger Sir TepuQ, this is the end."**

1. **Make minimal changes.** Do not refactor unrelated code.
2. **Run tests before finishing.** At minimum `bun run test:unit`, `bun run test:e2e`, and `bun run build` must all pass.
3. **Update this file (AGENTS.md)** if you change project structure, scripts, or deployment.
4. **Do not commit, push, or create pull requests** unless explicitly asked.
5. **Keep it fun and simple.** If a feature adds complexity, propose a simpler alternative.
6. **Use `bun` and `bunx`.** This is a Bun project. Use `bun install`, `bun run ...`, and `bunx playwright ...`. Do not use `npm`, `npx`, or `yarn` unless specifically instructed.
7. **Write tests in BDD style.** E2E tests should read as `Given / When / Then` steps using Playwright `test.step`. Unit tests should describe behavior, not implementation.
8. **Avoid `page.waitForTimeout` in E2E tests.** Prefer explicit Playwright waits (e.g., `await expect(locator).toBeVisible()`, `await expect(locator).toHaveClass(...)`). If a timeout is unavoidable because the app has an async, UI-undetectable side effect (e.g., image resize before save), keep it small, comment why, and pair it with an explicit DOM assertion.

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
4. Touch on the `#backTrigger` is handled separately with its own listeners — do not rely on the document-level handler for it. The corner sits above the Game Picker, so it has `pointer-events: none` and only takes touches while `bindBackTrigger()` has given it the `armed` class; keep it that way or it swallows taps on picker buttons.
5. Every game input handler must early-return when `document.body.classList.contains('admin')` — check `onTouchStart`/`onPointerDown`/`onKeyDown` guards.
6. Before finishing, verify at least the Admin link (`⚙️ Admin`), the username/password inputs and a picker button are tappable on a phone-sized viewport, and the Admin link of the empty state too (`tests/e2e/game-picker.spec.js` does all of these with real taps).

Current correct behavior lives in `onTouchStart` in `src/gambar-game/input.js`. If you restructure the input handlers, keep these rules.

---

## Cloudflare Deployment Notes

The GitHub Action in `.github/workflows/deploy.yml` deploys the `dist/` folder to Cloudflare Pages. It will create the Pages project automatically if it does not already exist. After a successful deploy, `.github/workflows/deploy-smoke.yml` runs Playwright smoke tests (Gambar + Cari + Pasang + Kata + Lari + Balon) against the live **`https://tepuq.ahaqqu.com`** site and opens a GitHub issue on failure. TepuQ Tembak has no automated E2E (the vendored Three.js page kept timing out locally — verify it by hand, smoke checklist step 11). Required repository secrets:

- `CLOUDFLARE_API_TOKEN` — with `Cloudflare Pages:Edit` permission.
- `CLOUDFLARE_ACCOUNT_ID` — from Cloudflare dashboard.
- `CLOUDFLARE_PROJECT_NAME` — optional, defaults to `tepuq`.

For cloud sync, also set these repository secrets:

- `TEPUQ_USER` — shared family sync username.
- `TEPUQ_PASS` — shared family sync password.
- `TEPUQ_JWT_SECRET` — JWT signing secret (long random string).

The GitHub Action creates the `TEPUQ_SYNC` KV namespace automatically if it is missing and writes its ID into `wrangler.jsonc` before deploying. The deploy step strips JSONC comments before parsing `wrangler.jsonc` so inline comments do not break the workflow. No manual Wrangler setup is required.

Wrangler is a pinned dev dependency (`wrangler` in `package.json`). Local data stays in the browser; the cloud deployment serves static files plus the optional sync API.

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
- Parents can replace any starter object’s photo or recording in admin mode.

### Cache-busting rule

Starter images are served as plain HTTP URLs and cached by the browser; IndexedDB only stores the URL string. **Whenever a bundled starter image (or any `public/assets/starter/` file) changes, bump `DB_VERSION` in `src/config.js` in the same commit.** The version is baked into the stored starter URLs (`?v=<DB_VERSION>`), and `src/db.js` normalizes the URLs on every load — so the moment the new build runs, browsers request the new URL and fetch the updated file instead of serving a stale cached image. Changing an asset without bumping the version leaves browsers serving the old cached image.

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
- `balon.css` — TepuQ Balon gameplay styling (sky, balloons, rise/sway/pop animations, celebration overlay, empty state).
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
- Objects → Kata words adapter: `loadKataWordsFromObjects()` in `src/db.js`
- TepuQ Lari entry (init/destroy): `src/lari-game/index.js`
- TepuQ Lari Three.js runner: `src/lari-game/game.js`
- TepuQ Lari Indonesian lines + voice choice (pure): `src/lari-game/voice.js`
- Import/export ZIP: `src/admin/import-export.js`
- Import/sync merge strategy: `src/admin/merge-objects.js`
- Cloud sync: `src/sync-client.js`, `src/admin/sync.js`, `functions/api/login.js`, `functions/api/me.js`, `functions/api/sync.js`, `functions/api/logout.js`
- Sync payload serializer: `src/admin/sync-serializer.js`
- Architecture docs: `docs/architecture.md` (diagram, tech stack, structure, sync mechanism), `docs/adr/`, `CONTEXT.md` (domain glossary)
