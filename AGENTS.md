# TepuQ & TariQ — Agent Instructions

Browser-first learning games for toddlers (15+ months). "TepuQ" means tap,
"Cari" find, "Pasang" fit, and "TariQ" drag.

Fifteen Game Picker entries, no second menu: TepuQ Gambar (Bebas, Target),
Balon, Tubuh, Cari, Suara, Hitung, Musik; TariQ Garis, Bentuk, Taruh, Pasang,
Kata; TepuQ Lari and Tembak. Each game has `/tepuq/<game>` (Tembak: `/tembak/`), a
shared admin, and optional family-only sync. Stack: Vite, Bun, vanilla JS,
IndexedDB, Vitest, Playwright, Cloudflare Pages/KV
([architecture](docs/architecture.md)).

## Core principles

- **Fun and simple.** Keep it joyful and easy.
- **Defaults work.** The game runs without configuration.
- **Celebrate by name.** Milestones say "Kamu hebat, Qila" when logged in,
  otherwise "Kamu hebat!".
- **Design for toddler hands.** Lift actions act on lift, at the lifted point,
  and only as the sole finger down. Touch-down games (Gambar, Balon, Musik,
  Hitung) do so deliberately; tracing uses one driving finger. Never require
  precision or multi-finger gestures. See
  [touch rules](docs/agents/touch-and-ui.md).
- **Kiosk mode is shared.** Only Bebas, Target, and Balon join it, only through
  `src/kiosk-mode.js`. Never copy it.
- **Browser-first.** Data lives in IndexedDB. `/` is public: no sync UI and no
  `/api/*` calls. The unlisted `/keluarga` enables family sync persistently;
  never link it publicly.

## Commands

```bash
bun install
bun run dev          # http://localhost:5173
bun run build        # dist/ + offline worker
bun run preview      # port 4173
bun run test:unit
bun run test:e2e     # build + full suite (expensive)
bunx playwright test tests/e2e/<game>.spec.js  # targeted, after dist/
bunx wrangler pages dev dist                   # Pages Functions + KV
```

## Rules

0. End chat with: "Roger Sir TepuQ, this is the end."
1. Make minimal changes; do not refactor unrelated code.
2. Test proportionally:
   - docs only → no tests;
   - code → `bun run test:unit` + `bun run build`;
   - E2E last, affected specs only;
   - full E2E only for core/shared/generic changes or unclear blast radius.
3. Keep docs terse and accurate. State constraints and commands, not
   rationale or obvious code behaviour. Put detail in the relevant reference,
   not in this file.
4. Do not commit, push, or open a PR unless asked.
5. Use `bun`/`bunx`, not npm, npx, or yarn.
6. Tests are BDD-style. Avoid `waitForTimeout`; use explicit waits, or a small
   documented timeout plus a DOM assertion. Ten-second game pauses need ~18 s;
   Lari's start overlay ~20 s.

## Pull requests

- Reuse an existing PR for the same change. Never open a second unless the first
  was closed or merged.
- Base on latest `origin/main` unless explicitly stacked. Verify with
  `gh pr view` that the PR is mergeable.
- Write titles and descriptions in English.
- Update with `gh api --input`, then verify with
  `gh pr view <n> --json title,body`. Avoid `gh pr edit` and multiline shell
  fields. Refresh the description after every push.

## References

- Game code/UI: [`tepuq-game-change`](.agents/skills/tepuq-game-change/SKILL.md)
  skill.
- Whole-game delivery with subagents (design, review loop, merge gate, live
  QA): [`tepuq-game-delivery`](.agents/skills/tepuq-game-delivery/SKILL.md)
  skill.
- Behaviour contracts: [game-contracts](docs/agents/game-contracts.md).
- Input/mobile/CSS: [touch-and-ui](docs/agents/touch-and-ui.md).
- Manual flows: [manual-smoke](docs/agents/manual-smoke.md).
- Deploy/media: [deployment-assets](docs/agents/deployment-assets.md).
- Architecture/structure/sync/code map: [architecture](docs/architecture.md).
- Glossary: [CONTEXT](CONTEXT.md). Research: [docs/research/](docs/research/).
- Media provenance: [assets-sources](docs/assets-sources.md).

Read only the relevant references. Any game change needs shared contracts plus
that game's section.
