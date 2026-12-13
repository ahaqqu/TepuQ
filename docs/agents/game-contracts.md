# Game and app contracts

On-demand reference for agents changing TepuQ/TariQ. Read **Shared app
invariants** for every game change, then the matching game section. These are
behavioural contracts, not suggestions.

The always-on principles and testing policy stay in the root
[`AGENTS.md`](../../AGENTS.md). Touch/UI constraints are in
[`touch-and-ui.md`](touch-and-ui.md).

## Shared app invariants

- Default settings in `src/config.js` (Gambar + Cari + Pasang + Kata + Balon +
  Hitung + Musik + Taruh + Tubuh + Suara + Garis).
- Starter objects list and seeding in `src/db.js`; each starter object's
  `kataEnabled` toggle.
- Game Picker: all fourteen entries (TepuQ Bebas, TepuQ Balon, TepuQ Target,
  TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ Hitung, TepuQ Musik, TariQ Garis,
  TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Tembak) must launch
  from the main page, with no second menu. The buttons are ordered from easy to
  difficult: games where every touch succeeds first (Bebas, Balon), then one
  targeted tap (Target) and the listen-and-find games (Tubuh, Cari, Suara,
  Hitung), then echoing a tune (Musik), sliding along a road (Garis) and the
  listen-and-drag games (Taruh, Pasang), then letters (Kata) and the real-time
  action games (Lari, Tembak) — anchored on
  `docs/research/toddler-learning-games.md` (body parts at 24 months, place
  words later, drag harder than tap, letters last). Keep new games in that order
  (the comment on `.mode-buttons` in `index.html`). The buttons are sized to the
  screen (`src/game-picker-layout.js`): every button must be square, at least
  60 px (`PICKER_MIN_BUTTON`) and cover nothing else, from a 320x480 phone to a
  desktop window; only when they cannot all fit at that size (a 320x360 screen)
  does the grid scroll. Fourteen buttons need a tighter column gap to stay four
  per row on a screen up to 340 px wide (`@media (max-width: 340px)` in
  `kata.css`); a fifteenth button would scroll on a 320x480 phone, which needs
  its own decision.
- Game URL routes (`src/router.js`, ADR 0013): each game's `/tepuq/<game>` URL
  starts that game (a deep link to a Gambar mode the parent switched off lands on
  the picker), a refresh keeps it, in-game backs return to `/` (in a kiosk-mode
  game the long-press corner and Escape are that back), browser Back/Forward
  sync, and unknown paths fold back to the picker. Starter photos and SFX stay
  root-absolute (`/assets/...`) so they load from every game URL.
- PWA / offline (`scripts/build-sw.js`, `scripts/service-worker.template.js`,
  `src/pwa.js`): `bun run build` generates `dist/sw.js`, which precaches the
  whole built app (shell, hashed bundles, every game's media, Tembak, parent
  pages) under a content-hash cache name and deletes older `tepuq-*` caches on
  activate. Navigations are network-first with a cached fallback: `/tepuq/*`,
  `?mode=admin`, `/`, `/keluarga` and unknown paths get `/index.html`;
  `/tembak/`, `/tembak/how-to-play.html`, `/orangtua/` and `/privasi/` get their
  own cached files; `/tepuq/tembak` maps to `/tembak/` even offline. Same-origin
  assets are cache-first with `ignoreSearch` so the `?v=<DB_VERSION>` starter
  and Suara URLs hit the precache. The worker must never intercept or cache
  `/api/*` (sync needs the network and must fail honestly offline), and
  `skipWaiting()` must stay out so a new build cannot swap lazy chunks in the
  middle of a game — it activates when the app is fully closed and reopened.
  `bun run dev` registers no worker.
- Public vs family (`src/family-mode.js`): `/` is the public app — no cloud login
  box, no Sinkron tab, and no `/api/*` call from the shell, admin, or
  celebrations. Cloud sync becomes visible only after opening the unlisted
  `/keluarga` URL once; the flag persists so an installed PWA (start_url `/`)
  stays in family mode, the picker URL is `/keluarga` on that device, and
  `/keluarga` must never be linked from the picker or parent pages, listed in
  `sitemap.xml`, or dropped from the `robots.txt` disallow. The public parent
  pages are `/orangtua/` and `/privasi/`, linked only from the admin; keep their
  install/privacy copy and the shell's description/canonical/OG metadata
  accurate.
- Admin mode: add/edit/delete object, settings, export/import ZIP. The object
  editor is the single shared library editor — the "Aktif di TariQ Kata" toggle
  decides which objects are Kata words.
- Import/export of images and recorded audio (shared objects).
- Key bindings (case-insensitive, Gambar).
- No-border rule when an image is set (Gambar).
- Optional cloud sync (family URL only): login, push, pull, and logout from the
  Sinkron tab. Push/pull carries custom objects + settings; `kataEnabled` rides
  on each object. The public app must not expose it.
- Celebrations in every game: TepuQ Target (every 5th tap), TariQ Kata (end of
  session), TepuQ Cari (every X correct taps), TariQ Pasang (every X finished
  pictures), TepuQ Balon (every X pops), TepuQ Hitung (every X rounds), TepuQ
  Musik (every X tunes), TariQ Taruh (every X tidy rooms), TepuQ Tubuh (every X
  found parts), TepuQ Suara (every X found sounds), TariQ Garis (every X
  finished roads). Each must keep firing and keep naming the logged-in child.

## Game-specific contracts

### TepuQ Gambar

Bebas and Target must both work, each from its own button on the Game Picker; a
mode the parent switched off has no button; Escape and the long-press corner
return to the Game Picker.

### TariQ Kata

Drag a letter into the correct slot snaps it; a letter dropped anywhere else
stays where it was released and an encouraging sound plays; touching empty space
and sliding onto a letter picks it up; on phones the letters stay big enough for
a small finger; completing the session shows the win screen; each word shows its
shared library photo.

### TepuQ Cari

A name is spoken and tapping its photo starts the next round; a photo is chosen
where the finger LIFTS (touching empty space and sliding onto the photo works)
and only when it is the only finger touching the screen — with a second finger
already down, nothing is selected; a wrong tap only dims that photo; every X-th
correct tap (parent setting, default 5) shows the milestone celebration; with
fewer than two active photos the empty state appears and the back button still
works.

### TariQ Pasang

A piece snaps only into its own place; a wrong place bounces it back to the tray;
touching empty space and sliding onto a piece picks it up; a finished picture
shows the photo and starts the next one; every X-th finished picture (parent
setting, default 3) shows the milestone celebration; with no usable photo the
empty state appears and the back button still works.

### TepuQ Lari

The 3D runner starts from the Game Picker, MULAI begins a run, and "‹ Pilih Game"
returns to the Game Picker. The Three.js bundle is lazy-loaded so the shell's
first paint stays light. Everything Lari says and shows is in Indonesian
(`src/lari-game/voice.js`).

### TepuQ Balon

A balloon pops the moment a finger reaches it — on touch-down, when a finger
slides onto it, or when it rises under a resting finger (there is no wrong
answer, and a pop never pauses the game, so one drag pops several); the photo's
name is spoken and a replacement balloon rises; a balloon that drifts past the
top edge is quietly replaced and costs nothing; every X-th pop (parent setting,
default 25) shows the milestone celebration; with no usable photo the empty state
appears and the long-press corner still works.

### TepuQ Hitung

A copy is counted the moment a finger reaches it — on touch-down or when a
pressed finger slides onto it (one swipe counts several; a copy counts once, so
second fingers and resting palms never double-count or block); rounds count 1,
then one more, up to the parent's limit (1-10, default 3), and the voice says one
number word per copy and then the total; every X-th round (parent setting,
default 5) shows the milestone celebration; with no usable photo the empty state
appears and the back button still works.

### TepuQ Musik

A bar sounds on touch-down; the child echoes the tune; a wrong bar only replays
the tune with the next bar glowing (never a punishment); tunes start at two notes
and grow up to the parent's limit; every X-th tune (parent setting, default 3)
shows the milestone celebration; it needs no photo.

### TariQ Taruh

The command ("Taruh bola di atas meja.") is spoken every time a photo comes; a
photo lands only on the place that was asked for (di atas meja, di dalam kotak,
di bawah kursi); released anywhere else it glides back to the shelf silently and
the command is said again (there is never a "wrong" sound); touching empty space
and sliding onto the photo picks it up; every place is asked for twice per room
and a tidy room starts the next one; the first four rooms use only the table and
the box, the chair joins from the fifth room when the parent allows three
places; every X-th tidy room (parent setting, default 3) shows the milestone
celebration; with no usable photo the empty state appears and the back button
still works.

### TepuQ Tubuh

The question ("Mana hidung?") is spoken every time a part is asked for; a part is
found where the finger LIFTS and only as the only finger down (touching empty
space and sliding onto the part works); a lift on any other part only makes it
react and names it (never a punishment), and after two such lifts or 8 seconds
the asked part pulses; the questions start with five parts and grow to ten by
themselves, up to the parent's "jumlah bagian" (default 10); every X-th found
part (parent setting, default 5) shows the milestone celebration; it needs no
photo.

### TepuQ Suara

"Dengar!" and the asked sound play every round; the photo is chosen where the
finger LIFTS and only as the only finger down (touching empty space and sliding
onto the photo works); a lift on another photo only makes it sound and names it,
then the asked sound replays (never a punishment), and after two such lifts or
8 seconds the asked photo pulses and its sound plays again; the sound rotates
through the whole nine-sound pack and is never the same twice in a row, the first
six rounds mix animals and vehicles and later rounds show three of one kind;
audio never blocks the game (the loop keeps time from each clip's length in
`SOUND_PACK`); every X-th found sound (parent setting, default 5) shows the
milestone celebration; its nine CC0 photos and clips live in
`public/assets/suara/` (logged in `docs/assets-sources.md`, each clip under
50 KB, cache-busted by `DB_VERSION`).

### TariQ Garis

The car follows the road, never the finger — it moves on only while the finger is
over the road and within one road's width of it, it never goes back, and lifting
the finger or drifting off the road only stops it; only the finger that is on the
road drives (a second finger changes nothing, and a finger off the road gives way
to the next touch, so a resting palm never blocks the sliding finger); the ghost
car shows the first road and comes back after 8 seconds without progress; the
first ten roads are turun, ke samping, zigzag, gelombang and lingkaran twice
each, the circle may be driven either way round, and from the eleventh road on
(the shuffled rotation) no two roads in a row are the same; the lit house stays in
view at arrival until the celebration starts; every X-th finished road (parent
setting, default 3) shows the milestone celebration; the crayon swaps the road
for the scribble pad and the sponge wipes it; it needs no photo.

### Play-kit milestone timing

`src/styles/play-kit.css` hides the play area while the stage's `data-phase` is
`milestone`. A game that waits between the child's success and the big
celebration (TepuQ Suara, TariQ Garis) must set that phase only when the
celebration starts — set at the moment of success, the screen goes blank until
the celebration (it is `celebrating` / `arrived` until then).

### Kiosk mode

`src/kiosk-mode.js`: TepuQ Bebas, TepuQ Target and TepuQ Balon must behave the
same — no menu button; the 1.5 s long-press corner and Escape are the only ways
out; Tab, the F keys and Ctrl/Alt/Meta combinations are blocked with the toast;
closing or refreshing asks first; and the corner is inert on the Game Picker. A
game joins it through that one module, never through a copy of it (ADR 0018).

### TepuQ Tembak

`/tembak/` loads the marble shooter start overlay; **‹ Menu** returns to the Game
Picker.
