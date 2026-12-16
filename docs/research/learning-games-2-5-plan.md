# Implementation plan: five learning games for ages 2–5

Date: 2026-12-14

Status: **Phase 1 (TariQ Bentuk) is implemented (ADR 0023); phases 2-5 remain proposals**.

Research, learning rationale, and detailed play designs:
[learning-games-2-5.md](learning-games-2-5.md).

## 1. Goals and boundaries

### Goals

- Add five distinct learning areas: geometry, comparison, oral syllable
  awareness, emotional understanding, and whole-body action play.
- Keep default settings immediately playable, offline-capable, and enjoyable.
- Reuse the established toddler input and celebration systems.
- Let difficulty grow without reading, timers, punishment, or parent setup.
- Give every game a practical off-screen follow-up.

### Boundaries

- Do not build all five as one indivisible change. Each game must be playable,
  tested, and reviewable on its own.
- Do not introduce precision gestures, camera/microphone surveillance,
  pronunciation scoring, or claims of developmental assessment.
- Do not create a new shared framework for one game. Reuse the existing play kit
  and drag engine first; abstract only when a second game proves the need.
- Do not break the existing fourteen games, picker targets, routes, kiosk mode,
  family-only sync, or offline worker.
- Do not append nineteen buttons without the picker decision in §7.

## 2. Delivery sequence

| Phase | Game | Why this order | Main dependency |
|---:|---|---|---|
| 1 | **TariQ Bentuk** | Existing design, clear shape gap, small SVG content set | Shared drag engine |
| 2 | **TepuQ Ukuran** | Clear comparison gap, simple content and selection rules | Shared lift selection; photo/SVG choice |
| 3 | **TepuQ Ayo** | Adds real-world movement without sensor complexity | Mascot action animations and parent-facing copy |
| 4 | **TepuQ Rasa** | Adds social-emotional learning | Expression artwork and carefully reviewed stories |
| 5 | **TepuQ Suku Kata** | Highest content and audio risk | Recorded Indonesian speech, syllable metadata, specialist review |

Each phase follows: **prototype core loop → formative child/parent check →
complete shell/admin/tests → full regression → update design status**. Do not
start the next content-heavy phase while a known core-interaction problem remains
unresolved.

## 3. Shared implementation approach

For each game, follow the existing play-kit game structure unless a simpler
existing pattern fits better:

```text
src/<slug>-game/
├── index.js        # loop, audio, input ownership, init/destroy
├── game-state.js   # pure rounds, progression, answers, milestone
└── renderer.js     # DOM/SVG only

src/<slug>-admin/
├── index.js
└── settings-form.js

src/styles/<slug>.css
```

Proposed slugs and routes:

| Game | Slug | Deep link |
|---|---|---|
| TariQ Bentuk | `bentuk` | `/tepuq/bentuk` |
| TepuQ Ukuran | `ukuran` | `/tepuq/ukuran` |
| TepuQ Ayo | `ayo` | `/tepuq/ayo` |
| TepuQ Rasa | `rasa` | `/tepuq/rasa` |
| TepuQ Suku Kata | `suku` | `/tepuq/suku` |

These are proposed identifiers, not a request to create all routes before the
games exist.

### Shared systems to reuse

- `src/play-kit/stage.js`: back/replay controls, play area, empty state,
  celebration.
- `src/play-kit/selection.js`: lift-based, single-finger selection.
- `src/play-kit/milestone.js` and `src/play-kit/timers.js`: personalised
  milestone timing and cleanup.
- `src/kata-game/drag-engine.js`: Bentuk dragging, generous magnetic snapping,
  slide-to-grab, and toddler multi-touch handling.
- `src/speech.js`: Indonesian prompts and family recordings where appropriate.
- Existing config, IndexedDB, admin, sync, route, and service-worker patterns;
  inspect their current extension points before adding a new store or payload
  field.

### Common state-machine requirements

The pure game-state module for each game should define:

- the available content and a deterministic default round;
- the current prompt and legal answer/action;
- non-punitive handling of other choices;
- hint eligibility and renewed demonstration;
- automatic progression that changes only one dimension at a time;
- round completion and milestone timing;
- reset/destroy behaviour that cannot leak a round or timer into another game.

Do not infer ability or diagnose development from mistakes. Progression may
reduce help after success and restore help after difficulty, but it must not
label the child.

### Common content and settings requirements

- First round demonstrates itself; instructions are spoken Indonesian.
- No reading is necessary. Any written syllables in Suku are an optional later
  aid.
- Every touched learning object reacts and is named.
- At most two parent settings per game, one normally being **Rayakan Setiap**.
- Defaults work without login, custom photos, recorded family audio, or admin
  configuration.
- No game requires kiosk mode by default. Use kiosk mode only if a separate
  product decision says the game needs it, and then use `src/kiosk-mode.js`
  directly rather than copying it.
- Starter media stays root-absolute and is included in the offline build. New or
  replaced versioned starter media follows the project's cache-busting and
  asset-provenance rules.

## 4. Per-game implementation plan

### 4.1 Phase 1 — TariQ Bentuk

**Core implementation**

- Define circle, square, and triangle pieces with stable IDs, accessible names,
  SVG outlines, and matching silhouette holes.
- Model boards, loose pieces, placed pieces, progression, and milestones in pure
  state.
- Use the shared drag engine. The whole piece is grabbable, slide-to-grab works,
  and the drop target is much more forgiving than the visible silhouette.
- On pickup, name the piece. On a correct drop, snap and celebrate. On another
  hole, return it gently and name its shape.
- Vary colour only in later boards so colour cannot remain the matching cue.

As built (ADR 0023): the correct hole is required from board 1 (with generous
snapping and a demonstrated first piece), not the draft's "accept a piece
anywhere" boards; the boing plays before the shape is named, because speech
cancels whatever is playing.

**Proposed parent settings**

- Jumlah bentuk: 2 or 3 to begin; default allows the designed progression.
- Rayakan setiap: use the established play-kit range and a small default.

**Tests**

- Pure state: matching by shape, mismatch handling, progression, no immediate
  unwanted repetition, and milestone counts.
- E2E: drag to the correct silhouette; wrong hole returns; slide-to-grab works;
  a resting second finger does not steal the drag; later colours do not alter
  shape matching.
- Phone: pieces and holes remain large enough without covering navigation.

**Exit criterion**

A child can understand matching from the demonstration without knowing shape
names in advance, and no precision alignment is required.

### 4.2 Phase 2 — TepuQ Ukuran

**Core implementation**

- Start with the same shared-library photo rendered at two clearly different
  scales. Keep position and size independent so screen position is not a clue.
- If family photos make the comparison visually unclear, use a small built-in
  SVG object set; do not crop or distort a photo merely to force a size cue.
- Model concept, object sizes, asked attribute, attempts, progression, and
  milestone in pure state.
- Use lift selection. Name whichever object is selected before repeating or
  advancing as appropriate.
- Begin with besar, then kecil. Add panjang–pendek only with objects whose length
  is visually meaningful.
- For three-object rounds, implement “paling besar” and then sequential
  biggest-to-smallest selection as separate progression steps.

**Proposed parent settings**

- Konsep: besar–kecil only or automatic mixed progression.
- Rayakan setiap.

**Tests**

- Pure state: bigger/smaller comparisons, longer/shorter comparisons, three-item
  extremes, sequential ordering, and difficulty changes one dimension at a time.
- E2E: lift after sliding onto an object selects it; a second resting finger
  prevents selection; another choice is named without punishment; hint and
  milestone remain usable.
- Empty state: no usable library photo still leaves a working back button.
- Layout: scaled objects retain their aspect ratio and have sufficiently large
  hit areas.

**Exit criterion**

The child is responding to relative magnitude, not memorising position, colour,
or object identity.

### 4.3 Phase 3 — TepuQ Ayo

**Core implementation**

- Create a small action pack with Indonesian verbs, short prompts, and mascot
  animations: tepuk tangan, lambaikan tangan, angkat tangan, sentuh lutut, jalan
  di tempat, and supervised lompat di tempat.
- Include seated/lower-movement alternatives. Keep standing actions in a safe,
  parent-supervised set.
- Model the current action deck, demonstration, completion star, one/two-step
  progression, and milestone in pure state.
- The child performs away from the screen; the completion star advances the
  game. Do not use a camera, microphone, accelerometer, timer, or false motion
  detection.
- Demonstrate every action visually and verbally. Two-step prompts appear only
  after one-step actions are familiar.

**Proposed parent settings**

- Gerakan: seated/lower-movement or standing mixed set.
- Rayakan setiap.

**Tests**

- Pure state: action rotation, no unintended immediate repetition, one/two-step
  progression, seated-set filtering, and milestones.
- E2E: demonstration plays, replay works, star advances only under the intended
  selection rule, and no sensor permission is requested.
- Manual: every animated action matches its spoken verb; parent copy explains
  safe space, supervision, and seated alternatives.

**Exit criterion**

The activity encourages shared movement and remains understandable without
claiming that the browser observed or graded the child.

### 4.4 Phase 4 — TepuQ Rasa

**Core implementation**

- Extend the familiar mascot with clearly distinguishable senang, sedih, marah,
  and takut expressions. Review them with Indonesian parents before building a
  large story set.
- Model expression rounds, explicit-cue stories, accepted kind responses,
  progression, hints, and milestone in pure state.
- Use lift selection and the same non-punitive response pattern as Tubuh/Cari.
- Begin with two expressions. Add stories only after the basic emotion words are
  familiar.
- Keep emotional cues explicit in early stories. In helping rounds, accept every
  safe kind response rather than enforcing one universal emotional reaction.

**Proposed parent settings**

- Jumlah rasa: 2 or 4; default allows the designed progression.
- Rayakan setiap.

**Tests**

- Pure state: emotion rotation, explicit story answers, multiple accepted helping
  responses, progression, hints, and milestone.
- E2E: lift selection and multi-touch rules; every face is named; a non-asked
  expression never produces punishment; stories can be replayed.
- Content review: no story grades the child's own feelings, treats a face as
  infallible evidence of an inner state, or presents the game as a calming tool.

**Exit criterion**

Children and parents can distinguish the depicted expressions, and the helping
rounds encourage empathy without teaching a single “correct” way to feel.

### 4.5 Phase 5 — TepuQ Suku Kata

**Core implementation**

- Start with a small built-in pack of familiar two-syllable words. Add three- and
  four-syllable words only after the core interaction is understood.
- Bundle clear human-recorded Indonesian whole-word and syllable audio. Store
  syllable boundaries manually; do not derive them with an English syllable
  algorithm or assume browser TTS will pronounce fragments correctly.
- Model the word pack, syllable markers, model/together/child-turn stages,
  optional written syllables, progression, and milestone in pure state.
- Each lift on the sound drum plays the next syllable and fills a marker. Extra
  taps after completion replay the whole word.
- No microphone, speech recognition, pronunciation score, or mastery claim.
- Keep the game understandable when spoken language is replayed repeatedly and
  when the device has no Indonesian TTS voice.

**Proposed parent settings**

- Tulisan suku kata: hidden or shown after the spoken response.
- Rayakan setiap.

**Content review**

- Have an Indonesian early-literacy specialist review vocabulary, syllable
  segmentation, and pronunciation before expanding the pack.
- Keep this as oral sound play, not a complete reading curriculum. Any future
  initial-sound or phoneme activity is a separately designed progression, not a
  silent addition to this phase.
- Log media provenance and licence/permission in `docs/assets-sources.md`; keep
  audio small, offline-cacheable, and versioned.

**Tests**

- Pure state: syllable counts, stage transitions, word completion, extra-tap
  behaviour, optional writing, and milestones.
- E2E: recorded audio is requested from versioned root-absolute URLs; repeated
  taps do not skip content; lift and multi-touch rules work; replay is unlimited.
- Offline: every default word, photo, and clip works with the network disabled.
- Manual: listen to every whole word and syllable on phone speakers at normal
  volume.

**Exit criterion**

The child can participate in model → together → child-turn word play without
reading, and every default clip is intelligible and correctly segmented.

## 5. Shell and admin checklist for each phase

Complete this checklist per game rather than saving all integration until the
end:

- Add the stage and one picker button with Indonesian label and emoji.
- Place the button in the easy-to-difficult sequence. Bentuk belongs before the
  harder Pasang assembly; Suku belongs before letter-based Kata. Validate the
  final position with the same difficulty rationale as the existing picker.
- Add the `/tepuq/<slug>` route, tab title, direct-load support, refresh,
  in-game back, and browser Back/Forward.
- Add scoped styles through `src/styles/main.css`; no global selectors that can
  affect another stage.
- Add defaults, IndexedDB settings, admin tab, and only the documented parent
  settings.
- Preserve the existing ZIP import/export contract and confirm family sync
  carries the new settings where applicable. Do not add settings to ZIP exports
  without a separate product decision. The public app must still make no sync
  API call or expose the family UI.
- Register init/destroy cleanup: timers, audio, object URLs, pointer handlers,
  and animations.
- Update the build's offline precache through the existing build process; do not
  hand-edit generated `dist/sw.js`.
- Record assets and licences, update architecture/project documentation if the
  structure changes, and mark the research design as built only after it matches
  the implementation.
- Add an ADR when the game introduces a significant architectural or interaction
  decision; otherwise keep documentation proportionate to the change.

## 6. Test plan

### 6.1 Behaviour-first unit tests

Write Vitest tests around observable behaviour, not implementation details:

- Given a default state, when the first round starts, then a solvable prompt is
  produced.
- Given another choice, when the child selects it, then the game names/reacts to
  it without reducing a score or locking progress.
- Given inactivity/difficulty, when help is due, then a focused hint or renewed
  model is selected.
- Given repeated success, when difficulty grows, then only one dimension grows.
- Given the milestone interval, when the required successes complete, then the
  personalised milestone is triggered at the correct visible phase.

Use deterministic randomness where a game rotates content.

### 6.2 Playwright E2E tests

Use `test.step` with Given/When/Then language. Prefer explicit DOM assertions;
no arbitrary sleeps. Cover:

- picker launch, deep link, refresh, in-game back, browser Back/Forward;
- default round, correct action, non-punitive alternative action, hint, and
  milestone;
- slide-onto-target then lift where applicable;
- slide-to-grab and wrong-drop return for Bentuk;
- second-finger/resting-palm behaviour according to the shared input contract;
- replay, destroy/re-entry cleanup, admin defaults and changed settings;
- empty state for games that depend on the shared photo library;
- phone-sized real taps on picker, back/replay, Admin link, and form controls;
- offline reload and media after a production build.

Do not add a game to kiosk-mode tests unless it actually joins shared kiosk
mode.

### 6.3 Required regression checks

After each implemented phase:

```bash
bun run test:unit
bun run build
bunx playwright test tests/e2e/<affected-game>.spec.js
```

Add any other specs affected by shared changes (for example, the picker or
router specs). Run E2E last, after the bulk of the implementation. Reserve the
full suite for core/shared/generic changes or when the blast radius is unclear;
before calling the batch complete, run it once if the batch changed shared shell
code such as the picker, router, or service worker.

Also run the relevant manual smoke flow and production-preview offline check.
TepuQ Tembak remains manually checked according to the existing project
checklist.

## 7. Game Picker decision gate

The current picker has fourteen buttons. Five additions produce nineteen.
Existing research measured roughly fifteen as the practical flat-picker ceiling,
and a fifteenth button already needs an explicit small-phone decision.

### Before integrating the fifteenth button

- Review the 320×480 result with the actual new button.
- Keep every button square and at least 60 px, with no overlap of Admin/login or
  gameplay controls.
- Explicitly accept scrolling only where all buttons cannot fit at that size;
  do not shrink merely to avoid the decision.

### Before integrating the remaining games

Choose and document a navigation approach based on the tested nineteen-button
layout. The default proposal to evaluate first is **one flat, ordered picker
that scrolls when necessary**, because it preserves direct routes and avoids a
second menu. A redesign is allowed only as a separate product decision, not as
an accidental side effect of adding games.

Test at minimum:

- 320×480 and 320×360 portrait;
- 360×640 and 375×667 portrait;
- a small landscape viewport;
- desktop;
- touch scrolling, every game's launch, Admin access, and family login where
  applicable.

## 8. Formative validation with Indonesian families

Run a small usability pilot separately for ages 2–3 and 4–5. This is not a
clinical or developmental assessment and should not produce a child score.

### Setup

- Small Android phone in portrait, default settings, and the intended parent
  proximity.
- One adult demonstration, then avoid coaching unless the game's hint would
  provide it.
- Test both ordinary touch and the child's natural palm/second-finger contact.
- Include a device without an Indonesian TTS voice; Suku must still use its
  bundled recordings.
- Ask the parent to try the off-screen follow-up afterwards.

### Observe

- Does the child understand what to do without reading?
- Is the learning cue visible: shape rather than colour, size rather than
  position, spoken syllable rather than written letters?
- Do hints recover from confusion without an adult taking over?
- Does accidental contact cause an unwanted choice or drag?
- Is the recorded speech clear on a phone speaker?
- Does Ayo result in safe shared movement rather than prolonged screen watching?
- Do Rasa stories allow more than one plausible feeling or kind response?
- Does the milestone provide a natural stopping point?

Revise the interaction or content before adding more rounds, assets, or settings.
A child's difficulty is evidence to improve the prototype, not a deficit to
record about the child.

## 9. Definition of done for each game

A game is done only when:

- its default first round and full progression work;
- it teaches the intended new skill rather than duplicating an existing loop;
- toddler lift/drag and multi-touch behaviour match the shared contract;
- hints, replay, celebration, back, and destroy/re-entry all work;
- admin defaults and settings persistence work, existing ZIP import/export is
  unchanged, and family-sync behaviour is verified where applicable;
- unit and E2E coverage matches the behaviours above;
- small-phone picker and game layouts remain usable;
- production build and offline loading pass;
- new media have provenance, licensing/permission, size checks, and cache
  versioning where required;
- documentation describes the game **as built**, including any departure from
  this proposal;
- `bun run test:unit` and `bun run build` pass, plus the affected E2E specs; the
  full E2E suite passes when shared/core code changed.

No commit, push, pull request, or deployment is implied by this plan; each needs
an explicit user request.
