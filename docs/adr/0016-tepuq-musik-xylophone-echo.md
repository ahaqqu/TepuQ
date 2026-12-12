# ADR 0016 — TepuQ Musik: Listen to a Tune and Echo It on a Xylophone

**Status:** Accepted

**Date:** 2026-12-12

## Context

Besides numbers, the owner asked for a second learning game for 2–3 year-olds.
Listening memory and pitch are things toddlers pick up through music, and a
toy xylophone is something they already know. TepuQ Musik was chosen with
TepuQ Hitung (ADR 0015) to be built first.

## Decision

- **Five rainbow bars** — do, re, mi, sol, la — a pentatonic set, so any
  order a child touches them in sounds pleasant. A bar answers on
  **touch-down**, like TepuQ Balon's balloons, because an instrument must
  sound the instant it is touched.
- **A round is listen, then echo.** The voice says "Dengar ya…", the
  xylophone plays a short tune bar by bar, then says "Giliran kamu!". The
  child touches the same bars in order. A finished tune runs the five bars
  upward with confetti and the voice says "Hebat!".
- **A wrong bar is never punished.** It still plays its note; the voice says
  "Dengar lagi, ya!", the tune plays again, and the next bar to touch glows
  until it is touched. After 8 s without progress the next bar glows too, so
  the child is never stuck.
- **Tunes start at two notes** and grow by one for every two solved tunes, up
  to the parent's limit (2, 3 or 4). A bar never follows itself in a tune.
- **🔊 plays the tune again** and starts the turn over.
- **A milestone every X solved tunes**, personalised like every game's.
- **Parent settings, per device:** "Nada terbanyak" (2, 3 or 4, default 2) and
  "Rayakan setiap" (2–10 tunes, default 3), stored in `musik_settings`.
- **No media and no setup.** Notes are WebAudio tones (no sound files) and the
  game needs no library photo, so it works before any object is added. It
  lives at `/tepuq/musik` and is the 🎵 button on the Game Picker.

## Alternatives Considered

1. **Free play only (no tune to echo).** Rejected: fun, but it teaches
   nothing about listening; the echo is the learning, and free play is still
   there before the turn.
2. **Play an animal sound and ask for its photo.** Rejected: the starter
   library has only one animal photo.
3. **Seven bars (a full scale).** Rejected: five fat bars stay wide enough
   for a small finger on a 320 px phone; seven would not.

## Consequences

- Shares `src/play-kit/` with TepuQ Hitung (ADR 0015) and the `DB_VERSION`
  bump to 12.
- `tests/unit/musik-game-state.test.js` covers the pure rules and
  `tests/e2e/musik.spec.js` the flow, with the WebAudio notes recorded
  instead of sounded.
