# Manual smoke test checklist

On-demand checklist for release checks and changes that affect shared shell,
routing, admin, PWA, sync, assets, or several games. For a game-only change,
test that game's relevant flow plus shared navigation; documentation-only
changes need no test run.

After any relevant change, verify at least these default-setting flows:

1. `bun run dev`
2. Open `http://localhost:5173`
3. See the **Game Picker** with fourteen buttons, ordered from easy to difficult
   (see the Game Picker section in
   [`game-contracts.md`](game-contracts.md#shared-app-invariants)) — TepuQ Bebas,
   TepuQ Balon, TepuQ Target, TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ Hitung,
   TepuQ Musik, TariQ Garis, TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ Lari,
   and TepuQ Tembak — and no second menu. On a phone-sized viewport every button
   is on screen, square and at least 60 px, and none covers the Admin link (only
   on a screen too short for fourteen buttons does the grid scroll instead of
   shrinking; the login box only exists in family mode). Clicking a game puts its
   URL in the address bar (e.g. `/tepuq/cari`); a game's back button returns to
   `/`; browser Back/Forward move between the picker and the game; opening a game
   URL directly (or refreshing it) starts that game; an unknown path shows the
   picker at `/` (ADR 0013).
4. Click **TepuQ Bebas** → press any key → a card appears and audio speaks.
5. Long-press the top-left corner (or press Escape) → return straight to the Game
   Picker → click **TepuQ Target** → tap the card → the next card appears → press
   Escape → the Game Picker again. In the admin "Pengaturan Game" tab untick
   TepuQ Target and save → the Game Picker has no TepuQ Target button; tick it
   again to restore both.
6. Click **TariQ Kata** → a word appears with its shared photo, empty slots, and
   scattered letter tiles → drag a letter into its slot → it snaps and turns
   green → on a phone-sized viewport the letters are much bigger than the targets
   → touch empty space and slide onto a letter: it follows the finger and can be
   dropped into its slot.
7. Click **TepuQ Cari** → three photos pop in and a name is spoken → tap a wrong
   photo: it dims, a "boing" plays and the name is repeated → tap the right
   photo: confetti, the chime, and the next round → touch empty space and slide
   onto the right photo: it is selected when the finger lifts → with a finger
   already resting on the screen, a second finger lifting on a photo selects
   nothing → after five correct taps the big celebration shows and says "Kamu
   hebat!" (with the child's name after a cloud login).
8. Click **TariQ Pasang** → a faded guide picture appears with an empty outline
   for each piece and the shuffled pieces wait in a tray, and the name is spoken
   → drag a piece into its own place: it snaps in → drop a piece on a wrong
   place: it bounces back to the tray with a "boing" → finish the picture: the
   whole photo pops in with confetti and the chime → after three finished
   pictures the big celebration shows and says "Kamu hebat!" (with the child's
   name after a cloud login) → touch empty space and slide onto a piece: it
   follows the finger.
9. Click **TepuQ Lari** → the 3D runner start overlay appears → **MULAI!** starts
   a run with the HUD → **‹ Pilih Game** returns to the Game Picker.
10. Click **TepuQ Balon** → photo balloons drift up the sky → touch one: it pops
    the moment the finger lands, with confetti, the chime, and the photo's name,
    and a fresh balloon rises → slide a finger across the sky: every balloon it
    reaches pops → rest a finger on the sky: the next balloon that rises into it
    pops → after 25 pops the big celebration shows and says "Kamu hebat!" (with
    the child's name after a cloud login; parent setting "Rayakan Setiap", 2-25)
    → a balloon that drifts past the top edge is quietly replaced → there is no
    menu button: **hold the top-left corner for 1.5 s** (or press Escape) to
    return to the Game Picker.
11. Click **TepuQ Hitung** → one copy of a photo stands under the numbered slot
    "1" and the voice says "Ayo hitung!" → touch it: "Satu!" and it pops into its
    slot → the next round shows two copies → touch them one by one, or slide one
    finger across both in one swipe: "Satu!", "Dua!", and each copy pops into its
    slot → the voice says "Dua <foto>! Hebat!" → after five rounds the big
    celebration shows and says "Kamu hebat!" (with the child's name after a cloud
    login) → in the admin "Pengaturan TepuQ Hitung" tab "Hitung Sampai" offers
    1-10 → **‹ Menu** returns to the Game Picker.
12. Click **TepuQ Musik** → the voice says "Ayo main musik!", the xylophone plays
    two notes, then "Giliran kamu!" → touch the same two bars in order: "Hebat!"
    and the next tune plays → touch a wrong bar: "Dengar lagi, ya!", the tune
    plays again and the next bar to touch glows → **‹ Menu** returns to the Game
    Picker.
13. Click **TariQ Taruh** → a room with a table and a box appears, a photo waits
    on the shelf and the voice says "Taruh <foto> di atas meja." → drag the photo
    onto the table: it lands and stays, and the voice says "<Foto> di atas meja!
    Hebat!" → drop a photo on the wrong place or on the floor: it glides back to
    the shelf and the command repeats → after four photos the room dances ("Rapi
    sekali!") and the next room starts → after three tidy rooms the big
    celebration shows and says "Kamu hebat!" (with the child's name after a cloud
    login) → touch empty space and slide onto the photo: it follows the finger →
    after 8 seconds without a drop the asked place pulses → **‹ Menu** returns to
    the Game Picker.
14. Click **TepuQ Tubuh** → a big mascot fills the screen and the voice says
    "Mana hidung?" → lift a finger on the nose: it honks, "Hidung! Hebat!", and
    the next question comes → lift a finger on another part: it reacts and is
    named ("Telinga."), then the question repeats → touch empty space and slide
    onto the asked part: it counts when the finger lifts → with a finger already
    resting on the screen, a second finger lifting on the asked part counts
    nothing → after two lifts on other parts (or 8 seconds) the asked part pulses
    → after five found parts the big celebration shows and says "Kamu hebat!"
    (with the child's name after a cloud login) → after six found parts the feet,
    the hair and the belly are asked for too → **‹ Menu** returns to the Game
    Picker.
15. Click **TepuQ Suara** → the voice says "Dengar!", a sound plays (a meow, a
    bark, a horn…) and three photos pop in → lift a finger on the photo of
    whatever makes the sound: it answers, confetti, "Kucing! Hebat!", then a
    quiet beat for the child to copy it, and the next sound → lift a finger on
    another photo: it plays its own sound and is named ("Anjing."), then the
    asked sound plays again → touch empty space and slide onto the right photo:
    it counts when the finger lifts → with a finger already resting on the
    screen, a second finger lifting on the right photo counts nothing → after two
    lifts on other photos (or 8 seconds) the asked photo pulses and its sound
    plays again → the first six rounds mix animals and vehicles, later rounds
    show three of one kind → after five found sounds the photo stays in view,
    then the big celebration shows and says "Kamu hebat!" (with the child's name
    after a cloud login) → in the admin "Pengaturan TepuQ Suara" tab "Rayakan
    Setiap" offers 2-10 → **‹ Menu** returns to the Game Picker.
16. Click **TariQ Garis** → a wide road runs from a car to a house and a ghost
    car drives the first road once → slide a finger along the road from the car:
    the car follows the road and paints a rainbow trail → at the house the
    windows light up, the horn sounds and the voice says "Sampai! Hebat!", then
    the next road → lift the finger half-way: the car stops and stays → touch the
    road far ahead of the car: it does not move; slide off the road: the car
    stops; come back: it goes on → with the first finger on the road, a second
    finger changes nothing; with a palm resting beside the road, the finger on
    the road still drives → after 8 seconds without progress the car pulses and
    the ghost car shows the way → the roads go turun, ke samping, zigzag,
    gelombang, lingkaran (twice each; the circle may be driven either way round),
    then longer ones → after three finished roads the lit house stays in view,
    then the big celebration shows and says "Kamu hebat!" (with the child's name
    after a cloud login) → 🖍️ swaps the road for a scribble pad: a finger paints
    a rainbow line, 🧽 wipes it, 🚗 brings the road back → in the admin
    "Pengaturan TariQ Garis" tab "Lebar Jalan" offers lebar or sedang and
    "Rayakan Setiap" 2-10 → **‹ Menu** returns to the Game Picker.
17. Click **TepuQ Tembak** → the marble shooter loads at `/tembak/` with a
    simple start overlay (islands, difficulty, **▶ START**, **📖 How to play**) →
    **📖 How to play** opens `/tembak/how-to-play.html` and its **‹ Back to
    Menu** returns → **‹ Menu** returns to the Game Picker.
18. Open `http://localhost:5173?mode=admin` → see the object list (shared
    library) with the Objek/Sinkron tabs and the Editor Objek / Pengaturan Game /
    Pengaturan Kata / Pengaturan TepuQ Cari / Pengaturan TariQ Pasang /
    Pengaturan TepuQ Balon / Pengaturan TepuQ Hitung / Pengaturan TepuQ Musik /
    Pengaturan TariQ Taruh / Pengaturan TepuQ Tubuh / Pengaturan TepuQ Suara /
    Pengaturan TariQ Garis editor tabs.
19. Add a new object, save it, and see it in the list; with a single-word name it
    is also a Kata word (🔤 badge); multi-word names are Kata-excluded
    automatically.
20. Export ZIP and confirm `config.json` only contains custom objects/recordings
    and carries the `kataEnabled` toggle per object. Import merges with defaults.
21. Open `/keluarga?mode=admin`, log in on the Sinkron tab with the shared family
    credentials, push, then pull; custom objects, settings, and the kataEnabled
    toggles round-trip across Devices.
22. Build passes: `bun run build` (it also prints the service worker's file count
    and cache version).
23. Unit tests pass: `bun run test:unit`.
24. PWA: `bun run build && bun run preview` → open the preview → DevTools →
    Application → Service Workers shows `sw.js` active and a `tepuq-…` cache →
    Network → Offline (or airplane mode) → reload: the Game Picker and a game URL
    (e.g. `/tepuq/cari`) still load → install with "Add to Home Screen" on a
    phone and launch it without a connection. The worker is never registered
    under `bun run dev`.
25. Family URL: in a fresh browser `/` shows no login box and the admin has no
    Sinkron tab → open `/keluarga`: the ☁️ login box appears and the URL stays
    `/keluarga` → open the admin page from that browser: the Sinkron tab is there
    → open `/` again: it returns to `/keluarga`. The family URL is absent from
    the picker, `/orangtua/`, `/privasi/`, `robots.txt` and `sitemap.xml`.
26. Parent pages and sharing: the admin header links open `/orangtua/` and
    `/privasi/`; the guide has Android and iPhone install steps and a working
    Bagikan/WhatsApp/copy-link row; `/privasi/` names Cloudflare Web Analytics;
    the shell has description/canonical/og:image metadata and `/og-image.png` is
    1200×630.
