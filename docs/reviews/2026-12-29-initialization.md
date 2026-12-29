# Independent QA Review — Initialization (INIT-0)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d97e49affew7ou8db8rJ8BA1`)
- **Date:** 2026-12-29
- **Scope:** Initialization deliverable INIT-0 — repository audit, two custom OpenCode subagents, project docs, autonomous workflow. No gameplay/runtime source was changed by initialization.
- **Tree reviewed:** branch `fix/goalkeeper-reflexes-v0.34`, HEAD `32d992ba0974ae5800270bd41e675f8a00ecda56` (v0.34.0), plus untracked initialization docs/agents and additive edits to `AGENTS.md`/`ROADMAP.md`.
- **Agent independence:** QA ran read-only; permissions were empirically enforced (allowed `npm run build*`, `node keeper-arena.mjs`, `git status`/`diff`/`log`; denied `Get-Content`, `git branch`, and a piped compound command via `permission.rejected`). The injected system prompt matched `.opencode/agents/qa-reviewer.md`.

> Transcribed into the repository by the Lead from the subagent's returned report. The Lead subsequently addressed Minor findings 1–6; see "Lead follow-up" at the end.

## Verdict

**PASS** — INIT-01 through INIT-07 verified with direct evidence. No Blocker or Major finding. Two Minor documentation-accuracy issues and two Minor hardening/consistency nits were reported (plus two Nits); all were documentation/permission wording, not gate failures.

## Criteria matrix

| ID | Result | Evidence summary |
|---|---|---|
| INIT-01 Audit covers stack, architecture, systems, assets, physics, AI, camera, tests, bugs and matches code | **PASS** | `docs/repository-audit.md` §1–§10 present. Spot-checks matched `package.json`, build output, directory tree, `main.tsx`, `GameLoop.ts`, `Match.ts`, `GameConfig.ts`, `AssetConfig.ts`, `GameScene.tsx`, `Goalkeeper.tsx`, `KeeperConfig.ts`, `KeeperVision.ts`, `BallControlSystem.ts`, `GameEvents.ts`, `MapRegistry.ts`, `saigonNight.ts`, `ChibiPlayer.tsx`, `FieldBot.tsx`, `docs/art-direction.md`, `docs/goalkeeper.md`. Ringed-set-piece / check-balance characterization was inaccurate (Minor 1). |
| INIT-02 Two custom subagents in supported format; permissions; delegation proven | **PASS** | `.opencode/agents/qa-reviewer.md` and `.opencode/agents/game-developer.md` exist with YAML frontmatter `description`, `mode: subagent`, `color`, `permissions`; no project `opencode.json`. QA denies `edit`/`subagent`/all shell then allows specific verification commands; Dev allows `edit`/`shell` and denies git commit/push/reset-hard/clean, recursive Remove-Item and subagent. Direct delegation proven by this session running under the `qa-reviewer` prompt with enforced allow/deny rules. |
| INIT-03 Docs exist; existing content preserved; criteria measurable | **PASS** | All five files exist; `git diff --numstat AGENTS.md ROADMAP.md` = `58 0` and `32 0` (additions only, Vietnamese roadmap untouched). Commands, CI, versions 0.34.0 and representative criteria values matched code. Minor consistency notes (Minor 1–3, Nit 5). |
| INIT-04 Autonomous workflow documented | **PASS** | `AGENTS.md:67-86` has numbered 1–10 steps, highest-priority rule, measurable criteria, delegation to both agents, independent QA, rework, 5-cycle limit, evidence rule, Git checkpoints, no-push/no-destructive rules; mirrored in `GOAL.md` and `PROGRESS.md`. |
| INIT-05 Baseline claims reproducible | **PASS** | Independent runs exit 0: `npm run build` (664 modules, `index-M0xKpVN0.js` 3,640.71 kB / gzip 1,243.72 kB, CSS `index-E10guK_P.css` 28.00 kB / gzip 6.39 kB, large-chunk warning only), `npm run lint`, scoped lint, `node check-duel.mjs` (all suites; `Ringed set pieces 220 of 300 possible`), `node keeper-arena.mjs` normal + easy + hard at seed 1729 (all `falseSaves:0`, `invalidTransitions:0`, `sequenceErrors:0`). Hash/CSS size and `meanUpdateUs` timing delta noted (Minor 2). |
| INIT-06 No gameplay source or pre-existing changes altered | **PASS** | `git status --short` only expected files; `package.json`/`package-lock.json` contain only the pre-existing `@opencode-ai/sdk@^1.19.6` change; no `src/`, scripts, `index.html`, `CHANGELOG.md` or existing `docs/*.md` modified; `dist/` ignored. |
| INIT-07 No blocker preventing P1; next-task packet references real files | **PASS** | `PROGRESS.md` next-task packet references existing P1 criteria, global gates and files (`MovementSystem.ts`, `ChibiPlayer.tsx`, `GameConfig.ts`, `FieldBounds.ts`, `InputManager.ts`, `SquadRestarts.ts`, `check-duel.mjs`, `docs/architecture.md`). Only documented environment issue is `opencode agent list` DB error, which does not affect live delegation. |

## Findings

### Blocker

None.

### Major

None.

### Minor

1. **Documentation mischaracterized two headless checks.** `docs/repository-audit.md` and `PROGRESS.md` called "Ringed set pieces 220 of 300 possible" informational/stochastic; in fact `check-duel.mjs:1666` asserts `ringed > 200` and the loop is deterministic. `check-balance.mjs` defaults to `seed=1` and uses `withSeed` per match, printing deterministic digests; it is a seeded statistical benchmark, not "random unless seeded". Expected: correct both docs.
2. **Recorded build fingerprint stale after docs were added.** Pre-docs build used `index-CErLgLA_.js` / CSS 27.96 kB; post-docs build reproducibly yields `index-M0xKpVN0.js` / CSS 28.00 kB (same JS size/gzip, 664 modules), likely Tailwind auto-scanning new non-ignored Markdown. Expected: re-record/label fingerprints or scope Tailwind sources.
3. **GOAL checkbox checked before PROGRESS recorded delegation test.** `GOAL.md` marked delegation tested while `PROGRESS.md` still said PENDING. Fix by filling PROGRESS from this review; this report plus direct subagent runs are the evidence.
4. **`game-developer` deny list did not cover all equivalent destructive git/file commands.** Denies commit/push/reset-hard/clean/recursive Remove-Item, but not `git restore`, `git checkout`, non-hard `git reset`, plain `Remove-Item`. Expected: add deny patterns for defense in depth, or document prose-only safeguard.
5. **Nit — audit command list slightly incomplete.** Omitted `pauseMatch` and conditional helpers (`restartTimedOut`, `awayRestartReady`, `celebrationOver`, `judgeBall`). Also `90 KB` file size not re-measured by QA (shell allowlist); Lead measured 90,103 bytes before review.
6. **Nit — QA allowlist permitted `node match-sim.mjs*`** though `AGENTS.md` says do not run the harness standalone; redundant/harmless. Allowlist lacked `git branch`/`git rev-parse` (could be added for read-only branch checks).

## Independent baseline evidence (QA)

| Command | Exit | Key output |
|---|---|---|
| `npm run build` | 0 | 664 modules; `dist/assets/index-M0xKpVN0.js` 3,640.71 kB (gzip 1,243.72 kB); `dist/assets/index-E10guK_P.css` 28.00 kB (gzip 6.39 kB); large-chunk warning only; repeat run identical hashes. |
| `npm run lint` | 0 | No diagnostics. |
| `npm run lint -- src keeper-arena.mjs match-sim.mjs check-duel.mjs check-balance.mjs` | 0 | No diagnostics. |
| `node check-duel.mjs` | 0 | All suites through "Keeper footwork, catches, throws and jumps passed"; `Ringed set pieces 220 of 300 possible`; Rapier deprecation warning on stderr only. |
| `node keeper-arena.mjs` | 0 | Seed 1729 normal: cases 14, attempts 10, saves 12, catches 3, parries 3, goals 2, falseSaves 0, invalidTransitions 0, sequenceErrors 0, meanReactionMs 265.583, meanPositionError 0.36, meanUpdateUs 14. |
| `node keeper-arena.mjs --difficulty easy --seed 1729` | 0 | cases 14, attempts 7, saves 10, catches 3, parries 0, goals 4, falseSaves 0, invalidTransitions 0, sequenceErrors 0, meanReactionMs 367, meanPositionError 0.333, meanUpdateUs 24. |
| `node keeper-arena.mjs --difficulty hard --seed 1729` | 0 | cases 14, attempts 10, saves 12, catches 2, parries 2, goals 2, falseSaves 0, invalidTransitions 0, sequenceErrors 0, meanReactionMs 183, meanPositionError 0.356, meanUpdateUs 25. |
| `node check-balance.mjs` full matrix | not run | Skipped per Lead instruction; recorded later separately as a baseline in `PROGRESS.md`. |

## Residual notes

- QA could not run `opencode agent list` or CLI version (not in allowlist; known DB error R-10); direct custom-agent execution is stronger evidence for configuration.
- Manual browser checks are not applicable to this docs/tooling-only initialization; they remain required for P1+ where criteria carry M evidence.
- No gameplay/runtime source was touched by QA.

## Lead follow-up (after QA report)

- Minor 1: corrected ringed-set-piece/check-balance descriptions in `docs/repository-audit.md` and `PROGRESS.md`.
- Minor 2: recorded both pre-docs and post-docs build fingerprints.
- Minor 3: filled delegation evidence and cycle log in `PROGRESS.md`; recorded this QA report.
- Minor 4: added deny patterns `*git restore*`, `*git checkout*`, `*git reset*`, `*Remove-Item*` to `.opencode/agents/game-developer.md`.
- Nit 5: added `pauseMatch`/conditional helpers to audit; noted 90,103-byte size measurement.
- Nit 6: removed standalone `node match-sim.mjs*` from QA allowlist; added `git branch*` and `git rev-parse*`.
- Added P1 criteria clarifications (30 FPS quantisation, analog touch stick, fence-edge separation, tackle formula, scripted FPS sequence) after the `game-developer` P1 readiness plan.
- Requested a bounded re-check from `qa-reviewer` on the corrected state.

## QA re-check (same session, read-only)

- **Verdict: PASS** — all six follow-up items verified against the updated tree; original Minors/Nits closed. No `src/` or runtime changes.
- Fixes 1–5 verified with file/line evidence; post-edit `npm run build` exit 0 with same fingerprint (`index-M0xKpVN0.js`, CSS `index-E10guK_P.css` 28.00 kB, 664 modules).
- QA newly allowed read-only `git branch --show-current` → `fix/goalkeeper-reflexes-v0.34` and `git rev-parse HEAD` → `32d992ba0974ae5800270bd41e675f8a00ecda56`.
- R-13 fence mismatch independently confirmed by QA (`GameScene.tsx:37` vs `Environment.tsx:45`).
- **One new Minor found:** `ACCEPTANCE_CRITERIA.md` P1-06 wording said "residual overlap must be ≤ 0.06 m"; the 0.06 m is the minimum achievable centre distance (AI at 13.24 m, human at 13.18 m), i.e. worst-case separation shortfall from 0.72 m is 0.66 m. **Lead fixed** P1-06 to state the boundary clamps, the 0.06 m minimum centre distance and the 0.66 m worst-case shortfall; no Playwright/browser claim made.
- Residual notes: full `check-balance.mjs` matrix numbers are Lead-reported and were not re-run by QA (labelled statistical baseline, not a gate); `opencode agent list` remains unverified by QA due to tooling/R-10; R-13 tracked for P10 or a dedicated bug fix.
- The P1-06 wording fix is a direct application of QA's expected wording; it does not change initialization PASS. P1 QA will verify the criterion against code when P1 runs.
