# ADR 0012 — TepuQ Balon: A Balloon-Pop Game with No Failure State

**Status:** Accepted

**Date:** 2026-12-06

## Context

Every game in TepuQ & TariQ asks the child to make a choice with a right and
a wrong answer: tap anywhere (Bebas), tap the named photo (Target), find what
is spoken (Cari), place pieces (Pasang), spell letters (Kata). A 2-year-old
also loves pure cause-and-effect play — press, something joyful happens, no
way to be wrong. The shared object library (ADR 0005) already holds the
photos and names such a game needs, and the milestone celebration pattern
(ADR 0008) defines how the app celebrates the child by name.

Two decisions came from the product owner:

- A balloon that drifts past the top edge unpopped is **silently replaced** —
  no penalty, no fail state, pure cause-and-effect flow.
- The parent gets **full control**: how many balloons float at once, how fast
  they rise, and how often the milestone celebration fires.

## Decision

**TepuQ Balon ("balon" = balloon) is the eighth game on the Game Picker**,
between TepuQ Lari and TepuQ Tembak. Photo balloons drift slowly up a blue
sky; tapping a balloon pops it: confetti bursts from the tap, the success
chime plays, and the photo's name is spoken (`speakOrPlay()`). A spoken
invite ("Pecahkan balonnya!") starts the game. There is no wrong answer.

- **No content of its own.** TepuQ Balon plays with the objects switched on
  for TepuQ Gambar (`active`) that have a photo — the same pool as TepuQ Cari
  and TariQ Pasang. There is no per-object TepuQ Balon toggle. With fewer
  than one playable photo the game shows the empty state with an admin link.
- **Three parent settings** in a new "Pengaturan TepuQ Balon" admin tab:
  balloons on screen (1–5, default 5), rise speed (normal ≈12 s or slow
  ≈20 s from bottom to top), and `celebrateEvery` (2–10, default 5). They
  live in a new `balon_settings` store (DB_VERSION 11) and stay per-device:
  not synced or exported.
- **Escaped balloons cost nothing.** A balloon that drifts past the top edge
  disappears quietly and is replaced after a short delay; the pop counter
  never changes.
- **No photo repeats on screen.** Spawned photos rotate through the whole
  pool before any repeat ("putar semua", the same rotation TepuQ Cari uses),
  and the balloon count is never larger than the pool, so every balloon on
  screen carries a different photo.
- **Milestone celebration.** After every X-th pop the sky clears, confetti
  waves burst, a big overlay shows "🎉 Kamu hebat, Qila!" (the logged-in sync
  username via `fetchCurrentUser()`; "Kamu hebat!" when nobody is logged
  in), the voice says the same text and the victory fanfare follows; ten
  seconds later a fresh wave of balloons rises and the count restarts. Every
  other pop gets a small celebration (confetti from the tap point, success
  chime, the photo's name again — rapid pops keep only the newest name).
- **DOM-only, no Three.js.** Balloons are plain buttons animated with CSS
  (rise on the button, sway and pop burst on an inner wrapper so the
  transforms never overwrite each other); the renderer replaces each balloon
  when its rise animation ends. TepuQ Balon reuses the shared confetti
  canvas and the shared celebration keyframes.

## Alternatives considered

1. **A dedicated pop sound effect** (a new SFX in `public/assets/sfx/`):
   deferred. The success chime already reads as a reward, and a new SFX would
   need sourcing, re-encoding under 50 KB and a licence note in
   `docs/assets-sources.md`. Revisit later as polish.
2. **A penalty for escaped balloons** (they loop back or count against the
   child): rejected by the product owner — the game must have no fail state.
3. **Balloons that hover forever until popped**: rejected in favour of the
   rise-and-replace flow; a slowly emptying, refilling sky keeps the scene
   alive and gives the child fresh photos to choose from.
4. **A canvas/Three.js implementation** (like Lari/Tembak): rejected. Balloons
   are simple DOM buttons; the DOM keeps photos, tap targets and the shared
   confetti canvas consistent with the other in-page games.
5. **Syncing TepuQ Balon settings**: rejected for now, matching Kata, Cari
   and Pasang settings.

## Consequences

- `DB_VERSION` rises to 11: starter image URLs move to `?v=11`, so every
  device re-fetches the 17 starter images once, and an upgraded device can no
  longer open its database on the previous build (the same as every earlier
  bump).
- The Game Picker shows TepuQ Balon as its seventh button, between TepuQ Lari
  and TepuQ Tembak; `fitPickerButtonSize` already handles any count (an even
  4+4 grid on a 320×480 phone).
- The deploy smoke must cover TepuQ Balon (ADR 0004 rule: every game gets a
  smoke).

## Related

- ADR 0002 — the multi-game shell and Game Picker.
- ADR 0005 — the shared word/photo library TepuQ Balon plays with.
- ADR 0008 — the named milestone celebration TepuQ Balon mirrors.
- ADR 0011 — the flat Game Picker.

## Amendment — 2026-12-13: Celebrate every 25 pops

Five pops was too often: with one drag popping several balloons, the big
milestone kept interrupting play. The owner asked for the milestone every 25
pops, so `celebrateEvery` defaults to 25 and the parent range widens to 2–25
(the admin input, the form clamp and `effectiveCelebrateEvery` all follow).
The decision above keeps its original numbers as the record of how Balon
first shipped.
