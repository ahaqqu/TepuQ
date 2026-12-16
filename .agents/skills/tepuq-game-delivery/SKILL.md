---
name: tepuq-game-delivery
description: Use when delivering a whole new game from a design in docs/research with subagents — the orchestrator runs design, implementation, the review and fix loop, the merge gate, live QA on the deployed site and the retrospective. Smaller game changes use the tepuq-game-change skill; every subagent dispatched here follows it too.
---

# Orchestrated game delivery

The orchestrator (the session model) owns branches, commits, PRs, the merge,
deploy waits and every gate. Subagents design, implement, review and run QA.
The orchestrator does not write product code: it checks outcomes mechanically
(`git status`, test output, screenshots) and hands work on through one plan
file.

| Step | Subagent | Model |
|---|---|---|
| Design, review, re-review | designer / reviewer | GLM-5.4 |
| Implement, fixes, live QA | implementer | GLM-5.3-Flash |
| Gates, git, PR, merge, deploy wait, retrospective | none (orchestrator) | — |

Every brief ends the same way. Outcome first (done / stopped at step N /
blocked); what changed, with `path:line`; the checks actually run and their
exact results; deviations with the reason; anything undone or unverified, said
plainly.

## 0. Set up

1. Branch from latest `origin/main`.
2. Baseline the untouched tree: `bun run test:unit`, then `bun run test:e2e`
   in the background (about 12 minutes). Later results are read against it.
3. Keep a timeline outside the repo: start, end, tool uses and tokens per
   step. The retrospective is written from it.
4. The plan file `.zcode/plans/plan-<slug>.md` is the only handoff between
   agents. Format precedent: the previous game's plan file. It stays
   untracked: stage by pathspec, never `git add -A`.

## 1. Design (GLM-5.4)

Skip only when the research design already fixes every value the game needs.

- Inputs: the research design and its plan section, `AGENTS.md`, the
  contracts, `touch-and-ui.md`, the previous game's plan file, the pattern
  files.
- The plan leaves nothing to decide: a Decisions table (one value and one
  reason per row), how a round plays second by second, demonstration, hint,
  progression table, voice lines, layout numbers per viewport, a code map
  (file, contents, pattern file), settings/storage/sync, the shell and admin
  checklist, unit and E2E lists, docs checklist, departures from the research,
  risks, and empty Progress and Review logs.
- Brief: where two research documents disagree the newer wins; facts the
  research states about the shell are claims to verify against the code and
  cite with `path:line`; name the open product gates (for example picker
  capacity for the new button count); write only the plan file; scratch files
  outside the repo.

## 2. Design gate (orchestrator)

Never relay a design straight to the implementer.

- Check the two or three claims the design most depends on against the code:
  a shared engine's real behaviour, a module's API.
- List every `speak()` and sound call per action. One utterance per action, a
  name outranks a prompt, a sound plays before the voice that follows it
  (Speech in the contracts). The first game delivered this way had three
  prompts that would have cut off the shape name.
- Every behaviour has a test hook and a unit or E2E item.
- Amend the plan, mark the amendment at its top, and point the next agents at
  the amended text.

## 3. Implement (GLM-5.3-Flash)

Fast-model agent types are scoped to trivial tasks, so the brief carries the
scope: it covers the whole plan's file list, every decision is made, and a
question that needs a design decision stops the agent at its checkpoint.

- Checkpoints in order, each with its check and one line in the plan's
  Progress log: settings and storage; pure modules and unit tests; renderer,
  loop and styles; shell wiring; its own behaviour check with screenshots;
  E2E and the other specs that change; docs; a final unit, build and
  affected-spec run.
- Boundaries: only the plan's files; no commit, push, PR or `gh`; not the
  full suite and never the live site; `bun`/`bunx`; deviations are logged
  with the reason.
- An agent that stops early is replaced by a fresh one that resumes from the
  Progress log.

## 4. Mechanical check (orchestrator)

`git status` shows only the plan's files; rerun `bun run test:unit` and
`bun run build`; grep the old counts across `src`, `tests` and the docs
(`fourteen`, `toHaveLength(14)`, `v14`, ...); look at the screenshots.

## 5. Review and fix loop

The reviewer is read-only apart from the plan's Review log. It checks the code
against every decision and plays the game blind at 320×480, 360×640 and a
landscape size with touch. It writes down what the child hears on each action
and reports a verdict (ready / ready after fixes / not ready) with findings
classed BLOCKER, SHOULD-FIX or NIT, each with `path:line`, evidence and a fix.

- Exit when no BLOCKER or SHOULD-FIX is open. The orchestrator triages NITs:
  cheap ones are fixed, the rest are recorded as accepted.
- Fixes go to a fresh implementer with one narrow brief. Every regression
  test is shown to fail on the old code before it passes on the new.
- Re-review by resuming the same reviewer with a delta brief.
- After three rounds, stop and report to the user.

## 6. Merge gate (orchestrator)

- A new game always touches the picker, router and database, so the full
  suite runs on the final tree: `bun run test:e2e`. Start one run in the
  background during the review as an early warning.
- Commit by pathspec, push, open the PR with `--body-file`, then check
  `gh pr view <n> --json mergeable,mergeStateStatus` and the body.
- `gh pr merge <n> --squash --match-head-commit <sha>`. Never merge a commit
  the gate did not test.

## 7. Live QA (GLM-5.3-Flash)

- Wait until the deploy run for the merge commit succeeds and the live HTML
  contains the new game (`curl -s https://tepuq.ahaqqu.com/ | grep -c <hook>`).
- Run the repo's own specs against production, with no build and no preview
  server:

  ```bash
  PLAYWRIGHT_BASE_URL=https://tepuq.ahaqqu.com TEPUQ_E2E_NO_WEBSERVER=true \
    bunx playwright test tests/e2e/<game>.spec.js tests/e2e/deploy-smoke.spec.js \
    tests/e2e/game-picker.spec.js tests/e2e/routes.spec.js
  ```

- Then a plain script with touch, no stubs: picker sizes, a round played,
  back, deep link, refresh, console errors and failed requests.
- Offline is checked on the local preview (`tests/e2e/pwa.spec.js`), never on
  production: Chromium's emulated offline fails a navigation of the
  production origin although its worker answers with the cached page. On
  production only confirm that the worker installs and its cache holds the
  new game's chunk; real offline is a phone check.
- Production rules in the brief: no `/api/*` call, no sync login, fresh
  browser contexts, no load testing, one rerun per failed test, and only the
  specs the brief names.

## 8. Retrospective (orchestrator)

From the timeline: minutes and tokens per step, what each gate caught, what
was reworked, what could not be verified (a real phone, real audio). Work
outside the game goes to the user as follow-ups. A change to this skill goes
in its own docs PR.
