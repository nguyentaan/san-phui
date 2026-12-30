# Independent QA Review — F2 Control Goalkeeper While Holding (Cycles 1–2)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Branch:** `feature/f2-keeper-hold-control` @ `13a7c27` + F2 working tree
- **Cycle 1 verdict:** **FAIL** — one Major edge bug; everything else passed.
- **Cycle 2 verdict:** **PASS** — Major + Minor fixed and independently re-verified; F2 ready for Done/commit.

> Transcribed by the Lead from independent QA reports; implementation by `game-developer`.

## Final verdict (cycle 2): PASS

F2-01…F2-06 and G-01…G-12 pass with direct evidence; no Blocker/Major. `game-developer` cycle-2 fixes verified: release exits both `HOLDING_BALL` and `DISTRIBUTION` to `READY` before incoming/tactics; `commit()` transitions first and never mutates lock/timeline on failure; shallow hold-entry no longer snaps; regression tests non-tautological and fail on old code.

## Major fixed in cycle 2

- **Post-distribution rebound lock:** previously `update()` cleared only `HOLDING_BALL` on release; state stayed `DISTRIBUTION`, and a fast on-target deflection could call `commit()` from `DISTRIBUTION` (illegal), which still set `locked=true` and never advanced → keeper frozen for the match. Fixed at `KeeperMotion.ts`: release transitions `HOLDING_BALL`/`DISTRIBUTION` → `READY` immediately; `commit()` calls `transition('PREPARE_SAVE', …)` first and returns untouched on failure.
- Regression: S and D carries from a moved keeper with nearby parked opponent + immediate on-target rebound: release frame `DISTRIBUTION`, first post-release state `TRACKING`, `invalidTransitions 0`, attempts 0→1, save state seen, ends unlocked. Illegal commit test from `RECOVERY` leaves state/locked/attempts/technique/timeline unchanged. Shallow hold-entry test: `beforeDepth 0.4`, `firstJump 0`, `after 2.47`, `invalidTransitions 0`. Distributions/timeouts in `keeper-scenes.mjs` assert `invalidTransitions === 0`.

## Independent command evidence (cycle 2, all exit 0)

| Command | Key output |
|---|---|
| `npm run build` | 0.35.0, 664 modules, JS 3,651.53 kB (gzip 1,246.82 kB), CSS 28.00 kB, expected chunk warning only |
| `npm run lint` + scoped lint | no diagnostics |
| `node check-duel.mjs` | all suites; hold-control gait report; shallow + deflections report; continuity max glove 0.152 / pelvis 0.07 / joint 0.496 / boundary 0.438 / roll 0 |
| `node keeper-arena.mjs` normal/easy/hard seed 1729 | identical F1 values (reaction 101.2 / 148.7 / 50, position error .184/.249/.169, messages 0 errors, invalid 0, sequence 0) |
| `node keeper-scenes.mjs` | 260 scenes, 212/212 in-reach attempts, 0 statues, 5 distributions + timeout all `invalidTransitions 0`; blue AI distribution numbers unchanged; modes/cup pass |
| `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1` | **65% wins, 4.6–2.8** (v0.34.1 baseline 70% 4.6–3.1; cycle-1 75%) |
| `node check-balance.mjs --size 3 --level normal --matches 20 --seed 1 --run-in` | **40%** (< 50%) |
| `node browser-check.mjs --url http://127.0.0.1:5173/ --out <temp>` | pass true; all 11 checks true incl keeperHoldMoved (advance 0→1.23, keeperX −12.57→−11.35), keeperHoldBallInHand (0.010 m), keeperHoldReleased (phase playing); shot→PARRY delay 0.124 s; mode 5v5↔1v1; pause; WebGL ok; errors [] |

Balance run-in spots: 3v3 normal 40%, 3v3 hard 35%, 4v4 normal 40%, 4v4 hard 5%, 5v5 normal 30%, 5v5 hard 0% — all ≤ 50%.

## Acceptance summary

- **F2-01 PASS:** red keeper hold (`keeper`/`clearance`, team 1, size ≥2) uses input direction; outfield human parked; blue AI/1v1/challenge unchanged.
- **F2-02 PASS:** speed 3.6 m/s, accel 18, stop 30, own-half/pitch margins; ball-hand error ≤0.0241 m headless / 0.010 m browser; gait/continuity/bounds; shallow entry firstJump 0; colliders follow; blue AI placement unchanged.
- **F2-03 PASS:** S pass/D long throw charge-release from moved origin through `strikeBall`, kick event once, phase playing; ring/range uses current origin; A/W unchanged per clarification.
- **F2-04 PASS:** 4 s timeout → indirect (−1, late) from current ball spot; no tackling while holding; pause/blur clear held input/stick/charge; touch stick + S/D headless; HUD/touch #1 + hints by code inspection.
- **F2-05 PASS:** deterministic F2 suite incl. deflections, commit guard, shallow entry, invalid-transition assertions; all gates green; balance table recorded.
- **F2-06 PASS (with recorded limitations):** real browser run stages hold, moves keeper with ArrowRight, ball stays in hand, S release returns playing; limitations: automated keyboard desktop only, no human touch 3v3/browser HUD screenshot, SwiftShader.

## Non-blocking residuals

- Browser F2 checks are dev-server only (`devBridge` from Vite resource URL) and silently skip on preview/production; no hold screenshot/DOM assertion for `#1`/hints/`NÉM XA`; console summary omits keeperHold (summary.json has it).
- Shallow `clearance` first-frame could carry ≤0.1 m residual locomotion velocity vs ≤0.06 m fresh-motion bound; far below pop threshold; docs wording can be softened.
- Accepted overlap limitation: carrying red keeper is kinematic and can pass through stationary outfield bodies while ball is dead.
- F1 nits unchanged (vacuous staticSlideFrames, optimistic firstResponseMs); minor carryStep inline presentation constants; pause-clearing source regex plus InputManager tests; 2v2/4v4/clearance share the tested path without separate human-carry assertions.
- Balance sensitive to keeper-hold geometry (70→75→65% across cycles), still within ±5 pp of baseline; run-in <50%.
