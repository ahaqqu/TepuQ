# ADR 0008 — TepuQ Cari: A Listen-and-Find Game with a Named Milestone Celebration

**Status:** Accepted

**Date:** 2026-12-06

## Context

TepuQ & TariQ had two word games. TepuQ Gambar shows a photo and says its
name: the child learns to *recognise*. TariQ Kata asks the child to *spell*
the name. Between those two steps — understanding a spoken word and pointing
at the thing it names — there was no game, and that is exactly the step a
2-year-old is ready for. The shared object library (ADR 0005) already holds
everything such a game needs: a name, a recording or TTS text, and a photo.

Two further requirements came from the product owner:

- A toddler's success must be *celebrated*, on a schedule, so the child is
  encouraged and appreciated for playing — not only acknowledged with a sound.
- The celebration must speak to the child personally ("Kamu hebat, Qila"),
  using the name the family is logged in under.

## Decision

**TepuQ Cari ("cari" = find) is a third game on the Game Picker**, not a
TepuQ Gambar play mode. Each round shows 2–4 photos (default 3), speaks the
name of one of them exactly as TepuQ Gambar does (`speakOrPlay()`), and the
child taps that photo.

- **No content of its own.** TepuQ Cari plays with the objects switched on for
  TepuQ Gambar (`active`) that have a photo. There is no per-object TepuQ Cari
  toggle; the checkbox is relabelled "Aktif di TepuQ Gambar & TepuQ Cari".
- **Two parent settings** in a new "Pengaturan TepuQ Cari" admin tab: photos per
  round (2–4) and `celebrateEvery` (2–10, default 5). They live in a new
  `cari_settings` store (DB_VERSION 9) and, like Kata settings, stay
  per-device: they are not synced or exported.
- **A wrong tap has no penalty.** The photo wiggles, dims and stops
  responding, a friendly "boing" plays and the word is repeated.
- **Milestone celebration.** After every X-th correct tap the board is hidden,
  confetti bursts from the tap point, a big overlay shows "🎉 Kamu hebat,
  Qila!" (the logged-in sync username via `fetchCurrentUser()`; "Kamu hebat!"
  when nobody is logged in), the voice says the same text and the victory
  fanfare follows; ten seconds later the next round starts and the count
  restarts. Every other correct tap gets a small celebration (confetti from the
  tap point, success chime, the word again).
- **"Celebrate the child" is now a core principle in AGENTS.md**, and every
  game's celebration is listed under "What Must Not Break".

## Alternatives considered

1. **A per-object TepuQ Cari toggle** (`cariEnabled`): rejected. It would add a
   per-object field that has to be threaded through the editor, the object
   list, ZIP export/import, the sync payload and the merge strategy, plus a
   third checkbox for parents to understand, for no benefit — a photo that is
   right for "what is this?" is right for "where is it?".
2. **A TepuQ Gambar play mode** (next to Bebas and Target): rejected. TepuQ Cari has
   its own round structure, layout and celebration; the Game Picker is the
   menu for games, and it reads as a difficulty ladder (Gambar → Cari → Kata).
3. **A session with a win screen, like Kata**: rejected in favour of the
   milestone-every-X model. A listen-and-find round takes a toddler a few
   seconds, so a fixed session would end too often; X is a parent setting.
4. **Syncing TepuQ Cari settings**: rejected for now, matching Kata settings.

## Consequences

- `DB_VERSION` rises to 9: starter image URLs move to `?v=9`, so every device
  re-fetches the 17 starter images once, and an upgraded device can no longer
  open its database on the previous build (the same as every earlier bump).
- The Game Picker shows TepuQ Cari as its second button, between TepuQ Gambar
  and TariQ Kata (Gambar → Cari → Kata → Lari → Tembak).
- The deploy smoke must cover TepuQ Cari (ADR 0004 rule: every game gets a smoke).

## Related

- ADR 0002 — the multi-game shell and Game Picker.
- ADR 0003 — per-game settings stores.
- ADR 0004 — mandatory deploy smoke per game.
- ADR 0005 — the shared word/photo library TepuQ Cari plays with.
