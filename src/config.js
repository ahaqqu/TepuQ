export const DB_NAME = 'tepuq_db';
// Bump DB_VERSION when bundled starter images change OR when the schema
// changes (new object stores). v5 adds the TepuQ Kata stores
// (kata_words, kata_settings, kata_progress). v6 re-seeds Kata starter words
// to match Gambar's starter objects (same words + photos). v7 merges the
// Kata word list into the shared `objects` store (kataEnabled toggle) and
// drops the `kata_words` store — one shared word/photo library for both games.
// v8 re-encodes all starter images from JPEG to WebP (quality 75).
// v9 adds the TepuQ Cari settings store (cari_settings).
// v10 adds the TariQ Pasang settings store (pasang_settings).
// v11 adds the TepuQ Balon settings store (balon_settings).
// v12 adds the TepuQ Hitung and TepuQ Musik settings stores (hitung_settings, musik_settings).
// v13 adds the TariQ Taruh and TepuQ Tubuh settings stores (taruh_settings, tubuh_settings).
// v14 adds the TepuQ Suara and TariQ Garis settings stores (suara_settings, garis_settings).
// v15 adds the TariQ Bentuk settings store (bentuk_settings).
export const DB_VERSION = 15;

export const DEFAULT_SETTINGS = {
  backgroundStyle: 'combined',
  globalEntryAnimation: 'random',
  globalExitAnimation: 'random',
  cardSize: 'medium',
  playMode: 'round-robin',
  burstWindow: 1.5,
  cardVisibleSeconds: 1,
  debounceMs: 300,
  speechRate: 0.95,
  speechPitch: 1.25,
  volume: 0.8,
  autoSmashDelay: 0,
  enabledModes: ['bebas', 'target'],
  fullscreen: true,
};

// One shared word/photo library for both games. Each starter entry carries a
// per-game Kata toggle: single-word names are spellable in TepuQ Kata
// (kataEnabled: true); multi-word names ("Sikat Gigi") are not (kataEnabled:
// false).
export const STARTER_OBJECTS = [
  { name: 'Papa', color: '#4A90D9', image: 'assets/starter/papa.webp', source: 'starter', kataEnabled: true },
  { name: 'Mama', color: '#E85D75', image: 'assets/starter/mama.webp', source: 'starter', kataEnabled: true },
  { name: 'Saya', color: '#F5C542', image: 'assets/starter/saya.webp', source: 'starter', kataEnabled: true },
  { name: 'Kucing', color: '#F5A623', image: 'assets/starter/kucing.webp', source: 'starter', kataEnabled: true },
  { name: 'Mobil', color: '#D0021B', image: 'assets/starter/mobil.webp', source: 'starter', kataEnabled: true },
  { name: 'Pisang', color: '#F8E71C', image: 'assets/starter/pisang.webp', source: 'starter', kataEnabled: true },
  { name: 'Bola', color: '#7ED321', image: 'assets/starter/bola.webp', source: 'starter', kataEnabled: true },
  { name: 'Boneka', color: '#BD10E0', image: 'assets/starter/boneka.webp', source: 'starter', kataEnabled: true },
  { name: 'Buku', color: '#800000', image: 'assets/starter/buku.webp', source: 'starter', kataEnabled: true },
  { name: 'Air', color: '#87CEEB', image: 'assets/starter/air.webp', source: 'starter', kataEnabled: true },
  { name: 'Susu', color: '#F5F5F5', image: 'assets/starter/susu.webp', source: 'starter', kataEnabled: true },
  { name: 'Sikat Gigi', color: '#00E5FF', image: 'assets/starter/sikat_gigi.webp', source: 'starter', kataEnabled: false },
  { name: 'Mandi', color: '#00BCD4', image: 'assets/starter/mandi.webp', source: 'starter', kataEnabled: true },
  { name: 'Main', color: '#FF6B6B', image: 'assets/starter/main.webp', source: 'starter', kataEnabled: true },
  { name: 'Makan', color: '#FF9800', image: 'assets/starter/makan.webp', source: 'starter', kataEnabled: true },
  { name: 'Minum', color: '#2196F3', image: 'assets/starter/minum.webp', source: 'starter', kataEnabled: true },
  { name: 'Tidur', color: '#9C27B0', image: 'assets/starter/tidur.webp', source: 'starter', kataEnabled: true },
];

export const ENTRY_ANIMATIONS = ['bounce', 'pop', 'spin', 'slide', 'flip', 'wobble', 'zoom'];
export const EXIT_ANIMATIONS = ['fade', 'zoom', 'slide', 'shrink'];
export const SLIDE_DIRECTIONS = ['left', 'right', 'top', 'bottom'];

// ---- TepuQ Kata (spelling game) -------------------------------------------
// Kata-specific config lives here next to the Gambar config so both games share
// one source of constants. Kata's runtime knobs (letter/slot size, snap
// distance, session length, ...) are stored in the kata_settings store; the
// TTS rate/pitch/volume are NOT here — Kata reuses Gambar's shared speech
// settings via src/speech.js.
//
// Since DB_VERSION 7 there is NO separate word list: TepuQ Kata reads its words
// from the shared `objects` store (the same photos and words as TepuQ Gambar)
// via the kataEnabled per-object toggle. Only kata_settings and kata_progress
// keep their own stores.

export const KATA_DB_STORES = {
  settings: 'kata_settings',
  progress: 'kata_progress',
};

export const KATA_DEFAULT_SETTINGS = {
  letterSize: 110,        // px, letter tile size (drives scatter math)
  slotSize: 120,          // px, slot size
  snapDistance: 80,       // px, magnetic-snap threshold from slot center
  sessionLength: 3,       // words per session before the Win Screen
  showDistractors: false, // MVP: only correct letters are scattered
  enableLetterSpeech: true, // speak the letter ("a!") on a correct snap
  language: 'id-ID',      // TTS locale for Kata (matches Gambar's id-ID)
};

export const KATA_DEFAULT_PROGRESS = {
  completedWords: [],     // array of word ids completed this session
  currentStreak: 0,
  totalSessions: 0,
};

// ---- TepuQ Cari (listen-and-find game) -----------------------------------
// TepuQ Cari-specific config lives next to the Gambar and Kata config so all games
// share one source of constants. The game has NO content of its own: it plays
// with the objects already switched on for TepuQ Gambar (`active`), so there
// is no per-object TepuQ Cari toggle. Its two runtime knobs live in the
// cari_settings store; the TTS rate/pitch/volume are NOT here — TepuQ Cari reuses
// Gambar's shared speech settings via src/speech.js.

export const CARI_DB_STORES = {
  settings: 'cari_settings',
};

export const CARI_DEFAULT_SETTINGS = {
  choices: 3,          // photos per round (2-4); the child taps the named one
  celebrateEvery: 5,   // correct taps between milestone celebrations (2-10)
};

// TariQ Pasang (photo puzzle) defaults. See ADR 0009.
export const PASANG_DB_STORES = {
  settings: 'pasang_settings',
};

export const PASANG_DEFAULT_SETTINGS = {
  pieces: 4,          // photo pieces per puzzle (2, 4 or 6)
  celebrateEvery: 3,  // finished puzzles between milestone celebrations (2-10)
};

// ---- TepuQ Balon (balloon pop) defaults -----------------------------------
// TepuQ Balon-specific config lives next to the other games' config. The game
// has NO content of its own: it plays with the objects already switched on for
// TepuQ Gambar (`active`), so there is no per-object TepuQ Balon toggle. Its
// runtime knobs live in the balon_settings store; the TTS rate/pitch/volume
// are NOT here — TepuQ Balon reuses Gambar's shared speech settings via
// src/speech.js. See ADR 0012.

export const BALON_DB_STORES = {
  settings: 'balon_settings',
};

export const BALON_DEFAULT_SETTINGS = {
  balloons: 5,         // balloons on screen at once (1-5)
  speed: 'normal',     // rise speed: 'normal' or 'slow' (for younger toddlers)
  celebrateEvery: 25,  // pops between milestone celebrations (2-25)
};

// ---- TepuQ Hitung (count by touching) defaults -------------------------------
// TepuQ Hitung has NO content of its own: it counts copies of the objects
// already switched on for TepuQ Gambar (`active`) that have a photo, so there
// is no per-object TepuQ Hitung toggle. Its runtime knobs live in the
// hitung_settings store; the TTS rate/pitch/volume are NOT here — TepuQ Hitung
// reuses Gambar's shared speech settings via src/speech.js. See ADR 0015.

export const HITUNG_DB_STORES = {
  settings: 'hitung_settings',
};

export const HITUNG_DEFAULT_SETTINGS = {
  countUpTo: 3,        // biggest number a round counts to: 1-10
  celebrateEvery: 5,   // counted rounds between milestone celebrations (2-10)
};

// ---- TepuQ Musik (xylophone echo) defaults -----------------------------------
// TepuQ Musik needs no content at all: its five bars are built in. Its runtime
// knobs live in the musik_settings store; the TTS rate/pitch/volume are NOT
// here — TepuQ Musik reuses Gambar's shared speech settings via src/speech.js.
// See ADR 0016.

export const MUSIK_DB_STORES = {
  settings: 'musik_settings',
};

export const MUSIK_DEFAULT_SETTINGS = {
  maxNotes: 2,         // longest tune the child echoes: 2, 3 or 4 notes
  celebrateEvery: 3,   // solved tunes between milestone celebrations (2-10)
};

// ---- TariQ Taruh (drag and place) defaults -----------------------------------
// TariQ Taruh has NO content of its own: it plays with the objects already
// switched on for TepuQ Gambar (`active`), so there is no per-object TariQ
// Taruh toggle. Its runtime knobs live in the taruh_settings store; the TTS
// rate/pitch/volume are NOT here — TariQ Taruh reuses Gambar's shared speech
// settings via src/speech.js. See ADR 0019.

export const TARUH_DB_STORES = {
  settings: 'taruh_settings',
};

export const TARUH_DEFAULT_SETTINGS = {
  places: 3,           // places the child puts things: 2 (meja & kotak) or 3 (+ kursi)
  celebrateEvery: 3,   // tidy rooms between milestone celebrations (2-10)
};

// ---- TepuQ Tubuh (find body parts) defaults -----------------------------------
// TepuQ Tubuh needs no content at all: the body parts are built in. Its runtime
// knobs live in the tubuh_settings store; the TTS rate/pitch/volume are NOT
// here — TepuQ Tubuh reuses Gambar's shared speech settings via src/speech.js.
// See ADR 0020.

export const TUBUH_DB_STORES = {
  settings: 'tubuh_settings',
};

export const TUBUH_DEFAULT_SETTINGS = {
  // The most body parts the child is asked for: 5, 8 or 10. The default is the
  // largest, so the questions grow by themselves (5 -> 8 -> 10 parts).
  parts: 10,
  celebrateEvery: 5,   // found parts between milestone celebrations (2-10)
};

// ---- TepuQ Suara (listen and match a sound) defaults -------------------------
// TepuQ Suara plays with a built-in pack of nine photos and nine sounds
// (public/assets/suara/), so it has no content store. Its one runtime knob
// lives in the suara_settings store; the TTS rate/pitch/volume are NOT here —
// TepuQ Suara reuses Gambar's shared speech settings via src/speech.js.
// See ADR 0021.

export const SUARA_DB_STORES = {
  settings: 'suara_settings',
};

export const SUARA_DEFAULT_SETTINGS = {
  celebrateEvery: 5,   // correct answers between milestone celebrations (2-10)
};

// ---- TariQ Garis (slide a car along a road) defaults ------------------------
// TariQ Garis needs no content at all: its roads are built in. Its runtime
// knobs live in the garis_settings store; the TTS rate/pitch/volume are NOT
// here — TariQ Garis reuses Gambar's shared speech settings via src/speech.js.
// See ADR 0022.

export const GARIS_DB_STORES = {
  settings: 'garis_settings',
};

export const GARIS_DEFAULT_SETTINGS = {
  width: 'lebar',      // road width: 'lebar' (wide, for the youngest) or 'sedang'
  celebrateEvery: 3,   // roads finished between milestone celebrations (2-10)
};

// ---- TariQ Bentuk (fit the shape) defaults -----------------------------------
// TariQ Bentuk needs no content at all: its three shapes are built in. Its
// runtime knobs live in the bentuk_settings store; the TTS rate/pitch/volume
// are NOT here — TariQ Bentuk reuses Gambar's shared speech settings via
// src/speech.js. See ADR 0023.

export const BENTUK_DB_STORES = {
  settings: 'bentuk_settings',
};

export const BENTUK_DEFAULT_SETTINGS = {
  shapes: 3,           // shapes per board: 2 (lingkaran & persegi) or 3 (+ segitiga)
  celebrateEvery: 3,   // boards finished between milestone celebrations (2-10)
};
