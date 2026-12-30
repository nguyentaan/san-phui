# Independent QA Review — N1 / P1 Frame-rate Independent Player Movement (v0.38.1)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Branch:** `feature/movement-framerate-independence` (stacked on integrated v0.38.0 `02f77d8`)
- **Verdict:** **PASS** — no Blocker/Major/Minor findings; 4 Nits. Done/PR-ready after Lead records progress/commits.

## Independent evidence (all exit 0)

| Command | Key output |
|---|---|
| `npm run build` | 0.38.1, 671 modules, JS 3,687.71 kB, CSS 38.52 kB, expected chunk warning |
| `npm run lint` + scoped lint | no diagnostics |
| `node check-duel.mjs` | all suites pass; `Player movement precision checks passed {"fpsDiff":{"walkSpread":0,"sprintSpread":0,"slideSpread":0,"pos30to120":0.0163,"pos60to120":0.0055},"positions":{"30":{"x":7.491,"z":-0.922},"120":{"x":7.5,"z":-0.908}}}`; F1–F4 suites intact |
| `node keeper-arena.mjs` normal/easy/hard seed 1729 | exit 0, identical F1 values/zero errors |
| `node keeper-scenes.mjs` | 260 scenes, 212/212 attempts, 0 statues/invalid, all modes/distributions pass |
| `node browser-check.mjs` | pass true, 26/26 checks true, errors []; dev server confirmed serving trapezoid `MovementSystem.ts`; screenshots inspected |
| balance matrix (20 seeds seed 1) | see below, matches CHANGELOG digests |

Balance before (v0.38.0) → after (v0.38.1): run-in 3v3 normal 45→40%, 3v3 hard 30→30%, 4v4 normal 35→35%, 4v4 hard 0→0%, 5v5 normal 15→30% (+15 pp boundary), 5v5 hard 0→0%; scripted 5v5 normal 75→60% (−15 pp boundary, score 5.0–2.5). All run-ins ≤40%; G-05 PASS with boundary risk noted (opposite-sign deterministic trajectory divergence, not systematic exploit; revisit in P6 tuning).

## Acceptance summary

- **P1-01 PASS:** arrows/opposite cancel/normalized diagonals; analog stick 1.0→9.2, 0.95→8.74, 0.5→3.2; E sprint.
- **P1-02 PASS:** 6.4/9.2 speeds; plant-foot 2.6 cap at alignment 0.149 released at 0.151; restore on losing ball; 90° cut cap→release.
- **P1-03 PASS:** acceleration ≤0.25 s at 60/120, ≤0.30 sprint at 30; stop ≤0.20 s; no overshoot/jitter.
- **P1-04 PASS:** facing `1-exp(-16dt)` at 60/120; convergence across 20–120 FPS.
- **P1-05 PASS:** corners×directions×FPS×3 s bounds/finite; dt 0.05/0 safe.
- **P1-06 PASS:** separation 0.72 m, inward removed/tangential preserved, AI-at-limit 13.24 relaxed wall case, tackle-skip source check.
- **P1-07 PASS:** config constants, slide speed formula/trapezoid travel ~3.33 m, no steering, stop after 0.5 s, won cap 6, real Rapier reach/cone/time/height boundary probes via `touchBall`/`strikeBall`, stun radius/duration.
- **P1-08 PASS:** 2 s scripted sequence 30/60/120 FPS drift 0.0163 m (limit 0.10), steady-speed spreads 0; baseline was ~0.114 m sprint / 0.122 m slide.
- **P1-09 PASS:** sizes 1–5 handoff legality (clamped off-pitch corner/line takers fixed), defender exclusions kickoff/line/corner/indirect, corner/fence conflict reverts legal.
- **P1-10 NOT VERIFIED human / PASS automated proxy:** no human 60 s feel session; deterministic timing/bounds/browser interactive checks support.
- **G-01…G-12 PASS** (G-05 boundary risk, G-10 Lead progress follow-up; architecture AD-15 added; version 0.38.1 synced; SDK preserved; only 11 task files; F1–F4/upstream untouched).

## Nits (non-blocking)

1. `check-duel.mjs:106` old dribble probe still uses displacement/dt instead of state velocity; passes with tighter peak (1.01 vs 1.05 reach); align later.
2. `docs/architecture.md` AD-15 Binds omits `match-sim.mjs`/`BallStep.ts` (rule text mentions them).
3. P1-04 doesn't assert rotationLerp===16; `slideSpread` dominated by t=0 max; P1-09 handoff checks conditional though red cases always have handoff.
4. `og.jpg?v=0.38.0` cache param unchanged (image unchanged); acceptable.

## Residual risks

- Human P1-10 feel pass recommended; touch 3v3 real-device UI still unverified (pre-existing); ±15 pp 5v5 normal balance at boundary for future P6 tuning; residual 0.0163 m drift due sub-frame clamp/quadratic slide error, well inside limit.
