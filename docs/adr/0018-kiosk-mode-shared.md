# ADR 0018 — Kiosk Mode: One Shared "Hard to Leave" Way of Playing

**Status:** Accepted

**Date:** 2026-12-12

## Context

TepuQ Bebas and TepuQ Target have always been hard to leave by accident:
there is no menu button, only a long press on the top-left corner (or the
Escape key), browser shortcut keys are blocked, closing or refreshing the
page asks first, and the game plays full screen. That protection lived inside
TepuQ Gambar's own input code (`src/gambar-game/input.js` and
`mode-manager.js`), so no other game could use it. TepuQ Balon had a "‹ Menu"
button in the same corner that a toddler could tap by accident.

The owner asked for two things: TepuQ Balon should be as hard to leave as
TepuQ Bebas, and that behaviour should be reusable, so every game that has it
gives the same experience.

## Decision

- **One module owns it: `src/kiosk-mode.js`.** A game joins with three calls:
  `enterKioskMode({ onBack, isEmpty })` when it starts,
  `goKioskFullscreen()` where its play begins (inside the tap that started
  it), and `leaveKioskMode()` when it is torn down.
- **What it guarantees, identically everywhere:**
  - no menu button. The ways out are the long-press corner `#backTrigger`
    (held 1.5 s, lighting up after 0.25 s, with a buzz on phones) and the
    Escape key; pressing **M** shows the hint "Tahan lama pojok kiri atas
    untuk kembali ke menu";
  - Tab, the F keys and Ctrl/Alt/Meta combinations are blocked with the toast
    "Tombol ini dilindungi supaya tidak keluar dari permainan". The key
    listener sits on the way down (window, capture), so a blocked key never
    reaches the game's own key handler;
  - closing or refreshing the page asks first;
  - no context menu, no dragging, no wheel scrolling, no pinch zoom;
  - full screen on request, and leaving full screen is itself a way back.
- **`isEmpty` keeps the parent's door open.** While a game has nothing to
  play (its "no photos" note), the keyboard is free and the page closes
  without asking, so the note's Admin link works.
- **The games that have it today:** TepuQ Bebas, TepuQ Target and TepuQ Balon.
  TepuQ Gambar binds it with its own input; TepuQ Balon binds it in
  `initBalon()` and lost its menu button.
- **A game in kiosk mode keeps its stage below `#backTrigger`** (z-index 25)
  so the corner stays on top; TepuQ Balon's stage moved from 26 to 24.
- **The same checks run against every game.** `tests/e2e/kiosk-mode.spec.js`
  loops over the list of kiosk games, so their experience cannot drift apart.

## Alternatives Considered

1. **Copy TepuQ Bebas's code into TepuQ Balon.** Rejected: two copies of
   subtle timing code drift apart; the owner asked for one reusable behaviour.
2. **Export TepuQ Gambar's private functions and let other games call them.**
   Rejected: the caller still has to know which pieces to bind (corner, keys,
   unload prompt, full screen), which is exactly what goes wrong over time.
3. **Give TepuQ Balon the corner but keep its menu button too.** Rejected:
   the button is what a toddler taps by accident.

## Consequences

- One small behaviour change for TepuQ Bebas and TepuQ Target: the "leave
  site?" prompt no longer appears while their no-objects note is shown (the
  Admin link on it now opens without a prompt). Nothing else changed for
  them; their existing corner and Escape tests still pass through the shared
  module.
- TepuQ Balon follows the same "Layar Penuh" setting as TepuQ Bebas, so a
  parent who switched full screen off gets neither game full screen.
- A new game joins kiosk mode with three lines of code and one entry in
  `KIOSK_GAMES`; the corner is inert on the Game Picker, so nothing else in
  the shell is affected.
