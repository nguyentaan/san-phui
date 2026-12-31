# AGENTS.md

## Project
- **SÂN PHỦI**: Vietnamese street-football (5v5) browser game prototype. Stack: React + TypeScript + Vite, Three.js via React Three Fiber/Drei, Rapier (`@react-three/rapier`), Tailwind v4 (`@tailwindcss/vite`), Zustand (match state).
- `legacy-echo-courier/` is an unrelated older prototype kept for reference. Ignore it for SÂN PHỦI work; `npm run lint` warnings from it are pre-existing noise, not regressions.

## Commands
- `npm run dev` — Vite dev server.
- `npm run build` — `tsc -b && vite build` (typecheck + production build). Must pass before handoff.
- `npm run lint` — `oxlint` (no ESLint). Filter out `legacy-echo-courier/` when judging SÂN PHỦI changes.
- `npm run preview` — serve production build.
- Run `node check-duel.mjs` to verify ball physics, dribbling, shot direction, camera motion, squads, restarts and match phases.
- Run `node keeper-arena.mjs` to verify the 14 seeded goalkeeper scenarios (also `--difficulty easy|normal|hard --seed 1729`). CI runs it at each difficulty, and it is also required by QA for keeper/ball-physics work.
- Run `node keeper-scenes.mjs` to verify the exhaustive goalkeeper shot-scene matrix, naturalness checks, save techniques, distributions and mode coverage. Required for goalkeeper work.
- Run `node browser-check.mjs` for a real headless-Chrome smoke test (WebGL render, a shot reaching the keeper, mode switch, pause/resume, console errors); screenshots go to a temp folder. Set `CHROME_PATH` if Chrome/Edge is not found; `--url` and `--out` are optional, `--no-serve` reuses an existing server only.
- Run `node joint-checks.mjs` to verify skin-weight normalization, blended joints, glove variants and the 8,000-triangle character model budget.
- Run `node check-balance.mjs` (options `--size`, `--level`, `--matches`, `--seed`, `--run-in`) for balance tuning. It is a statistical benchmark, not a pass/fail gate; record the before/after table.
- Run `node check-levels.mjs` to verify that no watched level (3v3 normal, 5v5 easy/normal/hard) has drifted more than 25 points from its recorded win rate. After a meant change, measure again and update its table. Runs in CI.
- `node match-sim.mjs` is the shared headless match harness; it is imported by the three scripts above. Do not run it as a standalone test.

## Architecture (non-obvious)
- Read `docs/architecture.md` before changing match rules, shared state or update order. It holds the agreed design and rollout.
- `src/game/systems/Match.ts` owns the phase, score, restart timer and controlled number. Other files read `match` and change it only through that file's commands.
- `src/game/` = simulation/rendering (core, systems, entities, controls, camera, maps, scene). `src/app/` = React UI shell/HUD. `src/shared/` = types/constants/utils. Keep gameplay logic out of React components; keep React UI state separate from sim state.
- Per-frame game state lives in mutable refs / `src/game/core/GameRuntime.ts` and is updated inside R3F `useFrame` (and Rapier bodies). Do **not** drive player/ball positions with React state per frame.
- Coordinate system (verified): pitch plane is **XZ**. `X` = goal-to-goal length (`-X` left goal, `+X` right goal). `Z` = sideline-to-sideline width. `Y` is up. Movement/bounds use X/Z (`MovementSystem.ts`, `FieldBounds.ts`, `GameConfig.ts`).
- Camera: ball-following sideline camera with smooth automatic zoom in `src/game/camera/SidelineCamera.tsx`, tuned via `CAMERA_CONFIG` in `src/game/core/GameConfig.ts`. Camera sits on the `+Z` long sideline looking toward `-Z`. Arrow keys match this view (left/right = -X/+X, up/down = -Z/+Z); keep movement camera-relative in feel when changing camera.
- Gameplay steps register with `useGameStep` in `src/game/core/GameLoop.ts`, which sets their order. Do not add gameplay to `useFrame`. Strike the ball only through `strikeBall`.
- Input is polled via `src/game/controls/InputManager.ts` (window key listeners) from the frame loop, not React events.
- Maps are data-driven: add config under `src/game/maps/configurations/` and register in `MapRegistry.ts`. Load only the active map/assets.

## Conventions / gotchas
- Write code, comments, docs and the changelog in English. Text that players see in the game stays in Vietnamese.
- For each future change set, bump the SemVer version (patch for fixes, minor for features), sync `package.json`, `package-lock.json` and `index.html`, and document changes from the previous version in `CHANGELOG.md`.
- TypeScript is strict about unused locals/params (`noUnusedLocals`, `noUnusedParameters`); unused values fail `npm run build`.
- Placeholder art is procedural Three.js geometry and is intentionally labelled as placeholder; do not claim GLB/animation assets exist.
- Prefer small, verifiable gameplay increments. Do not rewrite unrelated systems or reintroduce the old isometric camera unless asked.
- Vite build warns about large Three/Rapier chunks; this is expected for now (not a build failure).
- The Vite scaffold `README.md` is generic; trust code/config over it.
- In PowerShell, native stderr (for example Rapier's Node 24 initialization warning) can look like a failed command and influence pipeline exit codes. Redirect to a file and check the real `$LASTEXITCODE` (for example `node check-duel.mjs *> out.log; $LASTEXITCODE`) before reporting success or failure.
- No test runner is installed: tests are the root Node scripts. CI runs only `npm ci`, `npm run lint`, `npm run build`, `node joint-checks.mjs`, `node check-duel.mjs` and, in a second job, `node check-levels.mjs` and `node keeper-arena.mjs` at each difficulty.

## Project management docs

Read these before starting any task:

| File | Purpose |
|---|---|
| `GOAL.md` | Product vision, prioritized requirements, initialization scope, guardrails and definition of done. |
| `ROADMAP.md` | Existing product-owner roadmap (Vietnamese, preserved) plus the multi-agent delivery roadmap (English). |
| `ACCEPTANCE_CRITERIA.md` | Measurable acceptance criteria and global quality gates for every priority area. |
| `PROGRESS.md` | Live status, baseline evidence, cycle log, blockers and the next task. |
| `docs/repository-audit.md` | Initialization audit: stack, architecture, systems, assets, tests, baseline results and risks. |
| `docs/reviews/` | Independent QA review reports saved by the Lead from `qa-reviewer` findings/evidence. |
| `docs/architecture.md`, `docs/art-direction.md`, `docs/goalkeeper.md` | Agreed design references; keep them updated when their contracts change. |

## Multi-agent system (OpenCode 1.19.6)

Custom agents use OpenCode's supported Markdown agent format (`.opencode/agents/<name>.md`, `mode: subagent`, frontmatter permissions, body as system prompt). No project `opencode.json` exists; the files below are the reusable agent definitions.

| Agent ID | File | Use for |
|---|---|---|
| `game-developer` | `.opencode/agents/game-developer.md` | Gameplay implementation, ball physics, movement, animations, team AI, goalkeeper AI, rendering/VFX, bug fixing and performance optimization. |
| `qa-reviewer` | `.opencode/agents/qa-reviewer.md` | Independent code review, automated/gameplay/browser testing when supported, regression detection, performance evaluation, architecture validation and acceptance-criteria verification. Read-only; must not approve without evidence. |

Delegation rules:
- The Lead launches custom subagents through OpenCode's `subagent` tool and passes the agent ID (`game-developer` or `qa-reviewer`) in the `agent` field.
- Subagents run in fresh child sessions with no parent chat history; give them the task ID, cycle number, files/scope, applicable acceptance criteria and required commands in the prompt, and tell them to read `AGENTS.md`, `GOAL.md`, `ACCEPTANCE_CRITERIA.md`, `PROGRESS.md` and relevant docs.
- Do not let a subagent commit, push, restore/checkout, reset, clean or delete files, or edit `legacy-echo-courier/`. Subagents have no subagent-launch permission; `game-developer` denies those git/deletion shell commands, and `qa-reviewer` is read-only with a verification-command allowlist.
- If the custom agent cannot be launched, report that honestly and fall back to the built-in `general` subagent only with an explicitly stated limitation, or do the step as Lead with the same evidence rules. Never pretend a delegation happened.

## Autonomous development workflow

For every requirement, the Lead runs this loop and records the result in `PROGRESS.md`:

1. **Read the goal.** Read `GOAL.md`, the current `PROGRESS.md`, `ROADMAP.md` and the relevant sections of `ACCEPTANCE_CRITERIA.md`.
2. **Pick the highest-priority incomplete requirement.** Do not skip ahead while a higher priority is incomplete and unblocked.
3. **Define/confirm measurable acceptance criteria.** Use the existing IDs in `ACCEPTANCE_CRITERIA.md`; add or tighten criteria before implementing if the requirement is new. Each criterion needs a verification method.
4. **Delegate implementation to `game-developer`.** Give it one requirement, the criteria IDs, constraints, relevant docs and required verification. Wait for its structured report.
5. **Delegate independent review and testing to `qa-reviewer`.** Give it the requirement, cycle number, criteria IDs, implementation summary and changed-file scope. It runs the gates itself and returns PASS/FAIL/BLOCKED with an evidence matrix.
6. **Evaluate the results.** The Lead checks that every criterion has direct evidence, architecture rules hold, and no regression or scope creep exists. A PASS requires QA's PASS verdict with evidence.
7. **If verification fails, delegate fixes to `game-developer`.** Send only the QA findings, the cycle number and the same acceptance criteria; do not loosen criteria to get green.
8. **Repeat testing and review.** QA re-runs the relevant gates against the updated working tree after every fix. Continue up to **5 implementation-review cycles**; if still failing, mark the requirement `BLOCKED`, record the attempts and evidence, and report the blocker to the user.
9. **Update project progress.** After a verified PASS, update `PROGRESS.md` (status, cycle log, evidence, residual risks), update `CHANGELOG.md`/version when applicable, and make a Git checkpoint commit if appropriate.
10. **Proceed to the next requirement.** Only after step 9; P1 → P2 → … → P10 per `GOAL.md`.

Evidence and safety rules:
- **Never mark a requirement completed without evidence.** The Lead's own confidence, implementer claims or a partial test run are not evidence. If browser checking is unavailable, mark manual criteria `NOT VERIFIED / BLOCKED`, not PASS.
- **Git checkpoints:** use a dedicated branch and small commits for verified milestones; stage only task-related files. Existing uncommitted workspace changes that are not part of the task (for example a pre-existing `@opencode-ai/sdk` entry in `package.json`/`package-lock.json`) must be preserved and excluded unless the user approves including them.
- **Never** perform destructive operations (force-push, `reset --hard`, `clean -fd`, deleting user data), expose credentials, or push to a remote without explicit user authorization.
- Keep the loop small: one requirement per task, small diffs, headless tests extended with each new rule, honest labelling of procedural art/audio.

## Current status

Initialization is recorded in `PROGRESS.md`. At initialization no gameplay feature was changed; the next queued requirement is **P1 — Player movement**.
