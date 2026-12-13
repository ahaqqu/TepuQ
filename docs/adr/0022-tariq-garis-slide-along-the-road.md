# ADR 0022 — TariQ Garis: Slide the Car Along the Road

**Status:** Accepted

**Date:** 2026-12-13

## Context

Holding a pencil starts with big movements: scribbling, then a line down, a
line across, a zigzag and at last a circle. No game in the shell trained a
continuous, controlled slide — TariQ Kata, Pasang and Taruh all pick
something up and drop it. The research behind the new games
(`docs/research/toddler-learning-games.md`, §7.5) recommends tracing a wide
road with a finger, and a scribble pad as a mess-free place to scribble.
"Garis" means *line*.

## Decision

- **A road from a car to a house.** The child slides a finger along the road;
  the car follows it and paints a rainbow trail. At the house the windows
  light up, a two-tone car horn sounds (WebAudio notes, no sound file) and
  the voice says "Sampai! Hebat!". Then the next road comes.
- **The car follows the road, not the finger.** A road is a polyline in
  pixels (`src/garis-game/path.js`). The car's progress is the nearest point
  on the road ahead of it, and only while the finger is over the road (half
  the road's width plus 8 px) and within reach — one road width, plus however
  far the finger just moved, so a fresh touch can never pull the car further
  than one road width. The car never goes back.
- **Nothing can go wrong.** Lifting the finger or drifting off the road only
  stops the car, which stays where it is. A ghost car drives the first road
  once, and shows the rest of the way again after 8 seconds without progress
  (from wherever the car is) while the car pulses. Any touch ends the ghost's
  run at once.
- **Only the finger that holds the road drives.** A second finger changes
  nothing while the first is on the road. A finger that has slid off the road
  gives way to the next touch, so a palm resting beside the road never blocks
  the finger that slides along it. A continuous slide cannot wait for a lift
  the way the pick-and-drop games do, so "toddler fingers come in multiples"
  is answered by holding the road instead.
- **The roads grow in the order children learn the strokes.** Turun, ke
  samping, zigzag, gelombang (a wave) and lingkaran (a circle), each twice in
  a row; then a shuffled rotation of longer roads (lekuk, ular, zigzag,
  gelombang, lingkaran), never the same road twice in a row. On a screen held
  sideways a road is turned a quarter turn so it runs along the long side; the
  circle keeps its proportions and may be driven either way round — the first
  touch that can only work one way decides.
- **The scribble pad.** The crayon button swaps the road for a canvas where
  every finger paints its own rainbow line; the sponge wipes it all.
- **Two parent settings.** `garis_settings` holds "Lebar Jalan" (`lebar`, 20 %
  of the play area's shorter side and at most 110 px, or `sedang`, 13 %) and
  "Rayakan Setiap" (roads between milestone celebrations, 2-10, default 3).
- **The maths is pure and tested.** `path.js` (the shapes and how a point on
  the screen maps onto a road) and `game-state.js` (which road comes next,
  how the car follows, when the hint and the milestone come) have no DOM and
  no timers; `index.js` owns pointers, speech and rendering. The game needs
  no photo, so it is never empty. It joins with `initGaris(settings,
  speechSettings)` / `destroyGaris()`, exposes `window.__garisState` for the
  E2E tests and plays on the shared play kit with its back button (no kiosk
  mode).

## Alternatives Considered

1. **The car follows the finger (snap to it).** Rejected: nothing is
   controlled, the car can be dragged anywhere, and the road is decoration.
   Following the road lets the car wait when the finger is off it.
2. **Lift-based selection like TariQ Taruh and Pasang.** Rejected: the action
   is a continuous slide with nothing to pick up or drop. Holding the road
   replaces "only the finger that lifts counts".
3. **Only the first finger on the screen drives** (the first draft).
   Rejected: a toddler's palm usually lands first, and it would have blocked
   the game until it lifted.
4. **The voice says "Tuuut!".** Replaced by a WebAudio horn followed by the
   voice: speech cannot make a horn sound.
5. **SVG motion paths, Canvas tracing or a library for the road.** Rejected:
   about 125 lines of plain polyline maths do it and can be unit tested
   without a DOM.

## Consequences

- The Game Picker shows fourteen buttons (with TepuQ Suara, ADR 0021), with
  TariQ Garis after TepuQ Musik and before the listen-and-drag games.
- The two settings stores of this batch bump `tepuq_db` to `DB_VERSION` 14.
- The play kit (`src/play-kit/`) is now shared by six games.
- `tests/unit/garis-path.test.js`, `tests/unit/garis-game-state.test.js` and
  `tests/e2e/garis.spec.js` cover the road maths, the finger rules, the
  roads, the hint, the pad and the milestone; the admin gained the
  "Pengaturan TariQ Garis" tab (`src/garis-admin/`) and the styles gained
  `src/styles/garis.css`, scoped under `#garisStage`.
- Two things found while verifying are worth remembering. The play kit hides
  the play area while the stage's phase is `milestone`, so the game sets that
  phase only when the celebration starts (setting it at arrival blanked the
  scene for 2.7 s on every third road). And a `<canvas>` keeps its 300 x 150
  size when only `left` and `right` are given, so the pad's width and height
  are worked out in CSS and its bitmap is sized when it shows.
