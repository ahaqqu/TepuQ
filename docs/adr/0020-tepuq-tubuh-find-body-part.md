# ADR 0020 — TepuQ Tubuh: Find the Body Part on the Mascot

**Status:** Accepted

**Date:** 2026-12-13

## Context

Finding body parts is one of the first things a 2-year-old is expected to
do: the KPSP 24-month check looks for it, and the CDC two-year milestone says
a child "points to at least two body parts". None of the shell's games
practised finding or naming body parts. The research behind the new games
(`docs/research/toddler-learning-games.md`, §7.2) recommends a
touch-the-body-part game on a friendly character where every touch gets an
answer. "Tubuh" means *body*.

## Decision

- **One big mascot fills the stage.** A brown bear drawn as a single inline
  SVG (no image files) fills the stage, and the voice asks "Mana hidung?".
  The child lifts a finger on the nose: it honks, "Hidung! Hebat!", and the
  next question comes.
- **All ten parts are visible and reactive from the start.** This follows
  the research rule "every touch teaches": mata, hidung, mulut, telinga,
  tangan, kaki, rambut, perut, lutut and pipi are all on the mascot and each
  reacts when touched — eyes blink, ears wiggle, hands wave, feet kick, the
  belly jiggles — each with its own little WebAudio motif (no sound files).
  The questions start with five parts and grow by three after every six
  parts found, up to the parent's limit ("Jumlah Bagian", 5, 8 or 10;
  default 10, so the questions grow by themselves).
- **Never wrong.** A lift on any other part only makes that part react and
  names it ("Telinga."), then the question repeats — never a punishment.
  After two such lifts or 8 seconds without progress the asked part pulses
  and the question is said again. Empty space does nothing.
- **Lift-based single-finger selection.** The part is found where the finger
  lifts and only when it is the only finger down (the TepuQ Cari rule,
  `src/play-kit/selection.js`): touching empty space and sliding onto the
  part works, and a second finger already resting on the screen selects
  nothing.
- **Nearest-centre hit resolution keeps targets big.** Each part has an
  invisible, larger hit shape (about 75–125 px on a phone); neighbouring
  hit shapes overlap a little and the part whose centre is nearest wins
  (`partAt` in the renderer), so a small finger never lands "between" parts.
- **No content needed.** It needs no photo, so it is never empty. Two
  settings live in `tubuh_settings` ("Jumlah Bagian" and "Rayakan Setiap",
  found parts between milestone celebrations, default 5); the game joins
  with `initTubuh(settings, speechSettings)` / `destroyTubuh()` and exposes
  `window.__tubuhState` for the E2E tests. It plays on the shared play kit
  (`src/play-kit/`) and does not use kiosk mode — it has the play kit's
  back button.

## Alternatives Considered

1. **Only the asked part reacts; other parts ignore the finger.** Rejected:
   a silent touch teaches nothing — every touch answers, so all parts stay
   reactive and named.
2. **Reveal parts one at a time (draw only the asked part).** Rejected: the
   child should explore the whole body; the questions grow instead, which
   keeps the stage stable while the game gets harder.
3. **Hit shapes exactly the size of the drawing.** Rejected: a toddler's
   finger lands between two parts; overlapping enlarged hit shapes with
   nearest-centre resolution keep every target at least ~75 px on a phone.

## Consequences

- The Game Picker now shows twelve buttons; measured on the suite's
  viewports they still fit without scrolling (71 px on a 320x480 phone,
  94 px on 360x640, 89 px on 667x375) and only a 320x420 screen scrolls.
- The two new settings stores bump `tepuq_db` to `DB_VERSION` 13.
- The play kit (`src/play-kit/`) is now shared by four games (TepuQ Hitung,
  TepuQ Musik, TariQ Taruh, TepuQ Tubuh).
- `tests/unit/tubuh-game-state.test.js` and `tests/e2e/tubuh.spec.js` cover
  the questions, the growth and the milestone; the admin gained the
  "Pengaturan TepuQ Tubuh" tab (`src/tubuh-admin/`) and the styles gained
  `src/styles/tubuh.css`, scoped under `#tubuhStage`.
