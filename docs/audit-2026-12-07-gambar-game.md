# Audit — src/gambar-game — 2026-12-07

Read-only audit (code-audit skill: implicit state machines, coupling, docs, comments — judged on reasons).
Scope: 10 files, ~1280 lines. Method: `scan.sh` inventory; parent read all 10 files + `config.js` + `main.js`;
2 evidence subagents (states+comments, structure+docs). All behaviour claims verified at HEAD with `file:line`;
dead-code and doc claims re-verified by the parent (barrel/exit-anim/`renderStaticCard`/`escapeHtml` greps at HEAD).
Both evidence ledgers are folded in; they agree on every overlapping finding.

## Verdict
- **UX** — Instant, celebratory play at defaults. Two reachable defects: milestone confetti/TTS fire over the Game Picker after an exit during the 10s pause (S3); a stalled target photo leaves an invisible card that turns every tap into a miss-boing (S11).
- **DX** — The 7× copy-pasted admin guard, 10 scattered mode comparisons, ad-hoc timer cleanup and the `setState` identity trap make every new handler or timer a drift risk (S1, S5–S8).
- **AX** — Round state is greppable in one file, but "what happens if X" for mode/celebration spans three files; anonymous timers are invisible to grep (S3, S8).

## Ledger

ID | file:line | finding | why it matters | what instead
S1 | game-state.js:15-21 | `getState()` returns the live object; `setState()` replaces it via spread | captures go stale at the next `setState`; writes silently lost | `setState = Object.assign(state, patch)`
S2 | game-state.js:1-13,24-36 | initial-state literal duplicated by hand | one-sided field add leaves it `undefined` after reset | one `freshState()` factory for both
S3 | logic.js:23-29,49-51,79-83; mode-manager.js:92-99 | `destroyGame` cancels `targetTransitionTimer` only; confetti (400/800ms) + TTS (1600ms) timers are anonymous | 5th target tap → Escape → "Selamat, kamu hebat!" + fanfare fire over the Game Picker | collect milestone timer ids; cancel all in `destroyGame`
S4 | mode-manager.js:36-42 | `currentMode` set AFTER `await unlockAudioContext()` | a tap during the window skips the target branch and pops a Bebas card in Target mode | set mode before the await, or guard `handleSuccess` on `mode === null`
S5 | logic.js:233-249; game-state.js:24-36 | auto-smash chain survives `resetGameState` (field nulled, no `clearTimeout`) | same-'bebas' re-entry without destroy first → two chains sharing one field; only picker ordering saves it today | cancel inside `resetGameState`, or epoch-stamp chains
S6 | logic.js:172-174,218-231 | `burstActive`+`burstObjectId`+`burstTimer` triple hand-cleared in 3 places | one missed clear leaves a phantom "current" object | one expiry timestamp consulted instead of three fields
S7 | input.js:76,120,155,162,166,172,190 | admin guard copy-pasted across 7 handlers | the next handler leaks gameplay into admin; `keyHandler` (:303) is already unguarded | one `isAdmin()` wrapper gating every handler
S8 | logic.js:161,235,247; input.js:143,167,173,204; mode-manager.js:30,56 | mode encoded as 10 scattered string compares in 3 files | a typo'd mode falls through to the Bebas path with no error | named constants + `isTargetMode()`/`isPlaying()`
S9 | input.js:92,131,194; mode-manager.js:46,50,108 | emptyState truth = a DOM class string, 3 readers + 3 writers | a second writer breaks the act-guards silently | one `isEmptyStateShown()` owned beside the writer
S10 | input.js:121,191 | backTrigger exemption matches the exact element only | a child node inside the trigger arms back AND pops a card | `e.target.closest('#backTrigger')` in one shared guard
S11 | card.js:130-133; input.js:139-143 | unknown-aspect card `visibility:hidden` until img load; stalled URL stays hidden | hidden elements fail hit-testing → every tap is a miss-boing; no way to succeed | reveal deadline: letterboxed fallback after ~1s
S12 | input.js:151,212; logic.js:153-156 | pointerdown AND touchstart both reach `handleSuccess`; only `debounceMs` dedupes | `debounceMs=0` (allowed by the `>0` check, reachable via sync payload) → double card + double speak | ignore pointerdown when `e.pointerType !== 'mouse'`
S13 | input.js:246; mode-manager.js:55-59 | back long-press dispatches `tepuq:gambar-back-to-menu` twice (`.finally` + fs-change) | only the picker's `currentGame` guard prevents double destroy | let fs-change own it; keep `.finally` only when not fullscreen
S14 | logic.js:155-159 | `lastInteractionTime` written before the `active.length` check | a tap with zero active objects burns the debounce window | check `active.length` first
T1 | input.js:119-152 vs 189-213 | onTouchStart/onPointerDown duplicate ~18 of 25 lines and have drifted (pointer path skips no form targets) | correctness leans on debounce ordering; the copies drift further every edit | one `actAtPoint()` helper; thin handlers
T2 | input.js:76,120,155,162,166,172,190 | admin guard copy-pasted 7×; onContextMenu/onDragStart/keyHandler lack it | 10 copies of one predicate invite the drift already present | `isAdmin()` helper in all 10 handlers
T3 | input.js:91-92,130-131,193-194 | emptyState guard repeated 3× verbatim | a rename of `hidden` breaks 3 places | `isEmptyStateVisible()` beside `isAdmin()`
T4 | game-state.js:1-13 vs 24-36 | 11-field initial literal duplicated whole | one-sided add = silent state bleed between modes | one `freshState()` factory (= S2)
T5 | index.js:1-6 | barrel re-exports 6 files; nothing imports it (game-picker and tests import files directly) | dead "entry point" misleads docs and readers; AGENTS.md:48 row is wrong | delete index.js, or route game-picker through it
T6 | card.js:218-224 | escapeHtml/escapeAttr never called; third copy in repo (utils.js:1, admin/editor.js:466-470) | dead sanitizers rot and diverge | delete; import from utils.js if ever needed
T7 | animations.js:11-15,25-31 | resolveExitAnimation/addExitAnimationClasses have zero production callers (only tests/unit/animations.test.js); EXIT_ANIMATIONS exists solely to feed them; real exit is the WAAPI fade (card.js:81-89) | a whole exit-animation feature is dead but tested, implying it works | delete the trio + EXIT_ANIMATIONS + test, or wire it into the fade path
T8 | card.js:226-231 | exported renderStaticCard has no caller | dead export widening the module surface | delete it
T9 | input.js:161-163 | onTouchEnd body is only an admin guard; registered `passive:false` for no effect | lies about the input contract | delete handler + its two listener lines
T10 | index.html:91 | legacy `#card` div is never shown (nothing removes `hidden`) yet kept as fallback in input.js:140,201 + effects.js:67 | dead DOM node keeps 3 fallback paths alive | remove the div and the `|| getElementById('card')` fallbacks
T11 | input.js:246; mode-manager.js:30-33,55-59 | one long-press dispatches the back event twice (`.finally` + fs-change); only game-picker.js:83 prevents double destroy | exit-contract correctness lives in a guard in another module | guard the dispatch like the sfx: `if (getCurrentMode() !== null)` (= S13)
T12 | logic.js:62,71 | fetchCurrentUser called twice per celebration; overlay and audio names resolve in separate promises | wasted request; "Hebat, X!" overlay possible with anonymous audio | fetch once, pass `user` to both
T13 | input.js:339-350 vs utils.js:174-180 | showBlockedToast reimplements showToast on the same `#toast` element with divergent class handling | two writers to one DOM element can fight | reuse showToast (add error param)
T14 | 6 files | module reads 8 DOM ids by raw string across 6 files; the interface is documented nowhere | a renamed id breaks the game with no helper | one `ids.js` map naming the DOM contract
T15 | input.js:83-87 vs 246 | Escape exits without leaving fullscreen; long-press always exits fullscreen first | two exits, two kiosk end-states; ADR 0011 doesn't note the difference | make Escape exit fullscreen too, or document the asymmetry

## Machines

```
M1  game phase + celebration/timer lifecycle      game-state.js:1-37 · logic.js:22-84 · mode-manager.js:90-118
    before (implicit)                             after (explicit)
    mode + targetCelebration + 4 timer fields;    Phase = idle|playing|celebrating (+mode);
    transitions in 5 bodies; confetti/TTS         beginCelebration() owns every milestone
    timers anonymous → uncancelable               timer behind one cancel(); destroy calls it
    playing ─5th tap→ celebrating ─10s→ playing          (same edges, all cancelable)
      │escape             │escape                       │escape
      ▼                   ▼                             ▼
     idle (ghost confetti+TTS leak)                   idle (silent)
```
Transition table: idle ─startMode(mode)─▶ playing(mode) [guard: appState; effect: reset, kiosk, arm auto-smash];
playing ─5th streak─▶ celebrating [guard: !celebrating; effect: stop auto-smash, clear cards, arm transition+confetti+TTS, all cancelable];
celebrating ─timer─▶ playing [guard: mode unchanged; effect: advanceTargetCard];
any ─destroyGame/Escape/back─▶ idle [effect: cancel celebration bundle + auto-smash + fs sub].
Migration map: `currentMode:null`→idle; `'bebas'|'target'`→playing(mode); `targetCelebration:true`→celebrating; unknown→idle (none exist today).
Proof behaviour unchanged: `tests/unit/logic.test.js`, `tests/e2e/bebas.spec.js`, `tests/e2e/target.spec.js` stay green; new fake-timer test: destroy mid-pause → no confetti/TTS.
Cost: `showTargetCelebrationPause` + `destroyGame` (~2 sites). UX + / DX + / AX +. **Decision: M1 adopt.**

```
M2  back-trigger arm/cancel                       input.js:215-336
    idle ─press→ arming(250ms visual, 1380ms buzz) ─1500ms→ fired → exit-fs → picker
      └─cancel on any release/leave/other-touch-id─┘     (behaviour correct today, verified)
```
Double dispatch already absorbed (`mode !== null` sfx guard + picker `currentGame` guard). A rewrite risks a tested 1.5s gesture for a DX-only gain. UX −risk / DX + / AX +. **Decision: M2 defer** (S10's `closest()` fix lands as an issue).

```
M3  card lifecycle                                card.js:45-207 · gameplay.css:97-116,224-228
    before: thump(0.4s) always beats entry(0.45-0.7s)    after: fade keyed to the ENTRY animation;
    to the {once:true} animationend → a card revealed    hidden cards don't thump until reveal;
    late never schedules its fade (piles to 6);          stalled image reveals at a deadline (S11);
    removal sites (trim/clear/destroy) hand-revoke       one retireCard() = revoke+remove for all 4 sites
```
Transition table: created ─aspect known─▶ revealed │ created ─aspect unknown─▶ hidden ─img load/error─▶ revealed ─entry animationend─▶ fading(visibleSeconds) ─400ms─▶ retired(revoke+remove); any ─destroyGame─▶ retired.
Migration map: no persisted values (DOM classes unchanged); all four removal call sites map to `retireCard()`.
Proof: new unit test (hidden card + late reveal → fade still scheduled); `tests/e2e/bebas.spec.js`, `target.spec.js` stay green.
Cost: `card.js` + 4 removal call sites. UX + / DX + / AX +. **Decision: M3 adopt.**

## Docs

ID | doc:loc | claim | tested | verdict | replacement
D1 | AGENTS.md:11 (core principles #4) | "Every tap/select action must … act when the finger is LIFTED … never act while another finger is already touching" | yes — Gambar acts on touchstart/pointerdown (input.js:133→151, 196→212), at the down-point (e.touches[0], :137), with no `touches.length` act-guard (the only length check is onTouchMove's scroll guard :156); only Cari (selection.js:16-27) and Kata/Pasang implement the rule | disagree (scope) | the rule was derived from Cari selection + Kata/Pasang drag; for a smash-anything game acting on touch-down is the design (instant feedback; extra palms are harmless in Bebas, debounce masks doubles). Rewrite: "every lift-based selection or drag action (Cari, Kata/Pasang) follows this; TepuQ Gambar (and Balon) deliberately act on touch-down for instant pop feedback"
D2 | AGENTS.md:262 (Dev Rule 2) | "Skip INPUT, TEXTAREA, and SELECT targets entirely" | yes — only onTouchStart (:124) skips all three; onKeyDown (:79) skips not SELECT; onPointerDown (:189-198) skips none | disagree | fix the code (SELECT at :79, skip in onPointerDown) or rewrite the rule to name the paths it is true for (= T1's drift)
D3 | AGENTS.md:264 (Dev Rule 4) | corner: own listeners, `pointer-events:none`, touches only while `armed` | yes — gameplay.css:238-246,248-249; input.js:221,334; e2e asserts it (tests/e2e/game-picker.spec.js:139-161) | keep
D4 | AGENTS.md:261 (Dev Rule 1) | no `preventDefault()` while `#emptyState` is visible | yes for touchstart/pointerdown/wheel; onKeyDown violates the letter: Escape preventDefaults at :84 before the emptyState guard at :91-92 (harmless — Escape cannot click the Admin link) | keep, with code fix | move the Escape branch below the emptyState guard so the doc stays literally true
D5 | AGENTS.md:265 (Dev Rule 5) | "Every game input handler must early-return when admin" | yes — 7 of 10 guard; onContextMenu (:179), onDragStart (:185), keyHandler (:303-308) do not; `body.admin` is bootstrap-only (main.js:78-84) so co-existence is impossible at HEAD | rewrite | either add the 3 missing guards or rewrite: "the gameplay handlers (keydown/touch*/pointerdown/wheel/beforeunload) early-return when admin"
D6 | AGENTS.md:201 | key bindings case-insensitive (Gambar) | yes — onKeyDown passes raw e.key (:104); normalizeKey trims+lowercases (utils.js:155-158); unit-tested (tests/unit/logic.test.js:57) | keep
D7 | AGENTS.md:204 | Target celebrates every 5th tap, names the child | yes — logic.js:16,139-146,62-77 (see T12 for the double-fetch wart) | keep
D8 | AGENTS.md:48-57 (structure rows) | "index.js # Gambar entry point"; "game-state.js # centralized mutable game state" | yes — rows 49-57 match HEAD; row 48 is wrong (index.js imported by nothing, T5); game-state holds only round state (mode-manager/input keep private module state) | rewrite | delete the row with index.js, or "barrel re-exports (unused)"; "round state (mode, timers, streak, pool)"
D9 | docs/architecture.md:153 | "input.js only calls preventDefault() during actual gameplay, and never while the empty state is shown" | yes — false in two spots: Escape keydown (:84, before the guard) and onContextMenu (:179-183, no emptyState or mode check) | rewrite | "gameplay touch/pointer handlers only preventDefault once the empty state is gone (Escape and contextmenu excepted)" — or fix the code per D4
D10 | docs/adr/0011-flat-game-picker.md:30-36 | "The call is harmless when it happens twice for one gesture" | yes — verified: double dispatch (input.js:246 + mode-manager.js:55-59) is neutralized by game-picker.js:83 | keep | accurate at HEAD; the harmlessness is one cross-module guard away from breaking — hence T11's local guard

## Comments

ID | file:line | claim | tested | verdict | reason/replacement
C1 | input.js:1-4 | bindGameInput returns a cleanup the caller must call | yes (game-picker.js:177,269-270) | keep
C2 | input.js:12 | "Keep handler references at module scope" — the handlers are top-level anyway; module scope keeps the cleanup closure | yes | rewrite | "keep the cleanup closure at module scope so re-bind/unbind can remove listeners"
C3 | input.js:89-90 | empty state's Admin link must keep Enter/Space | yes (index.html link; guard precedes preventDefault) | keep
C4 | input.js:128-129 | same, touch path | yes | keep
C5 | input.js:144-145 | boing debounced in speech.js | yes (speech.js:130-150, 250ms gate) | keep
C6 | input.js:205-206 | same, pointer path | yes | keep
C7 | input.js:218-220 | corner only takes touches while armed; passes through on Picker | yes (CSS + class add/remove) | keep
C8 | mode-manager.js:11-12 | no menu of its own; Bebas/Target are Picker buttons | yes (game-picker.js:172-178) | keep
C9 | mode-manager.js:23-26 | Escape/back/fullscreen all end at backToGamePicker; event avoids circular import | yes (game-picker.js:82-85) | keep
C10 | mode-manager.js:28-29 | silent when no mode running; back trigger exits fullscreen first so both paths land here | yes | keep | sharpen: the event is dispatched twice (S13); the guard mutes sound, not dispatch
C11 | mode-manager.js:88-89 | "Clean teardown … Stops timers" | yes — but it does NOT stop the celebration confetti/TTS timers (S3) | rewrite | name which timers it stops, or fix S3 and keep the claim
C12 | mode-manager.js:92-93 | celebration timer would pop a card onto the Picker | yes (cleared at :95-98) | keep
C13 | mode-manager.js:107-108 | empty state belongs to the game, not the menu | yes | keep
C14 | logic.js:11-15 | every 5th tap celebrates; 5 because a tap is one gesture | yes for 5; Kata half unverified here | keep
C15 | logic.js:19-21 | non-blocking milestone: confetti, TTS, then fanfare | yes (lines 22-30) | keep
C16 | logic.js:32-33 | every 5th tap freezes ~10s before advancing | yes (guard :155, timer :79) | keep
C17 | logic.js:43-45 | tapped card hidden so overlay is the only thing on screen | yes (clearPopCards :45) | keep
C18 | logic.js:47 | "Initial burst … plus two follow-ups" | yes — restates :48-51 | delete
C19 | logic.js:70 | "Keep the Kata-style audio celebration running" | yes — the call STARTS it; nothing was running | rewrite | "Also play the Kata-style audio celebration during the pause"
C20 | logic.js:139-141 | keyboard bursts from center | yes (confetti.js:14-15 `x ?? center`) | keep
C21 | game-state.js:11 | targetStreak: every 5th celebrates (see logic.js) | yes | keep
C22 | game-state.js:12 | targetCelebration true during the pause | yes | keep
C23 | card.js:72-73 | unknown-aspect cards stay hidden until load+size, then entry anim runs | yes | keep
C24 | card.js:130-131 | same mechanism; gives the reason (no letterbox) | yes | keep (merge with C23 if trimming)
C25 | fullscreen.js:74-75 | Alt+Tab/Ctrl+W/OS gestures untrapable; PWA fullscreen most reliable | OS-level claim, consistent with input.js:107-116 | keep

## Verification

**neither** — the existing harness (Vitest + Playwright) already drives this surface (bebas/target specs), so no tooling gap. The real gap is missing cases in that harness: celebration × destroy interleaving (S3), card fade after late reveal (M3), auto-smash re-entry (S5) — each addable as a fake-timer unit test or a small E2E step, catching the failures found above. No formal gap: no lease/claim/retry protocol, and the failure class is UX-visible, not data loss.

## Issues

ID | title | recommendation
S3, S5, S6, S1, S2 | celebration/timer leaks + state-object hygiene (M1's core) | implement — one PR: explicit phase + cancelable celebration + Object.assign setState + freshState()
S4 | tap during startMode's audio unlock pops a Bebas card in Target mode | implement — set mode before the await
S11 | stalled image = invisible target card; every tap is a miss-boing | implement — reveal deadline (part of M3)
S12 | pointer+touch double-act relies only on debounceMs | implement — ignore pointerdown when `e.pointerType !== 'mouse'`
S14 | debounce window burned when no objects are active | implement — reorder checks
S7, S8, S9, T1, T2, T3 | guard/mode/emptyState duplication with live drift | implement — `isAdmin()`, `isEmptyStateVisible()`, mode helpers, one `actAtPoint()` (= S7, S8, S9 + T1-T3)
S10 | backTrigger exemption matches exact element only | implement — `closest('#backTrigger')`
S13, T11 | back event dispatched twice; harmlessness lives cross-module | implement — guard dispatch with `getCurrentMode() !== null`
T5, T6, T7, T8, T9 | dead code: barrel index.js, card.js sanitizers, exit-animation trio, renderStaticCard, no-op onTouchEnd | implement — one deletion PR (T7: decide delete vs wire-in first)
T10 | legacy `#card` div keeps 3 dead fallback paths | implement — remove div + fallbacks
T12 | fetchCurrentUser called twice per celebration | implement — fetch once, share `user`
T13 | showBlockedToast reimplements showToast on the same element | implement — reuse showToast
T14 | 8 DOM ids as raw strings across 6 files | implement — one ids map / documented contract
T15 | Escape vs long-press differ on fullscreen exit | implement — align, or document in ADR 0011
M1 | explicit game-phase machine with cancelable celebration | implement
M2 | explicit back-trigger arm/cancel machine | defer
M3 | card lifecycle: fade keyed to entry animation + retireCard() | implement
D1 | core-principle #4 scope vs Gambar/Balon touch-down design | implement — doc rewrite (owner decides code vs doc)
D2, D5 | Dev Rules 2 & 5 overclaim at HEAD | implement — doc rewrite or complete the guards
D4, D9 | Escape/contextmenu preventDefault breaks rule-1's letter (AGENTS.md:261, architecture.md:153) | implement — code fix (move Escape branch) + doc stays true
D8 | structure-table row 48 wrong (dead index.js) | implement — rewrite row with T5
D3, D6, D7, D10 | verified accurate at HEAD | drop
C2, C11, C19 | three comments misdescribe the mechanism | implement — reword
C18 | comment restates the code | implement — delete
C10 | comment hides the double dispatch | implement — sharpen with S13/T11
C1, C3-C9, C12-C17, C20-C25 | verified accurate at HEAD | drop

---
No PR opened: AGENTS.md rule 4 forbids commit/push/PR unless the owner asks.

## Applied — 2026-12-07 (owner: "fix everything easy or high impact")

Implemented: S1–S5, S7, S9–S14, T1–T3, T5, T6, T8, T9, T10 (fallbacks only — the `#card` div stays: E2E asserts it), T11, T12, T7 (wired the exit-animation trio into the card fade instead of deleting — the admin control now does what it promises), M3 (entry-keyframe filter + 1.5s reveal deadline), C2/C10/C18/C19 comment fixes, D1/D4/D8/D9 doc rewrites, D2/D5 completed in code so the rules are true at HEAD.
Left (difficult, little gain, or owner decision needed): S6 redesign (timer-clearing in resetGameState covers the risky part), S8 mode-string helpers, T13 toast delegation (visual risk), T14 ids map, T15 fullscreen asymmetry, the full M1 phase-enum refactor, M2 (defer).
Verification at the change: `bun run test:unit` 291 ✓ · `bun run test:e2e` 118 ✓ · `bun run build` ✓.
