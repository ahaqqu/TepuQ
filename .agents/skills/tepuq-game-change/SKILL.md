---
name: tepuq-game-change
description: Use when implementing, fixing, or reviewing TepuQ/TariQ game code, UI, input, routes, admin settings, media, or game tests. Loads the relevant game contract and toddler interaction rules before work. Do not use for documentation-only edits or unrelated repository tooling.
---

# TepuQ game change

This is the implementation workflow for game changes in TepuQ/TariQ. The root
`AGENTS.md` stays always-on; this skill tells you which detailed references to
read and how to verify the change efficiently.

## Read before editing

From the repository root:

1. Read `AGENTS.md` core principles and testing rules.
2. Read the **Shared app invariants** and the matching game section in
   `docs/agents/game-contracts.md`.
3. Read `docs/agents/touch-and-ui.md` before touching input, drag/selection,
   buttons, Game Picker layout, or CSS.
4. Read `docs/architecture.md` before changing shared modules, routes, database
   stores, sync, PWA/offline, or several games.
5. Read `docs/agents/deployment-assets.md` before adding or replacing media, or
   changing the service worker/deployment.
6. Use `docs/agents/manual-smoke.md` for broad shell changes or release checks.

Do not load unrelated game sections or reference docs.

## Implement

1. Identify the affected game(s) and shared surfaces: picker, router, DB,
   admin, sync, speech/audio, PWA, or CSS.
2. Read the existing game's `index.js`, pure `game-state.js`, renderer, admin
   tab, and tests before introducing a new pattern.
3. Reuse the play kit, shared selection, drag engine, stage, milestone/timers,
   and speech modules where applicable. Do not copy kiosk mode.
4. Preserve the game's existing input contract. Lift-based games act on lift as
   the sole finger; touch-down games do so deliberately; drag uses slide-to-grab.
5. Keep every failure non-punitive, default settings playable, and celebrations
   personalised.
6. Add or update a focused unit test for behaviour and an E2E assertion for the
   user-visible flow.

## Verify efficiently

Documentation-only changes need no tests.

For game code:

1. After the bulk of implementation, run `bun run test:unit` and
   `bun run build`.
2. Run E2E **last**, only for affected specs. After `dist/` exists:

   ```bash
   bunx playwright test tests/e2e/<game>.spec.js
   ```

3. Also run the picker, router, admin, PWA, or sync specs only when those shared
   surfaces changed.
4. Run the full `bun run test:e2e` only for core/shared/generic changes or an
   unclear blast radius.
5. Use targeted Playwright waits; never add arbitrary `waitForTimeout`.

## Finish

- Update the relevant reference doc and game contract when behaviour or
  structure changes; keep `AGENTS.md` concise.
- Report the tests actually run and any skipped checks.
- Do not commit, push, or open a PR unless explicitly asked.
