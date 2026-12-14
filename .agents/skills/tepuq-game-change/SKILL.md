---
name: tepuq-game-change
description: Use when changing TepuQ/TariQ game code, UI, input, routes, admin settings, media, or game tests. Loads the relevant contracts and toddler-input rules before editing. Not for documentation-only work.
---

# TepuQ game change

1. Read `docs/agents/game-contracts.md` shared invariants plus the affected
   game's section. Add `docs/agents/touch-and-ui.md` for input, buttons, picker
   layout, or CSS.
2. For shared modules, routes, DB, sync, or PWA, read `docs/architecture.md`.
   For media or deployment, read `docs/agents/deployment-assets.md`.
3. Follow the existing game pattern (`index.js`, pure `game-state.js`, renderer,
   admin tab, tests). Reuse the play kit, selection, drag engine, stage,
   milestone/timers, and speech modules. Do not copy kiosk mode.
4. Preserve the game's input contract, default playability, non-punitive
   responses, and personalised celebrations.
5. Add focused unit coverage for behaviour and an E2E assertion for the
   user-visible flow.
6. After the bulk of implementation, run `bun run test:unit` and
   `bun run build`. Run E2E last, affected specs only:

   ```bash
   bunx playwright test tests/e2e/<game>.spec.js
   ```

   Run the full suite only for core/shared changes or an unclear blast radius.
7. Update the relevant contract/reference when behaviour or structure changes.
   Report tests actually run; do not commit, push, or open a PR unless asked.
