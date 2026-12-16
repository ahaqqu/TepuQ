# TepuQ & TariQ — Domain Glossary

## Core Concepts

### TepuQ & TariQ
The household app shell that hosts thirteen games and a shared admin/sync layer. "TepuQ" means *tap* and "TariQ" means *drag*; together they are the product name. A player picks one game from the Game Picker, then plays that game.

### Game Picker
The top-level menu on the main page, and the only menu: it lists TepuQ Bebas, TepuQ Balon, TepuQ Target, TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ Hitung, TepuQ Musik, TariQ Garis, TariQ Bentuk, TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ Lari, and TepuQ Tembak as fifteen buttons, ordered from easy to difficult — cause-effect taps first, then listening games, then the drag games, letters and the real-time action games last. Choosing a button routes the player into that game or play mode; it is not a play-style. The buttons are sized to the screen so they always fit, and never shrink below a small finger's 60 px (`PICKER_MIN_BUTTON`) — on a screen too short for all fifteen, the grid scrolls instead (`src/game-picker-layout.js`, ADR 0011, ADR 0014).

### TepuQ Gambar
The original TepuQ card game: shows photo cards and speaks Indonesian names when the child taps or presses keys. Has two play modes, Bebas and Target; each has its own button on the Game Picker (there is no sub-picker). Formerly called just "TepuQ."

### TariQ Kata
The spelling game: a word is shown as empty letter slots and the child drags scattered letter tiles into the correct slots. Distinct from TepuQ Gambar — different gameplay, different data, different code folder (`src/kata-game/`). The name "TariQ" means *drag*.

### TepuQ Cari
The listen-and-find game: a name is spoken and the child taps its photo among a few photos. "Cari" means *find*. It has no content of its own — it plays with the objects switched on for TepuQ Gambar — and lives in `src/cari-game/`. It is the step between recognising a photo (TepuQ Gambar) and spelling its name (TariQ Kata), made for 2-year-olds.

### TariQ Pasang
The photo puzzle: a picture is cut into a few chunky pieces, a faded guide picture shows where each belongs, and the child drags the shuffled pieces onto their own places. "Pasang" means *fit/assemble*. It has no content of its own — it plays with the same pool as TepuQ Cari, the objects switched on for TepuQ Gambar that have a photo — and lives in `src/pasang-game/`. It is the step between understanding a spoken word (TepuQ Cari) and spelling its name (TariQ Kata), made for 2-year-olds.

### TepuQ Balon
The balloon-pop game: photo balloons drift slowly up a blue sky and the child pops one by touching it — confetti, the success chime, and the photo's name are spoken. "Balon" means *balloon*. There is no wrong answer: a balloon pops the moment a finger reaches it, and a balloon that drifts past the top edge is quietly replaced. It has no content of its own — it plays with the same pool as TepuQ Cari and TariQ Pasang — and lives in `src/balon-game/`. It is pure cause-and-effect play, the no-fail-state step beside TepuQ Cari, made for 2-year-olds. It plays in Kiosk Mode.

### TepuQ Hitung
The counting game for 2–3-year-olds: a few copies of one photo stand under a row of numbered slots, and the child touches the copies one by one, hearing "Satu!", "Dua!", … then the total ("Dua bola! Hebat!"). "Hitung" means *count*. Rounds start at one copy and climb by one up to the parent's limit (1–10). A copy is counted the moment a finger reaches it — on touch-down or when a pressed finger slides onto it, so one swipe counts several (the TepuQ Balon rule) — and each copy counts exactly once, so there is no wrong answer and second fingers never break the count. It has no content of its own — it counts the same pool as TepuQ Cari, TariQ Pasang, TepuQ Balon and TariQ Taruh — and lives in `src/hitung-game/` on the shared play kit (`src/play-kit/`).

### TepuQ Musik
The listening game for 2–3-year-olds: five rainbow xylophone bars play a short tune, then the child touches the same bars in order. "Musik" means *music*. A bar sounds on touch-down; a wrong bar is never punished — the tune simply plays again and the next bar to touch glows. Tunes start at two notes and can grow up to the parent's limit. It needs no photo at all and lives in `src/musik-game/` on the shared play kit (`src/play-kit/`).

### TariQ Taruh
The put-where-told game for 2–3-year-olds: a room shows a table, an open box and — from the fifth room — a chair, a photo from the shared Pool waits on a shelf, and the voice says where it goes ("Taruh bola di atas meja."); the child drags it there, it lands and stays, and the voice names what happened. "Taruh" means *put*. A photo released anywhere but the asked place glides back to the shelf silently and the command is said again — never wrong, never stuck. It has no content of its own — it moves the same Pool as TepuQ Cari, TariQ Pasang, TepuQ Balon and TepuQ Hitung — and lives in `src/taruh-game/` on the shared play kit (`src/play-kit/`).

### TepuQ Tubuh
The body-parts game for 2–3-year-olds: a big mascot (a brown bear drawn as one inline SVG) fills the stage and the voice asks "Mana hidung?"; the child lifts a finger on the nose and it honks — "Hidung! Hebat!". "Tubuh" means *body*. All ten parts are on the mascot from the start and react when touched, so every touch teaches; a lift on any other part only names it, then the question repeats. It needs no photo at all and lives in `src/tubuh-game/` on the shared play kit (`src/play-kit/`).

### TepuQ Suara
The sound-matching game for 2–3-year-olds: the voice says "Dengar!", a sound clip plays (a meow, a bark, a horn, a bicycle bell…) and three photos pop in; the child lifts a finger on the photo of whatever makes the sound, which answers with its sound — "Kucing! Hebat!". "Suara" means *sound*. It is TepuQ Cari's loop with a sound in place of a name, and it is the one game with its own media: the Sound Pack. A lift on another photo only makes that photo sound and names it ("Anjing."), then the asked sound replays — never a punishment. Early rounds mix animals and vehicles around the sound; later rounds show three of one kind. It lives in `src/suara-game/` on the shared play kit (`src/play-kit/`).

### TariQ Garis
The slide-along-the-road game for 2–3-year-olds: a wide road runs from a car to a house; the child slides a finger along it, the car follows the Road (never the finger) and paints a rainbow trail, and at the house the windows light up — "Sampai! Hebat!". "Garis" means *line*. Nothing can go wrong: lifting the finger or drifting off the Road only stops the car. It also has the Scribble Pad, a mess-free place to scribble. It needs no photo at all and lives in `src/garis-game/` on the shared play kit (`src/play-kit/`).

### TariQ Bentuk
The shape-matching game for 2–4-year-olds: a board shows dashed silhouette holes (lingkaran, persegi, segitiga) and a tray holds the same shapes as chunky coloured pieces. "Bentuk" means *shape*. A piece is named the instant it is taken ("Ini segitiga.") and snaps only into its own shape's hole, where the voice celebrates ("Segitiga! Hebat!"); a wrong hole gives the friendly "boing" and names the shape once the boing has ended, and a drop in empty space returns silently. A ghost piece shows the first board, and boards grow one dimension at a time: two shapes first, the triangle joins later, then the colours rotate each board so the silhouette stays the only cue. It needs no photo at all and lives in `src/bentuk-game/` on the shared play kit (`src/play-kit/`).

### Kiosk Mode
The hard-to-leave way of playing ("mode anti-senggol"), for games where an accidental exit would spoil the fun: TepuQ Bebas, TepuQ Target and TepuQ Balon. A game in Kiosk Mode has no menu button — the only ways out are holding the top-left corner for 1.5 seconds and the Escape key — browser shortcut keys are blocked, closing or refreshing the page asks first, and the game plays full screen. One module (`src/kiosk-mode.js`) provides it, so every Kiosk Mode game feels the same.

### Celebration
What a game does when the child succeeds, so the child feels encouraged and appreciated for playing. Every game celebrates. A small celebration follows each success; a milestone celebration is the bigger one that personally names the logged-in child, e.g. "Kamu hebat, Qila!" ("Kamu hebat!" when nobody is logged in). Milestones: TepuQ Target every 5th tap, TepuQ Cari every X correct taps, TepuQ Suara every X found sounds, TariQ Pasang every X finished pictures, TepuQ Balon every X pops, TepuQ Hitung every X rounds, TepuQ Musik every X tunes, TariQ Garis every X finished roads, TariQ Bentuk every X finished boards, TariQ Taruh every X tidy rooms, TepuQ Tubuh every X found parts, TariQ Kata at the end of a session.

### TepuQ Lari
The 3D endless runner: the child runs as a bunny down three lanes, collecting stars and named objects (kucing, susu, pisang…) while dodging or clearing obstacles. Two play styles on its start overlay: **Main Terus** (no game over) and **3 Hati**. Lives in `src/lari-game/`; uses Three.js and is lazy-loaded from the Game Picker. No IndexedDB stores — Lari is self-contained. Everything Lari says and shows is in Indonesian; the lines and the voice choice live in `src/lari-game/voice.js`.

### TepuQ Tembak
The marble shooter: a toy-diorama Zuma-like game where the player aims a tarsius guardian, fires colored seed-shots, and matches 3+ marbles to pop them before they reach the Skull Cave. Lives as a standalone Three.js page at `public/tembak/` (own HTML/CSS/JS, vendored Three.js) and is launched from the Game Picker. "Tembak" means *shoot*.

### Play Mode
A variant *within* a game. TepuQ Gambar has Bebas and Target; each is a button on the Game Picker, so to the player it looks like a game of its own. TariQ Kata currently has one play mode (spell the word), TepuQ Cari has one (find the photo), TariQ Pasang has one (assemble the picture), TepuQ Balon has one (pop the balloon), TepuQ Hitung has one (count the copies), TepuQ Musik has one (echo the tune), TariQ Taruh has one (put the photo), and TepuQ Tubuh has one (find the body part); the concept exists so future Kata variants can hang off the same Game → Play Mode structure.

### Family
A single household that uses TepuQ together. A Family is the unit of identity for cloud sync: all devices logged in with the same credentials share the same Family data. There is no per-person identity inside a Family.

### Device
One browser instance on one phone, tablet, or computer. Each Device keeps its own copy of the Family data in IndexedDB. A Family may have many Devices.

### Local Data
The objects, settings, photos, and voice recordings stored in a Device's browser (IndexedDB). Local Data works offline and independently of cloud sync.

### Custom Object
An object created or edited by a parent through Admin mode. Custom objects travel with ZIP export/import and cloud sync. Starter objects are not exported or synced individually; they are assumed identical on every Device.

### Starter Object
One of the bundled default objects shipped with TepuQ. Starter objects are seeded into Local Data on first run and refreshed from the app bundle on schema updates.

### Sync Store
The cloud copy of a Family's custom objects and settings. Exactly one Sync Store exists per Family. Pulling from the Sync Store overwrites the Device's Local custom data using the same merge strategy as ZIP import.

## Actions

### Push
Upload the Device's current custom objects and settings to the Family's Sync Store.

### Pull
Download the Family's Sync Store and overwrite the Device's local custom data with it.

### Export ZIP
Download a backup file (`tepuq-data.zip`) containing custom objects, settings, images, and audio. Independent of cloud sync.

### Import ZIP
Restore custom objects and settings from a ZIP file into Local Data. Replaces/merges using name/id matching; starter objects are preserved.

## TariQ Kata Concepts

### Word
A spelling target in TariQ Kata: a lowercase string (e.g. "are") shown to the child as empty Slots to fill. Since DB_VERSION 7 words are derived from the shared `objects` store via `loadKataWordsFromObjects()`; each object carries `kataEnabled`. A Word is either a Starter Word or a Custom Word; only Custom Words sync and export.

### Starter Word
A Word bundled with TariQ Kata and seeded into Local Data on first run. Starter Words are assumed identical on every Device and are refreshed from the app bundle on schema updates. They are not synced or exported individually.

### Custom Word
A Word created or edited by a parent through the shared object editor (the "Aktif di TariQ Kata" toggle). Custom Words travel with ZIP export/import and cloud sync.

### Letter Tile
A draggable letter shown scattered below the Slots. For MVP, only the Word's correct letters appear (no distractor tiles). A Tile is matched to a Slot by letter **and** the next unfilled position, so duplicate letters in a Word (e.g. "mama") each snap into their own Slot. On phones the letters are sized independently of the target slots so they stay big enough for a small finger.

### Slide-to-grab
A drag that starts on empty space: the finger slides onto a tile or piece and picks up the first unplaced one it touches, which then follows the finger. Opt-in in the shared drag engine; used by TariQ Kata, TariQ Pasang and TariQ Taruh.

### Slot
An outlined empty position at the top of the Kata screen, one per letter of the Word, in order. A Tile snaps into a Slot when the Tile's center is within the snap distance of the Slot's center and the letters match. Filled Slots turn solid green.

### Session
One playthrough of the session-length number of Words (default 10). Completing all Words shows the Win Screen. Session progress (completed Words, current streak, total sessions) is per-Device Local Data and is not synced.

## TepuQ Cari Concepts

### Round
One ask in TepuQ Cari: 2–4 photos are shown (default 3; parent setting "Jumlah Foto per Ronde") and the name of one of them is spoken. Tapping the named photo ends the round. A wrong tap only dims that photo and repeats the name; there is no penalty.

### Pool
The photos TepuQ Cari may ask for: the objects switched on for TepuQ Gambar (`active`) that have a photo. The game needs at least two, otherwise it shows an empty state. The target rotates through the whole Pool before any repeat.

## TariQ Pasang Concepts

### Picture
One puzzle in TariQ Pasang: an object's photo from the shared Pool, cut into 2, 4, or 6 rectangular Pieces (default 4; parent setting "Jumlah Potongan per Foto"). Pictures rotate through the whole Pool before any repeat.

### Piece
A chunky rectangle cut from the Picture. The child drags it from the Tray onto the Board; it snaps only into its own place and, once placed, stays there for good.

### Board
The faded guide picture with an empty outline for every Piece, showing where each Piece belongs. A Piece dropped on a wrong place bounces back to the Tray with a "boing"; a Piece dropped in empty space glides back silently.

### Tray
The holding area for the shuffled Pieces, with the same footprint as the Board: below the picture in portrait, beside it on wide screens, so the child moves Pieces across one to one.

### Hint
A silent help after 8 seconds without progress: one loose Piece and its own place pulse together for 2 seconds, repeating until the child places a Piece.

### Milestone
The big celebration after every X finished Pictures (default 3, parent setting "Rayakan Setiap"): the play area is hidden and the voice says "Kamu hebat, Qila!" ("Kamu hebat!" when nobody is logged in), with the same choreography as TepuQ Cari's milestone. Every finished Picture also gets a small celebration (confetti, success chime, the name spoken).

## TepuQ Balon Concepts

### Balloon
One floating target in TepuQ Balon: an object's photo from the shared Pool, wrapped in a soft balloon silhouette with a string, drifting from the bottom of the sky past the top edge. The whole balloon (body and string) is the touch target. Photos rotate through the whole Pool before any repeat, and no photo appears twice on screen at once.

### Pop
What a finger reaching a Balloon does to it: it bursts (confetti, success chime) and the photo's name is spoken. A finger reaches a Balloon by touching it, by sliding onto it, or by resting on the sky until the Balloon rises into it — every touch succeeds, there is no wrong answer, and a Pop never pauses the game, so one drag can pop several. The pop count rises by one; every celebrateEvery-th Pop (default 25, parent setting "Rayakan Setiap") is a Milestone.

### Spawn
The replacement balloon that rises after a Pop or an escape. A balloon that drifts past the top edge is taken back quietly — no penalty and no pop counted — and the sky is refilled up to the parent's balloon count (1–5, default 5) at the chosen rise speed (normal ≈12 s or slow ≈20 s from bottom to top). Balloons are drawn fatter on phones so a small finger hits them easily.

## TepuQ Hitung Concepts

### Round
One count in TepuQ Hitung: N copies of one photo from the shared Pool stand under N numbered slots and the voice says "Ayo hitung!". Rounds start at one copy and climb by one up to the parent's limit ("Hitung Sampai", 1–10), then vary between one and the limit. The photo rotates through the whole Pool before any repeat.

### Copy
One of the Round's identical photo copies, and the thing the child taps. A Copy is counted where the finger LIFTS and only as the only finger on the screen; then its number is spoken ("Satu!", "Dua!", …) and it pops into its slot. A Round ends when every Copy is counted and the voice names the total ("Dua bola! Hebat!"). There is no wrong answer.

## TepuQ Musik Concepts

### Bar
One of the five xylophone bars (do, re, mi, sol, la — a pentatonic set, so any combination sounds pleasant). A Bar sounds on touch-down and lights up.

### Tune
The short sequence of Bars the xylophone plays for the child to echo. Tunes start at two notes and grow by one every two solved Tunes, never longer than the parent's limit ("Nada Terbanyak", 2–4, default 2); a Bar never follows itself.

### Echo
The child's turn: touching the same Bars in order. A finished Echo solves the Tune. A wrong Bar is never punished: the voice says "Dengar lagi, ya!", the Tune plays again, and the next Bar to touch glows.

## TariQ Taruh Concepts

### Command
The spoken instruction of a round: "Taruh <foto> <place word> <furniture>." (e.g. "Taruh bola di atas meja."). The speaker button and a plain tap on the Shelf Photo repeat the Command; after 8 seconds without progress the asked place pulses and the Command is said again.

### Place Word
The place in a Command: di atas (on top), di dalam (inside) or di bawah (under) — the words the Indonesian standard for 2–3-year-olds (STPPA) and the KPSP 36-month check expect a child to understand.

### Room
One scene in TariQ Taruh: a table, an open box and — when the parent allows three places — a chair. Rooms 1–4 use only the table and the box; the chair joins from the fifth Room. Every place is asked for twice per Room.

### Tidy Room
A Room with every photo put where it was asked for: the Room dances ("Rapi sekali!") and the next Room starts. Every celebrateEvery-th Tidy Room (default 3, parent setting "Rayakan Setiap") is a Milestone. The TariQ Taruh settings live in the `taruh_settings` store.

### Shelf Photo
The photo from the shared Pool that waits on the Room's shelf. It lands only on the place that was asked for; released anywhere else it glides back to the shelf silently and the Command is said again. The drag goes through the shared drag engine with Slide-to-grab, and the whole furniture column counts as the target.

### Tempat
The parent setting for how many places a Room offers: 2 (meja & kotak) or 3 (+ kursi).

## TepuQ Tubuh Concepts

### Mascot
The one big character on the TepuQ Tubuh stage: a brown bear drawn as a single inline SVG (no image files). Its ten Body Parts each react when touched — eyes blink, ears wiggle, hands wave, feet kick, the belly jiggles — each with its own little WebAudio motif (no sound files).

### Body Part
One of the ten parts on the Mascot (mata, hidung, mulut, telinga, tangan, kaki, rambut, perut, lutut, pipi) and the thing the child finds. A Part is found where the finger LIFTS and only as the only finger on the screen (the TepuQ Cari rule); a lift on any other Part only makes it react and names it ("Telinga."), then the question repeats — never a punishment. After two such lifts or 8 seconds without progress the asked Part pulses and the question is said again. Each Part has an invisible, larger hit shape (about 75–125 px on a phone); where neighbouring hit shapes overlap, the part whose centre is nearest wins.

### Jumlah Bagian
The parent setting for the most parts the questions ask for: 5, 8 or 10 (default 10, so the questions grow by themselves — they start at five parts and three more join after every six parts found). The TepuQ Tubuh settings live in the `tubuh_settings` store.

## TepuQ Suara Concepts

### Sound Pack
The built-in content of TepuQ Suara: nine sounds — six animals (kucing, anjing, sapi, ayam, bebek, katak) and three vehicles (mobil, sepeda, kereta api) — each with one CC0 photo and one CC0 sound clip under `public/assets/suara/`, listed in `SOUND_PACK` (`src/suara-game/game-state.js`) with the clip's length in milliseconds. The game keeps time from that length, never from a clip actually ending, so audio can never stall a round. The sound asked for rotates through the whole pack before any repeat and is never the same twice in a row.

### Rayakan Setiap (Suara)
The parent setting for how many found sounds pass between Milestone Celebrations: 2–10, default 5. The TepuQ Suara settings live in the `suara_settings` store.

## TariQ Garis Concepts

### Road
The polyline the car drives on, in pixels of the play area, from the car's start to the house (`src/garis-game/path.js`). The first roads are turun (down), ke samping (across), zigzag, gelombang (a wave) and lingkaran (a circle), twice each; then longer ones (lekuk, ular) join in a shuffled rotation. On a screen held sideways a road is turned a quarter turn; the circle keeps its proportions and may be driven either way round.

### Progress
How far along the Road the car is, in pixels. The car follows the Road, never the finger: Progress only moves on to the nearest point on the Road ahead, and only while the finger is over the Road and within reach (one road's width ahead, plus the finger's own travel). Progress never goes back, and lifting the finger or drifting off the Road only stops the car. Only the finger that is on the Road drives; a palm resting beside it gives way to the finger that slides.

### Ghost Car
The faint car that shows the way: it drives the first Road once by itself, and again after 8 seconds without Progress, from wherever the real car stands. Any touch ends its run.

### Scribble Pad
The crayon button's other half: a sheet of paper (a canvas) that replaces the Road, where every finger paints its own rainbow line and the sponge wipes it all.

### Lebar Jalan
The parent setting for the Road's width: `lebar` (20 % of the play area's shorter side, at most 110 px — the default) or `sedang` (13 %). "Rayakan Setiap" (2–10, default 3) sets how many finished roads pass between Milestone Celebrations. The TariQ Garis settings live in the `garis_settings` store.

## Deployment

### Pages Project
The single Cloudflare Pages project (`tepuq`) that serves the whole TepuQ & TariQ shell — TepuQ Gambar, TepuQ Cari, TariQ Pasang, TariQ Kata, TepuQ Lari, TepuQ Balon, TepuQ Hitung, TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis, and TepuQ Tembak — from one build. The project URL is the family-facing custom domain **`https://tepuq.ahaqqu.com`**; `https://tepuq.pages.dev` is the underlying Pages origin. There is one deploy per push to `main`; all games ship together.
