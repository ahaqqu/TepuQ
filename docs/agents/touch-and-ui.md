# Touch input and UI rules

On-demand reference for changes to input handlers, interactive UI, Game Picker
layout, or CSS.

## Tap / click must work on mobile

During development, whenever adding or changing interactive elements (links,
buttons, forms, inputs) on the main page, ensure taps still work on mobile. The
game's input handlers can silently break mobile taps.

**The trap:** `src/gambar-game/input.js`'s `onTouchStart` calls
`e.preventDefault()`. On mobile, `preventDefault()` on `touchstart` cancels the
browser's synthetic `click` and blocks input focus — any element that relies on
native clicks (links, forms, buttons) stops working while those handlers run.
TepuQ Gambar's handlers are only bound while TepuQ Bebas or TepuQ Target is
running, so the Game Picker is safe; the one native control inside the game is
the Admin link of the empty state ("Belum ada objek").

**Development rules (follow when touching `input.js` or adding interactive UI):**

1. Do **not** call `e.preventDefault()` while `#emptyState` is visible, so its
   Admin link keeps its native tap. Let normal UI interactions (links, form
   inputs, submit buttons) work natively. The Escape and context-menu handlers
   are the exception — neither can activate the link, so they may
   `preventDefault()` regardless.
2. Skip `INPUT`, `TEXTAREA`, and `SELECT` targets entirely so typing/focus is
   never blocked.
3. Keep `e.preventDefault()` only for actual gameplay touches (a mode is running
   and the empty state is hidden).
4. Touch on the `#backTrigger` is handled separately with its own listeners — do
   not rely on the document-level handler for it. The corner sits above the Game
   Picker, so it has `pointer-events: none` and only takes touches while a game
   is in kiosk mode and `enterKioskMode()` (`src/kiosk-mode.js`) has given it the
   `armed` class; keep it that way or it swallows taps on picker buttons. A
   kiosk-mode game keeps its stage below the corner's z-index (25) — TepuQ
   Balon's sits at 24.
5. Every game input handler must early-return when
   `document.body.classList.contains('admin')` — check
   `onTouchStart`/`onPointerDown`/`onKeyDown` guards.
6. Before finishing, verify at least the Admin link (`⚙️ Admin`), the
   username/password inputs and a picker button are tappable on a phone-sized
   viewport, and the Admin link of the empty state too
   (`tests/e2e/game-picker.spec.js` does all of these with real taps).

Current correct behavior lives in `onTouchStart` in `src/gambar-game/input.js`.
If you restructure the input handlers, keep these rules.

## Toddler finger contract

Toddlers rest a palm or a second finger on the screen while poking with another
finger, and their fingers slide. The full per-game behavior is in
[`game-contracts.md`](game-contracts.md). The shared rules are:

- Lift-based actions act when the finger is LIFTED, where it lifted, and never
  while another finger is already down.
- Dragging uses the shared drag engine with slide-to-grab.
- Touch-down games act immediately by design; do not "fix" them into lift-based
  games without a product decision.
- A continuous tracing game must choose one driving finger and let a finger that
  leaves the path give way to the next touch.

## CSS structure

Styles live in `src/styles/` and are imported through `src/styles/main.css`:

- `base.css` — reset, loader, shared utilities, toast message.
- `gameplay.css` — structural game CSS: layout, sizing, touch/keyboard behavior,
  hit areas, functional animations, card/particle shells, hints.
- `theme.css` — visual styling: colors, gradients, decorative background
  effects, Game Picker button look, hover/focus states. Safe to override or swap
  without breaking gameplay.
- `admin.css` — admin UI layout and components (shared admin + per-game tabs).
- `kata.css` — TariQ Kata gameplay styling (stage, slots, tiles, photo, win
  screen), and the Game Picker's spacing and button size (`--pick`).
- `cari.css` — TepuQ Cari gameplay styling (speaker button, photo board,
  celebration overlay, empty state).
- `pasang.css` — TariQ Pasang gameplay styling (guide picture, pieces, tray,
  celebration overlay, empty state).
- `balon.css` — TepuQ Balon gameplay styling (sky, balloons, rise/sway/pop
  animations, celebration overlay, empty state; no menu button, the game plays in
  kiosk mode).
- `play-kit.css` — shared stage furniture for the play-kit games (TepuQ Hitung,
  TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis): stage, back
  and replay buttons, play area, milestone celebration, empty state.
- `hitung.css` — TepuQ Hitung gameplay styling (counting row, photo copies),
  scoped under `#hitungStage`.
- `musik.css` — TepuQ Musik gameplay styling (rainbow bars, the note, the glow),
  scoped under `#musikStage`.
- `taruh.css` — TariQ Taruh gameplay styling (room, furniture, shelf, photo),
  scoped under `#taruhStage`.
- `tubuh.css` — TepuQ Tubuh gameplay styling (mascot, part reactions, hint),
  scoped under `#tubuhStage`.
- `suara.css` — TepuQ Suara gameplay styling (photo board, card reactions, hint),
  scoped under `#suaraStage`.
- `garis.css` — TariQ Garis gameplay styling (the SVG scene: road, rainbow trail,
  car, house; the tools; the scribble pad), scoped under `#garisStage`.
- `src/lari-game/styles.css` — TepuQ Lari gameplay styling, scoped under
  `#lariStage` so it cannot leak into the shared shell. Imported by
  `src/lari-game/index.js`.

When changing styling, prefer editing `theme.css`. When changing game behavior
that relies on layout or animations, edit `gameplay.css`.
