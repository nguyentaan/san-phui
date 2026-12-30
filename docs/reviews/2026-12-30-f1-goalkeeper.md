# Independent QA Review — F1 Goalkeeper Reflex & Smoothness (Cycle 2)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Branch reviewed:** `feature/feedback-gk-cinematics` @ `0b4743a` with F1 cycle-1 + cycle-2 working tree
- **Supersedes:** cycle-1 BLOCKED review (manual gap covered by real Chrome run; QA Minor 1 fixed)

> Transcribed by the Lead from the subagent report. Cycle-1 implementation by `game-developer`; root-cause analysis by `explore`; cycle-2 rework by `game-developer`; independent verification by `qa-reviewer`.

## Verdict

**PASS** — F1-01…F1-10 and G-01…G-12 pass with direct evidence; no Blocker, no Major. F1 is ready to be marked **Done** and committed with `keeper-scenes.mjs` and `browser-check.mjs`. Minors/Nits and visual limitations are recorded as residual risks and do not block Done.

## Independent command evidence (all exit 0)

| Command | Key output |
|---|---|
| `npm run build` | 664 modules, `index-pGK4lkpH.js` 3,648.11 kB (gzip 1,245.87 kB), CSS 28.00 kB; expected chunk warning only |
| `npm run lint` + scoped lint incl. `keeper-scenes.mjs`, `browser-check.mjs` | no diagnostics |
| `node keeper-arena.mjs` (normal seed 1729) | attempts 10, saves 12, catches 3, parries 1, goals 2, falseSaves 0, invalidTransitions 0, sequenceErrors 0; meanReactionMs **101.214**, meanPositionError 0.184, prep 47.5 ms, landing 166.4 ms, recovery 320.876 ms; max glove/pelvis/joint 0.154 / 0.104 / 0.593; boundary joint 0.593; root roll 0 |
| `node keeper-arena.mjs --difficulty easy --seed 1729` | reaction **148.692**, positionError 0.249, max joint 0.621, roll 0, all error counters 0 |
| `node keeper-arena.mjs --difficulty hard --seed 1729` | reaction **50**, positionError 0.169, max joint 0.584, roll 0, all error counters 0 |
| `node check-duel.mjs` | all suites pass; continuity max glove 0.152 / pelvis 0.07 / joint 0.496 / boundary joint 0.438 / roll 0; challenge/bonus keeper passes |
| `node keeper-scenes.mjs` | 260 scenes: onTarget 212, inReach 212, attempts 212, **statuesInFullReach 0**, offTargetAttempts 0, unreachableAttempts 0, saveRate 0.524, goals 101, falseSaves 0, invalidTransitions 0; meanCommitMs 99.6 (max 133.3); max glove 0.45 / pelvis 0.107 / joint 0.767; boundary joint 0.704; roll 0; lowestProxyAboveGround -0.157; all 9 techniques, 5 distributions, timeout 4.02 s, rebound lock, modes 2v2–5v5 + easy/hard, 1v1 no keepers, challenge/practice, cup skill 0.8/1.05/1.25 |
| `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1` | 70% wins, score 4.6–3.1 (baseline 70%, cycle-1 80%) |
| `node check-balance.mjs --size 3 --level normal --matches 20 --seed 1 --run-in` | 35% wins (< 50% cap) |
| `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1 --run-in` | 20% wins |
| `node browser-check.mjs --url http://127.0.0.1:5173/ --out <temp>` | **pass: true**; rendered, WebGL true / contextLost false; shot → keeper PARRY delay 0.1241 s, events 1, attempts 1; 5v5→1v1→5v5 mode switch verified; pause dialog shown/resumed; `errors: []`; 5 screenshots + summary.json inspected |

## Acceptance matrix (summary)

- **F1-01 PASS:** reaction easy 148.7 / normal 101.2 / hard 50 ms; ordering; never zero; all 14 strict fixtures; counters 0.
- **F1-02 PASS:** prep 0.05 s; base landing+recovery 0.60 s; measured prep ≤50 ms; legal phases.
- **F1-03 PASS:** shuffle 3.2 / sprint 5.8 / acceleration 19; position errors .184/.249/.169 ≤ .38; no teleport.
- **F1-04 PASS:** continuity maxima within 0.70 m / 0.90 rad across check-duel, arena and 260 scenes; root roll 0.
- **F1-05 PASS:** balance 5v5 normal 70% (no win-rate shift), run-in 35/20/25% < 50%; challenge/bonus tests pass.
- **F1-06 PASS (with limitations):** real headless Chrome run + screenshots inspected; limitations: SwiftShader screenshot latency captured only one keeper frame, touch 3v3 not exercised in browser.
- **F1-07 PASS:** 212/212 on-target in-reach scenes attempted; 0 statues; 48 no-attempt scenes geometrically wide/over; arena case 9 preserved.
- **F1-08 PASS:** reaction targets met; prep ≤0.05 s; mean commit 99.6 ms; physical balance preserved.
- **F1-09 PASS (with limitations):** stride 1.294–1.497, foot lift 0.13–0.252 m, joint range 2.15–2.25, bank/pitch >0.1, idle breathing, all 9 techniques continuity; limitations: `staticSlideFrames` metric vacuous (Minor 1), foot proxies dip −0.157 m, no per-scene video review.
- **F1-10 PASS:** all techniques/distributions/timeout/rebound/modes/difficulties/cup covered; gates pass; QA Minor 1 (commit velocity reset) fixed; version 0.34.1 synced; SDK preserved.
- **G-01…G-12:** all PASS (G-10 docs updated).

## Findings (all non-blocking)

- **Minor 1:** `keeper-scenes.mjs:422-424` `staticSlideFrames` calculation is vacuous (`pelvisJump` includes root translation); reported 0 is not independent evidence. Other gait assertions are real and pass. Fix later by excluding root translation from pose delta or dropping the metric/claim.
- **Minor 2:** `meanFirstResponseMs: 16.7` reflects immediate phase-reset/idle pose delta, not reaction/commit latency; use `meanReactionMs` + `meanCommitMs` as the real evidence; fix or drop claim later.
- **Minor 3:** foot/boot proxy dips to −0.157 m in live low scoop/dive poses and −0.088 m in pure footwork; root-lift clamp regressed run-in/collection and was removed. Documented limitation; flag for P8 visual polish.
- **Minor 4:** 3v3 normal run-in 55%→35% (−20 pp vs baseline) is explained and safer; 5v5 normal win rate unchanged at 70%.
- **Nits:** docs say ~30 easy/hard spot scenes each; actual 20 each (40 total); acceleration guard only suppresses strikes when previous speed ≤1 m/s; scene classifier uses keeper predictor (`onGoal`/`intercept`) rather than independent ballistics (no-attempt cases manually verified geometrically); 260-grid has no on-target-beyond-reach scene (case 9 covers it); `browser-check.mjs` duplicate `summary.keeper.before` assignment; continuity headroom for diveLowRight 0.767/0.704 vs 0.90.

## Residual risks

- F1 visual assessment is automated Chrome smoke + static screenshots, not a human video review; product-owner playtest should confirm subjective fluidity and the foot-clipping limitation.
- Browser check ran under software WebGL 1280×800; mobile/touch browser stability covered by headless logic only.
- Continuity/naturalness suites are 60 Hz deterministic at seed 1729 + easy/hard spots.
- Balance "before" values are baseline/implementer-sourced; after values independently reproduced.

## Next action

Lead marks F1 Done in `PROGRESS.md`, commits the F1 feature branch checkpoint including `keeper-scenes.mjs` and `browser-check.mjs`, then proceeds to F2 (control goalkeeper while holding ball).
