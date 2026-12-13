# ADR 0015 — TepuQ Hitung: Learn to Count by Tapping Photos

**Status:** Accepted

**Date:** 2026-12-12

## Context

TepuQ & TariQ had no game about numbers. Counting is one of the things
2-year-olds are watched for (the CDC's 2-year milestones include pointing to
things in a book when asked; by 3, saying a first name and drawing a circle),
and the shell already has what a counting game needs: the family's own photo
library and a spoken Indonesian voice.

The owner asked for learning games for 2–3 year-olds that are fun, and chose
this one and TepuQ Musik (ADR 0016) to be built first.

## Decision

- **A round shows N copies of one photo** from the shared library (the same
  pool rule as TepuQ Cari and TepuQ Balon: the photos switched on for TepuQ
  Gambar that have a picture). The child taps the copies one by one and hears
  "Satu!", "Dua!", "Tiga!"… with a note one step higher per count; each
  counted copy pops into a numbered slot. When all are counted the voice says
  the total ("Tiga bola! Hebat!").
- **Counted where the finger lifts, and only as the only finger down.** This
  is the lift-based rule TepuQ Cari uses (ADR 0008): touching empty space and
  sliding onto a copy works, and a second finger lifting on a copy counts
  nothing. There is no wrong answer — a lift anywhere else does nothing.
- **Rounds climb from two.** The first round counts two, the next one more, up
  to the parent's limit (3 or 5); after that the count varies between two and
  the limit. The photo rotates through the whole library and never repeats
  back to back.
- **A milestone every X rounds** with the standard celebration, personalised
  with the logged-in child's name ("Kamu hebat!" / "Kamu hebat, Qila!").
- **Parent settings, per device:** "Hitung sampai" (3 or 5, default 3) and
  "Rayakan setiap" (2–10 rounds, default 5), stored in `hitung_settings`. Like
  the Cari, Pasang and Balon settings they are not synced and not in the ZIP.
- **No new media.** The counting notes are WebAudio tones. The game lives at
  `/tepuq/hitung` and is the 🔢 button on the Game Picker.
- **Built on a small shared kit.** `src/play-kit/` holds what TepuQ Hitung and
  TepuQ Musik both need: the stage furniture (back and replay buttons,
  celebration, empty state), lift-based selection, the milestone timing,
  tracked timers and the tones. Existing games were not refactored onto it.

## Alternatives Considered

1. **Show digits and ask "which is 3?".** Rejected: recognising numerals is
   beyond 2–3 year-olds; saying one number word per thing is the skill.
2. **Drag copies into slots to count them.** Rejected: drag-and-drop is the
   hardest touch gesture for toddlers (about 30–60 % success at 26–47 months
   in a 2021 study of tablet use), and the most common mistake is letting go
   too early. Tapping keeps the game about the counting.
3. **Use the number words on cards only (no photos).** Rejected: the family's
   own photos are what make every TepuQ game personal.

## Consequences

- `DB_VERSION` goes 11 → 12 for the `hitung_settings` store (with
  `musik_settings`, ADR 0016): devices re-fetch the starter photos once, and
  an upgraded device cannot open its database on the previous build.
- With no active photo the game shows "Belum ada foto untuk dihitung" with an
  Admin link.
- The object editor's shared checkbox now lists every game it feeds: "Aktif di
  TepuQ Gambar, TepuQ Cari, TariQ Pasang, TepuQ Balon & TepuQ Hitung" (the
  same relabelling as ADR 0009; TepuQ Balon had been missing from it).
- `tests/unit/hitung-game-state.test.js` covers the pure rules and
  `tests/e2e/hitung.spec.js` the flow with real lifts.

## Amendment — 2026-12-13: Count 1–10, count on touch (ADR 0017's rule)

Playing with the defaults only ever reached "Dua!" and "Tiga!" — rounds start
at two and the parent's cap offered only 3 or 5 — and tapping each copy one
lift at a time made counting ten things slow. The owner asked for the full
range 1–10 and for drag counting, so three points of the decision change:

- **Counted the moment a finger reaches a copy, not where it lifts.** A copy
  counts on touch-down and again when a pressed finger slides onto it, so one
  swipe counts several copies — the same touch-anywhere rule as TepuQ Balon
  (ADR 0017) instead of the Cari lift rule. Each copy still counts exactly
  once (`countItem` ignores repeats), so two fingers can never double-count,
  and a resting finger never blocks the poking one. The lift-based selection
  (`src/play-kit/selection.js`) stays for TepuQ Cari and TepuQ Tubuh.
- **Rounds climb from one**, so the game teaches "Satu" too.
- **"Hitung sampai" offers 1–10** (default still 3). The number words and
  rising notes now go up to "Sepuluh", and the slot row and copy grid shrink
  per count so ten still fit a phone.

The original decision below is kept as the record of how the game first
shipped.
