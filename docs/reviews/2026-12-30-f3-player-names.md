# Independent QA Review — F3 Player Names & Scorer Attribution

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Branch:** `feature/f3-player-names` @ `bc0ba50` + F3 working tree
- **Verdict:** **PASS** — F3-01…F3-05 and G-01…G-12 pass with direct evidence; no Blocker/Major. Ready for Done/commit.

## Independent evidence (all exit 0)

| Command | Key output |
|---|---|
| `npm run build` | 0.36.0, 666 modules, JS 3,654.72 kB (gzip 1,248.31 kB), CSS 28.04 kB, expected chunk warning only |
| `npm run lint` + scoped lint | no diagnostics |
| `node check-duel.mjs` | all suites; `Roster and scorer attribution passed {"names":["Bảo","Hùng","Mạnh","Khánh","Tuấn","Sơn","Phúc","Lộc","Thắng","Dũng"],"tags":["#10 · TUẤN","#9 · THẮNG"]}`; Keeper/F1/F2 suites unchanged |
| `node keeper-arena.mjs` normal/easy/hard seed 1729 | identical F1/F2 numbers; all error counters 0 |
| `node keeper-scenes.mjs` | 260 scenes, 212/212 in-reach attempts, 0 statues, invalidTransitions 0; distributions/timeout/rebound/modes/cup pass |
| `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1` | 65% score 4.6–2.8, digest `75c96496` identical to F2 (names/scorer have zero simulation impact) |
| `node browser-check.mjs --url http://127.0.0.1:5173/ --out <temp>` | pass true; all 16 checks true incl. hudName, nameplates, phoneNameplates, keeperHudName, scorerName + prior shot/mode/pause/keeper-hold checks; errors []; title 0.36.0; nameTags 10 desktop/phone; scorer `{team:1, number:10, ownGoal:false, name:'Tuấn'}`; 9 screenshots written and visually inspected |

Screenshots confirmed readable Vietnamese nameplates at 1280×800 and 844×390 (`#10 · TUẤN`, `#4 · HÙNG`, `#9 · KHÁNH`, `#7 · MẠNH`, `#4 · PHÚC`, `#7 · LỘC`, `#10 · DŨNG`, `#9 · THẮNG`, keepers `#1 · BẢO` / `#1 · SƠN`), keeper-hold HUD `#1 · BẢO`, goal moment `VÀOOO! · ĐỘI ĐỎ GHI BÀN · #10 TUẤN · 1 – 0`, 1v1 names, no stale/duplicate labels.

## Acceptance summary

- **F3-01 PASS:** `Roster.ts` — home {Bảo, Hùng, Mạnh, Khánh, Tuấn}, away {Sơn, Phúc, Lộc, Thắng, Dũng} for `{1,4,7,9,10}`; 10 unique diacritic names; `Cầu thủ #n` fallback; `playerTag` `#10 · TUẤN`; tests cover entries/uniqueness/fallback.
- **F3-02 PASS:** `NameTag.tsx` procedural CanvasTexture sprites on ChibiPlayer, FieldBot and Goalkeeper (root-anchored); billboard, constant 27 px desktop / 19 px phone screen height, team rim/ink pill, renderOrder 12 depthTest false, disposal; labels follow movement/Q/keeper; +10 draws/+20 tris analytic → ~103 draws/~180,020 tris within ≤200/≤200k; visually verified.
- **F3-03 PASS:** HUD controlled card `#number · NAME`, touch controlled/keeper tag, GoalMoment/desktop banner scorer label; all screenshots readable; pause/help/radar intact; F4 untouched (CELEBRATION 1.65 s, GoalMoment only scorer line).
- **F3-04 PASS:** `MatchState.scorer {team, number, ownGoal, name}|null`; `score`/`judgeBall`/BallStep/Squad lastTouchId attribution; human/AI/keeper/own-goal/no-touch fallback; goal-frame ignored; cleared on reset/beginRestart/startMatch/save/miss; only Match writes store; tests cover human red/blue/AI/keeper/own-goal/fallback/reset/save/miss/BallStep mapping.
- **F3-05 PASS:** all gates green; balance identical; browser screenshots readable desktop/phone landscape; limitations: touch layout code-inspected only (screenshot uses desktop HUD), Q-switch visual not captured, draw call count analytic.

## Non-blocking Minor/Nit findings

1. `docs/art-direction.md:42` says 21 px phone; actual `NameTag.tsx` uses 19 px. Update doc.
2. `docs/goalkeeper.md` heading still v0.35.0 after F3 edits; should be v0.36.0.
3. Draw-call/triangle budget analytic from 10 sprites, not measured via renderer.info; consider runtime counter in P8/P10.
4. `browser-check` F3 staging: scorer staged via dev bridge `M.score('goal',0,10)` (real goal logic is headless-tested); `.goal-banner` not separately asserted; inline pause/moment style not restored (test-only disposable page); `nameplates >= 10` wouldn't catch duplicates (visually clean).
5. Rare immediate deflection within 0.24 s `holdingStep` window can misattribute scorer to kicker; consistent with pre-existing protection; residual edge.
6. `NameTag` StrictMode dev double-effect disposes texture then reuses (dev-only small leak; production/headless rendering fine).
7. Keeper label anchored to rig root (pelvis), not head bone; stays above root during dives; okay for now, polish later.
8. Touch phone UI not browser-tested on real touch; `Match.finish` keeps last scorer during fullTime (not rendered; cleared on reset); save/miss clearing tests start from null; duplicate own-goal formatting in HUD/GoalMoment; scorer = last touch rule counts keeper parry into net as own goal (per AD-11).

## Residual risks

- Real phone/touch-mode layout and Q-switch label swap not visually captured; advisable manual playtest.
- Scorer rule strict last-touch; product expectation noted.
- Visual budgets analytic, not runtime-measured.
