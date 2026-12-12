# ADR 0014 — Game Picker Buttons Never Shrink Below a Finger

**Status:** Accepted

**Date:** 2026-12-12

## Context

The Game Picker shows one square button per game. `fitPickerButtonSize()` in
`src/game-picker-layout.js` finds the largest square that fits the free room
for every possible number of buttons per row (ADR 0011). That maths always
produces a size, however many buttons there are — and with TepuQ Hitung and
TepuQ Musik the menu grew from eight buttons to ten. On a short phone the
largest square that still fits everything can drop below what a toddler's
finger can hit; touch-target guidance starts at roughly 2 cm × 2 cm
(Nielsen Norman Group, which for this layout was set at 60 px).

## Decision

- **A floor, not a guess.** `PICKER_MIN_BUTTON = 60` (px) is exported from
  `src/game-picker-layout.js` and is the single source of the smallest picker
  button.
- **`fitPickerButtonSize()` takes `minSize`** (default 1, so every existing
  result is unchanged). When no arrangement reaches `minSize`, it returns the
  floor size, the widest row that still fits the width (so the fewest rows
  have to scroll), and `overflows: true`.
- **The grid scrolls instead of shrinking.** `fitPickerButtons()` in
  `src/game-picker.js` passes the floor. When the result overflows, it gives
  `.mode-buttons` the free height as its `max-height` and the class
  `mode-buttons--scroll`: the grid starts at the top, scrolls vertically, hides
  its scrollbar, and keeps its pulsed buttons from being clipped at the sides.
  The page itself never scrolls, and the login box and the Admin link stay
  where they were, uncovered.
- **Nothing changes on a screen where everything fits.**

## Alternatives Considered

1. **Let the buttons shrink as before.** Rejected: ten buttons on a 320×420
   screen would be 53 px — too small for a small finger, and the whole point
   of the menu is that a toddler can pick a game alone.
2. **Drop the one-line description under each name to gain room.** Rejected:
   the descriptions are how a parent tells the games apart; the scroll only
   happens on very short screens.
3. **Two pages of buttons.** Rejected: it brings back a second menu level,
   which ADR 0011 removed on purpose.

## Consequences

- Measured in a real browser with ten buttons: 61 px at 320×440, 72 px at
  320×480, 94 px at 667×375 and 233 px at 1280×800 — every screen from 320×440
  up shows all ten buttons without scrolling. The grid first scrolls at
  320×420, where the buttons stay at 60 px in four rows.
- `tests/unit/game-picker-layout.test.js` covers the floor, and
  `tests/e2e/game-picker.spec.js` checks ten square buttons of at least 60 px
  on nine screens plus the rotation, and the scrolling grid on 320×420.
- A game added later needs no layout work: the maths and the scroll fallback
  adapt on their own.
