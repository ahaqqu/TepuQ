# ADR 0011 — A Flat Game Picker: TepuQ Bebas and TepuQ Target on the Main Menu

**Status:** Accepted

**Date:** 2026-12-06

## Context

The Game Picker listed "TepuQ Gambar" as one game. Picking it opened a second
menu (the mode picker) that offered the two play modes, TepuQ Bebas and TepuQ
Target, with a "‹ Pilih Game" button to go back. For a toddler that is one
menu too many: every visit to the photo-card game needed two taps, and the
second menu was a place to get lost in.

The second menu also carried extras of its own: background demo cards, a
spoken intro when the pointer rested on a button, the last played mode
remembered in `sessionStorage`, a note about leaving fullscreen, and its own
layout rules.

## Decision

- **Seven entries on one menu.** TepuQ Bebas and TepuQ Target replace TepuQ
  Gambar on the Game Picker, ahead of TepuQ Cari, TariQ Pasang, TariQ Kata,
  TepuQ Lari and TepuQ Tembak. One tap starts the mode. No screen in the app
  has a second menu level.
- **TepuQ Gambar is still one game with two modes.** `mode-manager.js` keeps
  `startMode(mode)`; `initGame(state, mode)` starts a mode straight away.
  The parent's setting of which modes are on still counts: when only one of
  the two is switched on, the other one has no button.
- **Leaving a mode returns to the Game Picker.** The Escape key, the
  long-press on the top-left corner and leaving fullscreen all end in
  `backToGamePicker()`, which dispatches `tepuq:gambar-back-to-menu`. The
  Game Picker listens for that event and tears the game down (the same
  pattern as TariQ Kata's back button, so there is no circular import). The
  call is harmless when it happens twice for one gesture, which it can: the
  back trigger exits fullscreen first, and leaving fullscreen is itself a
  reason to go back.
- **Buttons are sized by maths, not by breakpoints.** A pure function,
  `fitPickerButtonSize()` in `src/game-picker-layout.js`, returns the
  largest square that fits for every possible number of buttons per row.
  `game-picker.js` measures the free room in the DOM — the picker's width,
  and the height between the title and the login box, above the Admin link —
  and writes the size to the CSS variable `--pick`; the stylesheet derives
  every inner size from it. It runs when the picker is shown and whenever the
  window is resized. When two arrangements allow the same size, the one with
  the fullest last row wins, so the menu looks even (4 + 3, never 6 + 1).
- **The long-press corner is inert when nobody listens.** `#backTrigger` is
  an invisible square in the top-left corner that sits above the Game
  Picker. It has `pointer-events: none` and takes touches only while
  TepuQ Gambar's input binding has given it the `armed` class.
- **Removed with the second menu:** the demo cards (`demo.js` and
  `buildDemoCard()`), the hover intro speech, the remembered last mode
  (`tepuq-mode`), the fullscreen note and the fullscreen exit hint, and the
  HTML and CSS that belonged to them.

## Alternatives considered

1. **Keep one "TepuQ Gambar" button that starts the last played mode, with a
   small switch inside the game.** Rejected: the parent would have to find
   that switch, and a mode the child wants would be hidden.
2. **Fixed button sizes per breakpoint.** Rejected: seven buttons must fit
   from a 320x480 phone to a desktop window, and the free room depends on the
   title, the login box and the footer, so it has to be measured.
3. **Leave the long-press corner as it was.** Rejected: with wider rows of
   buttons, a button can sit under that invisible square and stop answering
   taps in that corner.

## Consequences

- One tap fewer to reach TepuQ Bebas or TepuQ Target, and no screen to get
  lost in between the games.
- Button sizes (px), measured in a real browser. Before: six buttons at a
  fixed 34vmin. After: seven buttons fitted to the screen.

  | Screen | Before | After | Rows |
  |---|---|---|---|
  | 320x480 | 109 | 81 | 3 + 3 + 1 |
  | 360x640 | 123 | 109 | 2 + 2 + 2 + 1 |
  | 375x667 | 128 | 115 | 2 + 2 + 2 + 1 |
  | 390x844 | 133 | 132 | 2 + 2 + 2 + 1 |
  | 412x915 | 140 | 140 | 2 + 2 + 2 + 1 |
  | 667x375 (sideways) | 94 | 93 | 4 + 3 |
  | 768x1024 | 261 | 230 | 3 + 3 + 1 |
  | 844x390 (sideways) | 120 | 109 | 4 + 3 |
  | 960x540 | 184 | 167 | 4 + 3 |
  | 1024x768 | 261 | 232 | 4 + 3 |
  | 1280x720 | 245 | 236 | 4 + 3 |
  | 1920x1080 | 367 | 367 | 4 + 3 |

  Modern phones keep the size they had; the smallest phones and the tablets
  give up some size to the seventh button. On every screen all seven buttons
  are on screen, the same size, and cover neither each other, the title, the
  login box nor the Admin link.
- The empty state's Admin link now works with a real tap on a phone: TepuQ
  Gambar's input handlers no longer cancel touches while the empty state is
  shown.
- The demo cards and the spoken intro of the old menu are gone.
- The Escape key returns to the Game Picker without leaving fullscreen (as it
  did before, to the second menu); the long-press corner leaves fullscreen
  first.

## Related

- ADR 0002 — the Game Picker as the top-level menu. Its second menu level is
  the one this record removes.
