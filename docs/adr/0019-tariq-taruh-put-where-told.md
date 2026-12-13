# ADR 0019 — TariQ Taruh: Put the Photo Where the Voice Says

**Status:** Accepted

**Date:** 2026-12-13

## Context

The shell's learning games stop at recognising a spoken name (TepuQ Cari),
counting copies (TepuQ Hitung) and echoing a tune (TepuQ Musik); none of them
asks the child to understand a whole spoken command. The research behind the
new games (`docs/research/toddler-learning-games.md`, §7.1) points at the
Indonesian standard for 2–3-year-olds (STPPA) and the KPSP 36-month check: a
child of this age should follow a simple command with a place word —
"Taruh bola di atas meja." — and no game practised it. "Taruh" means *put*.

## Decision

- **A room, a shelf, one command.** The stage shows a room with a table, an
  open box and a chair; one photo from the family library waits on a shelf;
  the voice says where it goes (di atas meja, di dalam kotak, di bawah
  kursi) and the child drags it there. It lands and stays, and the voice
  names what happened ("Bola di atas meja! Hebat!").
- **Only the asked place counts; everything else is a silent return.** This
  follows the research rule "never wrong": a photo released anywhere but the
  asked place glides back to the shelf without a sound, and the command is
  said again — there is no "wrong" sound and the child is never stuck. The
  speaker button and a plain tap on the photo repeat the command; after
  8 seconds without progress the asked place pulses.
- **The shared drag engine, without its snap slots.** The drag goes through
  `src/kata-game/drag-engine.js` with slide-to-grab (the toddler drag rule
  of TariQ Kata and TariQ Pasang, ADR 0003): touching empty space and
  sliding onto the photo picks it up. The engine's snap slots are not used —
  every release comes back through its `onReject` and the game decides where
  the photo landed, so the whole furniture column counts as the target.
- **Every place is asked for twice per room.** When the last photo lands,
  the tidy room dances ("Rapi sekali!") and the next room starts. Rooms 1–4
  use two places (table and box); the chair joins from room 5 when the
  parent allows three places ("Tempat", 2 or 3).
- **No content of its own.** It moves the photos the parent switched on
  (`active`) that have a picture — the same pool as TepuQ Cari, TariQ
  Pasang, TepuQ Balon and TepuQ Hitung — so a parent curates the library
  once. With no usable photo it shows the play kit's empty state and the
  back button still works.
- **Small footprint.** Two settings live in `taruh_settings` ("Tempat" and
  "Rayakan Setiap", tidy rooms between milestone celebrations, default 3);
  TTS reuses Gambar's shared speech settings; the game joins with
  `initTaruh(objects, settings, speechSettings)` / `destroyTaruh()` and
  exposes `window.__taruhState` for the E2E tests. It plays on the shared
  play kit (`src/play-kit/`) and does not use kiosk mode — it has the play
  kit's back button.

## Alternatives Considered

1. **A wrong drop plays a "boing" like TariQ Pasang.** Rejected: the
   research rule for this age is "never wrong"; a photo gliding back
   silently keeps the child moving without a fail state.
2. **Free placement anywhere on the furniture.** Rejected: the game teaches
   one command at a time; only landing on the asked place — and staying
   there — is the feedback that the command was understood.
3. **Its own content pack.** Rejected: every other photo game plays with
   the shared library, so a parent curates photos once for all of them.

## Consequences

- The Game Picker now shows twelve buttons; measured on the suite's
  viewports they still fit without scrolling (71 px on a 320x480 phone,
  94 px on 360x640, 89 px on 667x375) and only a 320x420 screen scrolls.
- The two new settings stores bump `tepuq_db` to `DB_VERSION` 13.
- The play kit (`src/play-kit/`) is now shared by four games (TepuQ Hitung,
  TepuQ Musik, TariQ Taruh, TepuQ Tubuh).
- `tests/unit/taruh-game-state.test.js` and `tests/e2e/taruh.spec.js` cover
  the rooms, the silent return and the milestone; the admin gained the
  "Pengaturan TariQ Taruh" tab (`src/taruh-admin/`) and the styles gained
  `src/styles/taruh.css`, scoped under `#taruhStage`.
