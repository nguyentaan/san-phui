# Independent QA Review — F4 Cinematic Goal Celebrations (Cycles 1–2)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Branch:** `feature/f4-goal-cinematics` @ `5906fb0` + F4 working tree
- **Cycle 1 verdict:** **FAIL** — Major #1 G-05 balance regression (4v4 normal run-in 55%, 3v3 50% at ceiling), Major #2 impact beat missing rendered ball/invalid staging; Minors HUD clutter, reduced-motion evidence, 1v1 pitch, early reset.
- **Cycle 2 verdict:** **PASS** — both Majors genuinely fixed; all Minors addressed or non-blocking; F4 ready for Done/commit.

## Final verdict (cycle 2): PASS

- **Balance fix verified independently:** keepers freeze during `playStopped()` (`Goalkeeper.tsx`, `match-sim.mjs`, `KeeperMotion.update` early return) and `resetForKickoff()` sets canonical READY/depth1/z0 on the first kickoff frame; result-duration independence test passes (1.65 s vs 2.8 s produce identical keeper/kickoff/ball/human/field state; `Result-duration independence passed {"results":[1.65,2.8],"keeperStates":["READY","READY"],"kick":-1}`). Independent balance matrix matches CHANGELOG digests:

| Row (20 matches, seed 1) | F3 baseline | Cycle 1 | Cycle 2 (verified) | Gate |
|---|---:|---:|---:|---|
| 5v5 normal scripted | 70% (65% F2/F3) | 70% | **75% (4.8–2.4)** | ≤15 pp, 0–100 OK |
| Run-in 3v3 normal | 35% (F3 40%) | 50% | **45% (2.8–1.9)** | ≤50% |
| Run-in 3v3 hard | 25% | 25% | **30% (2.6–3.5)** | ≤50% |
| Run-in 4v4 normal | 35% | **55% FAIL** | **35% (4.3–4.3)** | ≤50% |
| Run-in 4v4 hard | 0% | 0% | **0% (1.6–6.2)** | ≤50% |
| Run-in 5v5 normal | 10% | 10% | **15% (1.7–2.9)** | ≤50% |
| Run-in 5v5 hard | 5% | 5% | **0% (1.2–5.2)** | ≤50% |

- **Impact beat fixed:** browser-check now stages a real Rapier ball corner shot judged by real `BallStep`/`judgeBall` (dev-only `__sanPhuiBallBody` hook); captured while ball is physically inside net (`[14.23, 0.17, 1.62]`, runtime ball matches, netImpact speed 4.9); `GoalCamera` pitch-side close-up tracks live ball/impact point, push-in/zoom/decay shake, mirrored sides, active pitch (`pitchFor(DEFAULT_PITCH,size)` incl 1v1 small goal), never behind net; overlay removed CSS net sheet, real 3D net shows, dark vignette/ring, speed lines centered at projected ball via `goalFocusX/Y` (focus [50,50]). Screenshot `08-goal-impact.png` shows ball at net corner, real net mesh, keeper left foreground, converging speed lines.
- **Hero/phone/own-goal clean:** HUD/touch chrome + all NameTags hidden during match goal result (PauseMenu still usable); screenshots `08-goal-hero.png`, `08-goal-hero-phone.png` (844×390 fits), `08-goal-own-goal.png` (blue ribbon, `4 HÙNG PHẢN LƯỚI · ĐỘI XANH 1–1`).
- **Reduced motion:** live `matchMedia` listeners; browser emulation `prefers-reduced-motion: reduce` verified calm title/card on broadcast view, impact hidden, no shake/animations, screenshot `08-goal-reduced.png`, live flip back verified after clearing emulation.
- **Early R reset:** 0.22 s return blend code-reviewed; browser cleanup restored ended clean `{paused:false, phase:'playing', goalMoment:false, dialog:false}`.

## Independent command evidence (cycle 2, all exit 0)

| Command | Key output |
|---|---|
| `npm run build` | 0.37.0, 667 modules, JS 3,666.57 kB (gzip 1,253.19 kB), CSS 36.09 kB (gzip 8.25 kB), expected chunk warning |
| `npm run lint` + scoped lint | no diagnostics |
| `node check-duel.mjs` | all suites; timing/camera `{"matchDuration":2.8,"practiceDuration":1.65,"impactDuration":0.8,"returnDuration":0.45,"blend":[0,0.259,0.874],"focus":[0,0]}`; roster/scorer and keeper continuity unchanged |
| `node keeper-arena.mjs` normal/easy/hard seed 1729 | exit 0, zero error counters; normal/hard identical F1–F3; easy save-plan means slightly changed due freeze during result (prep 47.5, landing 166.4, recovery 367.61 — docs updated) |
| `node keeper-scenes.mjs` | 260 scenes, 212/212 in-reach attempts, 0 statues, invalid 0; distributions/timeout/rebound/modes/cup pass |
| balance matrix above | all rows exit 0, digests match CHANGELOG |
| `node browser-check.mjs --url http://127.0.0.1:5173/ --out <temp>` | pass true; all 26 checks true incl. `goalCinematicBall, goalCinematicImpact, goalCinematicHero, goalCinematicHud, goalCinematicPaused, goalCinematicPhone, goalCinematicOwnGoal, goalCinematicReduced, goalCinematicReducedLive, goalCinematicCleanup, scorerName` + prior checks; errors []; 13 screenshots inspected |

## Acceptance matrix

- **F4-01 PASS:** match/cup/1v1 2.8 s, practice/challenge 1.65 s; tick paused no-op; clock frozen; helpers; duration independence test; early R works; cup golden-goal/full-time flows intact; documented.
- **F4-02 PASS:** GoalCamera impact/hero/blend/bounds/mirroring/active pitch/scorer targeting/fallback/reduced-motion tests; real ball visible in impact capture; early-reset blend code-reviewed.
- **F4-03 PASS:** procedural CSS/SVG anime overlay impact/hero, title/card/team/scorer/score, responsive desktop+phone, accessibility, HUD/nameplates hidden, no images/fonts/deps/WebGL draws.
- **F4-04 PASS:** pause freeze browser-verified; reduced-motion live + emulated screenshot verified; no match writes.
- **F4-05 PASS:** red goal, blue own goal DOM/screenshot, cup team name/1v1/challenge logic and tests; no stale data.
- **F4-06 PASS:** all gates/docs/version/SDK; screenshots inspected; CHANGELOG complete balance table.
- **G-01…G-12 all PASS.**

## Non-blocking residuals

- Frozen keeper holds save pose during result then `resetForKickoff()` snaps to canonical READY at kickoff (possible visible pose pop in broadcast view; accepted for balance independence); practice/challenge lock resumes after result.
- Early-R 0.22 s return blend lacks dedicated browser test.
- CHANGELOG baseline labels mix F2/F3 numbers; all deltas within gate.
- Browser F4 checks dev-server only; staging teleports real ball rather than full open-play shot (still judged by real BallStep/judgeGoal); no 1v1/cup/blue-normal browser screenshots (logic tested).
- Impact ball at low corner rather than top corner; background dimmed not blurred; keeper partly cropped; still clearly matches reference direction.
- Keeper freeze accepted mechanism: future result-phase gameplay state must also stay frozen/independent.
- 3v3 normal run-in 45% (5 pp margin to ceiling); scripted 5v5 normal 75% (+5/+10 pp) — watch in future tuning.
- Docs: easy recovery figure updated by Lead to 367.6 ms; `GoalMoment` redundant unused CSS vars/aria duplication nits.
