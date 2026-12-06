# ADR 0009 — TariQ Pasang: A Drag-and-Assemble Photo Puzzle on the Shared Library

**Status:** Accepted

**Date:** 2026-12-06

## Context

TepuQ & TariQ had five games. TepuQ Gambar teaches the child to *recognise*
a photo, TepuQ Cari (ADR 0008) to *understand* its spoken name, and TariQ
Kata to *spell* it. Between understanding and spelling there is a natural
toddlers' step: *assembling* — dragging chunky pieces of a picture into
place — and the shared object library (ADR 0005) already holds everything
such a game needs: a name, a recording or TTS text, and a photo. TariQ Kata
also already ships a game-agnostic drag engine (`bindDrag`,
`snapToSlot` in `src/kata-game/drag-engine.js`: Pointer Events for touch and
mouse, magnetic snapping by slot key), so the interaction the new game needs
exists and is proven on real phones.

## Decision

**TariQ Pasang ("pasang" = fit/assemble) is the sixth game on the Game
Picker, in the third position** (Gambar → Cari → Pasang → Kata → Lari →
Tembak), with the 🧩 icon and the subtitle "Susun potongan gambarnya". A
photo is cut into 2 (2×1), 4 (2×2) or 6 (3×2) rectangular pieces — plain
rectangles with a chunky white edge, no jigsaw tabs — and the child drags
the pieces onto a faded guide picture.

- **No content of its own.** TariQ Pasang plays with the same pool as TepuQ
  Cari: the objects switched on for TepuQ Gambar (`active`) that have a
  photo. There is no per-object TariQ Pasang toggle; the checkbox is
  relabelled "Aktif di TepuQ Gambar, TepuQ Cari & TariQ Pasang". Pictures
  rotate through the whole pool before any repeat ("putar semua").
- **A piece snaps only into its own place.** The game imports TariQ Kata's
  drag engine unchanged and uses each piece's `data-letter` as the match
  key (the piece index), so the engine can only snap a piece onto the slot
  with the same key. Dropped on a wrong place the piece bounces back to the
  tray with the friendly "boing" (`try-again.mp3`); dropped in empty space
  it glides back silently. There is no penalty.
- **Board and tray share one footprint** (the same grid of same-size
  cells), below the picture in portrait and beside it on wide screens, so
  the child moves pieces across one to one.
- **A silent hint when stuck.** After 8 seconds without progress one loose
  piece and its own place pulse together for 2 seconds, repeating until the
  child places a piece.
- **The name is spoken** (`speakOrPlay()`, parent recording or TTS) at the
  start of each picture, when the picture is finished, and by the speaker
  button.
- **Two celebrations.** Every finished picture gets a small one (the
  outlines fade, the whole photo pops, confetti, the success chime, the
  name spoken). Every X finished pictures (X default 3, parent range 2–10)
  is the milestone, with the same choreography and timings as TepuQ Cari's
  (ADR 0008): the play area is hidden, a big overlay shows "🎉 Kamu hebat,
  Qila!" (the logged-in sync username via `fetchCurrentUser()`; "Kamu
  hebat!" when nobody is logged in), the voice says the text, the victory
  fanfare follows, and ten seconds later the next picture starts while the
  count restarts.
- **Two parent settings** in a new "Pengaturan TariQ Pasang" admin tab (the
  fifth editor tab): pieces (2/4/6) and `celebrateEvery` (2–10, default 3).
  They live in a new `pasang_settings` store (DB_VERSION 10) and, like the
  Kata and Cari settings, stay per-device: they are not synced or exported.
- **An empty state with a way out.** With no usable photo the game shows a
  friendly empty state with an Admin link, and the back button "‹ Menu"
  still works.

## Alternatives considered

1. **Jigsaw-shaped tabs on the pieces**: rejected. Tabs are fiddly for
   small fingers; plain rectangles with a chunky edge are easy to see,
   grab and place.
2. **A per-object "Aktif di TariQ Pasang" toggle**: rejected, for the same
   reasons as ADR 0008 — a photo that is right for TepuQ Cari is right for
   TariQ Pasang, and a fourth per-object checkbox would thread through the
   editor, export/import, sync and merge for no benefit.
3. **Leaving a wrong piece where it was dropped, as TariQ Kata does**:
   rejected. Bouncing back to the tray keeps the board and tray footprints
   one to one, and the "boing" turns a mistake into feedback instead of a
   dead end.
4. **Copying the drag engine into `src/pasang-game/`**: rejected. The
   engine is imported unchanged from `src/kata-game/drag-engine.js`, so
   there is one drag contract to test and maintain; Pasang's needs (snap
   only to the matching key, reject callback) are met through its options.
5. **Another position on the Game Picker**: rejected. Third place puts
   TariQ Pasang on the skill ladder between TepuQ Cari (understand) and
   TariQ Kata (spell).

## Consequences

- `DB_VERSION` rises to 10: starter image URLs move to `?v=10`, so every
  device re-fetches the starter images once, and an upgraded device can no
  longer open its database on the previous build (the same as every
  earlier bump).
- The Game Picker now shows six buttons: two per row on a phone in
  portrait, one row of six on a phone held sideways, and centred wrap rows
  otherwise.
- The admin has a fifth editor tab, "Pengaturan TariQ Pasang", beside the
  four existing ones.
- The deploy smoke must cover TariQ Pasang (ADR 0004 rule: every game gets
  a smoke). The game ships with 59 unit tests in
  `tests/unit/pasang-game-state.test.js`, an E2E spec in
  `tests/e2e/pasang.spec.js`, and a TariQ Pasang smoke in
  `tests/e2e/deploy-smoke.spec.js`.
- TariQ Pasang is coupled to the TariQ Kata drag engine: if Kata changes
  that contract, Pasang's tests fail with it.
- The milestone default is 3 finished pictures (parent range 2–10): a
  puzzle takes a toddler 30–60 seconds, so three keeps the wait between
  big celebrations near what TepuQ Cari gives with five taps.

## Related

- ADR 0002 — the multi-game shell and Game Picker.
- ADR 0004 — mandatory deploy smoke per game.
- ADR 0005 — the shared word/photo library TariQ Pasang plays with.
- ADR 0008 — the milestone celebration pattern TariQ Pasang reuses.
