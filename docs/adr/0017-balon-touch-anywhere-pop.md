# ADR 0017 — TepuQ Balon: A Balloon Pops as Soon as a Finger Reaches It

**Status:** Accepted

**Date:** 2026-12-12

## Context

TepuQ Balon (ADR 0012) was built for 2-year-olds with "no wrong answer", but
its balloons were plain buttons that popped on a `click`. That asks for a
precise tap: the finger has to go down and come up on the same balloon. A
toddler's finger slides, and after one pop the game froze for two seconds
(a small "celebrating" phase), so a swipe across the sky popped one balloon
at most.

The owner asked for it to be easier: a balloon should pop as long as a finger
is on it, a drag should pop balloons, and a tap should not be required.

## Decision

- **The sky tracks pointers** (`src/balon-game/renderer.js`). A balloon pops
  in three cases: a touch-down on it; a finger already on the screen sliding
  onto it; and a finger resting still while a balloon rises into it — the
  last one fires no pointer event, so while a pointer is down the game looks
  every frame at where the pointers are.
- **A pop no longer pauses the game.** The small celebration is confetti, the
  chime and the photo's name, and nothing else: the 'celebrating' phase is
  gone and `popBalloon()` keeps the phase at 'playing'. A replacement rises
  0.6 s later, the same delay an escaped balloon gets. So one drag pops
  several balloons, back to back.
- **The milestone celebration still pauses** (10 s, as before); touches
  during it are ignored, and the sky is cleared for good so no balloon that
  is no longer in play can float among the fresh ones.
- **Keyboard and assistive clicks still pop** (`click` with `detail === 0`).
  A real finger or mouse is handled on pointer-down, so its click must not
  pop a second time.
- **The stage uses `touch-action: none`**, so the browser neither scrolls nor
  zooms under a resting or sliding finger.

## Alternatives Considered

1. **Keep the tap and only shorten the pause.** Rejected: the precise tap is
   the hard part for a 2-year-old, not the pause.
2. **A bigger invisible hit area around each balloon.** Rejected: it still
   needs a tap, and overlapping hit areas would pop the wrong balloon.
3. **Pop anything the finger touches, sky included.** Rejected: there would
   be nothing to aim at; the balloons stay the things to pop.

## Consequences

- Pops can come fast: the chime restarts and only the newest photo's name is
  spoken, which the game already did.
- `tests/unit/balon-game-state.test.js` covers "a pop never pauses play" and
  `tests/e2e/balon.spec.js` the three ways to pop with real mouse and touch
  events (including a held drag and a resting finger).
