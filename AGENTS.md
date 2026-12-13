# TepuQ & TariQ — Agent Instructions

TepuQ & TariQ is a fun, browser-first learning game for toddlers (15+ months) and
their parents. "TepuQ" means *tap*, "Cari" means *find*, "Pasang" means
*fit/assemble*, and "TariQ" means *drag*. This file contains the always-on
rules. Detailed contracts and procedures live in the linked references; load
only what the task needs.

## Project purpose

The shell has fourteen Game Picker buttons and no second menu: TepuQ Gambar
(Bebas and Target), TepuQ Balon, TepuQ Tubuh, TepuQ Cari, TepuQ Suara, TepuQ
Hitung, TepuQ Musik, TariQ Garis, TariQ Taruh, TariQ Pasang, TariQ Kata, TepuQ
Lari, and TepuQ Tembak. Every game has its own URL (`/tepuq/<game>`; Tembak at
`/tembak/`), and parents configure the app through shared admin tabs. Cloud sync
is optional, family-only, and minimal.

**Core principles (do not break):**

- **Fun and simple** — keep the experience joyful and easy.
- **Default settings must work** — the game runs immediately without
  configuration.
- **Celebrate the child** — every game celebrates success and names the
  logged-in child when available ("Kamu hebat, Qila"; otherwise "Kamu hebat!").
- **Toddler fingers come in multiples** — lift-based selection and drag act on
  lift, where the finger lifted, and only as the sole finger down; continuous
  tracing uses one designated driving finger. Touch-down games (Gambar, Balon,
  Musik, Hitung) do so deliberately. Never add a gesture that requires precision
  or multiple fingers. Details:
  [`docs/agents/touch-and-ui.md`](docs/agents/touch-and-ui.md) and the game
  contracts.
- **Some games are hard to leave (kiosk mode)** — only Bebas, Target and Balon,
  only through `src/kiosk-mode.js`. Never copy or re-implement it.
- **Browser-first** — all data lives in IndexedDB; cloud sync is optional.
- **Minimal changes** — touch only what the task needs.
- **Test in proportion to the change** — documentation-only changes need no
  tests; code changes run affected tests, with E2E last.

## Tech stack

Vite, Bun, vanilla JavaScript/HTML/CSS, IndexedDB, Vitest, Playwright, and
Cloudflare Pages Functions/KV. Three.js is lazy-loaded for Lari and vendored for
Tembak. Architecture, project structure, and sync details:
[`docs/architecture.md`](docs/architecture.md).

## How to run

```bash
bun install
bun run dev          # Vite at http://localhost:5173
bun run build        # dist/ + generated offline service worker
bun run preview      # preview port 4173
bun run test:unit    # Vitest
bun run test:e2e     # build + full Playwright suite (expensive)
bunx playwright test tests/e2e/<game>.spec.js  # targeted E2E after dist/ exists
bunx wrangler pages dev dist                  # local Pages Functions + KV
```

`scripts/run-e2e.js` chooses a free port. The E2E suite is heavy and runs with
two workers locally; use `--workers=4` only on an idle machine.

**Public vs family.** `/` is public: no sync UI and no `/api/*` calls. The
unlisted `/keluarga` URL enables family sync for that device and becomes the
persistent picker URL. Never link it publicly.

## Rules for agents

0. **Always end chat with:** "Roger Sir TepuQ, this is the end."
1. **Make minimal changes.** Do not refactor unrelated code.
2. **Run tests in proportion to the change.**
   - Documentation-only changes: no test run.
   - Code changes: run `bun run test:unit` and `bun run build`.
   - Run E2E **last**, after the bulk of implementation, and only the affected
     specs (e.g. `bunx playwright test tests/e2e/bebas.spec.js`).
   - Run the full `bun run test:e2e` only for core/shared/generic changes or an
     unclear blast radius.
3. **Keep documentation accurate.** Update `docs/architecture.md` for
   structure/script/deployment changes and the relevant reference doc for rule
   changes. Keep this file concise; do not duplicate detailed references here.
4. **Do not commit, push, or open a PR unless explicitly asked.**
5. **Keep it fun and simple.** Prefer a simpler alternative when a feature adds
   complexity.
6. **Use `bun` and `bunx`.** Do not use npm, npx, or yarn unless instructed.
7. **Write BDD-style tests.** E2E uses Given/When/Then `test.step`; unit tests
   describe behaviour, not implementation.
8. **Avoid `page.waitForTimeout`.** Prefer explicit Playwright waits. When an
   async UI-undetectable side effect forces a timeout, keep it small, comment
   why, and pair it with a DOM assertion. A 10 s milestone pause needs about
   18 s; Lari's lazy-loaded start overlay needs about 20 s. The 5 s default is
   only for what should already be visible.

## Pull requests

Before creating a PR:

1. Check for an existing PR for the same change; update it instead.
2. Base the branch on the latest `origin/main` (`git fetch origin main` and
   rebase), unless it is explicitly stacked on an open PR.
3. Verify mergeability with `gh pr view` before declaring it ready.
4. If replacing a branch, close the old PR and explain why.
5. Never open a second PR for the same change unless the first was closed or
   merged.
6. Write the PR title and description in English. Indonesian belongs in
   user-facing copy.

Use `gh api --input` to update PR titles/bodies; avoid `gh pr edit` and shell
fields containing multiline text. Put the JSON payload in a file, PATCH the pull
request, then verify with `gh pr view <number> --json title,body`. After every
push, re-read and refresh the PR description so it matches the final branch.

## Reference map

- **Changing game code or UI:** use the
  [`tepuq-game-change`](.agents/skills/tepuq-game-change/SKILL.md) skill.
- **What must not break, by game and shared app:**
  [`docs/agents/game-contracts.md`](docs/agents/game-contracts.md).
- **Input, mobile taps, Game Picker sizing, CSS:**
  [`docs/agents/touch-and-ui.md`](docs/agents/touch-and-ui.md).
- **Release or broad shell changes — manual flows:**
  [`docs/agents/manual-smoke.md`](docs/agents/manual-smoke.md).
- **Cloudflare, analytics, custom domain, starter media, cache-busting:**
  [`docs/agents/deployment-assets.md`](docs/agents/deployment-assets.md).
- **Architecture, structure, sync, code map:**
  [`docs/architecture.md`](docs/architecture.md) and [`CONTEXT.md`](CONTEXT.md).
- **Research and proposed games:** [`docs/research/`](docs/research/).
- **Media provenance:** [`docs/assets-sources.md`](docs/assets-sources.md).

Do not load every reference for every task. Read the shared contracts for any
game change, then the matching game section and only the docs relevant to the
affected surface. Shared/core changes should also read the architecture and
consider the full manual smoke checklist.
