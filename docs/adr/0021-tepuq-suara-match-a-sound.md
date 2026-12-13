# ADR 0021 — TepuQ Suara: Match a Sound to Its Photo

**Status:** Accepted

**Date:** 2026-12-13

## Context

Telling sounds apart and knowing what makes them is an early listening
skill, and no game in the shell practised it: TepuQ Cari and TepuQ Tubuh
name things, but nothing asks the child to listen first. The research behind
the new games (`docs/research/toddler-learning-games.md`, §7.4) recommends a
sound-matching game where every touch answers. "Suara" means *sound*. A
sound game needs real sound effects — animal calls, horns, bells — which the
browser's speech cannot say, so it is the first game with its own media pack.

## Decision

- **TepuQ Cari's loop with a sound in place of a name.** The voice says
  "Dengar!", the asked clip plays and three photos pop in. The child lifts a
  finger on the right one: it answers with its sound, confetti, the chime and
  "<Nama>! Hebat!", then a quiet beat of 1.5 s is left for the child to copy
  the sound before the next round.
- **A built-in pack of nine.** Six animals (kucing, anjing, sapi, ayam, bebek,
  katak) and three vehicles (mobil, sepeda, kereta api), each with one CC0
  photo (WebP) and one CC0 sound clip (mono MP3) under `public/assets/suara/`,
  every file under 50 KB, all logged in `docs/assets-sources.md`. The files
  are plain root-absolute URLs with `?v=<DB_VERSION>`, so changing one follows
  the starter-asset cache-busting rule.
- **Audio never blocks the game.** One `HTMLAudioElement` per clip, unlocked
  on the picker tap (every clip is started muted for a moment, which also
  loads them all). The loop is driven by timers from each clip's nominal
  length, never by a clip's `ended` event, so a clip that fails to play costs
  nothing but its sound.
- **Never wrong.** A lift on another photo plays that photo's own clip and
  the voice names it ("Anjing."), then the asked clip replays. Nothing is
  lost. After two such lifts, or 8 seconds without one, the asked photo pulses
  and its sound plays again; the speaker button replays it any time.
- **Lift-based single-finger selection.** The photo is chosen where the finger
  lifts and only as the only finger down (the TepuQ Cari rule,
  `src/play-kit/selection.js`): touching empty space and sliding onto the
  photo works, and a resting palm or a second finger selects nothing.
- **It grows by itself.** The sound rotates through the whole pack before any
  repeat and is never the same twice in a row. The first six rounds put the
  other kind next to it (a moo between a horn and a bell); from the seventh
  round on the other two photos are of the same kind (a meow between a bark
  and a cluck).
- **One parent setting.** `suara_settings` holds "Rayakan Setiap", found
  sounds between milestone celebrations (2-10, default 5). The game joins
  with `initSuara(settings, speechSettings)` / `destroySuara()`, exposes
  `window.__suaraState` for the E2E tests, plays on the shared play kit and
  has the play kit's back button (no kiosk mode).
- **Not built yet:** the "Rekam suara" slot in the object editor and playing
  with the family's own photos (the research doc's "Later" ideas).

## Alternatives Considered

1. **Play with the family's own library objects from the start.** Rejected:
   that needs a recorded sound for every object, and a game that is empty
   until a parent records nine clips is not a default that works. The CC0
   pack plays at once; recorded sounds can join later.
2. **Act on touch-down, like TepuQ Balon.** Rejected: this is a
   listen-and-find game with three targets, so the choice has to be accurate;
   the lift rule lets a finger slide onto the photo and ignores a resting
   palm, as in TepuQ Cari and TepuQ Tubuh.
3. **Wait for each clip to end before the voice speaks.** Rejected: a clip
   that is blocked or fails to load would stall the round. Timers keep the
   game moving whatever the audio does.
4. **A "wrong" sound for another photo.** Rejected: every touch teaches. The
   other photo answers with its own sound and name.

## Consequences

- The Game Picker shows fourteen buttons (with TariQ Garis, ADR 0022), with
  TepuQ Suara after TepuQ Cari in the listen-and-find group. Measured on the
  suite's viewports the buttons still fit without scrolling (62 px on a
  320x480 phone, 84 px on 360x640, 89 px on 375x667, 74 px on 667x375); only a
  320x420 screen scrolls. Fourteen no longer fit four per row on a 320 px
  wide screen with the usual gap, so screens up to 340 px wide use a tighter
  column gap (`src/styles/kata.css`).
- The two settings stores of this batch bump `tepuq_db` to `DB_VERSION` 14.
- The pack adds about 320 KB of CC0 media (234 KB of photos, 88 KB of
  clips). The clips are all fetched when the game starts (the muted unlock
  loads them); each photo is fetched with its first round.
- The play kit (`src/play-kit/`) is now shared by six games (TepuQ Hitung,
  TepuQ Musik, TariQ Taruh, TepuQ Tubuh, TepuQ Suara, TariQ Garis).
- `tests/unit/suara-game-state.test.js` and `tests/e2e/suara.spec.js` cover
  the rotation, the boards, the taps and the milestone; the admin gained the
  "Pengaturan TepuQ Suara" tab (`src/suara-admin/`) and the styles gained
  `src/styles/suara.css`, scoped under `#suaraStage`.
- A lesson for every play-kit game, learned here: the play kit hides the
  play area while the stage's phase is `milestone`, so a game that waits
  before its celebration must set that phase only when the celebration
  starts. Setting it at the moment of success blanked the board for about
  2.7 s on every fifth answer.
