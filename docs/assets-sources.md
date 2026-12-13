# TepuQ Starter Asset Sources

All starter images are real photographs from **Unsplash** or **Pexels**, used under their respective free-to-use licenses. They are bundled in `public/assets/starter/` and seeded into IndexedDB on first run.

## Starter images (`public/assets/starter/`)

| Object | Source | License | Notes |
|---|---|---|---|
| `papa.webp` | [Unsplash](https://images.unsplash.com/photo-1590527548172-295fdcb1bab0?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=isaac-quesada-u181sbSXBmk-unsplash.jpg) | Unsplash License / free for use | Father holding baby |
| `mama.webp` | [Unsplash](https://images.unsplash.com/flagged/photo-1572129063552-570d721b9d5e?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=hello-revival-VPpTlTD0Ylk-unsplash.jpg) | Unsplash License / free for use | Mother with baby |
| `saya.webp` | [Pexels](https://images.pexels.com/photos/11065412/pexels-photo-11065412.jpeg?cs=srgb&dl=pexels-sparkphotopro-11065412.jpg&fm=jpg) | Pexels License / free for use | Toddler portrait |
| `kucing.webp` | [Unsplash](https://images.unsplash.com/photo-1604675223954-b1aabd668078?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=daniel-macura-zlqZtlHTv3E-unsplash.jpg) | Unsplash License / free for use | Orange cat |
| `mobil.webp` | [Unsplash](https://images.unsplash.com/photo-1473615695634-d284ec918736?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=tim-meyer-9J7BK_FnHpk-unsplash.jpg) | Unsplash License / free for use | Toy car |
| `pisang.webp` | [Unsplash](https://images.unsplash.com/photo-1528825871115-3581a5387919?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=charlesdeluvio-0v_1TPz1uXw-unsplash.jpg) | Unsplash License / free for use | Bananas |
| `bola.webp` | [Unsplash](https://images.unsplash.com/photo-1498940757830-82f7813bf178?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=greyson-joralemon-9IBqihqhuHc-unsplash.jpg) | Unsplash License / free for use | Colorful ball |
| `boneka.webp` | [Unsplash](https://images.unsplash.com/photo-1602734846297-9299fc2d4703?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=carter-baran-75IgLbgqRls-unsplash.jpg) | Unsplash License / free for use | Teddy bear |
| `buku.webp` | [Unsplash](https://images.unsplash.com/photo-1644416598043-11c2816eec28?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=taylor-heery-y6T0YKVKx6Q-unsplash.jpg) | Unsplash License / free for use | Children's books |
| `air.webp` | [Unsplash](https://images.unsplash.com/photo-1437914983566-976d85602771?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=abigail-keenan-_h_weGa3eGo-unsplash.jpg) | Unsplash License / free for use | Glass of water |
| `susu.webp` | [Unsplash](https://images.unsplash.com/photo-1747921719174-2d385e2f52b5?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=mini-mimi-0YyubcHEuWA-unsplash.jpg) | Unsplash License / free for use | Glass of milk |
| `sikat_gigi.webp` | [Unsplash](https://images.unsplash.com/photo-1625834319124-345137437603?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=towfiqu-barbhuiya-rr0cuFV-0Mo-unsplash.jpg) | Unsplash License / free for use | Toothbrushes |
| `mandi.webp` | [Pexels](https://images.pexels.com/photos/7086491/pexels-photo-7086491.jpeg?cs=srgb&dl=pexels-cottonbro-7086491.jpg&fm=jpg) | Pexels License / free for use | Baby bath |
| `main.webp` | [Unsplash](https://images.unsplash.com/photo-1545558014-8692077e9b5c?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=vanessa-bucceri-gDiRwIYAMA8-unsplash.jpg) | Unsplash License / free for use | Toddler playing |
| `makan.webp` | [Unsplash](https://images.unsplash.com/photo-1760267982929-b038bf9b82e0?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=nhn-w2zMdTRH658-unsplash.jpg) | Unsplash License / free for use | Toddler eating |
| `minum.webp` | [Pexels](https://images.pexels.com/photos/9373783/pexels-photo-9373783.jpeg?cs=srgb&dl=pexels-urtimud-89-76108288-9373783.jpg&fm=jpg) | Pexels License / free for use | Child drinking |
| `tidur.webp` | [Unsplash](https://images.unsplash.com/photo-1611417041749-11235342077b?ixlib=rb-4.1.0&q=85&fm=jpg&crop=entropy&cs=srgb&dl=igordoon-primus-Pb0NiOMae0w-unsplash.jpg) | Unsplash License / free for use | Toddler sleeping |

All images were resized to a maximum of 800 px on the longest side, saved as JPEG at quality 85, then re-encoded to **WebP at quality 75** (from `v8` of the database). WebP cuts the starter bundle from ~970 KB to ~500 KB (~48% smaller) while keeping the photos sharp at typical card sizes. All browsers released since 2020 (Chrome 32+, Firefox 65+, Safari 14+, Edge 18+) render WebP natively, which covers every tablet a toddler is likely to use.

## Starter audio

### Game sound effects

| File | Source | License | Notes |
|---|---|---|---|
| public/assets/sfx/try-again.mp3 | [Mixkit — Cartoon spring sound](https://mixkit.co/free-sound-effects/cartoon/) (asset id 736) | [Mixkit Free License](https://mixkit.co/license/#sfxFree) — free for commercial and non-commercial use, no attribution required, modification allowed | Playful "boing" played in TariQ Kata when a letter is dropped outside a target and in TepuQ Target when the child taps outside the target card, to encourage the child to try again |
| public/assets/sfx/success-chime.mp3 | [Mixkit — Win sound effects](https://mixkit.co/free-sound-effects/win/) (asset id 600, "Achievement bell") | [Mixkit Free License](https://mixkit.co/license/#sfxFree) — free for commercial and non-commercial use, no attribution required, modification allowed | Short pleasant bell (trimmed to ~0.9 s) played in TariQ Kata every time a word is completed |
| public/assets/sfx/victory-fanfare.mp3 | [Mixkit — Win sound effects](https://mixkit.co/free-sound-effects/win/) (asset id 226, "Medieval show fanfare announcement") | [Mixkit Free License](https://mixkit.co/license/#sfxFree) — free for commercial and non-commercial use, no attribution required, modification allowed | Celebratory trumpet fanfare (trimmed to ~7.9 s) played in TariQ Kata when the child finishes the whole session and sees the win screen |
| public/assets/sfx/select-game.mp3 | [Mixkit — Pop sound effects](https://mixkit.co/free-sound-effects/pop/) (asset id 2359, "Silly pop cluster") | [Mixkit Free License](https://mixkit.co/license/#sfxFree) — free for commercial and non-commercial use, no attribution required, modification allowed | Playful pop cluster played on the Game Picker when the child picks either TepuQ Gambar or TariQ Kata |
| public/assets/sfx/back-menu.mp3 | [Mixkit — Pop sound effects](https://mixkit.co/free-sound-effects/pop/) (asset id 2357, "Bubble pop up alert notification") | [Mixkit Free License](https://mixkit.co/license/#sfxFree) — free for commercial and non-commercial use, no attribution required, modification allowed | Soft bubble pop played when the child goes back to the Game Picker from inside a game |

All clips were re-encoded from the original WAV/MP3 downloads to mono MP3 with leading/trailing silence trimmed (per the Mixkit Free License, which allows modification). This keeps the entire SFX bundle under ~100 KB total (each file under 50 KB, from ~1.2 MB originally) so the games download fast on slow connections.

### TTS and recordings

Besides the game sound effects above and TepuQ Suara's sound pack below, there are no other bundled default audio clips. The app uses browser Text-to-Speech (TTS) with a cheerful pitch and rate so the object name is spoken clearly. Parents can record their own voice for each object in admin mode; those recordings are stored in IndexedDB and exported/imported with the object ZIP.

## TepuQ Suara pack (`public/assets/suara/`)

TepuQ Suara (ADR 0021) is a listen-and-find game, so it is the one game with its own photos and real sound clips. All 18 files are **CC0 1.0 Universal** (public domain dedication): free for any use, no attribution required, modification allowed. The whole pack is 322 KB (234 KB of photos, 88 KB of clips); every clip is under 50 KB. They are served as plain, versioned URLs (`?v=<DB_VERSION>`), not seeded into IndexedDB — bump `DB_VERSION` in `src/config.js` when any of them changes.

### Photos

Cropped, resized and saved as **WebP quality 80** (the train at 384 px and quality 70 because its film grain resisted compression; the bicycle is letterboxed on a blurred copy of itself).

| File | What it shows | Source | Creator | License |
|---|---|---|---|---|
| `kucing.webp` | Cat | [Stocksnap — Cat Animal](https://stocksnap.io/photo/5QK6X97XPG) | Mikhail Vasilyev | [CC0 1.0](https://stocksnap.io/license) |
| `anjing.webp` | Dog | [Stocksnap — Dog Pet](https://stocksnap.io/photo/4T0BQID9GS) | Michal Kulesza | [CC0 1.0](https://stocksnap.io/license) |
| `sapi.webp` | Cow | [Stocksnap — Cow Animal](https://stocksnap.io/photo/J11WL1DT1B) | Jenny Hill | [CC0 1.0](https://stocksnap.io/license) |
| `ayam.webp` | Chicken | [Stocksnap — Chicken Animal](https://stocksnap.io/photo/WUS1CAV6VE) | WDnet Studio | [CC0 1.0](https://stocksnap.io/license) |
| `bebek.webp` | Ducks | [Stocksnap — Animals Ducks](https://stocksnap.io/photo/LCHDX82YMH) | Roksolana Zasiadko | [CC0 1.0](https://stocksnap.io/license) |
| `katak.webp` | Frog | [Stocksnap — Animals Frog](https://stocksnap.io/photo/SR5RJX452I) | Mali Maeder | [CC0 1.0](https://stocksnap.io/license) |
| `mobil.webp` | Orange car | [Stocksnap — Yellow Car](https://stocksnap.io/photo/CRW8DI4X0A) | Dan Gold | [CC0 1.0](https://stocksnap.io/license) |
| `sepeda.webp` | Bicycle | [Stocksnap — Bike Bicycle](https://stocksnap.io/photo/9WRTTVGZOS) | Markus Spiske | [CC0 1.0](https://stocksnap.io/license) |
| `kereta.webp` | Steam train | [Wikimedia Commons — The Kingston Flyer Vintage Steam Train](https://commons.wikimedia.org/wiki/File:The_Kingston_Flyer_Vintage_Steam_Train_(8107194156).jpg) | Bernard Spragg. NZ | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (checked with the Commons API) |

### Sound clips

Each clip is Freesound's high-quality preview, re-encoded with ffmpeg: leading and trailing silence trimmed, loudness normalised to −16 LUFS (`loudnorm`), **mono MP3 at 44.1 kHz, 64 kbps**. The duck's single quack was only 0.44 s, so it is repeated once with a 0.14 s gap. The game keeps time from each clip's length in `SOUND_PACK` (`src/suara-game/game-state.js`); change it there if a clip is replaced.

| File | Source | Creator | License | Length |
|---|---|---|---|---|
| `kucing.mp3` | [Freesound — cat meow II](https://freesound.org/people/tuberatanka/sounds/110010/) | tuberatanka | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 0.75 s |
| `anjing.mp3` | [Freesound — Dog Bark 4](https://freesound.org/people/esperri/sounds/118964/) | esperri | CC0 1.0 | 1.08 s |
| `sapi.mp3` | [Freesound — Cow - Moo 2](https://freesound.org/people/JarredGibb/sounds/233129/) | JarredGibb | CC0 1.0 | 1.87 s |
| `ayam.mp3` | [Freesound — Chicken clucking 2](https://freesound.org/people/MBPL/sounds/668804/) | MBPL | CC0 1.0 | 0.72 s |
| `bebek.mp3` | [Freesound — Duck Quacking Twice](https://freesound.org/people/Owen_Garcia/sounds/719109/) | Owen_Garcia | CC0 1.0 | 1.01 s |
| `katak.mp3` | [Freesound — frog_quak](https://freesound.org/people/katzlbt/sounds/361117/) | katzlbt | CC0 1.0 | 1.34 s |
| `mobil.mp3` | [Freesound — car_horn](https://freesound.org/people/KRAFTWERK2K1/sounds/32417/) | KRAFTWERK2K1 | CC0 1.0 | 0.88 s |
| `sepeda.mp3` | [Freesound — Bicycle Bell C6](https://freesound.org/people/gis_sweden/sounds/536554/) | gis_sweden | CC0 1.0 | 1.53 s |
| `kereta.mp3` | [Freesound — Train Horn passenger - 2 Toots](https://freesound.org/people/JotrainG/sounds/647666/) | JotrainG | CC0 1.0 | 1.18 s |

## Replacing assets

Parents can replace any starter object's photo or audio recording in admin mode. Custom replacements are stored in IndexedDB and exported/imported with the object ZIP.
