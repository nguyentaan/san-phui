# SÂN PHỦI — Progress Log

> This file is the single source of truth for delivery status. Update it after every implementation-review cycle. Never mark a requirement **Done** without linked QA evidence.

## Snapshot

### Clavicle/twist and shoulder/hip weights — preview, QA visual gate open

- Feature #2 is in `feat/clavicle-twist-weights`, stacked on draft ankle/toe PR #69 (`d1f81fe`) and prepared as v0.54.0. The user approved continuing the character previews on 2027-01-01; no claim of independent in-match visual sign-off.
- Cycle 1 independent QA **FAIL**: requested upper-arm twist support was missing; the apparent white sleeve gap needed investigation. Cycle 2 adds `LeftArmTwist`/`RightArmTwist` weighted distal upper-arm branches, shoulder and waist blends, damped action offsets with mocap bypass, and deterministic 0–120-degree deformation checks. The cream strip is the unchanged home #10 armband present in the v0.53.0 baseline, not an exposed seam.
- Cycle 2 QA found no remaining Major code defect and independently passed build, scoped lint, motion checks, duel, keeper arena (easy/normal/hard) and general browser smoke on `http://127.0.0.1:5192/`. Lead independently ran `node joint-checks.mjs` on this tree (exit 0, all 10 models 6,997–7,787 triangles; twist section-radius ratio ≥0.65, edge stretch ≤1.144). QA's own joint-check command was blocked by its shell allowlist; the standalone feature preview was inspected, but in-match shoulder motion and keeper attachment were **NOT VERIFIED** visually. Keep the separate PR in draft; do not mark P8-08 or G-08 fully PASS on these partial results.
- Feature preview: `http://127.0.0.1:5192/docs/previews/clavicle-weights.html`; images under `C:\Users\Dell\AppData\Local\Temp\opencode\previews\clavicle-weights-cycle2\`. Feature #3 (live mocap/face/hair) remains in its own clean worktree and has not started.

### Ankle/toe foot-plant upgrade — preview, not released

- Branch `feat/ankle-toe-footplant` (feature #1 of three requested character upgrades), based on v0.52.0. The user approved the preview; the branch is published but not merged. Feature-version metadata was corrected from a patch number to v0.53.0 per `AGENTS.md`. Preview: `http://127.0.0.1:5191/?animDebug=1`.
- Cycle 1 QA **FAIL**: world-Euler ankle angle was applied locally; shin-space lock tests did not prove that the skinned sole was grounded. Cycle 2 QA **FAIL**: untracked ankle/toe rotations survived a transition to non-IK/mocap. Cycle 3 QA **FAIL for delivery**: code transition checks passed, but progress evidence and visual verification were missing. The progress entry is supplied here; visual sign-off remains **NOT VERIFIED**.
- Cycle 3 Lead verification on the current worktree: `npm run build`, `npm run lint`, `node joint-checks.mjs`, `node motion-checks.mjs`, `node check-duel.mjs`, and `node keeper-arena.mjs --difficulty easy|normal|hard --seed 1729` exited 0. Independent QA ran build, scoped lint and check-duel (exit 0), reviewed version sync, and reported no remaining code defect; QA could not run joint checks and its browser-check attempt timed out starting a separate Vite server. Lead's in-app Chromium opened the existing 5191 preview, stepped the `run` clip to 0.15 s, and observed no console errors. The lab's standalone rig does not run gameplay `FootPlantIK`, so neither that running screenshot nor the stored `ankle-toe-animation-debug.png` athletic-ready screenshot proves in-match sole placement.
- Added deterministic skinned-outsole checks for both sides across run/stop/pivot and four yaws: 1,056 locked samples, 0 m penetration, max clearance 0.0502 m; IK lock max error 0.0026 m. Transition checks cover reset, non-IK clip, lock disallow, inactive, paused hold and resume. Ten roster/glove models remain below 8,000 triangles (largest keeper 7,739).
- The user approved the previews on 2027-01-01. QA's bounded cycle-3 recheck found no remaining code defect and independently passed build, scoped lint, duel and browser smoke; the feature-specific in-match IK visual remains **NOT VERIFIED by QA**, so this is not an unconditional QA PASS. Next: open a separate draft PR and retain the visual caveat until independently verified; features #2 (clavicle/twist) and #3 (mocap/face/hair) remain in separate, unchanged worktrees and will be handled sequentially with only one subagent at a time.

### Character model v2 - `feature/human-hands` art integrated into main (v0.50.0)

- The user-approved character model from local `feature/human-hands` (commits `344cd16`, `4c1691b`, `0142e3e`, `115aa90`, `5304d62`, `3313e1b`; local branch versions v0.48.1-v0.48.3) is integrated onto latest `main` on branch `feature/character-model-v050` (release **0.50.0**).
- Hair: five simple sculpted cuts `buzz`, `quiff`, `fringe`, `sidepart`, `curtain` (no spikes/cap/dyed tips); faces use adult-proportioned `footballFace`; continuous elbow/knee/neck skin, shoulder blends; relaxed human outfield hands; keeper gloves with coral (home) / mint-navy (away) colourways, continuous fingers and outward thumbs; `LeftWrist`/`RightWrist` joints with phase-based keeper wrist flex/twist and 180-degree raised-glove roll (render-only; glove colliders, palm anchor and save physics unchanged).
- Previews: `docs/previews/hair-styles.html`, `keeper-hands.html`, `keeper-motion.html`, `soft-joints.html` (PNGs for hair-styles, keeper-hands and keeper-motion). `joint-checks.mjs` checks ten roster/colourway models (outfield 7,173-7,217; keeper 7,963; limit 8,000).
- Integration notes: the branch's local v0.48.1-v0.48.3 versions collided with main's v0.48.0-v0.49.1 history, so the release is **v0.50.0**; main's newer `browser-check.mjs` (v0.49.1) is kept rather than the branch's older goal-staging port; all main gameplay/mocap/F5 fixes are preserved.

| Field | Value |
|---|---|
| Last updated | 2026-12-31 |
| Baseline release | v0.34.0 (`package.json`); main is **v0.52.0** at `7587a33` (PR #68 merged; includes PR #67 v0.51.3 receive handoff, PR #66 v0.51.2 set-piece fix, PR #65 v0.51.1 release, PR #64 v0.51.0 switch assist, PR #63 v0.50.0 model, PR #62 v0.49.1). |
| Baseline commit | `32d992ba0974ae5800270bd41e675f8a00ecda56` on `fix/goalkeeper-reflexes-v0.34` |
| Repository state at initialization | Pre-existing uncommitted `package.json` / `package-lock.json` change adding `@opencode-ai/sdk@^1.19.6`; preserved untouched and excluded from initialization checkpoint. |
| OpenCode | 1.19.6 |
| Runtime | Node v24.21.0, npm 11.19.0, Windows / PowerShell |
| Active branch | `main` at `7587a33` (**v0.52.0**); no active feature branch. |
| Current phase | **All four user-requested fixes/features delivered (v0.51.0–v0.52.0)** — near-ball switch assist (#64), set-piece pass turnover fix (#66), receive leg-plant + seamless handoff fix (#67), ground/lofted pass + receiving improvement (#68); all QA PASS and CI green; preview artifacts deleted and preview servers stopped. |
| Current task | None queued; awaiting user review after sleep. Final report: PR #64 merged `7f7961b` (v0.51.0), PR #65 release `424eebe` (v0.51.1, concurrent), PR #66 `c48e955` (v0.51.2), PR #67 `f21594a` (v0.51.3), PR #68 `7587a33` (v0.52.0). |
| Blockers | None. |

## Status legend

- **Not started** — queued; no implementation-review cycle yet for this workflow.
- **Ready / next** — highest-priority requirement; acceptance criteria defined; waiting to delegate.
- **In implementation** — delegated to `game-developer`; awaiting report.
- **In review** — delegated to `qa-reviewer`; awaiting evidence and verdict.
- **Rework** — QA returned FAIL; fixes delegated within the 5-cycle limit.
- **Blocked** — cannot proceed due to unresolved failure, dependency, environment or product question.
- **Done** — every acceptance criterion and quality gate PASS with linked QA evidence recorded below.

## Active user requests — character model v2 (PR #63 merged at `0fd957e`, v0.50.0)

- **Why the user still saw the old model:** their latest model (v0.48.2/v0.48.3 art commits on local `feature/human-hands` at `3313e1b`, served from `.worktrees/human-hands` on port 5186) was never pushed or merged to `main`; the remote branch `origin/feature/human-hands` stayed at the older PR #53 merge `b3fabec` and the local worktree was mid-merge with main 0.47.2. Main (port 5173 / production) still had the anime hair/cap from `57afb17`, which is why it showed the old model.
- **Fixed:** branch `feature/character-model-v050` merged the approved `feature/human-hands` art onto main `bc82497` (v0.49.1) as **v0.50.0**, resolved conflicts in `PlayerRig.ts`, `PlayerArt.ts`, `check-duel.mjs`, docs/changelog/version, kept main's newer browser-check harness, passed QA and CI, and merged as **PR #63** at `0fd957e`. Local dev server 5173 serves the new `buzz/quiff/fringe/sidepart/curtain` model; `joint-checks.mjs` now runs in CI.
- Previous post-merge follow-ups (PR #62 at `5ef3e63`: pitch-relative pass lead, keeper-held restart mocap gate, browser-check 40x22 harness fix, v0.49.1) remain complete and are kept in this merge.
- `character-evaluation/`, `animation-previews/`, untracked `.agents/skills/` and `.worktrees/*` are excluded from scope and untouched.
- PR #62 (`fix/post-merge-followups`, **v0.49.0 → v0.49.1**) merged to `main` at `5ef3e63` after merging latest `origin/main` `bb986ce` cleanly. It carries: pitch-relative pass-lead cap for the 40×22 pitch, keeper-held restarts never selecting power-kick mocap, `PROGRESS.md`/docs/changelog refresh, `browser-check.mjs` 40×22 goal staging/deadlines/CDP timeouts/state-based waits and curly-hair budget ≤8,000. Verification on the merged tree: `browser-check.mjs` exit 0, 52/52 checks, 31 screenshots, errors []; PR CI `check` and `levels` green; `qa-reviewer` PASS. See the follow-up cycle log.
- Criteria: HH2–HH5 in `ACCEPTANCE_CRITERIA.md` (glove/hand anatomy, continuous joints, four haircuts v0.48.2 and curtain/neck/wrists v0.48.3) plus G-01…G-12. No completion claim before QA review and browser evidence.

## Requirement dashboard

Baseline means "present in the v0.34.0 prototype and covered to some degree by existing checks"; it does **not** mean verified against the new acceptance contract.

### Product-owner feedback sprint (runs first)

| Order | ID | Feedback | Acceptance criteria | Status | Cycles used | QA verdict |
|---|---|---|---|---|---|---|
| 1 | **F1 (critical)** | Goalkeeper reflexes too slow and save/movement motion not smooth. Cycle 2 added exhaustive shot-scene coverage, faster reaction/commit, natural footwork/pose/dive/landing, full-reach late response, `keeper-scenes.mjs` + `browser-check.mjs`. | `ACCEPTANCE_CRITERIA.md` § F1 | **Done** (2026-12-30) | 2 / 5 | **PASS** cycle 2 (F1-01…F1-10 + G-01…G-12); report `docs/reviews/2026-12-30-f1-goalkeeper.md`; residual non-blocking minors: vacuous static-slide metric, first-response telemetry wording, foot proxy dips −0.157 m, 3v3 run-in 55→35% |
| 2 | F2 | Control the red goalkeeper while they hold the ball (move + distribute). | § F2 | **Done** (2026-12-30) | 2 / 5 | **PASS** cycle 2 (after cycle-1 FAIL on post-distribution rebound lock; fixed, regression-covered). Report `docs/reviews/2026-12-30-f2-keeper-control.md`; balance 5v5 normal 65% vs 70% baseline, run-in 40% <50%; residual non-blocking: browser F2 checks dev-only/no HUD screenshot, touch 3v3 not browser-tested, overlap limitation, shallow clearance ≤0.1 m frame residual |
| 3 | F3 | Player names on pitch, HUD and goal card; scorer attribution. | § F3 | **Done** (2026-12-30) | 1 / 5 | **PASS** cycle 1 (F3-01…F3-05 + G-01…G-12); report `docs/reviews/2026-12-30-f3-player-names.md`; names readable desktop/phone, scorer attribution tested; residual non-blocking: art-direction phone px doc mismatch (21 vs 19), goalkeeper doc heading v0.35.0, analytic budget, touch layout not browser-tested, minor NameTag StrictMode dev double-effect leak, rare 0.24 s deflection misattribution edge |
| 4 | F4 | Anime cinematic goal celebrations (net impact + “VÀO!!!” title, scorer name/number, score). | § F4 | **Done** (2026-12-30) | 2 / 5 | **PASS** cycle 2 (after cycle-1 FAIL: balance regression 4v4 run-in 55% + impact beat missing ball; fixed with keeper freeze/canonical kickoff reset + real physics impact staging/GolaCamera recomposition + HUD/nameplate hiding + live reduced motion). Report `docs/reviews/2026-12-30-f4-goal-cinematics.md`; balance matrix all run-in ≤45%, scripted 5v5 75%; screenshots impact/hero/phone/own-goal/reduced inspected; build/lint/check-duel/keeper-arena/keeper-scenes/browser (26 checks) exit 0 |

Planned patch/version per feedback task under G-06: F1 `0.34.0 → 0.34.1` (critical fix), F2 `0.35.0`, F3 `0.36.0`, F4 `0.37.0`, each syncing `package.json`, `package-lock.json`, `index.html` and `CHANGELOG.md` while preserving the pre-existing uncommitted `@opencode-ai/sdk` change.

### Original backlog (resumes after F4)

| Priority | Requirement | Acceptance criteria | Baseline in v0.34.0 | Status | Cycles used | QA verdict |
|---|---|---|---|---|---|---|
| 1 | Player movement | `ACCEPTANCE_CRITERIA.md` § P1 | Arcade movement, sprint, plant-foot cut, separation, slide tackle, restart defence; partly covered by `check-duel.mjs`. Readiness scan found P1-08 frame-rate integration gap (see below). | **Done** via N1 (2026-12-30) | 1 / 5 | **PASS** cycle 1 — trapezoid integration (30↔120 drift 0.114→0.016 m), full P1-01…P1-09 deterministic suite, handoff clamp, v0.38.1; report `docs/reviews/2026-12-30-n1-movement-precision.md`; residuals: P1-10 human feel not performed, 5v5 normal balance boundary ±15 pp, touch 3v3/upstream intact |
| 2 | Ball physics | § P2 | Rapier ball, CCD, config, discrete dribble touches, curl, net, wedge clear; covered by `check-duel.mjs` and match sim. | Not started | 0 / 5 | — |
| 3 | Passing and shooting | § P3 | Charge kick/pass, lob, through, curl, low shot, set pieces, corners, challenge restrictions. | Not started | 0 / 5 | — |
| 4 | Player switching | § P4 | Q switch, nearest teammate, handoff, ring, restart takers. | Not started | 0 / 5 | — |
| 5 | Goalkeeper intelligence | § P5 | Keeper state machine, vision, prediction, save scoring, physical handling, distribution, debug overlay; `keeper-arena.mjs`. | Not started | 0 / 5 | — |
| 6 | Team AI | § P6 | Squad steering, roles, decisions, difficulty/size profiles, balance tool. | Not started | 0 / 5 | — |
| 7 | Match rules | § P7 | Phases, clock, restarts, modes, challenge, cup, summary, pause, persistence. | Not started | 0 / 5 | — |
| 8 | Character animations | § P8 | Procedural clips, faces, expressions, model cache, keeper rig, sync timings. | Not started | 0 / 5 | — |
| 9 | Anime visual effects | § P9 | Toon shading, outlines, ball trail, power-shot burst, goal net/banner, supporter hops, reduced motion. | Not started | 0 / 5 | — |
| 10 | Vietnamese football environments | § P10 | Procedural Saigon neighbourhood map, data-driven registry, Vietnamese signage/copy. | Not started | 0 / 5 | — |

## Baseline verification evidence

Run 2026-12-29 on commit `32d992ba0974ae5800270bd41e675f8a00ecda56` (pre-edit) and independently re-run by `qa-reviewer` after initialization docs were added. Outputs redirected to files so exit codes are unambiguous.

| Command | Exit code | Result | Key evidence |
|---|---|---|---|
| `npm run build` | 0 | **PASS** | `tsc -b && vite build`; 664 modules. Pre-docs baseline: `dist/assets/index-CErLgLA_.js` 3,640.71 kB (gzip 1,243.72 kB), CSS 27.96 kB (gzip 6.37 kB), built in 1.42 s. Post-docs QA re-run (repeatable): `dist/assets/index-M0xKpVN0.js` 3,640.71 kB (gzip 1,243.72 kB), CSS `index-E10guK_P.css` 28.00 kB (gzip 6.39 kB). Expected large-chunk warning only; hash/CSS delta comes from Tailwind auto-scanning the new Markdown files (+0.04 kB CSS). |
| `npm run lint` | 0 | **PASS** | No diagnostics. |
| `npm run lint -- src keeper-arena.mjs match-sim.mjs check-duel.mjs check-balance.mjs` | 0 | **PASS** | No diagnostics. |
| `node check-duel.mjs` | 0 | **PASS** | All suites passed through "Keeper footwork, catches, throws and jumps passed". `Ringed set pieces 220 of 300 possible` is deterministic and asserted (`assert.ok(ringed > 200)` at `check-duel.mjs:1666`), not stochastic. |
| `node keeper-arena.mjs` | 0 | **PASS** | Normal seed 1729: `{"seed":1729,"difficulty":"normal","cases":14,"attempts":10,"saves":12,"catches":3,"parries":3,"goals":2,"falseSaves":0,"invalidTransitions":0,"sequenceErrors":0,"meanReactionMs":265.583,"meanPositionError":0.36,"meanUpdateUs":19}` (Lead run; QA re-run same except timing `meanUpdateUs` 14). QA also ran easy and hard seed 1729: both exit 0 with `falseSaves:0`, `invalidTransitions:0`, `sequenceErrors:0` (easy: attempts 7, saves 10, goals 4, meanReactionMs 367; hard: attempts 10, saves 12, goals 2, meanReactionMs 183). |
| `node check-balance.mjs` (full default matrix: 5 sizes × 3 levels × 40 matches, seeds 1–40) | 0 | **PASS / completed** (statistical baseline, not an assertion gate) | Seeded/deterministic by default (`--seed 1`, `withSeed` per match, digest per row); took longer than the 5-minute foreground wait and completed in the background. Scripted red-player win rate by size (easy / normal / hard): `1v1` 95% / 0% / 0%; `2v2` 100% / 85% / 18%; `3v3` 100% / 100% / 65%; `4v4` 98% / 100% / 23%; `5v5` 88% / 70% / 28%. Baseline observations for P6: 1v1 normal/hard 0% and 3v3/4v4 normal 100% need review during P6; not failures of initialization. |

Node 24 prints a Rapier deprecation warning on stderr for the headless scripts ("using deprecated parameters for the initialization function; pass a single object instead"); exit code remains 0. In PowerShell, capture output with `*>` and check `$LASTEXITCODE` explicitly.

Final Lead verification after all initialization doc edits: `npm run build` exit 0 (664 modules; `index-M0xKpVN0.js` 3,640.71 kB / gzip 1,243.72 kB; CSS `index-E10guK_P.css` 28.00 kB / gzip 6.39 kB; expected chunk warning only) and `npm run lint` exit 0. Fingerprints match the post-docs QA re-run.

## Repository audit summary

Full audit: `docs/repository-audit.md`. Independent initialization review: `docs/reviews/2026-12-29-initialization.md`.

- **Stack:** React 19 + TypeScript + Vite 8, Three.js via R3F/Drei, Rapier physics, Zustand vanilla store, Tailwind v4, Oxlint, Web Audio synthesis.
- **Architecture:** `src/app` UI shell; `src/game` simulation/rendering split into `core`, `systems`, `entities`, `controls`, `camera`, `scene`, `maps`, `audio`; `src/shared` common types/helpers. `Match.ts` owns match state via commands; `BallStep.ts` owns ball rules; `GameLoop.ts` orders `player` then `ball`; `Squad.ts`/`Keeper*.ts` are plain TypeScript.
- **Gameplay already present:** shooting practice, 1v1 small goals, 2v2–5v5, 5-shot challenge, 3-round cup, pass/lob/through/curl/low shot, slide tackle, player switching, team AI, detailed keeper AI, keyboard + touch (touch 3v3/challenge).
- **Assets:** none authored — procedural players, pitch, goal net, Saigon neighbourhood, CanvasTexture atlases, procedural animation clips, synthesised audio. `public/` only has `favicon.svg` and `og.jpg`.
- **Tests:** `check-duel.mjs` (CI), `match-sim.mjs` (harness only; not standalone), `keeper-arena.mjs` (not in CI), `check-balance.mjs` (not in CI). CI runs Node 24 lint + build + check-duel.
- **Key verified limitations/risks:**
  - No browser/E2E automation; touch and visual behavior require manual browser/device checks.
  - `keeper-arena.mjs` and balance checks are not in CI.
  - Production JS bundle is one ~3.64 MB chunk (~1.24 MB gzip); mobile frame time unverified.
  - `check-duel.mjs` risk points control `Math.random` and assertions are deterministic; `check-balance.mjs` is seeded/deterministic by default but is a statistical benchmark, not a pass/fail gate.
  - Residual component ownership in `ChibiPlayer.tsx` (result timer/reset) and `FieldBot.tsx` (`useFrame` sync); `match-sim.mjs` mirrors component frame order and can drift.
  - Rapier Node 24 initialization deprecation warning is noisy but non-fatal.
  - Confirmed visual/physics mismatch found in audit (R-13): `GameScene.tsx` physics `fenceHalfL` is `halfLength + max(1.2, goalDepth + 0.85)` (15.95 m) while `Environment.tsx` visual B40 fence uses `halfLength + 1.2` (14.8 m), so the end fence sits inside the physics back-stop/net-pocket zone. Needs a visual fix under P10 or a dedicated bug fix.
  - Only one map and no authored art/audio; broader touch modes and extended rules remain open in the product roadmap.
  - `opencode agent list` failed in this environment with a local DB schema error (`Database is not empty and has no session table`); DB was not modified. Custom agent loading is verified via actual `subagent` tool delegation below.

## Multi-agent configuration and delegation evidence

### Configuration

| Agent | File | Mode | Permissions summary |
|---|---|---|---|
| `game-developer` | `.opencode/agents/game-developer.md` | `subagent` | Edit + shell allowed; denies `*git commit*`, `*git push*`, `*git restore*`, `*git checkout*`, `*git reset*`, `*git clean*`, `*Remove-Item*` and subagent launch. |
| `qa-reviewer` | `.opencode/agents/qa-reviewer.md` | `subagent` | Read-only (`edit` denied); shell restricted to verification commands (build, lint, dev/preview, check-duel, keeper-arena, check-balance, tsc, git status/diff/log/show/branch/rev-parse, node/npm version, curl/Invoke-WebRequest); no standalone match-sim, no subagent launch. Evidence required for PASS. |

OpenCode 1.19.6 supports this format natively (Markdown agent files under `.opencode/agents/`, discovered project-wide, `mode: subagent`, frontmatter `permissions`, body as system prompt). No project `opencode.json` was added because none existed and the files work standalone.

### Delegation support test

**Status: PASS — actual custom subagent delegation via OpenCode's `subagent` tool is supported and verified on 2026-12-29 (OpenCode 1.19.6).**

| Run | Agent ID | Session | What was asked | Result / evidence |
|---|---|---|---|---|
| 1 | `qa-reviewer` | `ses_d3d97e49affew7ou8db8rJ8BA1` | Independent read-only review of initialization (INIT-01…INIT-07), including baseline gates. | Agent confirmed injected system prompt matched `.opencode/agents/qa-reviewer.md`; read-only and shell allowlist were empirically enforced (`npm run build*`, `node …` allowed; `Get-Content`, `git branch`, piped compound command denied). Verdict **PASS** (no Blocker/Major; Minors fixed). Full report saved at `docs/reviews/2026-12-29-initialization.md`. |
| 2 | `game-developer` | `ses_d3d97e49affd2oQGV6NER0Vtah` | Read-only P1 Player movement readiness plan (no edits, no feature implementation). | Agent confirmed injected system prompt matched `.opencode/agents/game-developer.md`; no files modified. Produced criterion-by-criterion P1 gap analysis and test plan. Key finding: **P1-08 currently fails** — 2 s sprint displacement differs 0.114 m between 30 and 120 FPS (slide differs 0.122 m) due to semi-implicit Euler integration; trapezoid integration in `MovementSystem.ts` reduces differences to ~0.001 m. |

Both custom agents are reusable by the Lead for every future task via the `subagent` tool with `agent: "game-developer"` / `agent: "qa-reviewer"`. The QA report's six Minor/Nit findings were addressed by the Lead (see `docs/reviews/2026-12-29-initialization.md` → "Lead follow-up"). A bounded read-only re-check by the same `qa-reviewer` session returned **PASS** on all six fixes, confirmed the updated permission allowlist empirically and independently confirmed R-13 (fence mismatch). The re-check found one new Minor wording issue in P1-06 (0.06 m is the minimum achievable centre distance, not the overlap; worst-case separation shortfall is 0.66 m), which the Lead fixed in `ACCEPTANCE_CRITERIA.md`. That wording fix does not affect INIT-0 PASS and will be exercised when P1 runs.

## Initialization cycle log

| Cycle | Task | Implementer | Reviewer | Verdict | Evidence | Date |
|---|---|---|---|---|---|---|
| INIT-0 | Repository audit, agent configuration, project docs, workflow setup | Lead | `qa-reviewer` (custom subagent) | **PASS** (initial review PASS; six Minor/Nit fixes verified by bounded re-check PASS; one P1-06 wording Minor fixed by Lead) | `docs/reviews/2026-12-29-initialization.md`; baseline table above; INIT-01…INIT-07 PASS matrix; independent build/lint/check-duel/keeper-arena (easy/normal/hard) exit 0; re-check `npm run build` exit 0 with matching fingerprint; `game-developer` readiness report confirms next task has no blocker. | 2026-12-29 |

## Next task packet — P1 Player movement

- **Why next:** highest-priority incomplete requirement in `GOAL.md`.
- **Acceptance criteria:** `ACCEPTANCE_CRITERIA.md` P1-01 … P1-10 plus G-01 … G-12 (P1 criteria clarified after readiness scan — see below).
- **Relevant code/docs:** `src/game/systems/MovementSystem.ts`, `src/game/entities/ChibiPlayer.tsx`, `src/game/core/GameConfig.ts`, `src/game/core/FieldBounds.ts`, `src/game/controls/InputManager.ts`, `src/game/systems/SquadRestarts.ts` (restart taker placement), `check-duel.mjs`, `docs/architecture.md`.
- **Readiness findings (from `game-developer` cycle-0 scan; no files changed):**
  - **P1-08 gap (must fix during P1):** sprint position after 2 s differs 0.1138 m between 30 and 120 FPS (limit 0.10 m); 0.5 s slide differs 0.1215 m; mixed sequence differs 0.1126 m. Steady speeds are exact at all FPS. Cause: semi-implicit Euler in `updateMovement` / `updateTackle`; smallest fix is trapezoidal position integration (average of old/new velocity × dt) in `MovementSystem.ts` without changing signatures or tuning values.
  - **P1-03 clarification:** 0.25 s sprint acceleration is exact at 60 FPS; 30 FPS frame quantisation lands at 0.2667 s. Criteria now allow ≤ 0.30 s (one frame) at 30 FPS and keep 0.25 s/0.20 s at 60/120 FPS.
  - **P1-02 clarification:** analog touch stick scales speed by magnitude (0.95 → ~8.74 m/s); > 0.9 triggers sprint state only; exact 9.2 m/s is required at full deflection (magnitude 1.0) and for keyboard E. No input code change needed unless QA finds a real defect.
  - **P1-06 clarification:** at the pitch boundary, an AI clamped to `length − 0.36` can make 0.72 m separation geometrically impossible (residual ≤ 0.06 m); separation is intentionally skipped during an active slide tackle.
  - **Missing automated coverage:** arrows/diagonal/opposite keys, exact speed/responsiveness thresholds, bounds/NaN, separation at 30/60/120 FPS, tackle boundary values (reach 1.1, cone 0.35, winUntil 0.35, height ≤ 3.5 × radius, ball speed 6, slide speed/decay/no-steer), restart movement conflict branch. Readiness plan includes a deterministic 9-scenario test set for `check-duel.mjs` (fixed dt, controlled `Math.random`, `world.free()`, starting positions inside bounds).
- **First cycle expectation:** `game-developer` implements the smallest safe change set — P1-08 integration fix + deterministic P1 checks in `check-duel.mjs`; bumps version 0.34.0 → 0.34.1 (patch) in `package.json`, `package-lock.json` root entries and `index.html`, adds `CHANGELOG.md` section; preserves pre-existing `@opencode-ai/sdk` change and excludes it from task diff; runs build, lint, `node check-duel.mjs`, `node keeper-arena.mjs`, targeted before/after `node check-balance.mjs --size 5 --level normal --matches 12 --seed 1`, and reports evidence. QA then independently runs gates and the P1 matrix, including manual browser checks or explicit `NOT VERIFIED / BLOCKED` for M criteria.
- **Cycle limit:** 5 implementation-review cycles. If still failing, mark Blocked and report.

## Feedback sprint cycle log

| Cycle | Task | Implementer | Reviewer | Verdict | Evidence | Date |
|---|---|---|---|---|---|---|
| F1-1 | Goalkeeper reflex speed and smoothness (critical) — cycle 1 | `game-developer` | `qa-reviewer` (session `ses_d3d65c87effetzc32VQrplnkC3`) | **BLOCKED** (automated F1-01…F1-05 PASS, no Blocker/Major; manual F1-06/G-08 not runnable by QA; 3 Minors) | QA report in conversation; independent results: reaction easy 233 / normal 183 / hard 117 ms; check-duel continuity max joint 0.4 rad; keeper-arena falseSaves 0/invalidTransitions 0/sequenceErrors 0; balance 5v5 normal 70→80% (+10pp), 3v3 run-in 35%; build/lint exit 0; QA Minor 1: `KeeperMotion.commit()` still resets `forward/lateral` so docs overstate blend-out | 2026-12-29 |
| F1-2 | Goalkeeper cycle-2 rework: no-reaction angles, much quicker response, natural/flexible motion, QA Minor 1 fix, exhaustive scene matrix | `game-developer` + `explore` root-cause analysis | `qa-reviewer` (cycle-2 full re-review) | **PASS** (F1-01…F1-10 + G-01…G-12; no Blocker/Major; Minors non-blocking) | `docs/reviews/2026-12-30-f1-goalkeeper.md`; arena reaction easy 148.7 / normal 101.2 / hard 50 ms; `keeper-scenes.mjs`: 260 scenes, 212/212 on-target in-reach attempts, 0 statues, 0 falseSaves/invalidTransitions; mean commit 99.6 ms; check-duel continuity max joint .496 rad/boundary .438; balance 5v5 normal 70% (no shift), run-in 3v3 normal 35%/5v5 20%/3v3 hard 25%; browser-check pass (WebGL, shot→PARRY delay 124 ms, mode switch, pause, 0 errors); build/lint exit 0 | 2026-12-30 |
| F2-1 | Control goalkeeper while holding ball — cycle 1 | `game-developer` | `qa-reviewer` (cycle-1 review) | **FAIL** (1 Major: post-distribution close rebound could commit from DISTRIBUTION → invalid transition + permanent lock; all F2 criteria/gates otherwise passed) | QA cycle-1 report; fixes delegated | 2026-12-30 |
| F2-2 | F2 cycle-2 rework: release exits HOLDING_BALL/DISTRIBUTION → READY; commit transition guard; shallow hold-entry clamp; deflection/guard/shallow regression tests | `game-developer` | `qa-reviewer` (cycle-2 re-review) | **PASS** (F2-01…F2-06 + G-01…G-12; no Blocker/Major) | `docs/reviews/2026-12-30-f2-keeper-control.md`; check-duel deflections S/D: first state TRACKING, invalid 0, attempts 0→1, locked false; shallow firstJump 0; build/lint/check-duel/keeper-arena/scenes exit 0; balance 5v5 normal 65% (baseline 70%), 3v3 run-in 40%, run-in spots ≤50%; browser-check pass incl keeperHoldMoved/BallInHand/Released (hand distance 0.010 m) | 2026-12-30 |
| F3-1 | Player names + scorer attribution | `game-developer` | `qa-reviewer` (cycle-1 review) | **PASS** (F3-01…F3-05 + G-01…G-12; no Blocker/Major) | `docs/reviews/2026-12-30-f3-player-names.md`; roster 10 unique diacritic names; nameplates 10 at 5v5 desktop/phone landscape readable; HUD `#10 · TUẤN`; goal moment `VÀO!! · #10 TUẤN`; scorer tests incl. own goal/fallback/clears; build 0 (666 modules), lint 0, check-duel/keeper-arena/scenes 0, balance 65% digest unchanged; browser-check pass 16 checks, 9 screenshots inspected | 2026-12-30 |
| F4-1 | Cinematic goal celebrations — cycle 1 | `game-developer` | `qa-reviewer` | **FAIL** (2 Major: G-05 balance regression 4v4 run-in 55% from keeper simulation during longer result; impact beat missing rendered ball/staging invalid; Minors HUD/nameplate clutter, reduced-motion evidence, 1v1 pitch) | QA cycle-1 report; fixes delegated | 2026-12-30 |
| F4-2 | F4 cycle-2 rework: freeze keeper during result + canonical kickoff reset (1.65 vs 2.8 parity); real Rapier ball corner-goal staging; impact camera/overlay recomposition; HUD/nameplate hide; live reduced motion + browser emulation; 1v1 active pitch; early reset easing | `game-developer` | `qa-reviewer` (cycle-2 re-review) | **PASS** (F4-01…F4-06 + G-01…G-12; no Blocker/Major) | `docs/reviews/2026-12-30-f4-goal-cinematics.md`; check-duel `Result-duration independence passed`; balance: 5v5 normal 75%, run-in 45/30/35/0/15/0% all ≤50%; build/lint 0 (667 modules, 0.37.0); keeper-arena normal/easy/hard 0; keeper-scenes 0; browser-check 26 checks true, errors [], screenshots inspected (real ball at net corner, clean hero/phone/own-goal/reduced) | 2026-12-30 |

## R2 post-v0.44 polish cycle log

| Cycle | Task | Implementer | Reviewer | Verdict | Evidence | Date |
|---|---|---|---|---|---|---|
| R2-1 | Goal net ripple/camera/title, off-ball S switch, match intro (v0.45.0, PR #47) | `game-developer` ×2 + Lead integration | `qa-reviewer` (session `ses_d39f11daeffeKDo5vz5vkZOnmT`) | **BLOCKED** (R2-03/R2-04 PASS; B1 QA allowlist missing motion-checks; B2 intro visual/auto-dismiss evidence; B3 net motion not headless-tested; N1 comment, N2 PROGRESS) | QA report in conversation; build/lint/check-duel/keeper-arena normal+easy+hard/keeper-scenes/browser-check 27 checks exit 0; Lead browser visual confirmed VÀO accent, net bulge/ripple and keeper-free impact camera | 2026-12-30 |
| R2-2 | Extract pure net motion module + deterministic net tests; CSS-animation intro lifetime + deterministic browser-check intro capture/auto-dismiss/phone/reduced/key-skip; QA allowlist motion-checks; GoalCamera root comment | `game-developer` ×2 + Lead | `qa-reviewer` (cycle-2 re-review) | **PASS** (R2-01…R2-05 + G-01…G-12; no Blocker/Major; Minors: A<0 keeper-clearance branch not in 300-case grid, headless intro dismiss timing subject to SwiftShader frame delay) | QA report `docs/reviews/2026-12-30-r2-post-v0.44.md`; HEAD `160b8e3`; motion-checks exit 0 (`goalImpact 300 cases minClearance 0.841 m`, `netMotion pocketPeak 0.459/ripple normal 0.249/sway 0.091/resetExact true`); build/lint (scoped+full)/check-duel/keeper-arena normal+easy+hard/keeper-scenes/browser-check 27 checks exit 0; `00-match-intro.png`, `04-intro-phone.png`, `07-intro-reduced-phone.png`, goal screenshots inspected; `VÀO!!!` accent verified | 2026-12-30 |

## PR #58 recovery cycle log (`feature/street-football-feedback-v046`, v0.48.0)

| Cycle | Task | Implementer | Reviewer | Verdict | Evidence | Date |
|---|---|---|---|---|---|---|
| PR58-1 | F5-BALANCE-40x22 — fix PR #58 QA FAIL blockers: 40×22 AI/formation balance (`check-duel.mjs` "Only running at goal won 8 of 8" gate) and stale F5/CH1 docs/changelog | `game-developer` (subagent) | `qa-reviewer` re-review pending | **Rework** (QA cycle-1 FAIL; fixes in working tree) | Root cause: the 40×22 m pitch (`DEFAULT_PITCH`) left opponent AI formation depth/lane and decision ranges tuned for 28×18 m; 3v3 run-in won 8/8 (check-duel exit 1 at `check-duel.mjs:2179`). Pre-fix 40×22 balance: 3v3 run-in 95% (3.0–0.2), 5v5 run-in 70% (1.4–0.3), 5v5 scripted normal 85% (2.9–0.1). Fix: `PITCH_AI_CONFIG` in `GameConfig.ts` + `Squad.ts` scales formation depth/shift/lanes with active bounds and applies pitch-growth shares: formation 1, AI shot range 0.7, opponent chase 0.4, support 0.25, carry 0 (keeps deterministic tackle-step geometry at baseline). Also fixed stale downstream `check-duel.mjs` moving-special fixture for F5-02 (1v1/2v2 centre drop starts in `playing`, not a kickoff `restart`). Verification: `npm run build` exit 0; `npx oxlint` on touched files exit 0; `node motion-checks.mjs` exit 0; `node check-duel.mjs` exit 0 through all suites incl. "Only running at goal won" (final 3v3 seeds 1–8: 4/8 ≤ 4) and Q runner; `node keeper-arena.mjs` normal/easy/hard seed 1729 exit 0 (reaction 100/150/50 ms, falseSaves/invalidTransitions/sequenceErrors 0); `node keeper-scenes.mjs` exit 0 (260 scenes, 212 attempts, 0 statues, 0 errors, 73.6% save rate). Balance after (normal, 20 seeds from seed 1): 3v3 run-in 20% (1.3–1.6), 4v4 run-in 20% (1.4–2.3), 5v5 run-in 40% (0.9–0.8), 5v5 scripted normal 75% (2.5–0.6). Docs updated: `docs/architecture.md` AD-16/AD-17 + no-timeout/centre drop/Q/pitch/dev paths, `docs/goalkeeper.md` no-timeout hold + save-rate current summary, `docs/art-direction.md` CH1 hair/face/camera/pitch record, `CHANGELOG.md` duplicate v0.46.0 label + expanded v0.48.0 merge entry. Version stays 0.48.0. Browser smoke **NOT VERIFIED / BLOCKED** (infrastructure): attempt 1 reached lobby/intro/keeper/pause screenshots then stalled after a concurrent docs HMR reload and hit the 420 s timeout; attempt 2 (`--no-serve --url http://127.0.0.1:5173/`) captured 19 screenshots through `07-intro-reduced-phone.png` (11:26:12) then stalled >2.5 min with no summary.json/output and was terminated (no CDP error text captured; CPU ~0.4 s). QA must re-run `node browser-check.mjs` without concurrent edits. | 2026-12-31 |

## Post-merge follow-up cycle log (`fix/post-merge-followups`, v0.49.1)

| Cycle | Task | Implementer | Reviewer | Verdict | Evidence | Date |
|---|---|---|---|---|---|---|
| PMF-1 | POST-MERGE-FOLLOWUPS cycle 1 - pitch-relative pass-lead cap, keeper-held restart mocap false positive, PROGRESS/docs refresh, browser-check 40x22/goal-staging fix + CDP timeouts/state waits, curly-hair budget, v0.49.1 bump | `game-developer` (subagent) + Lead (`browser-check.mjs`, budget fix) | `qa-reviewer` (session `ses_d351d964dffe3QC1ft0g9SfQT0`) | **PASS** (merged PR #62 at `5ef3e63`) | Implementation: `Squad.passTarget` active-pitch lead cap (18.4 m on 40x22, 12.4 m on 28x18) + `Squad.update` refresh; `selectRestartPowerKick` excludes keeper/clearance restarts from `Power_Kick_Shot`; away #4 curly front curls `ball(6,4)` (8023→7903) and all-look ≤8000 budget test; `browser-check.mjs` active-pitch F4 staging (`GameConfig`/`FieldBounds`, old `x=13.25` missed the 40x22 goal line ~19.76 and spun 1500 rAF), in-page deadlines, state-based charge/keeper waits, CDP timeouts/close diagnostics, failure `summary.json`. Gates on `15c4f13`: `npm run build` exit 0, `npm run lint` exit 0 (only 12 pre-existing warnings), `node motion-checks.mjs` exit 0, `node check-duel.mjs` exit 0 incl. `Pitch-relative pass lead checks passed`, `qa-reviewer` independent review PASS; CI `check` + `levels` success; `node browser-check.mjs --no-serve --url http://127.0.0.1:5173/` exit 0 on merged tree: pass true, 52/52 checks true, 31 screenshots, errors [], all 10 models ≤8000. `check-levels` implementer run: 3v3 normal 45%, 5v5 easy 78%, normal 68%, hard 28% (within ±25). Merged main `bb986ce` into branch cleanly (`15c4f13`); PR #62 merged at `5ef3e63`. | 2026-12-31 |
| MODEL-V050 | CHARACTER-MODEL-V050 cycle 1 - integrate approved `feature/human-hands` art (`3313e1b`, v0.48.1–v0.48.3) onto main `bc82497` as v0.50.0: simple haircuts/curtain, `footballFace`, soft joints, human hands, wrist gloves, coral/mint keeper gloves | Lead (workspace conflict resolution; art commits from user's approved branch) | `qa-reviewer` (session `ses_d35097b53ffeA2IcHiWH9tXcHN`) | **PASS** (QA on `15c6ae2`; doc nits fixed; merged PR #63 at `0fd957e`) | Art files match `feature/human-hands` (`PlayerRig`, `PlayerArt`, `KeeperRig`, `Goalkeeper`, `joint-checks.mjs`, `docs/previews` diff empty); `browser-check.mjs` keeps main v0.49.1; `check-duel.mjs` combines all-look ≤8,000 budget + wrist-weighted outward-thumb check. Gates: `npm ci` exit 0; `npm run build` exit 0; `npm run lint` exit 0 (only 12 pre-existing warnings); `node joint-checks.mjs` exit 0 (10 models: outfield 7,173–7,217, keeper 7,963, limit 8,000); `node motion-checks.mjs` exit 0; `node check-duel.mjs` exit 0; `node keeper-arena.mjs` easy/normal/hard seed 1729 exit 0; `node keeper-scenes.mjs` exit 0 (260 scenes); `node browser-check.mjs --no-serve --url http://127.0.0.1:5173/` exit 0 on branch: pass true, 52/52 checks true, 31 screenshots, errors [], all 10 models 2 meshes ≤8,000; dev server 5173 serves `buzz/quiff/fringe/sidepart/curtain` with no `spiky`. QA PASS at `15c6ae2`; doc nits fixed (budget numbers 7,173–7,217, five cuts wording, v0.50.0 label, CI/AGENTS `joint-checks` step); PR #63 CI `check` + `levels` green at `a5fb50b`; merged to main at `0fd957e`. | 2026-12-31 |
| SWITCH-ASSIST | Near-ball player switching assist using the rematch/restart control-reassignment path (`switchPlayer` → `swap` → `Match.setControlled` + handoff) with `SWITCH_ASSIST_CONFIG` radius 6.5 m, hysteresis 1.2 m, dwell 0.15 s, cooldown 1.5 s, receiverBonus 1.5 m; **cycle 3** mirrors the call in `match-sim.mjs` before the handoff block (same-frame consumption) and fixes the run-in exploit via exact parity with unchanged approved constants | `game-developer` (subagent) | `qa-reviewer` cycle 1 **FAIL** (match-sim blindness, radius/receiver masking, criteria/docs) → cycle 2 **FAIL** at `7214ec1` (Major: 3v3 normal run-in 73% ≥50%; Minors: 1-frame handoff timing, stale PROGRESS wording) → cycle 3 re-review pending | **PASS** (QA cycle 3; merged PR #64 at `7f7961b`) | v0.51.0; QA cycle 3 PASS on `39b601c`; CI `check`+`levels` green; user approved preview; preview artifacts removed and port 5175 stopped. | 2026-12-31 |
| RECEIVE-LEGS-FIX | Fix legs flying up when team receives ball + receiver 1-frame disappearance/stutter: FootPlantIK teleport/first-update/lock-distance guards, paired atomic handoff via `snapPending`, PlayerModel controller-state/weight/phase/seed continuity, `transitionFade`, `PlayerMotionSample` moved to shared; tests + clean-tree `v3-final` frame captures | `game-developer` (subagent) | `qa-reviewer` PASS (code, v3 after atomicity + architecture rework) | **PASS** (QA v3 code PASS; merged PR #67 at `f21594a`, v0.51.3) | build/lint/motion/check-duel/joint-checks exit 0; IK lockedMax 0.0026 unchanged; clean-tree frames show no empty/overlap receiver frame, seeded stop/jog continuity, errors []; CI check+levels green; residual minor: held outgoing bot pose fades toward idle for one frame on running reception (follow-up). | 2026-12-31 |
| SETPIECE-PASS-TURNOVER | Fix red throw-in/corner pass immediately turning over to opponent: taker placed beside ball (`SET_PIECE_CONFIG`), temporary taker collider shield during red line/corner launch, 3 m BallStep touch guard, match-sim parity, assist gated while `untouched`, 123-case check-duel matrix + genuine twice/area checks | `game-developer` (subagent) | `qa-reviewer` PASS (code at preview; re-review on merged main pending) | **PASS** (QA preview + merge re-review; merged PR #66 at `c48e955`) | v0.51.2; QA PASS on `35c6dc9` + merge-specific re-review PASS; CI green; interaction with switch assist fixed (`untouched` gate, test adaptation); preview artifacts removed/public 5187 stopped. | 2026-12-31 |

| PASS-RECEIVE-SMOOTH | Improve ground/lofted passes and receiving: `PASS_CONFIG` (charge 0.6 s, speed 10.4–16.4 m/s, lead, loft arc), drag-aware loftedPass/predictBallLanding, cushioned first touch only for red passes, Squad receiver lead/velocity/receive tuning; tests | `game-developer` (subagent) | `qa-reviewer` PASS-with-caveats (no Blocker/Major; balance table/browser pending) | **PASS** (QA code PASS-with-caveats; Lead closed caveats; merged PR #68 at `7587a33`) | v0.52.0; QA code PASS no Blocker/Major; Lead ran post-merge check-levels exit 0 (45/88/75/50 recorded in table) and updated docs/version; CI `check`+`levels` green; preview artifacts removed/public 5176 stopped. | 2026-12-31 |

## Feedback task packets

### F1 — Critical goalkeeper reflex speed and smoothness (cycle 1/5, delegate first)

- **Why first:** product owner explicitly marked goalkeeper reflex/smoothness as critical; it is the top item in `GOAL.md` feedback sprint.
- **Criteria:** `ACCEPTANCE_CRITERIA.md` F1-01 … F1-06 plus G-01 … G-12.
- **Relevant files:** `src/game/systems/KeeperConfig.ts`, `KeeperMotion.ts`, `KeeperPrediction.ts`, `KeeperVision.ts`, `KeeperHandling.ts`, `src/game/entities/Goalkeeper.tsx`, `src/game/entities/player/KeeperRig.ts`, `check-duel.mjs`, `keeper-arena.mjs`, `docs/goalkeeper.md`, `docs/architecture.md`.
- **Baseline metrics (seed 1729):** meanReactionMs normal 265.6 / easy 367 / hard 183; meanPositionError normal 0.36 / easy 0.333 / hard 0.356; save config prep 0.09, landing 0.27, recovery 0.52; footwork shuffle 2.75, sprint 5.1, acceleration 16.
- **Implementation guidance:** tune reaction profiles/readiness, preparation/commit/landing/recovery timings and footwork speed in `KeeperConfig.ts`; improve pose/motion smoothing in `KeeperMotion.ts`/`KeeperRig.ts` if needed; keep physical honesty (real Rapier contacts only, no artificial saves), keep fixture categories valid, add deterministic continuity checks, update `keeper-arena.mjs` JSON output/tests only to add metrics (do not weaken existing assertions), record targeted balance before/after. Bump **0.34.1** + `CHANGELOG.md` per G-06. Do not change other feedback features in this task; preserve pre-existing `@opencode-ai/sdk` entries in `package.json`/`package-lock.json`.
- **QA note:** Browser/manual check F1-06; if browser tooling is unavailable QA must mark M criteria NOT VERIFIED/BLOCKED and not claim PASS on them. We may add a browser-test capability in a separate tooling step if needed.

### F2 — Control goalkeeper while holding the ball (queued after F1)

- **Criteria:** § F2 plus G-01…G-12.
- **Relevant files:** `src/game/entities/ChibiPlayer.tsx`, `src/game/entities/Goalkeeper.tsx`, `src/game/systems/KeeperMotion.ts`, `src/game/systems/BallStep.ts`, `src/game/systems/SquadRestarts.ts`, `src/game/core/GameConfig.ts`, `src/game/core/GameRuntime.ts`, `src/game/controls/InputManager.ts`, `src/app/components/HUD.tsx`, `TouchMatch.tsx`, `match-sim.mjs`, `check-duel.mjs`.
- **Guidance:** keep keeper movement logic plain TS/testable; do not let outfield avatar move while keeper holds; preserve 4 s rule, controller release behavior, blue keeper AI and headless scripted `redPlayer` release; update old red-keeper auto-advance assertion to new controlled behavior; bump **0.35.0** + changelog.

### F3 — Player names (queued after F2)

- **Criteria:** § F3 plus G-01…G-12.
- **Guidance:** roster module + procedural 3D nameplates for all players/keepers + HUD controlled card + Match scorer state; use names in F4; keep draw/triangle budget; bump **0.36.0** + changelog.

### F4 — Cinematic goal celebrations (queued after F3)

- **Criteria:** § F4 plus G-01…G-12.
- **Guidance:** extend `CELEBRATION` to 2.6–3.0 s in Match.ts only for matches (document challenge behavior), add pure TS goal-camera controller + R3F wiring in `SidelineCamera.tsx`, add procedural/CSS manga overlay in `GoalMoment.tsx`/`index.css` using reference direction (net impact speed lines, “VÀO!!!” title, scorer card with number/name/score), pause/reduced-motion safe; update timing assertions/tests/docs; bump **0.37.0** + changelog.

## Operating the loop (quick reference)

1. Read `GOAL.md` → 2. pick highest-priority incomplete requirement → 3. confirm measurable criteria in `ACCEPTANCE_CRITERIA.md` → 4. delegate to `game-developer` → 5. delegate independent review/testing to `qa-reviewer` → 6. Lead evaluates evidence → 7. if FAIL, send findings back to `game-developer` → 8. QA re-reviews (max 5 cycles total) → 9. update `PROGRESS.md`, `CHANGELOG.md`/version if applicable, Git checkpoint → 10. proceed to next requirement.

Prompting checklist for each delegation:
- **To `game-developer`:** requirement ID + cycle, scope/non-goals, criteria IDs, relevant docs, required commands, reminder not to commit/push and to return structured report with evidence.
- **To `qa-reviewer`:** requirement ID + cycle, criteria IDs, implementation summary + changed files, required gates and manual steps, reminder to stay read-only and return PASS/FAIL/BLOCKED with per-criterion evidence and severity-ordered findings.

## Git checkpoints

| Checkpoint | Branch / commit | Included | Excluded |
|---|---|---|---|
| Initialization | Branch `chore/multi-agent-workflow` (created from `32d992b`); checkpoint commit `a8603ed` (`chore: initialize multi-agent workflow and project docs`) | `.opencode/agents/*`, `AGENTS.md`, `GOAL.md`, `ROADMAP.md`, `PROGRESS.md`, `ACCEPTANCE_CRITERIA.md`, `docs/repository-audit.md`, `docs/reviews/2026-12-29-initialization.md` | Pre-existing `package.json` / `package-lock.json` `@opencode-ai/sdk` change; `dist/` (ignored); `legacy-echo-courier/` (ignored) |
| F1 goalkeeper reflex & smoothness (Done) | Branch `feature/f1-goalkeeper-reflex`; commit `13a7c27` (`feat(gk): make goalkeeper reflex faster and motion natural (F1)`) | `KeeperConfig/Motion/Prediction/Vision`, `KeeperRig`, `keeper-arena.mjs`, `keeper-scenes.mjs`, `check-duel.mjs`, `match-sim.mjs`, `browser-check.mjs`, docs/reviews, version 0.34.1 files incl. pre-existing SDK diff | Unrelated feedback F2–F4 code; `dist/` |
| F2 keeper hold control (Done) | Branch `feature/f2-keeper-hold-control`; commit `bc0ba50` (`feat(gk): control red goalkeeper while holding the ball (F2)`) | `GameConfig`, `GameRuntime`, `KeeperMotion`, `BallStep`, `Squad`, `ChibiPlayer`, `match-sim`, `InputManager`, `GameLoop`, `HUD`, `TouchMatch`, `check-duel`, `keeper-scenes`, docs/reviews F2, version 0.35.0 files, browser-check/ACCEPTANCE Lead edits | F3/F4 code; `dist/` |
| F3 player names & scorer (Done) | Branch `feature/f3-player-names`; commit `5906fb0` (`feat: add player names and goal scorer attribution (F3)`) | `Roster.ts`, `NameTag.tsx`, `Match.ts`, `SquadRestarts`, `ChibiPlayer`, `FieldBot`, `Goalkeeper`, `HUD`, `TouchMatch`, `GoalMoment`, `GameRuntime`, `check-duel`, `browser-check` F3 checks, docs/reviews F3, version 0.36.0 files | F4 cinematics; `dist/` |
| F4 goal cinematics (Done) | Branch `feature/f4-goal-cinematics` (stacked on F3); commit pending | `GoalCamera.ts`, `SidelineCamera`, `GoalMoment`, `index.css`, `Match`, `KeeperMotion`, `Goalkeeper`, `Football` dev hook, `NameTag`, `GameRuntime`, `HUD`, `TouchHUD`, `TouchMatch`, `match-sim`, `check-duel`, `browser-check` F4 checks, docs/reviews F4, version 0.37.0 files | Post-feedback work; `dist/` |

No remote push performed or authorized.

## Environment notes and open risks

- The two configured agents use `.opencode/agents/` (OpenCode V2 format). Config watching loaded them live in the running session; actual launch and permission enforcement are verified under "Delegation support test".
- Manual browser/device checks cannot be replaced by headless tests. For requirements with manual criteria, QA must either perform browser checks with available tooling or report them as NOT VERIFIED/BLOCKED rather than PASS.
- `check-balance.mjs` default matrix is slow (> 5 min on this machine); use targeted runs for iteration and reserve the full matrix for milestone checks (run in background/CI appropriately).
- PR #58 cycle PR58-1 browser smoke was NOT VERIFIED / BLOCKED: `browser-check.mjs` captured lobby/intro/keeper/pause/reduced-motion screenshots (`07-intro-reduced-phone.png` latest) then stalled without output. On `fix/post-merge-followups` the root cause was found: F4 `stageRealGoal` used old 28x18 coordinates (`x = 13.25`), which miss the 40x22 goal (line x≈19.76), so the in-page 1500-rAF wait spun until the CDP timeout; `keeperHold` also used old pitch coordinates (`x = -12` → `1.85 - halfLength`), and fixed sleeps made keeper checks flaky on slow SwiftShader. Fixed with active-pitch imports (`GameConfig`/`FieldBounds`), in-page wall-clock deadlines, state-based charge/keeper waits, CDP command timeouts/close diagnostics and failure `summary.json`. Verified on the merged tree (`15c4f13`/`5ef3e63`): `node browser-check.mjs --no-serve --url http://127.0.0.1:5173/` exit 0, pass true, 52/52 checks true, 31 screenshots, errors []; all 10 character models ≤8,000 triangles (away #4 curly 7903 after lowering three front curl spheres from `ball(7,5)` to `ball(6,4)`).
- The full `node check-balance.mjs` baseline launched during initialization completed with exit 0 and is recorded in the baseline evidence table above. It is a statistical baseline, not a PASS/FAIL gate.
- Tailwind v4 automatically scans non-ignored Markdown files, adding 0.04 kB to the CSS bundle after initialization docs were added. Not a gate issue; if unwanted later, scope Tailwind sources explicitly.

## Post-feedback essential features

| Feature | Branch / PR | Status | QA verdict | Evidence |
|---|---|---|---|---|
| **N1 — Frame-rate independent player movement** (P1) | `feature/movement-framerate-independence` (stacked on v0.38.0); PR pending | **Done** (2026-12-30), v0.38.1 | **PASS** cycle 1, no Blocker/Major/Minor | `docs/reviews/2026-12-30-n1-movement-precision.md`; check-duel `Player movement precision checks passed` drift 0.0163 m; build/lint/check-duel/keeper-arena/keeper-scenes exit 0; balance run-ins ≤40% with 5v5 normal boundary ±15 pp noted; browser 26/26; P1-10 human feel residual |
| **N2 — Gamepad support** | next (`feature/gamepad-support`, off v0.38.0/stacked) | Queued | — | — |

## Upstream main sync (2026-12-30)

- `git fetch origin --prune`: `origin/main` had advanced 18 commits from our base `32d992b` to `0a97a01` (v0.37.1: notebook/comic HUD and effects, sports-anime players, lower camera/worn sunny pitch, new share picture/end cards).
- Merged `origin/main` into `feature/f4-goal-cinematics`; 9 conflicted files resolved (`CHANGELOG`, `index.html`, `package.json`, `package-lock.json`, `GoalMoment.tsx`, `HUD.tsx`, `TouchHUD.tsx`, `TouchMatch.tsx`, `index.css`) + semantic integration (camera config, player proportions/nameplates, comic effects guarded during goal cinematics, docs/tests).
- Integrated release version **0.38.0** (package/lock/index/changelog); upstream v0.37.1→v0.34.0 history preserved, F1–F4 folded into single v0.38.0 section with balance table.
- QA merge review: **PASS**, no Blocker/Major/Minor; all gates exit 0; balance digests identical to pre-merge; browser-check 26 checks true + 13 screenshots inspected. Report: `docs/reviews/2026-12-30-upstream-merge.md`.
- Merge commit: `e462ac5` (`Merge origin/main (v0.37.1) into feedback sprint; release v0.38.0`).

## P8-08 — clavicle and upper-arm twist rework (v0.54.0, cycle 2)

- **Cycle 1: FAIL (independent QA).** Major: only clavicles were added; upper-arm twist support was missing from implementation and acceptance text. QA also flagged the visible cream stripe on the home #10 left sleeve. Baseline source inspection identifies it as the pre-existing `WHITE` armband mesh (`#F6EEE1`, `PlayerRig.ts`, same code at base `d1f81fe`), not exposed skin; both run and raised-arm previews retain it.
- **Cycle 2: implementation rework complete; independent QA pending.** Added standalone `LeftArmTwist`/`RightArmTwist` branches under `Arm`, tapered upper-arm skin weights, tiny damped render-only locomotion/action twist, immediate mocap bypass, and neutral keeper twist branches. The forearm chain remains parented directly to `Arm`. P8-08 now explicitly requires twist support, 0–120° measurement, anchor invariance, two meshes and preview coverage.
- **Current implementation evidence:** `node joint-checks.mjs` exit 0 across 10 variants, two skinned meshes each, 6,997–7,787 triangles; 36 affected vertices per side, max twist weight 0.26, minimum section-radius ratio 0.65 at 120°, maximum local edge stretch 1.144×. Shoulder/elbow/wrist anchors and keeper proxies are asserted unchanged. `node motion-checks.mjs` exit 0; both procedural offsets report `[0, 0]` for `Power_Kick_Shot`; transition/reset checks pass. Build, scoped lint, check-duel, keeper-arena easy/normal/hard, keeper-scenes and browser-check are recorded in the cycle-2 implementer report; this does **not** constitute QA approval.
- **Visual evidence:** fresh Chrome/SwiftShader captures at 1800×1100 are in `C:\Users\Dell\AppData\Local\Temp\opencode\previews\clavicle-weights-cycle2\` (`run.png`, `raised.png`, `keeper.png`); each shows full body, left/right shoulder-armpit close-ups and torso/waist. Browser smoke screenshots and `summary.json` are in `browser-smoke\`; summary reports WebGL true, character mesh budget true, pass true and errors empty. Preview served from port 5192.
- **Status:** not Done; awaiting independent cycle-2 QA. No commit or push.

## Change history of this log

- 2026-12-29 — Created with baseline audit, metrics, agent setup and initialization log.
- 2026-12-29 — Recorded completed balance matrix, QA PASS report link, real subagent delegation evidence, QA Minor fixes, P1 readiness findings and criteria clarifications.
- 2026-12-30 — Added feedback sprint F1–F4 criteria; F1 cycle 1 implemented + QA BLOCKED (manual); cycle 2 rework after product-owner playtest; QA PASS; F1 marked Done; Yuka spike evaluated and rejected/removed.
- 2026-12-30 — F2 implemented (cycle 2 PASS after rebound-lock fix), F3 names/scorer PASS, F4 cinematics PASS (cycle 2 after balance/impact fixes); synced upstream `origin/main` v0.37.1 with QA merge PASS as v0.38.0; merge commit `e462ac5`; pushed `feature/feedback-sprint-v0.38`, opened PR #37.
- 2026-12-30 - N1 frame-rate independent movement implemented (v0.38.1), QA PASS with no Blocker/Major/Minor; full P1 suite added; PR pending.
- 2026-12-30 - R2 post-v0.44 polish (v0.45.0) goal net ribbon/ripple + keeper-clear camera + VÀO diacritic fix, off-ball S switch, match intro transition; QA cycle 1 BLOCKED on verification gaps, cycle 2 PASS; PR #47 merged and GitHub Release v0.45.0 published.
- 2026-12-31 - PR #58 (`feature/street-football-feedback-v046`, v0.48.0 merge at `4cd7d48`) QA FAIL: 40×22 run-in balance blocker + stale F5/CH1 docs. Cycle PR58-1 implemented pitch-scaled AI/formation and doc updates; build/lint/check-duel/motion/keeper-arena/keeper-scenes/balance pass, browser smoke NOT VERIFIED/BLOCKED (CDP wait stall).
- 2026-12-31 - Main merged PR #53/#58/#59 at `68c1f3e` (v0.49.0), CI/QA green. Started `fix/post-merge-followups`: PROGRESS refreshed, pitch-relative pass lead, keeper-hold restart mocap fix, browser-check 40x22/goal-staging fix + CDP timeouts/state waits, curly-hair budget fix, docs/version 0.49.1. Merged latest main `bb986ce` (PR #61/#36) cleanly at `15c4f13`; QA PASS; CI (`check`, `levels`) green; browser-check 52/52 checks exit 0; PR #62 merged to main at `5ef3e63`.
- 2026-12-31 - User reported seeing the old model: their approved model (v0.48.2/v0.48.3 art commits) lived only on local `feature/human-hands` (`3313e1b`, worktree port 5186) and was never merged to main. Started `feature/character-model-v050` from main `bc82497`, merged `feature/human-hands` (v0.50.0): simple haircuts/curtain, footballFace, soft joints, human hands, wrist gloves; resolved conflicts keeping main gameplay/browser-check; `joint-checks`, build, lint, motion-checks, check-duel, keeper-arena (3 difficulties), keeper-scenes and browser-check (52/52 checks) pass; QA PASS; CI green incl. `joint-checks.mjs`; PR #63 merged to main at `0fd957e`.
- 2026-12-31 - User-approved feature wave from 3 parallel preview tasks + follow-up set-piece bug (user asleep: Lead decided/approved after QA): PR #64 switch assist v0.51.0 `7f7961b`; PR #66 set-piece pass fix v0.51.2 `c48e955`; PR #67 receive leg/handoff fix v0.51.3 `f21594a`; PR #68 pass/receive improvement v0.52.0 `7587a33`; all preview artifacts deleted and preview servers 5174/5176/5187 stopped; 5173 serves main.
- 2027-01-01 — P8-08 cycle 1 QA FAIL (missing upper-arm twist; visible #10 armband flagged); cycle 2 rework adds independent weighted render twist, deterministic 0–120° geometry/motion checks, updated criterion and fresh previews. Verification passed locally; independent QA pending.
