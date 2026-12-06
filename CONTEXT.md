# TepuQ & TariQ — Domain Glossary

## Core Concepts

### TepuQ & TariQ
The household app shell that hosts five games and a shared admin/sync layer. "TepuQ" means *tap* and "TariQ" means *drag*; together they are the product name. A player picks one game from the Game Picker, then plays that game.

### Game Picker
The top-level menu on the main page. Lists the installed games: TepuQ Gambar, TepuQ Cari, TariQ Kata, TepuQ Lari, and TepuQ Tembak. Choosing a game routes the player into that game; it is not a play-style.

### TepuQ Gambar
The original TepuQ card game: shows photo cards and speaks Indonesian names when the child taps or presses keys. Has two play modes, Bebas and Target, selected on the Gambar sub-picker. Formerly called just "TepuQ."

### TariQ Kata
The spelling game: a word is shown as empty letter slots and the child drags scattered letter tiles into the correct slots. Distinct from TepuQ Gambar — different gameplay, different data, different code folder (`src/kata-game/`). The name "TariQ" means *drag*.

### TepuQ Cari
The listen-and-find game: a name is spoken and the child taps its photo among a few photos. "Cari" means *find*. It has no content of its own — it plays with the objects switched on for TepuQ Gambar — and lives in `src/cari-game/`. It is the step between recognising a photo (TepuQ Gambar) and spelling its name (TariQ Kata), made for 2-year-olds.

### Celebration
What a game does when the child succeeds, so the child feels encouraged and appreciated for playing. Every game celebrates. A small celebration follows each success; a milestone celebration is the bigger one that personally names the logged-in child, e.g. "Kamu hebat, Qila!" ("Kamu hebat!" when nobody is logged in). Milestones: TepuQ Target every 5th tap, TepuQ Cari every X correct taps, TariQ Kata at the end of a session.

### TepuQ Lari
The 3D endless runner: the child runs as a bunny down three lanes, collecting stars and named objects (kucing, susu, pisang…) while dodging or clearing obstacles. Two play styles on its start overlay: **Main Terus** (no game over) and **3 Hati**. Lives in `src/lari-game/`; uses Three.js and is lazy-loaded from the Game Picker. No IndexedDB stores — Lari is self-contained.

### TepuQ Tembak
The marble shooter: a toy-diorama Zuma-like game where the player aims a tarsius guardian, fires colored seed-shots, and matches 3+ marbles to pop them before they reach the Skull Cave. Lives as a standalone Three.js page at `public/tembak/` (own HTML/CSS/JS, vendored Three.js) and is launched from the Game Picker. "Tembak" means *shoot*.

### Play Mode
A variant *within* a game. TepuQ Gambar has Bebas and Target. TariQ Kata currently has one play mode (spell the word) and TepuQ Cari has one (find the photo); the concept exists so future Kata variants can hang off the same Game → Play Mode structure.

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
A draggable letter shown scattered below the Slots. For MVP, only the Word's correct letters appear (no distractor tiles). A Tile is matched to a Slot by letter **and** the next unfilled position, so duplicate letters in a Word (e.g. "mama") each snap into their own Slot.

### Slot
An outlined empty position at the top of the Kata screen, one per letter of the Word, in order. A Tile snaps into a Slot when the Tile's center is within the snap distance of the Slot's center and the letters match. Filled Slots turn solid green.

### Session
One playthrough of the session-length number of Words (default 10). Completing all Words shows the Win Screen. Session progress (completed Words, current streak, total sessions) is per-Device Local Data and is not synced.

## TepuQ Cari Concepts

### Round
One ask in TepuQ Cari: 2–4 photos are shown (default 3; parent setting "Jumlah Foto per Ronde") and the name of one of them is spoken. Tapping the named photo ends the round. A wrong tap only dims that photo and repeats the name; there is no penalty.

### Pool
The photos TepuQ Cari may ask for: the objects switched on for TepuQ Gambar (`active`) that have a photo. The game needs at least two, otherwise it shows an empty state. The target rotates through the whole Pool before any repeat.

## Deployment

### Pages Project
The single Cloudflare Pages project (`tepuq`) that serves the whole TepuQ & TariQ shell — TepuQ Gambar, TepuQ Cari, TariQ Kata, TepuQ Lari, and TepuQ Tembak — from one build. The project URL is the family-facing custom domain **`https://tepuq.ahaqqu.com`**; `https://tepuq.pages.dev` is the underlying Pages origin. There is one deploy per push to `main`; all games ship together.
