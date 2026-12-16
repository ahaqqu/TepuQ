# Manual smoke checklist

Use for release or shared-shell changes. A game-only change needs that game's
flow plus picker, deep link, back, and refresh. Run with defaults; check the
child's name once at a logged-in milestone, not in every game.

## Shell

1. `bun run dev`, open `http://localhost:5173`. Fifteen buttons appear in the
   [contract order](game-contracts.md#shared-invariants), with no second menu.
   On 320×480+, each is square, ≥60 px, and clears Admin; only a shorter screen
   scrolls. The login box appears only at `/keluarga`.
2. Open a game URL directly and refresh it; browser Back/Forward and the in-game
   back work; an unknown path returns to `/`. On a phone, tap a game and Admin.

## Games

- **Bebas/Target:** any key shows a card and speaks; Target advances on tap.
  Escape or the long-press corner exits. Disabling Target in admin removes its
  button; enabling restores it.
- **Kata:** drag a letter to snap it; drop elsewhere stays with an encouraging
  sound; slide from empty space grabs a tile. Letters stay finger-sized on phone;
  completing the session shows the win screen and shared photo.
- **Cari:** a wrong photo dims only; the right photo advances. Slide/lift selects;
  a second resting finger selects nothing. Five correct taps celebrate.
- **Pasang:** a piece snaps only home; a wrong place bounces back; finish shows
  the photo and starts the next; three pictures celebrate. Slide-to-grab works.
- **Lari:** the overlay loads; MULAI starts with the HUD; **‹ Pilih Game**
  returns.
- **Balon:** pop on touch-down, slide-over, or contact from a resting finger,
  with confetti, name, and replacement. Escaped balloons are replaced. Twenty-five
  pops celebrate. No menu; the 1.5 s corner exits.
- **Hitung:** one copy appears with "Ayo hitung!"; touching speaks "Satu!" and
  fills its slot. Two copies work by taps or one swipe, then the total is spoken.
  Five rounds celebrate; admin offers 1–10; **‹ Menu** returns.
- **Musik:** it plays two notes; echoing advances. A wrong bar replays the tune
  with the next bar glowing; **‹ Menu** returns.
- **Taruh:** the command is spoken; only the asked place keeps the photo. A wrong
  drop returns silently and repeats the command. Four photos finish the room;
  three rooms celebrate. Slide-to-grab and the 8 s place hint work.
- **Tubuh:** "Mana hidung?" is spoken; the nose reacts and advances. Another part
  reacts and is named, then the question repeats. Slide/lift works; a second
  resting finger does nothing. After two misses or 8 s the target pulses. Five
  finds celebrate; after six, feet/hair/belly are included.
- **Suara:** "Dengar!" and a sound play; the matching photo answers, confetti,
  name, then the next sound. Another photo sounds and is named before the target
  replays. Slide/lift works; second finger does nothing. Two misses or 8 s pulse
  the target and replay its sound. The pack mixes kinds early, then uses three of
  one kind; five finds celebrate; admin offers 2–10.
- **Garis:** the ghost car demos; sliding drives the car and paints the trail.
  Arrival lights the house and sounds the horn. Lifting/leaving the road stops;
  a far-ahead touch does nothing; a second finger changes nothing; an 8 s stall
  pulses the car and repeats the ghost. Roads follow the contract, then three
  finishes celebrate. Crayon/sponge/🚗 switch and clear the pad. Admin offers
  lebar/sedang and 2–10.
- **Bentuk:** the ghost piece demos board 1; a touch on a piece during it names
  that piece only. A drop in its own hole snaps and names "<Bentuk>! Hebat!";
  a wrong hole boings and names the shape once the boing has ended; empty space
  returns silently. An 8 s stall pulses piece and hole together and replays a
  short ghost. Boards 1–3 hold two shapes, the segitiga joins on board 4, then
  colours rotate; three finished boards celebrate. Admin offers jumlah bentuk
  2/3 and 2–10.
- **Tembak:** `/tembak/` shows the start overlay; How to play opens and returns;
  **‹ Menu** returns to the picker.

## Admin, sync, and platform

- Admin shows Objek/Sinkron and every game tab. Add an object; a single-word name
  gets the Kata badge, a multi-word name is excluded.
- Export ZIP: `config.json` contains only custom objects/recordings plus each
  `kataEnabled`; import merges with defaults.
- `/keluarga?mode=admin`: login, push, pull; custom objects, settings, and
  `kataEnabled` round-trip.
- `bun run build` reports the worker's file count/cache; `bun run test:unit`
  passes.
- **PWA/offline:** built preview shows `sw.js` and a `tepuq-…` cache active;
  offline reload works for `/` and `/tepuq/cari`; Add to Home Screen works
  offline. Dev registers no worker. Headless offline emulation cannot prove
  production offline: on the production origin the navigation fails although
  its worker answers with the cached page. Check production offline once on a
  phone in airplane mode.
- Public `/` has no login/Sinkron and returns to `/keluarga` after family mode is
  enabled. `/keluarga` is absent from the picker, parent pages, `robots.txt`
  disallow, and sitemap. `/orangtua/` and `/privasi/` links, install steps, share
  row, Analytics disclosure, metadata, and 1200×630 OG image are present.
