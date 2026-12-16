# ADR 0023 — TariQ Bentuk: Fit the Shape

**Status:** Accepted

**Date:** 2026-12-16

## Context

The shell teaches letters (Kata), photos (Cari), assembly (Pasang) and
strokes (Garis), but nothing teaches geometry. Matching a shape to its
silhouette is the easiest drag game there is — the hole itself shows the
answer — and naming lingkaran, persegi and segitiga is core vocabulary for
24–36 months (`docs/research/toddler-learning-games.md` §7.3, refined in
`docs/research/learning-games-2-5.md` §5.1). "Bentuk" means *shape*. The
shared drag engine already has everything the game needs: a tile snaps only
onto an unfilled slot whose `letter` equals the tile's key (ADR 0003), and a
press on empty space that slides onto a tile picks it up (ADR 0010).

## Decision

- **Drag chunky SVG shapes onto silhouettes.** Each board holds every active
  shape exactly once: a row of dashed silhouette holes above a row of chunky
  coloured pieces. Inline SVG, no media files. Hole slots carry the shape id as their `letter`, so the unchanged
  Kata drag engine can only ever accept the matching hole — Pasang's
  piece-index trick (ADR 0009) with shape ids.
- **One utterance per action, and the name outranks the prompt.** The piece
  is named the instant it is taken — on the press, not after the 4 px drag
  threshold, and on a slide-to-grab pickup too, because `speak()` cancels
  whatever is playing. A tap without a drag adds nothing (the pickup already
  named it), a touch on a piece that cancels the demo speaks only the name,
  and the completing drop says only "<Bentuk>! Hebat!" — there is no extra
  board-complete line.
- **Wrong hole: boing first, name after.** The piece glides back to its tray
  cell (250 ms), the friendly "boing" (`try-again.mp3`) plays, and the
  shape's name is spoken once that 1.19 s clip has ended, via a tracked
  boing→name timer cancelled by any pickup, board change or destroy. A drop
  in empty space returns silently — Pasang's split (ADR 0009). No red cross,
  no lost life.
- **The first board demonstrates itself.** A 55 %-opacity ghost piece glides
  from its tray cell to the first hole (1400 ms), settles with a pulse
  (600 ms) and fades (400 ms); the tray keeps every piece and the holes start
  empty. Any pointerdown cancels it at once. It returns in full before any
  board that follows a hard one, and as a 900 ms glide in the hint.
- **One dimension at a time.** Stage 0 ("dua"): boards 1–3 play lingkaran and
  persegi with a constant palette (lingkaran red, persegi blue). Stage 1
  ("tiga"): the segitiga joins on boards 4–6, same colours. Stage 2
  ("warna"): from board 7 the colours rotate through a palette each board so
  a colour never stays with a shape — the silhouette stays the only cue. With
  the parent cap "Jumlah bentuk" = 2 the triangle never joins and colour
  variation starts on board 4. After a hard board (≥3 wrong holes or ≥2 hints
  fired) the next board plays one stage lower (`max(0, s-1)`) and
  demonstrates again; a clean board resumes the normal stage. Snap
  forgiveness never changes: `max(56, 0.75 × cell)` px from the hole centre,
  ≈1.5× the silhouette radius at every viewport.
- **The board row starts below the buttons.** `layout.js` (pure) sizes one
  square cell per hole and per piece (64–160 px), keeping the board row clear
  of the back/replay buttons (90 px reserved), stacked above the tray row or
  — when that shows bigger pieces — beside it; a tie goes to stacked. Resize
  re-runs the layout (150 ms debounce); placed pieces stay placed.
- **Two parent settings.** `bentuk_settings` holds "Jumlah bentuk" (2 or 3,
  default 3) and "Rayakan Setiap" (finished boards between milestone
  celebrations, 2–10, default 3). Every correct drop speaks its own
  "<Bentuk>! Hebat!"; the small celebration is a confetti burst from the
  board centre plus the success chime, and the next board pops in after
  2000 ms — the milestone choreography is the play kit's own (ADR 0015).
- **Pure maths, shared furniture.** `game-state.js` (boards, stages, drops,
  step-back, milestone) and `layout.js` (cell sizes) have no DOM and no
  timers; `index.js` owns pointers, speech and rendering; the game plays on
  the shared play kit with its back and 🔊 buttons, joins with
  `initBentuk(settings, speechSettings)` / `destroyBentuk()`, exposes
  `window.__bentukState` (with hole/tray centres) for the E2E tests, needs no
  photo (never empty) and no kiosk mode. `tepuq_db` gains the per-device
  `bentuk_settings` store; the sync payload carries nothing new (ADR 0009).

## Alternatives Considered

1. **Boards 1–3 accept a piece anywhere** (the §7.3 draft). Rejected:
   accepting anything and then un-teaching it breaks "grow one dimension".
   The correct hole is required from board 1, with generous snapping and a
   demonstrated first piece.
2. **Name the shape while the boing plays.** Rejected: `speak()` cancels
   whatever is playing, so the name would talk over the boing (sound-then-
   voice is the project's order, ADR 0022).
3. **A prompt after a pickup.** Rejected: the pickup named the piece, and a
   prompt spoken in the same event would cut "Ini segi—" short. The prompt
   belongs to board starts, the hint and the 🔊 button.
4. **Add a persegi panjang or oval** (the §5.1 "ages 4–5" idea). Deferred:
   three shapes keep the tray legible on a phone; more shapes are phase-2
   work.
5. **A colour-matching stage (match by colour, not shape).** Rejected for
   phase 1: colour is the one dimension that varies, never the matching rule.

## Consequences

- The Game Picker shows fifteen buttons (with TariQ Bentuk tenth, after
  TariQ Garis, before TariQ Taruh). Measured with the real picker: 320×480
  still fits at 62 px, four per row, without scrolling (ADR 0021's tighter
  gaps); only a 320×360-height screen scrolls, as it already did with
  fourteen.
- `tepuq_db` bumps to `DB_VERSION` 15; starter image URLs move to `?v=15`,
  so devices re-fetch starter images once.
- The play kit (`src/play-kit/`) is now shared by seven games.
- The play kit's milestone no longer plays the victory fanfare when a game is
  destroyed mid-voice: `stopSpeech()` cancels the speech, which fires the
  utterance's `onend`, so `celebrateMilestone` now checks `timers.destroyed`
  before cheering (found while verifying Bentuk; fixes every play-kit game,
  the gap Pasang's private copy already guarded). `tests/e2e/bentuk.spec.js`
  ("leaving while the milestone voice is still speaking plays no fanfare over
  the picker") is its regression test.
- `tests/unit/bentuk-game-state.test.js`, `tests/unit/bentuk-layout.test.js`
  and `tests/e2e/bentuk.spec.js` cover the shape matching, the progression
  and step-back, the snap maths, the demo, the boing→name order, the hint,
  the milestone and the parent settings; the admin gained the "Pengaturan
  TariQ Bentuk" tab (`src/bentuk-admin/`) and the styles gained
  `src/styles/bentuk.css`, scoped under `#bentukStage`.
- Two lessons from earlier ADRs applied: the stage's phase becomes
  `milestone` only when the overlay shows (ADR 0021/0022), and the drag
  engine is imported unchanged — Bentuk's E2E fails if a Kata engine change
  breaks the letter-matching contract (ADR 0009's stated coupling).
