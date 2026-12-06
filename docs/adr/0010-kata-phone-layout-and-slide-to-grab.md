# ADR 0010 — TariQ Kata: Phone Layout and Slide-to-Grab in the Shared Drag Engine

**Status:** Accepted

**Date:** 2026-12-06

## Context

TariQ Kata was laid out desktop-first. On phones (shorter screen edge under
600 px) the letter tiles were forced to the size of the target slots, so
every word came out with 78 px tiles — too small for a toddler's finger —
and on a phone held sideways the letters spilled out of the letter area
while the target row was cut off. The causes were structural: the tile size
was derived from the slot size, the two-row target row plus the photo left
little height for the letters, the tile fit was measured one frame too
early, and half a tile of padding was wasted.

A second problem was the grab itself. A toddler's first touch often misses
the letter, but until now a drag only started when the press began on the
letter itself — a missed touch did nothing at all.

## Decision

- **A pure phone layout module.** `src/kata-game/layout.js`
  (`isPhoneViewport()`, `computePhoneLayout()`) computes letter, target and
  photo sizes together, below a breakpoint of 600 px on the shorter screen
  edge. Targets stay on one row while a slot is at least 36 px and never
  take more than a fifth of the stage height; letters take the largest size
  up to 1.3 × the parent's letter size that fits in centred lines (the
  first line starts to the right of the "‹ Menu" button); the photo gives
  up height only when the letters would otherwise shrink, and never goes
  below 96 px. The letter area's CSS minimum height (22vmin) is part of the
  budget: when the maths would leave the area shorter than that, the photo
  gives up the difference so the target row stays on screen.
- **The renderer applies the layout through CSS.** `renderer.js` sets the
  four variables `--kata-slot-size`, `--kata-tile-size`, `--kata-photo-h`
  and `--kata-placed-scale`, and passes ready-made positions to
  `scatterLetters(..., { cells })` in `slots.js`, so the computed sizes —
  not CSS guesswork — decide where every tile lands.
- **A placed letter shrinks towards its target with no transition.** A
  transitioning transform on the placed tile would skew the drag engine's
  snap measurements, so the shrink is immediate.
- **Slide-to-grab is an opt-in option of the shared drag engine.**
  `bindDrag()` in `src/kata-game/drag-engine.js` accepts `slideGrab: true`
  (with an optional `slideArea`, default = the drag container). A press on
  empty space inside the slide area that slides onto a tile picks up the
  first unplaced tile it touches; from then on it is a normal drag and the
  tile follows the finger with the offset it had when picked up. Only one
  tile is picked up per press, `.placed` tiles are never picked up, real
  controls (`button, a, input, select, textarea`) keep their normal tap,
  and the drag is tracked on `window` so it works even when the browser
  refuses pointer capture. Only one tile is dragged at a time: while a tile
  is being dragged, a second finger pressing another tile does not start a
  second drag.
- **Two slide areas.** TariQ Kata uses the whole stage as its slide area;
  TariQ Pasang turns `slideGrab` on in `bindPieceDrags()`
  (`src/pasang-game/index.js`) with its play area — the only element there
  with `touch-action: none`.

## Alternatives considered

1. **CSS-only sizing** (media queries scaling the tiles): rejected. Letter,
   photo and target sizes depend on each other, so they must be computed,
   not declared.
2. **A transform transition on all tiles**: rejected. A transitioning
   transform would skew the drag engine's snap measurements.
3. **The Pasang stage as its slide area**: rejected. Only the play area has
   `touch-action: none`; elsewhere pull-to-refresh could cancel the slide.
4. **Relying on pointer capture**: rejected. iOS Safari can refuse it, so
   the drag is tracked on `window` instead.

## Consequences

- Measured on common phones, 3–6-letter words now get letter boxes of
  109–143 px (font about 78–103 px) instead of 78 px; the target row is
  always on screen and nothing sits under the Menu button.
- Tablets and desktops (shorter edge 600 px or more) keep exactly the
  previous sizing.
- Both drag games now share the same gesture: touch empty space, slide onto
  a tile or piece, and it follows the finger.
- On short sideways screens (360–375 px high) a 7-letter word gets letters of
  about 69 px — the most that fits on one line beside the Menu button.
- Escape hatches, never reached for words of up to 12 letters on the tested
  phone sizes: when no letter size down to 48 px fits, the layout returns
  48 px; when a target row cannot fit even at 36 px, it stays at 36 px.

## Related

- ADR 0003 — the per-game Kata settings holding the parent's letter size.
- ADR 0009 — TariQ Pasang, the other game sharing the drag engine.
