# Game and app contracts

Read the shared invariants and the affected game's section before editing. These
are behavioural contracts, not suggestions. Input details are in
[`touch-and-ui.md`](touch-and-ui.md); always-on rules in
[`AGENTS.md`](../../AGENTS.md).

## Shared invariants

- **Defaults and content:** keep defaults in `src/config.js` and starter-object
  seeding plus each `kataEnabled` value in `src/db.js`.
- **Picker:** all fifteen entries must launch, have no second menu, and keep
  this easy-to-difficult order: Bebas, Balon, Target, Tubuh, Cari, Suara, Hitung,
  Musik, Garis, Bentuk, Taruh, Pasang, Kata, Lari, Tembak. See
  `docs/research/toddler-learning-games.md` and the `.mode-buttons` comment.
  Buttons stay square and at least 60 px (`PICKER_MIN_BUTTON`) without covering
  other controls, from 320×480 to desktop; scroll only when they cannot fit
  (320×360). The `≤340px` gap rule keeps four per row. Fifteen buttons fit
  without scrolling everywhere but 320×360-height (measured, ADR 0023).
- **Routes:** `/tepuq/<game>` deep-links and survives refresh; a disabled Gambar
  mode falls back to the picker. In-game back returns to `/`; browser
  Back/Forward and unknown-path fallback work. Kiosk games use the corner/Escape
  as their back. Assets stay root-absolute so every route loads them.
- **PWA:** `bun run build` generates `dist/sw.js`, precaching the full app under
  a content hash and deleting older `tepuq-*` caches. Navigations are
  network-first with the shell fallback for `/`, `/keluarga`, `/tepuq/*`, admin,
  and unknown paths; `/tembak/`, `/tembak/how-to-play.html`, `/orangtua/`, and
  `/privasi/` use their own files. `/tepuq/tembak` works offline. Same-origin
  assets are cache-first with `ignoreSearch` for `?v=<DB_VERSION>` URLs. Never
  cache `/api/*`; keep `skipWaiting()` out so lazy chunks cannot swap mid-game;
  `bun run dev` registers no worker.
- **Public vs family:** public `/` has no login, Sinkron tab, or `/api/*` calls.
  `/keluarga` enables persistent family sync and becomes the picker URL.
  `/keluarga` stays out of the picker, parent pages, and sitemap, and never loses
  its `robots.txt` disallow. `/orangtua/` and `/privasi/` are linked only from
  admin; keep their copy and the shell metadata accurate.
- **Admin and sync:** add/edit/delete objects and settings; ZIP
  export/import images and recordings. `kataEnabled` determines Kata words.
  Family sync carries custom objects, settings, and `kataEnabled`, with
  login/push/pull/logout; never expose it publicly.
- **Gambar behaviour:** key bindings are case-insensitive; an image removes the
  card border.
- **Celebrations:** Target every 5th tap; Kata at session end; Cari every X
  correct taps; Pasang every X pictures; Balon every X pops; Hitung every X
  rounds; Musik every X tunes; Taruh every X tidy rooms; Tubuh every X found
  parts; Suara every X found sounds; Garis every X finished roads; Bentuk every
  X finished boards. X is the parent setting shown below. Each celebration
  names the logged-in child.
- **Speech:** one utterance per action, and a name outranks a prompt.
  `speak()` cancels what is playing, so a question, prompt or sound that
  follows a name waits a tracked gap for it (Tubuh `AGAIN_MS`, Suara
  `OTHER_NAME_MS`, Cari `WRONG_WORD_MS`, Bentuk's boing→name timer) instead of
  replacing it mid-word.

## Game contracts

Common rules: lift selection chooses where the sole finger lifts, including a
slide from empty space; drags support slide-to-grab; touch-down games act
immediately by design. Cari, Pasang, Balon, Hitung, and Taruh show their empty
state and working back/corner when no usable photo exists.

### TepuQ Gambar

Bebas and Target each have their own picker button; a disabled mode has none.
Escape and the long-press corner return to the picker.

### TariQ Kata

A letter snaps only into its correct slot; anywhere else it stays where released
and plays an encouraging sound. Phone letters stay finger-sized. Completing the
session shows the win screen; each word uses its shared photo.

### TepuQ Cari

The name is spoken and the correct photo advances. A wrong choice only dims that
photo. Milestone: every X correct taps, default 5.

### TariQ Pasang

A piece snaps only into its own place; a wrong place bounces it to the tray. A
finished picture shows the full photo and starts the next. Milestone: every X
pictures, default 3.

### TepuQ Lari

MULAI starts the runner; **‹ Pilih Game** returns. Three.js stays lazy-loaded.
All text and voice are Indonesian (`src/lari-game/voice.js`).

### TepuQ Balon

A balloon pops on touch-down, when a finger slides onto it, or when it rises
under a resting finger. Pops never pause play, so one drag can pop several. The
name is spoken and a replacement rises; escaped balloons are replaced silently.
No wrong answer. Milestone: every X pops, default 25. Kiosk mode applies.

### TepuQ Hitung

A copy counts on touch-down or when a pressed finger slides onto it; each copy
counts once, so extra fingers never double-count or block. Rounds add one copy up
to the parent limit (1–10, default 3). The voice says one number per copy, then
the total. Milestone: every X rounds, default 5.

### TepuQ Musik

A bar sounds on touch-down. A wrong bar replays the tune with the next bar
glowing; never punish. Tunes start at two notes and grow to the parent limit.
Needs no photo. Milestone: every X tunes, default 3.

### TariQ Taruh

The command ("Taruh bola di atas meja.") is spoken for every photo. Only the
asked place accepts it: di atas meja, di dalam kotak, or di bawah kursi. Anywhere
else returns it to the shelf silently and repeats the command; there is no wrong
sound. Each place appears twice per room, then the next room starts. Rooms 1–4
use table and box; the chair joins from room 5 when enabled. Milestone: every X
tidy rooms, default 3.

### TepuQ Tubuh

The question ("Mana hidung?") is spoken each time. A lift on another part reacts
and names it without punishment; after two such lifts or 8 s the asked part
pulses. Questions start with five parts and grow to ten, capped by "jumlah
bagian" (default 10). Needs no photo. Milestone: every X found parts, default 5.

### TepuQ Suara

"Dengar!" and the sound play each round. Another photo sounds and is named, then
the asked sound repeats; after two misses or 8 s the asked photo pulses and its
sound replays. Rotate through all nine sounds with no immediate repeat; first six
rounds mix animals and vehicles, later rounds use three of one kind. Audio never
blocks the loop (timing comes from `SOUND_PACK`). The pack is
`public/assets/suara/`: CC0, logged in `docs/assets-sources.md`, each clip under
50 KB, cache-busted by `DB_VERSION`. Milestone: every X sounds, default 5.

### TariQ Garis

The car follows the road, never the finger: move only while the driving finger is
over the road and within one road width; never reverse; lifting or leaving the
road only stops it. Only the finger on the road drives; if it leaves, the next
touch may take over. The ghost car demonstrates the first road and returns after
8 s without progress. First ten roads: turun, ke samping, zigzag, gelombang,
lingkaran twice each; the circle may run either way. From road 11, never repeat
consecutively. Keep the lit house visible until the celebration starts. Milestone:
every X roads, default 3. Crayon opens the scribble pad; sponge wipes it. Needs
no photo.

### TariQ Bentuk

A piece is named the instant it is taken; it snaps only into its own shape's
hole. A wrong hole greets it with the boing and names the shape once the boing
has ended; empty space returns it silently. A ghost piece demonstrates board 1
(and any board that follows a hard one: ≥3 wrong holes or ≥2 hints); after 8 s
without progress the matching piece and hole pulse together with a short ghost
glide. Boards 1–3 play lingkaran and persegi; the segitiga joins on boards 4–6;
from board 7 the colours rotate each board so the silhouette stays the only cue
(a parent cap of 2 keeps the triangle out). Milestone: every X boards, default
3. Needs no photo.

### Play-kit milestone timing

`play-kit.css` hides the play area when the stage is `data-phase="milestone"`.
Games that pause before celebrating (Suara, Garis) must set `milestone` only when
the celebration starts, staying `celebrating`/`arrived` until then.

### Kiosk mode

`src/kiosk-mode.js` is the only implementation for Bebas, Target, and Balon.
There is no menu button; Escape or the 1.5 s top-left hold exits. Block Tab,
function keys, and Ctrl/Alt/Meta with the toast; confirm close/refresh; keep the
corner inert on the picker. Never copy the module (ADR 0018).

### TepuQ Tembak

`/tembak/` loads the marble-shooter start overlay; **‹ Menu** returns to the
picker.
