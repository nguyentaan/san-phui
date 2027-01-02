# SÂN PHỦI — Acceptance Criteria

This file is the verification contract for every requirement in `GOAL.md`. QA must test against the **current working tree** and produce evidence for each criterion before a requirement can be marked **Done** in `PROGRESS.md`.

**Evidence types**

- **A** — automated/headless evidence (command, exit code, key output, or new deterministic scenario in `check-duel.mjs` / `keeper-arena.mjs` / a dedicated script).
- **R** — code inspection evidence with file and line references.
- **M** — manual browser/device observation (browser, OS, resolution, input device, steps, result). If the QA environment cannot perform a manual check, it must be recorded as **NOT VERIFIED / BLOCKED**, never inferred as PASS.

**Status vocabulary:** `PASS`, `FAIL`, `NOT VERIFIED`, `BLOCKED`.

## Global quality gates (apply to every task)

### PA-01 — Moving pass recovery
- PA-01 (A + M): the actual pass plays through contact (0.19 s) and follow-through (0.27 s), then moving players return to gait by the next sampled frame, without waiting for the 0.50 s gameplay action. Stationary/missed pass, kick and tackle duration unchanged; recovery does not restart when braking. Test 20/30/60 Hz and walk/run/sprint, including the actual Three mixer fading the pass weight to zero.
- PA-02 (A + M): the passer is identified at the actual strike prior to a handoff. When control moves to a teammate, the former passer animates normal movement and never gets the receiver's dribble; an interrupted first-touch or stale pass does not replay. Real browser staged dribble, S release and receiver handoff must pass with no duplicate strike.
- PA-03 (A + R): no change to the contact constant, release velocity, movement, restart timers, AI cooldown or gameplay input lock. Build, lint and duel regressions pass; no assets or dependencies added.

### GK-N — Natural movement and catching anatomy
- GK-N-01 (A + M): ordinary keeper travel visually follows the outfield walk/jog/backpedal shape; mean sole separation < 0.37 m, peak < 0.58 m, absolute travel alignment > 0.75 on both teams while moving > 1.8 m/s. Existing support-foot drift, gait continuity and minimum separation guards remain.
- GK-N-02 (A + R + M): use arm-axis pronation rather than wrist axial twist; actual wrist rotation <= 0.82 rad and mean latex-normal/incoming-ball alignment >= 0.60 on each sampled save technique. All original shot/contact guards pass; actual browser gait and real jump/catch wrist check passes.
- GK-N-03 (A + R): no new assets, colliders or dependencies; full keeper outcomes and all five distribution releases unchanged; build, joint, duel and arena checks pass.

### GK-F — Keeper footwork and distribution
- GK-F-01 (A + R): both teams show grounded alternating support and swing on lateral, forward and retreat steps. In eight deterministic scenarios, mean support-sole horizontal displacement < 0.018 m/frame, >= 90% support frames near turf, minimum lateral separation >= 0.12 m, joint step < 0.5 rad. Fade near the incoming ball and during committed saves; physical anchors unchanged.
- GK-F-02 (A + M): all five deliveries retain release timing and power; visible support sole close to turf throughout the final windup and first follow-through. Ground pass opens boot more than punt; punt extends the instep more than ground pass. Glove stays on the physical release path. Actual browser keeper delivery and original restart rules pass.
- GK-F-03 (A + R): full keeper matrix and regressions pass. Reuse current geometry, no dynamic lights or asset loads; no per-frame allocations in added leg solve. New footwork and result-presentation checks run in CI.

### GK-P — Dive and recovery presentation
- GK-P-01 (A + R): existing keeper collision/AI remain unchanged; full deterministic keeper matrix preserves outcomes and has zero false saves or invalid transitions. Dive world joint step <= 0.72 rad; visible glove gap at physical contact <= 0.085 m.
- GK-P-02 (A + M): interrupted low/high dives continue to land, brace and rise on the visual rig only; real motion, collider anchors and kickoff state remain frozen. Five deterministic result scenarios finish before 1.65 s and joint step <= 0.36 rad. Browser real shot and staged-result recovery check passes.
- GK-P-03 (A + R + M): build, keeper, duel, level gates pass; no extra mesh, dependency or generated asset, 5v5 scene remains within 200 draws / 200,000 triangles.

### N7 — Living neighbourhood
- N7-01 (A + M): exactly two low-poly scooters circulate on opposite right-hand lanes, slow for corners and briefly yield. Validate the entire oriented bike envelope against the existing roads, no teleport between segments, and separation over a five-minute route sample. No physics bodies, pitch interference or extra shadow casters.
- N7-02 (R + M): the existing two-draw crowd sips, gestures and claps after a genuine match result; flag and central wires move with fixed anchors, one eight-point steam emitter and static warm shop glow only at night. Pause and reduced-motion freeze the ambient layer.
- N7-03 (A + M): build, lint and regression checks pass; 5v5 with Tết remains within 200 draws / 200,000 triangles on both venues. No new GLBs, generated imagery, runtime dependency, dynamic light, or per-frame React state. Capture actual browser movement, pause, reduced-motion and goal evidence.

### N6 — Distinct venues and continuous streets
- N6-01 (R + M): garden venue retains leaf shade, worn green turf and open landscaped courts; market venue uses emerald striped turf, covered spectator benches, detailed GLB shops and a taller apartment roofline. Both keep the same field geometry, rules, controls and cameras.
- N6-02 (A + M): a connected four-sided road loop with sidewalk setbacks and a clear parking entrance; check both actual GLB bounds and procedural/legacy house bounds for intersection. Planned corner gardens/parking, no repeated painted business labels on background houses, quiet distant silhouette. Check 3,240 horizontal rays per venue and real rendered centre, goal-end and elevated street-layout views. No new scenery inside the fence or normal camera volume.
- N6-03 (A + M): both time choices and Tết opt-out remain functional; no extra model downloads, no added shadow pass, 5v5 ≤200 calls / 200,000 triangles. Build, lint, duel, map/theme and browser checks pass. Update lobby stills from actual game renders.

### RST-01 — Restart taker stance
- Ground line/corner/keeperless clearance: the ball is 0.64 m in front of the taker, aligned with the selected delivery direction, clear of the body and of the B40 fence. Both teams and every pitch size are covered; normal movement bounds resume after release.
- Keeper-held releases face the actual throw/punt; held-ball positioning, launch power, genuine second-touch/area violations, no-timeout timing and kickoffs remain intact. Build, duel, levels, keeper and targeted browser evidence must be checked.

### N5 — Hẻm Sài Gòn venue
- N5-01 (A + M): the lobby can choose either venue, the choice persists after reload and the active scene matches; invalid query/storage falls back safely. No GLB requests in the lobby or original map.
- N5-02 (A + R + M): four original GLBs are individually valid, ≤ 3,500 triangles each, ≤ 11,000 total, ≤ 650 KB; their footprints do not intersect and stay outside the fence. New shop row replaces procedural buildings, is one static toon mesh and frames the unchanged playable turf; seasonal decoration stays attached.
- N5-03 (A + M): day/night and Tết choices remain independent; actual 5v5 kickoff at most 200 draws / 200,000 triangles; desktop and phone-sized lobby selector/CTA remain accessible. Build, scoped lint, duel, map and seasonal checks pass. Actual match and lobby captures for both times of day.

### N4 — Day/night selection
- N4-01 (A + M): the lobby offers two labelled, keyboard/touch-accessible options with exactly one pressed. Switching updates the scenery; selection survives a normal reload and the selected map atmosphere carries into a match.
- N4-02 (R + A): both configurations share identical pitch and spawn points; no camera, simulation or rule changes, one shadow pass and at most 200 draws and 200,000 triangles at 5v5 kickoff. Day and night both work independently of the Tết toggle.
- N4-03 (M): lobby selector and entry CTA are visible at desktop, 844×390 landscape and 390×844 portrait. Capture real browser screenshots of both selected skies and matches.

### N3 — Night sky
- N3-01 (R + M): the map has an indigo sky, cooler ambient haze and visibly lit floodlight panels; the festive lobby poster matches the scene. The pitch, ball, players and HUD remain readable at kickoff.
- N3-02 (A + R): retain the existing camera, controls, collision and match rules; one shadow-casting light, no new dependencies, and the existing 200-draw / 200,000-triangle scene budget. Build, lint, seasonal geometry and duel checks pass; capture actual browser preview where available.


### HH2 — Soft anime keeper hands

- HH2-01 (R + M): both gloves show four connected, individually proportioned fingers and an opposing thumb; rounded palm/wrist and soft anime silhouette are visible in full-body and close-up previews.
- HH2-02 (A + R): keep existing rig joints, glove centre and physics unchanged; keeper body plus outline stays under 8,000 triangles; build, lint, check-duel, keeper arena and keeper scenes pass.
- HH2-03 (M): show the user preview images and wait for their visual approval before pushing the local commit to the PR branch.

### HH3 — Continuous joints and a second keeper glove

- HH3-01 (A + M): shoulder sleeves, elbows and knees deform continuously in neutral, running and bent-limb poses on field players and keepers, without detached parts or exposed joint caps; provide full-body and close-up pose previews.
- HH3-02 (A + R): two unbranded glove colourways appear on opposing keepers, have separate cached materials/geometry as needed, and retain identical skeletons/collider anchors. Coral remains the default; mint/navy is the alternate.
- HH3-03 (A): skin weights remain finite, normalized and use existing bones only; each affected joint has a blended transition; body plus outline remains within 8,000 triangles per tested player; build, scoped lint, check-duel, keeper arena/scenes and browser smoke pass.
- HH3-04 (M): commit the approved HH2 checkpoint, then show HH3 previews and wait for approval before pushing.

### HH4 — Four simple haircuts (v0.48.2, folded into v0.50.0)
- HH4-01 (R + M): four distinct simple cuts follow the product-owner references — buzz, short textured crop brushed up, short forward fringe and side part. All have short faded sides and a short nape; no spikes, long locks, cap or dyed tips.
- HH4-02 (M): hair reads as a full, smooth mass with no exposed scalp gaps, no blocky separate lumps and no exposed white/background holes from the front, side and match camera; hairline, fringe, fringe sweep and part groove are visible in front and side previews.
- HH4-03 (A): roster lookup spreads the four cuts across both squads and the keeper deterministically (`lookOf`); skin weights stay single-bone on the existing `Look` bone; every player stays within the 8,000-triangle body + outline budget; build, scoped lint, `joint-checks.mjs` and `check-duel.mjs` pass.
- HH4-04 (M): preview images (`/docs/previews/hair-styles.html`, saved PNG) are shown to the user and approved before committing.

### HH5 — Curtain hair, seamless neck, flexing keeper wrists (v0.48.3, folded into v0.50.0)
- HH5-01 (R + M): a fifth cut `curtain` follows the curtained-hair reference — parted bangs framing the forehead, longer sides and nape, centre parting — and is distinct from the four earlier cuts in front and side views, with no gaps or exposed scalp.
- HH5-02 (R + M): neck joins the head without a seam; upper neck vertices blend onto `Head` so turn/tilt/nod keeps the neck attached under the jaw in close-up previews (`/docs/previews/keeper-motion.html`).
- HH5-03 (A + R + M): `LeftWrist`/`RightWrist` joints carry the hands and gloves (cuffs stay on the forearms); keeper wrists animate per phase (ready sway, coil, dive reach, catch, parry, landing, recovery, gather, throw follow-through) without moving the physical glove proxy; wrist close-ups show no gap at the cuff.
- HH5-04 (A): wardrobe/roster deterministic; all models stay within 8,000 triangles (body + outline); build, scoped lint, `joint-checks.mjs`, `check-duel.mjs`, `keeper-arena.mjs` (normal) and browser smoke pass.

| ID | Criterion | Evidence |
|---|---|---|
| G-01 | `npm run build` exits 0 with no TypeScript errors (`tsc -b` strict unused checks included). Large-chunk Vite warning is allowed. | A |
| G-02 | `npm run lint` exits 0, or `npm run lint -- <touched paths>` exits 0 for scoped work; no new diagnostics in touched files. | A |
| G-03 | `node check-duel.mjs` exits 0 and reports all suites passing. No existing assertion is deleted or weakened to get green. | A |
| G-04 | When goalkeepers, ball physics or keeper-related rules are touched: `node keeper-arena.mjs` exits 0 at normal (seed 1729), easy and hard, with `falseSaves = 0`, `invalidTransitions = 0`, `sequenceErrors = 0`, and required fixture actions/outcomes still met. | A |
| G-05 | When team AI, difficulty, movement balance or match outcomes are touched: `node check-balance.mjs` is run before and after with the same size/level/matches/seed options; the table is recorded in the QA report. Any change beyond the task's stated target is explained; unintended win-rate shift > 15 percentage points on a size/level is a Major finding. The scripted run-in player must not become a dominant exploit (> 50% wins on normal or hard for 3v3–5v5). | A |
| G-06 | For gameplay-affecting changes: SemVer version is bumped consistently in `package.json`, root entries of `package-lock.json`, and `index.html` title; `CHANGELOG.md` has a section for the new version describing changes from the previous version. Docs/tooling-only changes are exempt and say so. | R |
| G-07 | Architecture review passes: match state is written only in `Match.ts`; ball is struck only via `strikeBall`; gameplay runs through `useGameStep` order; input through `InputManager`; no per-frame player/ball position in React state; tuning numbers in `GameConfig.ts`/`AssetConfig.ts`; `core/` and `shared/` do not import `entities/` or `app/`. | R |
| G-08 | User-facing change (UI, input, animation, visual effect, camera, audio, touch): browser smoke test is performed and recorded (browser, OS, viewport, steps). No uncaught console errors; no WebGL context loss; canvas renders and controls respond. If browser testing is unavailable, the verdict must remain BLOCKED for criteria that depend on it. | M |
| G-09 | Regression: all existing modes remain selectable and playable as applicable — Tập sút, 1v1 gôn tôm, 2v2–5v5, 5 cú sút, Giải khu phố; keyboard path intact, touch path intact for 3v3 + challenge. Existing behavior is preserved unless the requirement explicitly changes it. | A + M |
| G-10 | Documentation is updated: `PROGRESS.md` cycle entry with evidence and status; `CHANGELOG.md` for gameplay changes; `docs/architecture.md` / `docs/art-direction.md` / `docs/goalkeeper.md` when their contracts change. No existing content is overwritten without preserving relevant parts. | R |
| G-11 | No destructive Git commands, no commit/push by subagents, no secrets or credentials exposed, no unrelated files changed. `git status` matches the task's expected files (pre-existing workspace changes are left untouched). | R |
| G-12 | The task ran for no more than **5** implementation-review cycles. If still failing, the Lead reports the blocker and stops instead of loosening criteria. | R |

## P1 — Player movement

| ID | Criterion | Evidence |
|---|---|---|
| P1-01 | Arrow keys / touch stick move the human on the XZ plane in camera-consistent directions: left/right = −X/+X, up/down = −Z/+Z. Opposite keys cancel to zero; diagonals are normalized (steady-state diagonal speed equals cardinal speed within 0.05 m/s, not 1.414×). | A + M |
| P1-02 | Steady-state speed is 6.4 m/s walking and 9.2 m/s sprinting within ±0.05 m/s on flat turf without ball-control slow-down: keyboard hold E, or touch stick at full deflection (magnitude 1.0). The touch stick is analog — partial magnitudes below 1.0 scale target speed proportionally (e.g. 0.95 → ~8.74 m/s); the > 0.9 threshold only marks sprint state/animation and must not snap speed to 9.2. Moving with the ball does not allow faster than the configured limit. | A |
| P1-03 | Responsiveness at 60 FPS reference: from rest, velocity reaches the commanded speed target within 0.25 s; releasing input stops from walk or sprint within 0.20 s; no overshoot/jitter. At 30 FPS frame quantisation may add at most one frame (≤ 0.30 s for sprint acceleration); at 120 FPS the 0.25 s/0.20 s limits also hold. | A |
| P1-04 | Turning: facing smoothly rotates toward movement heading at `rotationLerp` 16; when controlling the ball and input direction is > ~81° away from facing (alignment < 0.15), plant-foot turn speed is capped at 2.6 m/s until aligned. Losing the ball restores normal movement immediately. | A + R |
| P1-05 | Pitch bounds: player stays at least `radius` (0.42 m) inside X/Z bounds in all directions at all frame rates; no escape through fence or goal; position never NaN/Infinity. | A |
| P1-06 | Player collision: `separatePlayers` keeps the human at least 0.72 m from AI players whenever geometry allows, removes the inward velocity component (slides rather than tunneling), and re-clamps to bounds. At a boundary where an AI at its clamp limit (`length − 0.36`) makes 0.72 m geometrically impossible on the default 28 × 18 m pitch (AI centre max 13.24 m, human max 13.18 m, so minimum achievable centre distance is 0.06 m and worst-case shortfall from 0.72 m is 0.66 m), the separation requirement is relaxed: the human stays clamped inside bounds and the centre distance must be at least what the boundary clamps imply. Separation is intentionally skipped while a slide-tackle action is active. Opponents/teammates cannot push the human out of bounds or through walls. | A |
| P1-07 | Slide tackle: committed straight-line slide with speed `10 × max(0, 1 − (t/0.5)²)` m/s from t = 0 (10 m/s at start, decaying over 0.5 s); cannot steer mid-slide; wins ball only within 1.1 m reach, inside the cone (cos ≥ 0.35), at action time ≤ 0.35 s and ball height ≤ 3.5 × radius; on win ball leaves at 6 m/s; missed tackle locks action for the full 0.85 s animation; won tackle recovers after follow-through 0.3 s; stunned bots (`stunRadius` 1.6 m, `stun` 0.8 s) cannot take the ball. | A + R + M |
| P1-08 | Frame-rate independence: repeating the same scripted move sequence (including at least one walk/sprint acceleration ramp, direction changes and one slide tackle) at 30, 60 and 120 FPS yields steady-state speed within 2% and position at the end of the sequence (2 s equivalent) within 0.10 m; no frame-rate-only speed or collision exploit. | A |
| P1-09 | Restart movement rules hold: during kickoff the defender cannot cross the centre line or enter the 3 m centre circle; during other restarts defenders respect the 5 m exclusion; the taker/human placement remains legal and cannot be pushed into an illegal spot. | A + R |
| P1-10 | Manual feel check (keyboard, and touch 3v3 if touch changed): 60 s of walking, sprinting, sharp changes and tackles feels responsive, with no stuck-on-fence, body jitter, sliding through opponents, or action lock that ignores the documented timings. | M |

## P2 — Ball physics

| ID | Criterion | Evidence |
|---|---|---|
| P2-01 | Ball configuration matches `BALL_CONFIG` unless this requirement explicitly changes it: radius 0.17 m, mass 0.43 kg, friction 0.65, restitution 0.52, linear damping 0.18, angular damping 0.28, CCD enabled. Values are read from config, not duplicated inline. | R + A |
| P2-02 | Free roll on turf decelerates monotonically and comes to rest (no perpetual drift or reverse acceleration) from a 5 m/s horizontal launch; a vertical drop from 2 m bounces with restitution 0.52 ± 0.05 relative to impact speed. | A |
| P2-03 | Dribbling uses discrete velocity-change touches only: no parenting, no per-frame pinning to the player, no teleport. While controlled, ball stays within `touchReach` 1.05 m (+0.24 m when already held) on the ground; control is lost when the ball is high (> 3.5 × radius), fast rolling (> 11 m/s, not held), behind the player's facing (< −0.16 dot), or after a real opponent challenge (0.23 s delay). | A + R |
| P2-04 | Every strike goes through `strikeBall`, sets ball velocity, updates strike runtime fields and emits a `kick` event exactly once. No other code calls `body.setLinvel` for a strike path outside keeper handling/parry physics and test/utility code. | R + A |
| P2-05 | Goal-line judgement uses the whole ball (centre + radius + half line width) at the instant it crosses, for both goals and all boundary lines; a ball on the line is still in play. Goal, post and boundary events fire exactly once per crossing. | A |
| P2-06 | CCD and collision safety: 100 seeded high-speed shots (≈ 20–26 m/s) at posts, crossbar, net and fence do not tunnel; ball never leaves the physics world, becomes NaN, or passes through the back fence; direct goal scoring rules remain enforced. | A |
| P2-07 | Anti-wedge: a ball trapped/slow between bodies for > 0.5 s is popped clear (above players, away from centre) instead of vibrating indefinitely; goal-net pocket stretches and settles without the ball escaping the rink. | A + R |
| P2-08 | Physics/gameplay cost does not regress: record mean `BallStep` (and keeper update when touched) cost on the reference machine; no > 20% regression versus the recorded baseline without an explicit performance justification. | A |
| P2-09 | Manual feel check: ball has readable weight and roll, dribble touches feel attached but not glued, rebounds off posts/keeper feel live, and no visible tunneling, teleport, or wedged ball occurs in 3 minutes of 5v5 play. | M |

## P3 — Passing and shooting

| ID | Criterion | Evidence |
|---|---|---|
| P3-01 | Charge input: D/S/A/W hold builds power at 1/0.95 s (passing on set pieces 1/1.2 s), HUD shows the rounded power and pass/shot label; release commits exactly once at the shown power; cancel/blur/visibility loss or `clearQueue` drops the charge and a later release does nothing. | A + R + M |
| P3-02 | Shot velocity uses `kickSpeed × (0.84 + 0.58 × power)` and lift formula from `shotVelocity`; pass velocity uses `passSpeed(power) = 12 × (0.78 + 0.5 × power)` unless a lob receiver weighting applies. Power 0 and power 1 stay within the configured range and never exceed it accidentally. | A |
| P3-03 | Normal shot (D), curl shot (Z + D), low shot (double-tap D, minimum 0.62 power in matches), chip/loft pass (A with ball), through ball (W with ball and a teammate), and slide tackle (A without ball, not charging) each trigger only in their documented state and never simultaneously. In the five-shot challenge, only normal D shots are allowed and Z/low modifiers are ignored. | A + R + M |
| P3-04 | Aiming: 1/2/3 select left/centre/right target corners (within posts) in matches/shooting practice; arrows select direction on set pieces; 1v1 shots follow player facing with no assist; facing is snapshotted at release so movement during follow-through cannot steer the shot. | A + M |
| P3-05 | Assisted pass targeting: S in open play passes to the ringed/best aligned teammate; A lob is weighted to land on the receiver around `LOB_FLIGHT` 1.06 s; W through ball leads the runner (up to 3.4 m) into space; with no valid receiver it falls back to facing direction; you can never pass to yourself. | A |
| P3-06 | Set pieces: on red kick-in/corner, arrows choose the ringed teammate and S/A/W pass to that ring/through option while D follows arrows; kickoff is a short pass in 2v2+ and a D tap in 1v1; corner/kickoff can score directly where rules allow; passing power bar responds on set pieces. | A + M |
| P3-07 | Shot outcomes are skill-based, not automatic: a 1.0-power shot does not guarantee a goal against a normal keeper; hard placed corners (≈ 0.65 power) can beat the keeper; slow corner shots are covered; 5-shot challenge keeper improves with bonus shots and the scored-corner threshold (`goalZ × target ≥ 0.9`) awards 2 vs 1 points correctly. | A |
| P3-08 | Input parity: touch 3v3 and touch challenge produce the same charge/release/aim semantics through `InputManager` as keyboard (buttons are key-code adapters only, no separate rule logic). | R + M |
| P3-09 | Manual feel check: short pass, lob, through ball, charged shot, curl and low shot each behave as the HUD/help text promises; no input gets stuck charging after a restart, pause, goal or full time. | M |

## P4 — Player switching

| ID | Criterion | Evidence |
|---|---|---|
| P4-01 | Q switches control to the red teammate nearest the ball — with the approved `SWITCH_ASSIST_CONFIG.receiverBonus` (1.5 m) preference for a pass receiver in flight while `receiveTime > 0` — only when phase is `playing`, no action is active, the player is not charging, not controlling the ball, and the squad is not in a protected restart hold. Pressing Q in any other state has no effect and does not queue a surprise switch. | A + R |
| P4-02 | On switch, control/handoff transfers to the target teammate's position and facing with zero velocity; the old human takes the target's AI slot; no duplicate bodies, no lost player, no model rebuild (model cache reuse). | A + R |
| P4-03 | Switching never interrupts blue's ongoing action or restart lock; it preserves a blue receiver if one is active. The HUD shirt number, teammate ring and controlled-player highlight update to the new player immediately. | A + R + M |
| P4-04 | Restart takers: when the nearest red teammate takes a restart, control swaps to the correct player without leaving the kicker and controlled player mismatched; after the restart the right shirt number is controlled. | A |
| P4-05 | Automatic handoff on pass reception/possession change and the post-switch AI of the old player work without teleports or double control; tackle/action locks on the old player persist as configured. | A + R |
| P4-06 | Manual check in 5v5: pressing Q repeatedly while defending always selects the nearest red outfield player (preferring an in-flight pass receiver by the disclosed 1.5 m `receiverBonus`; the near-ball assist's 6.5 m radius filter does not apply to manual switching); no mid-tackle/mid-charge switch; play feels predictable on keyboard (and touch `Đổi người` in 3v3). | M |

## P5 — Goalkeeper intelligence

| ID | Criterion | Evidence |
|---|---|---|
| P5-01 | `node keeper-arena.mjs` passes 14 cases at normal/easy/hard with seed 1729: no false saves, no invalid state transitions, no sequence errors; reachable reference fixtures (low/high corners, central catches, close-range block, parry, rebound, reposition) produce their expected save/action; unreachable/wide shots are left alone and do not trigger dives. | A |
| P5-02 | Keeper state machine respects `KEEPER_TRANSITIONS`: committed save locks locomotion until landing + recovery finish; a rebound or second shot during a committed save cannot cancel or replace the sequence; `HOLDING_BALL`/`DISTRIBUTION` transitions are legal. | A + R |
| P5-03 | Physical honesty: keeper contacts occur only through real Rapier contacts between ball and keeper colliders; no teleporting, no invisible save volume, no artificial ball stop. Goal-line judgement happens before contact resolution. | R + A |
| P5-04 | Save decision quality: prediction accounts for gravity, damping, bounces, scripted curl, spin and ground friction; standing/diving reach is timed and derived from rig/config; `falseSaves = 0`; keepers do not dive on wide or unreachable shots; slow shots are catchable, powerful shots are parried/spilled within limits. | A + R |
| P5-05 | Distribution: after a catch/hold, keeper carries then releases with range-based delivery (roll/ground/underarm/overarm/punt), wind-up is visible, red keeper obeys human S/D restart controls, blue keeper releases after `awayRestartReady`, and a throw that fails to leave the area produces the `area` violation. | A + R + M |
| P5-06 | Difficulty/skill: easy/normal/hard reaction windows and keeper reach scale via `keeperSkill`/`profile`; challenge keeper scales by bonus shots up to 1.8; red and blue keepers use their intended skill values; no difficulty-specific rule bypass. | A + R |
| P5-07 | Keeper debug overlay (`?keeperDebug`) remains dev-only, shows state/clip/decision/prediction/colliders, and does not log per-frame noise (only transition changes). | R + M |
| P5-08 | Manual check: in 2v2/5v5 both keepers make believable dives, catches, parries and throws; no obvious whiffs on slow central shots, no impossible saves from unreachable angles, no keeper stuck out of bounds or holding the ball forever. | M |

## P6 — Team AI

| ID | Criterion | Evidence |
|---|---|---|
| P6-01 | Team AI runs through `Squad.update` inside `BallStep.step` (not a component `useFrame`); AI cannot call `setState` or mutate match state outside commands. | R |
| P6-02 | Outfield roles behave as designed: nearest chaser presses the ball with correct anticipation lead per difficulty, red receiver runs to the predicted landing point of a high pass, through-ball receiver runs into space, supporting players shift with ball position and retain width, a cover player protects the goal when red attacks, and blue double-press only occurs on hard settings where `SIZE_CONFIG` allows it. | A + R + M |
| P6-03 | On-ball decisions: blue shoots within its (range, angle) window with configured speed and error; passes only to a teammate with forward gain, distance ≤ 13 m and clearance ≥ 1.4 m; carries with the configured speed using sampled turn candidates; clears up the wing when trapped near its own goal with pressure < 1.8 m; never passes to itself or to an invalid side. | A + R |
| P6-04 | Difficulty and team-size profiles: easy/normal/hard override every `BlueSkill` field as configured; `SIZE_CONFIG` limits (no double press in 3v3/4v4/5v5 hard, carry 5v5 hard 7) hold; red teammates always use `normal`; challenge ignores difficulty as designed. | A + R |
| P6-05 | Balance: baseline and post-change `check-balance.mjs` tables are recorded; no unintended > 15 pp win-rate shift; the scripted run-in-only player stays below 50% wins on normal/hard 3v3–5v5; scripted red player can still win and lose matches rather than hitting a degenerate 0%/100% on easy/normal/hard 5v5 (unless explicitly justified). | A |
| P6-06 | AI safety: no AI player leaves bounds, overlaps another player below separation, or gets stuck in a corner for > 2 s during headless whole-match runs; everyone remains on their own team's side as required at kickoff/restarts. | A |
| P6-07 | Manual check: watch full 3-minute matches at 5v5 easy/normal/hard and 3v3 hard; opponents press, pass, dribble and shoot plausibly, teammates offer options, no obvious own-goal loops, passivity, or repeated identical attack. | M |

## P7 — Match rules

| ID | Criterion | Evidence |
|---|---|---|
| P7-01 | Phases and transitions match `docs/architecture.md`: initial match mode → kickoff restart → playing; result after goal/save/miss; after 1.65 s result → restart (kickoff) or playing (challenge); full time at clock 0, or golden goal in tied cup match; rematch via R/command. Illegal commands in a phase do nothing. | A + R |
| P7-02 | Clock: matches last 180 s and only count down in `playing`; paused/blurred/hidden stops updates; restarts and goal celebrations do not consume match clock; shooting practice has no clock; HUD clock publishes whole seconds only. | A + R + M |
| P7-03 | Restart rules: whole-ball out detection awards line/corner/clearance to the correct team; non-kickoff restarts have a 4 s limit then turn over as specified (`line` stays line, `corner` → indirect, others → indirect, projected outside the 6 m arc if needed); kickoff has no 4 s timeout; direct-goal restrictions (`canScoreDirect`) are enforced with `direct` reason. | A |
| P7-04 | Kick-in/corner power and second-touch: red set-piece restarts need charged input; from 3v3, the taker may not touch the ball twice in a row before another player touches it (`twice` violation); in 1v1/2v2 the taker may dribble directly as allowed by `alone`. Keeper holds produce no whistle; other restarts do. | A + M |
| P7-05 | Modes: shooting practice (blue keeper, no clock, no boundary loss), 1v1 small goals (1.6 × 1.2 m, no keepers, facing-based shots, no #1 keeper present), 2v2–5v5 with keepers, 5-shot challenge (5 marked-corner attempts, 2/1 scoring, bonus after perfect 10 until first miss, best score persisted), neighbourhood cup (3 rounds, saved round, win advances/wraps, loss repeats, tied match golden goal, keyboard-only UI). | A + M |
| P7-06 | Pause: P/Esc toggles pause in any non-fullTime phase and resumes unchanged; pause is a separate flag, not a phase; pause does nothing after full time; leaving the window pauses matches (not shooting practice); input queue is cleared on pause so keys do not fire on resume. | A + R |
| P7-07 | Full time: summary exposes shots (red/blue), possession (red %, whole percent), tackles; full-time UI shows result and rematch/new-challenge controls; cup round persistence and challenge best persistence survive reload; `localStorage` failures are handled gracefully. | A + R + M |
| P7-08 | Events are one-way: goal/save/whistle/post/fullTime/kick emit exactly once per occurrence; listeners never mutate match state; no `setState` outside `Match.ts`. | R + A |
| P7-09 | R/reset behavior: R after full time starts rematch (or restarts challenge/cup as configured); asking for reset in open play gives kickoff to blue (cannot rescue red); initial mount resets cleanly; switching modes after match underway asks for confirmation in UI and does not strand timers/tallies. | A + R + M |
| P7-10 | Manual check: complete one full 5v5 match, one 1v1, five-shot challenge, and one cup round; confirm kickoff, goal, kick-in, corner, clearance, keeper hold, 4 s turnover, half-time equivalent/clock expiry, full time and rematch all match HUD text and rules help. | M |

## P8 — Character animations

| ID | Criterion | Evidence |
|---|---|---|
| P8-01 | Procedural clip set covers idle, walk, run, sprint, kick, pass, tackle, fall, celebrate (three variants chosen deterministically by shirt number), dejected, and keeper poses; clip names/types stay in `shared/types/animation.ts` so `core/`/`systems/` do not import `entities/`. | A + R |
| P8-02 | Action timing stays in sync with gameplay: kick ball contact at 0.25 s, pass at 0.19 s, tackle total 0.85 s (win window 0.35 s, follow-through 0.3 s), fall 1.3 s, celebrate 1.8 s; changing animation code must not change simulation timing. | A + R |
| P8-03 | Transitions are smooth: cross-fades (faster for kick/pass), stride clips preserve phase, one-shot clips clamp, idle loops desynced per shirt number; no T-pose, frozen frame, or pop on model switch/restart/handoff. | R + M |
| P8-04 | Model cache/memory: one build per team/number/colour, clones share geometry/materials/textures and bind one skeleton; no per-frame rebuilds; skeleton textures disposed on unmount; player triangle budget matches documented limit (~7,366 max per player, ~4,000 target per art direction). | A + R |
| P8-05 | Faces: mood follows match state (focused/straining/joy/dismay/pain) and expression patches/blink stay valid for players and keepers; no face texture leak when swapping controllers. Name and expression logic stay deterministic. | A + R + M |
| P8-06 | 5v5 kickoff stays within the art-direction budget (≤ 200 draw calls, ≤ 200,000 triangles, with outlines and shadows) and does not grow beyond 105% of the recorded baseline without Lead approval. | A + M |
| P8-07 | Manual animation check at match camera: running cycle reads clearly from the side, kicks/passes/slides have visible wind-up and follow-through, celebrations/dejection read on goals/full time, keeper dives/landings/recoveries match the ball. No visible limb inversion or limbs through the turf in normal play. | M |
| P8-08 | Render rig adds left/right clavicles between Spine and Arm and standalone left/right upper-arm twist bones under Arm, without changing arm/forearm/wrist rest-world anchors or inserting twist bones into the forearm chain. Shoulder/sleeve, upper-arm twist, and waist weights are finite, normalized blends over the existing skeleton; measured 0–120° clavicle/hip and upper-arm axial twist poses stay finite, preserve arm section radius (≥0.62 of rest) and remain under 8,000 triangles with two skinned meshes. Subtle action-aware clavicle/twist offsets ease through locomotion/action/reset; mocap Power_Kick adds no procedural transform, live pose/contact remain unchanged, and keeper glove/proxy anchors remain unchanged. Preview verifies both sleeves/armpits in run and raised-arm poses and keeper shoulders. | A + R + M |
| P8-09 | Live licensed mocap adds a 1x human open-play side-foot pass segment whose inspected foot contact is at `STRIKE_CONTACT.pass` (0.19 s) within one 30 fps sample and whose full action is 0.5 s; a carry-only dribble loop selects during controlled movement from 0.35 m/s through `PLAYER_CONFIG.walkSpeed` (6.4 m/s), remains at its authored 1x cadence without root drift, and cross-fades back to locomotion on idle, action or sprint above walk speed. A one-shot render-only first-touch cue triggers exactly once on an accepted new human control transition from an incoming red pass, both for an already-controlled receiver and after a receiver handoff. The passer's own release/recapture, blue clearance/shot, ordinary dribble recapture, restart and duplicate handoff/touch do not trigger it; the cue ends once and gameplay timing is unchanged. Set pieces/keeper distribution and other actions retain procedural fallback. Derived data is reproducible, unit-quaternion/root-motion validated, and only live segments enter the match chunk. Modest deterministic facial/hair detail retains footballFace and the five approved cuts; ten rigs have two meshes and ≤8,000 triangles with normalized finite weights. | A + R + M |

## P9 — Anime visual effects

| ID | Criterion | Evidence |
|---|---|---|
| P9-01 | Cel-shaded look is preserved: toon gradient shading on lit surfaces, dark warm ink outlines on players/ball, no tone mapping, hand-picked palette from `docs/art-direction.md`; no post-processing passes added. | R + M |
| P9-02 | Ball trail and power-shot effects trigger only from real strike data (`strikeId`, `strikeKind`, `powerShot`, speed thresholds); trail is camera-facing ribbon, power-shot adds shock ring + 18 instanced speed lines with team colours (red/orange/yellow, blue/cyan) for shots ≥ 0.65 power or blue equivalent; no effects during dribbling/control. | A + R + M |
| P9-03 | Goal feedback: net stretch impact follows real ball velocity, goal banner (`GoalMoment`) shows scorer team and updated score with correct team side/colour, supporters hop after goals, and effects pause correctly with the match. | A + R + M |
| P9-04 | Reduced motion: `prefers-reduced-motion: reduce` suppresses power-shot burst, turf sway, and other nonessential motion as designed; gameplay state and ball physics are unchanged; effects do not run while paused. | R + M |
| P9-05 | Effects are one-way consumers: `PowerShot`, `BallTrail`, `GoalMoment`, `Radar`, `TeammateMarker` never write match state or call match commands; no per-frame React state updates; cleanup (geometries/materials/RAF) is handled on unmount. | R |
| P9-06 | Manual visual check: looks like a playable Vietnamese animated film — warm late-afternoon palette, readable red/blue teams, anime speed lines/smears add punch without hiding the ball or lines; effects stay within the draw/triangle budget. | M |

## P10 — Vietnamese football environments

| ID | Criterion | Evidence |
|---|---|---|
| P10-01 | Scene identity matches the brief: Saigon neighbourhood artificial-turf pitch in late afternoon with tube houses, B40 fence, food cart, pavement drink shop, plastic furniture, motorbikes, floodlight towers (off), tropical trees/plants, power lines, banner/flags and neighbours watching; invented Vietnamese team/shop names with full diacritics, no real brands, phone numbers or real-club crests. | R + M |
| P10-02 | Map data path: `saigonNight` and the new alley venue are registered and fully data-driven; `GameScene` loads only the active map; adding a new config under `maps/configurations/` + `MapRegistry.ts` requires no gameplay-logic edits. | R + A |
| P10-03 | Visual/physics consistency: the physics fence matches the visual fence footprint; near fence stays low so the camera view is not blocked; pitch markings, goals, nets and bounds agree with `DEFAULT_PITCH`/`getFieldBounds` (28 × 18 m, 4.4 × 2.1 m goals, lines, 3 m centre circle, 6 m penalty arc). | A + R + M |
| P10-04 | Vietnamese UI/atmosphere copy stays in Vietnamese and is not broken by changes; all player-visible signs/labels render with diacritics (no missing glyphs) at desktop and narrow viewports; web font loading is non-blocking. | M + R |
| P10-05 | Performance budget: environment stays within the art-direction static-scene budget (≤ 200 draw calls, ≤ 200,000 triangles at 5v5 kickoff; static scenery inside `<Baked>` or an equivalent merged GLB batch), procedural atlases are created once per mount and disposed, and no per-frame allocations grow without bound. | A + R + M |
| P10-06 | No authored-asset claims: docs/UI/changelog describe the environment honestly as procedural/code-painted unless actual licensed assets are added in a future task. | R |
| P10-07 | Manual environment check at 1280×800 and a phone-sized viewport: the pitch and players remain the visual focus, no scenery occludes the ball or lines at the match camera, no obvious z-fighting, missing textures, or frame-rate collapse during a 3-minute 5v5. | M |

## F1 — Critical feedback: goalkeeper reflex speed and smoothness

Baseline from v0.34.0 `keeper-arena.mjs --seed 1729`: `meanReactionMs` normal 265.6, easy 367.0, hard 183.0; `meanPositionError` 0.36 normal / 0.333 easy / 0.356 hard. Save config baseline: `preparationDuration` 0.09 s, `landingDuration` 0.27 s, `recoveryDuration` 0.52 s; footwork `shuffle` 2.75, `sprint` 5.1, `acceleration` 16.

| ID | Criterion | Evidence |
|---|---|---|
| F1-01 | Reflex speed improves measurably without breaking save rules: at seed 1729, `keeper-arena.mjs` `meanReactionMs` is easy ≤ 260 ms, normal ≤ 185 ms, hard ≤ 130 ms (≥ ~30% faster than baseline); ordering easy > normal > hard holds; reaction is never zero; all 14 fixtures still meet their existing expected categories (save/catch/parry/rebound/wide/unreachable/late/outside), with `falseSaves = 0`, `invalidTransitions = 0`, `sequenceErrors = 0`. | A |
| F1-02 | Faster commitment and recovery: `preparationDuration` ≤ 0.07 s and base `landingDuration + recoveryDuration` ≤ 0.62 s (baseline 0.79 s, ≥ 20% less dead time), or equivalent measured post-contact lock reduced ≥ 20%; the full save phase sequence remains legal and keeper-arena still passes. | A + R |
| F1-03 | More agile footwork: lateral shuffle ≥ 3.2 m/s, sprint ≥ 5.6 m/s and acceleration ≥ 19 m/s² (or measured equivalent), with arena `meanPositionError` ≤ 0.38 on all difficulties at seed 1729; per-frame lateral step respects the speed cap (no teleport). | A + R |
| F1-04 | Smooth pose/motion continuity: add a deterministic 60 FPS continuity check over idle/dribble → PREPARE_SAVE → catch/dive → landing → recovery → hold; no per-frame glove/pelvis world jump > 0.70 m, no per-frame major-joint rotation jump > 0.90 rad, and no visible pose pop at a state boundary (report measured maxima before/after); keeper root never rolls sideways. | A + R |
| F1-05 | Balance preserved: `check-duel.mjs` passes all suites; `keeper-arena.mjs` passes normal/easy/hard seed 1729; challenge/bonus-keeper checks pass; targeted `check-balance.mjs --size 5 --level normal --matches 20 --seed 1` before/after recorded; 5v5 normal scripted player wins > 0% and < 100%; run-in-only player stays below 50% wins; any intended win-rate shift is explained. | A |
| F1-06 | Manual/browser play check: goalkeeper visibly reacts faster and dives/catches/recovers fluidly without teleporting, robotic snapping or impossible saves; desktop 5v5 and touch 3v3 remain stable. Evidence must include recorded browser observations/screenshots or an automated real-browser run; if unavailable, record NOT VERIFIED / BLOCKED. | M |
| F1-07 | **Reaction coverage — no statue on on-target shots (cycle 2):** an exhaustive deterministic shot-scene matrix is added (`keeper-scenes.mjs` or documented `keeper-arena` matrix mode) covering both goal sides, low/high targets, central/corner/wide, close/mid/long range, multiple powers/angles, both keepers and normal difficulty (easy/hard invariant spot checks). Every on-target shot whose interception is within full physical diving reach must produce a committed response (`PREPARE_SAVE` + save state/dive/catch/parry/spread): **100% of in-time reachable cases** trigger a save attempt, and **100% of on-target cases within full diving reach** trigger an attempt even when late/desperate (no READY/TRACKING/IDLE statue). Wide/off-target or beyond-full-reach shots must still produce zero attempts (existing arena case 9/wide/falseSaves=0 invariants preserved). Report attempt rate, save rate and uncovered-statue count (must be 0 within full reach). No fake saves, teleports or invalid transitions. | A |
| F1-08 | **Perceived quickness (cycle 2):** further reduce reaction/preparation so the keeper leaves the set stance almost immediately: at seed 1729 `meanReactionMs` easy ≤ 170 ms, normal ≤ 120 ms, hard ≤ 85 ms, ordering easy > normal > hard, reaction never zero, `preparationDuration` ≤ 0.05 s (or measured equivalent first-response latency ≤ 120 ms normal); all arena fixtures/categories and challenge/bonus-keeper tests still pass, and save ability is balanced physically (not unbeatable; full-power/placed shots can still score). | A + R |
| F1-09 | **Natural, flexible motion — not robotic (cycle 2):** moving keeper shows alternating footwork/steps with foot lift, weight shift, body lean/bank into acceleration and direction changes, arm counterbalance and head tracking; no sliding in a static ready pose while translating. Saves show anticipation/coil, explosive arc/extension, follow-through, cushioned landing with settle and fluid recovery; all save techniques (low/high dives both sides, standing/low/jump catch, spread, parry), hold and distribution have smooth continuous pose/velocity transitions. Add deterministic motion-naturalness assertions (e.g. gait/stride amplitude advances while translating, no joint/velocity snap at state boundaries across all techniques, root upright) on top of F1-04; report measured maxima. Manual/browser visual check records every keeper scene (footwork each direction, saves, landing/recovery, hold/distribution) and confirms no stiff/robot-like movement. | A + R + M |
| F1-10 | **Scene coverage and regression (cycle 2):** scene matrix covers all keeper state/scene types across both teams and sizes 2v2–5v5 plus challenge/shooting practice (1v1 unchanged): tracking/footwork in all directions, all save techniques, catch/hold, all distributions, timeouts, rebounds, close-range, cup/difficulties; every existing gate passes (`build`, `lint`, `check-duel`, `keeper-arena` normal/easy/hard, targeted balance before/after), QA Minor 1 from cycle 1 is fixed (remove the `forward/lateral` reset in `commit()` so the blend is real, or correct the docs/changelog), docs/changelog reflect cycle-2 behavior, and version stays the unreleased F1 `0.34.1` (update its section) with `@opencode-ai/sdk` changes preserved. | A + R + M |

## F2 — Control the goalkeeper while holding the ball

| ID | Criterion | Evidence |
|---|---|---|
| F2-01 | Trigger and ownership: in matches with keepers (size ≥ 2), when the red keeper holds the ball (`restart.kind` `keeper`/`clearance`, team 1), human movement input (arrows or touch stick) moves the red goalkeeper directly. The outfield human avatar stays parked and is not moved by the same input. Blue keeper AI, 1v1 and challenge are unchanged. | A + M |
| F2-02 | Movement limits and feel **(human-controlled red keeper; blue AI hold keeps its existing AI behaviour/placement per F2-01)**: the carrying keeper stays inside the pitch and own half (never crosses the centre line; behind own goal line impossible), keeps the ball attached to the hands (position error ≤ 0.05 m), and the rig/colliders follow. Carry speed is 3.0–4.0 m/s with acceleration ≥ 14 m/s², defined in `GameConfig.ts` / keeper config (not inline), with normalized diagonals, quick stop, movement-facing yaw and visible walking gait. | A + R + M |
| F2-03 | Distribution preserved: S short pass and D long throw/punt keep their charge/release semantics from any legal keeper position (A/W keep their pre-existing keeper-restart rules; they are not required to become new charged deliveries); releasing commits once, goes through `strikeBall`, emits the kick event and resumes `playing`; ringed teammate/delivery range selection and wind-up still work; after release the human regains outfield control. | A + M |
| F2-04 | Rules and inputs: the 4 s restart limit still applies and times out into an indirect restart for the opponent; the keeper cannot be tackled while holding; pause/blur clears held keys and charge; touch stick + S/D controls the keeper in 3v3; HUD shows keeper #1/name and a clear hint (move + S pass / D long throw) on desktop and touch; headless scripted matches still complete. | A + R + M |
| F2-05 | Automated coverage: deterministic headless checks cover keeper carry movement in all directions, own-half/bounds clamps, ball staying in hands, charge/release, timeout turnover and headless scripted red-player release; build, lint, `check-duel.mjs`, `keeper-arena.mjs` pass; balance unaffected beyond noise (record targeted before/after). | A |
| F2-06 | Manual check: hold the ball as red keeper, move around the own half for the full restart window, throw short/long with S/D, let the 4 s timer expire; controls feel responsive, ball never detaches, no stuck state. | M |

## F3 — Player names

| ID | Criterion | Evidence |
|---|---|---|
| F3-01 | One roster source of truth (e.g. `src/game/core/Roster.ts`) maps every team (home/away including keepers) and shirt numbers `{1, 4, 7, 9, 10}` to unique, invented Vietnamese names with diacritics; lookup has a safe fallback for unknown numbers; deterministic tests cover all entries and uniqueness. | A + R |
| F3-02 | On-pitch labels: every outfield player and both keepers displays a readable nameplate (name + shirt number, team-coloured, high contrast) above the head; labels follow movement, possession handoff and Q switching; procedural canvas textures/sprites only (no new images, fonts, or dependencies); readable at the default match camera and phone landscape; does not hide the ball or lines. 5v5 kickoff stays within the art-direction budget (≤ 200 draw calls, ≤ 200,000 triangles) and draw-call delta is reported. | A + R + M |
| F3-03 | UI integration: HUD controlled-player card shows `#number NAME` and updates on Q switching and keeper holds; pause/help/radar remain intact; goal card/title uses the same roster and names; Vietnamese diacritics render correctly. | R + M |
| F3-04 | Scorer attribution in Match: scoring a goal records the scorer `{ team, number, ownGoal, name? }` (derived from the last player touch by `BallStep`/`Squad`, or a defined fallback for own goals/no touch) in the match store via `Match.ts` commands only; it is cleared on reset/new play; deterministic tests cover human goal, AI goal, own-goal/fallback and reset. | A + R |
| F3-05 | Quality gates: build, lint, `check-duel.mjs`, `keeper-arena.mjs` pass; existing modes and flows unchanged; manual check on desktop and phone-sized viewport confirms names are readable and do not clutter the pitch. | A + M |

## F4 — Cinematic goal celebrations

Reference frames from the product owner: (1) a close-up of the ball hitting the net with anime speed lines and a rippling net; (2) a cel-shaded comic “VÀO!!!” title over a celebrating player with a name/number/score card.

| ID | Criterion | Evidence |
|---|---|---|
| F4-01 | Trigger and timing: in match modes (size ≥ 1, including cup), a goal enters the goal cinematic; `Match.ts` celebration duration is extended from 1.65 s to 2.6–3.0 s and documented; the match clock stays frozen, players are locked/celebrating, pause freezes the whole cinematic, and after the celebration kickoff / cup golden-goal / full-time flow is unchanged; R/reset still behaves; challenge/practice may keep a shorter celebration but must be explicitly documented. | A + R |
| F4-02 | Goal camera: a dedicated goal-camera sequence (pure TS controller where possible) first frames a dramatic close-up of the goal net/ball impact (~0–0.8 s) with push-in/shake, then cuts/travels to a hero angle on the celebrating scorer (~0.8 s–end), stays inside scene/pitch bounds, reads runtime/match only, and blends back to the normal broadcast camera by the next kickoff without a gameplay-camera snap. Deterministic tests cover keyframes, finiteness, bounds and return blend. | A + R + M |
| F4-03 | Anime overlay: during the goal cinematic show a manga impact layer (radial speed lines / flash / net-hit emphasis, team-coloured) and a cel-shaded “VÀO!!!” title with ink outline, halftone/skewed panel, plus a scorer card with shirt number, player name (from F3), “ghi bàn” and live score; matches the reference direction and art direction; CSS/SVG/canvas/procedural only (no new image assets); no clipping at 1280×800 and phone landscape; role=status / accessible text. | R + M |
| F4-04 | Reduced motion and pause: `prefers-reduced-motion: reduce` removes rapid flashes/shake/camera cut and shows a calm title/scorer card; pause freezes camera, CSS animations and timeline and resumes exactly; overlay/camera never call match commands or `setState`. | A + R + M |
| F4-05 | Data correctness: title card uses F3 scorer/name/number and current score; handles red/blue goals, cup team names, own-goal fallback and 1v1–5v5; challenge goals show the concise goal feedback; no wrong player/team or stale score. | A + M |
| F4-06 | Quality gates and docs: build, lint, `check-duel.mjs` (updated celebration-timing assertions), `keeper-arena.mjs` pass; docs updated (`docs/architecture.md` celebration duration, `docs/art-direction.md` goal cinematic style, `CHANGELOG.md`, version); manual visual check at desktop and phone viewport recorded with observations (or explicit NOT VERIFIED/BLOCKED). | A + R + M |

## N2 — Standard gamepad support (post-feedback feature)

| ID | Criterion | Evidence |
|---|---|---|
| N2-01 | Standard-mapping gamepads (`Gamepad.mapping === 'standard'`) are polled once per frame from the game loop through `InputManager` (no game rules in components/GameLoop; no per-frame React state; keyboard/touch unchanged when absent; missing/throwing/empty/non-standard/disconnected APIs are safe no-ops). | A + R |
| N2-02 | Left stick analog movement: radial dead zone 0.18, magnitude preserved/clamped ≤1, >0.9 sets sprint, diagonal normalized, no aim change; precedence touch stick > pad stick > keyboard documented; partial magnitudes scale speed (0.5 → 3.2 m/s, 0.92 → ~8.46 m/s) without snapping. | A + R |
| N2-03 | Button mapping through existing InputManager: A=KeyD shoot hold/release single commit (double-tap ≤240 ms low shot; challenge shoot), B=KeyS pass, X=KeyA tackle/loft/set-piece charge, Y=KeyQ switch, LB=KeyW through/set-piece charge, RB=KeyZ curl modifier for shots, RT=KeyE sprint, D-pad left/right/up aim −1/+1/0 edge-triggered, Start=Escape pause/resume. | A + R |
| N2-04 | State safety: paused frames ignore actions and only Start works; button held across pause/blur/disconnect requires fresh press after resume (no ghost shots); disconnect/blur/visibility cancel pending charges without firing and clear stick; simultaneous keyboard/touch + pad holds do not cancel each other and commit once. | A + R |
| N2-05 | Player-facing gamepad mapping documented in Vietnamese in README and pause help; AD-8/CHANGELOG updated; version synced (0.39.0); zero simulation/balance change (balance digests identical); all existing gates/browser checks pass. | A + R + M |
| N2-06 | Physical controller hardware check in a real browser (stick/sprint, A charge/release/low, D-pad aim, Start pause/resume, disconnect mid-charge); mocked Gamepad API tests + browser smoke if hardware unavailable, recorded as NOT VERIFIED otherwise. | M |

## R2 - Post-v0.44 polish (goal net/title, S switch, match intro)

| ID | Criterion | Evidence |
|---|---|---|
| R2-01 | Goal net visibly reacts on every goal (both goals, all sizes including 1v1 small goals): procedural net strands are readable and the back net shows a clear pocket/bulge plus a travelling ripple with in-plane motion, resets after the result, and preserves the existing Rapier net stretch/return physics assertions in `check-duel.mjs`. | A + R + M |
| R2-02 | Goal impact camera frames the ball and rippling net without the goal-side goalkeeper blocking the view (side offset away from the keeper on the pitch side, never behind the net), while keeping mirroring, pitch bounds, ball/impact tracking, focus and 1v1 tests passing. | A + R + M |
| R2-03 | Hero title renders full Vietnamese diacritics as `VÀO!!!` with the grave accent visible (no clip-path clipping) and clear contrast on both red and blue ribbons, fits desktop 1280x800 and phone landscape 844x390, preserves existing goal-overlay test selectors/custom properties, and avoids unnecessary heavy full-screen blend/mask cost. | A + R + M |
| R2-04 | When the human does not have the ball in open play, a fresh S press switches to the nearest red teammate once per press; holding S does not repeat, releasing S does not pass/tackle, S while holding the ball/restart keeps its existing charge/pass behavior, and Q continues to work. Touch and gamepad B map through the same InputManager without regressions; help copy mentions S. | A + R + M |
| R2-05 | A comic Vietnamese match-intro transition shows when entering/starting a new match (initial load after the first drawn frame, mode change 1v1-5v5/challenge/cup, rematch) but not on ordinary kickoffs/restarts; it auto-dismisses (~1.4-1.8 s), can be skipped, does not block focus/rules or pause the clock, stays below PauseMenu and above GoalMoment, fits desktop and phone landscape, and respects `prefers-reduced-motion: reduce` with a calm fade. | A + R + M |

## F5 - Street-football feedback wave (v0.46.0)

Product-owner playtest requests: no restart countdown turnover for corners/throw-ins/keeper distribution, a centre ball drop for kickoffs in 1v1/2v2, Q to call a teammate into space, a larger pitch/map, a Vietnamese street-football waiting lobby, inspectable dev mode, and log cleanup.

| ID | Criterion | Evidence |
|---|---|---|
| F5-01 | Restart timers removed: holding a corner, throw-in, goalkeeper/clearance restart or other dead-ball restart never auto-times-out or flips possession to the opponent; the HUD shows no restart countdown; blue AI still takes its restart after the normal short delay; only intended violations (double touch, area) cause turnover; `Match.ts` owns the rule and headless tests cover long stalls. | A + R + M |
| F5-02 | 1v1 and 2v2 kickoffs (initial start and after goals) drop the ball from above the centre spot with both outfield players in their own halves and no designated taker, possession, or second-touch restriction; the first touch starts normal play, keepers (2v2) stay in goal, and headless tests cover both modes and sizes 3v3/4v4/5v5 unchanged. | A + M |
| F5-03 | Q while the human has the ball in open play calls the best red teammate to make a run into space ahead (ringed highlight, faster run target, bounded/expires); the pass logic prefers/leads the called runner. Q/S off the ball still switches to the nearest red teammate (`nearestMate`, preferring an in-flight pass receiver by `receiverBonus` 1.5 m), and S/gamepad mappings keep working. Headless tests cover call/expiry/targeting and switch regressions. | A + R + M |
| F5-04 | Map/pitch enlarged from 28x18 m to 40x22 m in the data-driven map config, with all bounds, goals, markings, radar, camera, AI, keeper, restart, challenge spawn and physics fence following it. The Saigon environment, fence, floodlights, signage, stalls, crowd, poles, wires, trees and side courts are repositioned to the new footprint without overlapping the pitch or floating; desktop/phone visual checks pass. | A + R + M |
| F5-05 | Pre-game waiting lobby with Vietnamese street-football theme: shown before gameplay starts, displays title/mode/difficulty/controls or tips, has a clear "VÀO SÂN" entry action (pointer/keyboard/touch), does not mount the simulation or let the match clock run before entry, is accessible and responsive on desktop and phone, and respects reduced motion. | R + M |
| F5-06 | Dev mode: `?dev=1` or a documented toggle opens an in-game inspection overlay showing live phase, mode/size, clock, controlled player, ball/player coordinates, velocity, restart/possession info, keeper state if available, FPS/frame time and renderer draw calls/triangles; read-only, toggleable, does not disturb input/sim, hidden by default, and no per-frame React state. | A + R + M |
| F5-07 | Repository log cleanup: all stray root `.log` files are deleted and `*.log` is ignored so future test logs are not committed; no generated log output is left in the working tree at handoff. | R |
| F5-08 | Quality gates and release hygiene: `npm run build`, `npm run lint -- src`, `node check-duel.mjs`, `node keeper-arena.mjs` (normal/easy/hard seed 1729), `node keeper-scenes.mjs`, `node motion-checks.mjs`, updated `node browser-check.mjs` and targeted before/after `node check-balance.mjs` recorded; version bumped to 0.46.0 in `package.json`, both `package-lock.json` root entries and `index.html`; `CHANGELOG.md` and `docs/architecture.md` updated; pre-existing `@opencode-ai/sdk` entries preserved. | A + R + M |
| F5-09 | Pause menu navigation with a main lobby: `Tiếp tục`, `Chơi lại` and `Về màn hình chính` work safely on desktop and touch, Dev Mode can be toggled from the pause UI, returning to the lobby unmounts/stops the running match cleanly (clock, held input/charges, pause state, RAF/listeners), and re-entering starts a fresh match in the selected mode with `MatchIntro` still working. | A + R + M |

## UI1 - Waiting lobby and pause-menu presentation

User-requested presentation work takes priority over the original backlog. Existing F5 work in the working tree is preserved; this review does not approve unrelated F5 gameplay changes.

| ID | Criterion | Evidence |
|---|---|---|
| UI1-01 | The waiting screen presents a cohesive Vietnamese street-football poster identity with a clear title, mode/difficulty choices, useful hints and a dominant VÀO SÂN action. Existing mode selection and entry behavior remain intact. | R + M |
| UI1-02 | The pause dialog uses the same visual identity, makes resume the primary action, presents current match context and keeps settings, keyboard/gamepad help and rules reachable. Existing pause/resume and mode commands are preserved. | R + M |
| UI1-03 | Lobby and pause work at 1280x800, 390x844 and 844x390, with no horizontal overflow or inaccessible controls; long pause content scrolls. | A + M |
| UI1-04 | Keyboard entry, visible focus, pause focus containment, semantic dialog labels and reduced-motion behavior remain functional. | A + R + M |
| UI1-05 | Build, scoped lint, check-duel and real Chrome browser smoke pass; version/changelog/art direction/progress are updated. No simulation rules, dependencies or audio are added by this presentation change. | A + R |

## CH1 - Everyday football-player models in Three.js

**Not kept (owner's decision, v0.48.0):** CH1 was tried and the anime faces and hair stay as they were. The criteria below are a record only and are not gates.

Latest product-owner direction supersedes the elaborate sports-anime hair reference for player models. Keep the procedural Three.js workflow and existing gameplay.

| ID | Criterion | Evidence |
|---|---|---|
| CH1-01 | All player and goalkeeper appearances use compact, simple short hairstyles (buzz cut, short crop or simple side part); no tall spikes, elaborate layered locks or brightly dyed silhouettes remain. | R + M |
| CH1-02 | Players read as ordinary athletic footballers: balanced head/body silhouette, restrained facial features and recognizable shirt, shorts, socks and boots. Team colours, shirt numbers, names and facial expressions remain readable. | R + M |
| CH1-03 | Visual changes retain existing skeleton joints, physical dimensions, keeper colliders and animation contracts; running, kicking and keeper poses remain connected without floating hair or obvious gaps. | A + R + M |
| CH1-04 | Models remain procedural Three.js with no new dependencies/assets; per-player body plus outline remains within 8,000 triangles and three draws. | A + R |
| CH1-05 | Build, scoped lint, check-duel, motion-checks and real-browser smoke pass. Review includes close-up player views and on-pitch desktop/mobile screenshots; physical keeper tests are required if physical contracts change. Version, changelog and art direction record the change. | A + R + M |

## SWITCH-ASSIST — Near-ball player switching assist (v0.51.0)

| ID | Criterion | Evidence |
|---|---|---|
| SA-01 | While phase is `playing`, not paused, the human is off the ball and no `canSwitch`/assist guard applies (no action, not charging, not `holdingStep`, no pending handoff, no active Q called run, keeper holds restarts blocked, no 1v1/2v2 `alone`), control auto-switches to the red AI teammate best placed to collect a loose/nearby ball: raw ball distance ≤ `SWITCH_ASSIST_CONFIG.radius` (6.5 m), at least `hysteresis` (1.2 m) closer than the human, stable for `dwell` (0.15 s). Boundary tests: exactly 6.5 m is eligible; 6.51 m never switches even with the human far away. | A |
| SA-02 | Assist candidate selection filters red teammates by raw distance ≤ `radius` first, then ranks only eligible mates with the pass-receiver preference (`receiverBonus` 1.5 m while `receiveTime > 0`); an out-of-radius receiver cannot mask an eligible nearer mate, and the bonus expires when `receiveTime` runs out. Manual `nearestMate` switching keeps the approved receiver preference across all red mates (disclosed in P4/F5-03). | A |
| SA-03 | Cooldown (1.5 s) starts on every control change (manual Q/S/touch, auto assist, restart handoff, AI pickup) and ticks only in open-play game time (`phase === 'playing'`, not paused; paused and dead-ball restart frames do not tick it); ineligible open-play frames still tick it. Dwell resets whenever the candidate changes or the assist is ineligible, preventing flicker or overruling a recent manual switch. | A |
| SA-04 | The switch reuses the rematch/restart control-reassignment path (`switchPlayer` → `SquadRestarts.swap` → `Match.setControlled` + handoff) without calling `resetPlay`/`startMatch` or changing score, clock or phase; the human is placed at the target spot with zero velocity, the old human takes the target's AI slot at its old spot, and `resetPlay`/`Squad.reset` clears assist state and resets control to #10. | A |
| SA-05 | Headless parity: `match-sim.mjs` mirrors `ChibiPlayer`'s guarded `updateSwitchAssist` call **before** the handoff-consume block (same `canSwitch && !controllingBall` guard), so a handoff set by the assist is consumed in the same `playerStep` exactly as `ChibiPlayer` does, and mirrors read-only telemetry (`switchAssistTarget`, `switchAssistCooldown`, `switchAssistCount`); `check-duel.mjs` drives the headless harness `playerStep` and asserts a real auto-switch, same-frame handoff/state position consumption and old-human AI placement (not merely regex checks). | A + R |
| SA-06 | Balance/level/run-in evidence reflects the mirrored feature: all 3v3–5v5 normal/hard run-in cells stay **<50%** wins (40 seeds seed 1: 3v3 normal 35%, 3v3 hard 23%, 4v4 normal 10%, 4v4 hard 0%, 5v5 normal 45%, 5v5 hard 0%; the pre-cycle-3 late-handoff mirror gave 3v3 normal 73% and is fixed by exact same-frame mirroring without changing the user-approved constants), `check-duel.mjs` keeps a 24-seed 3v3 normal run-in guard (measured 7/24 wins, mirrored assist fired in 24/24 matches with 658 switches; `<50%` plus proof the assist fired; full check-duel 59.3 s), `node check-levels.mjs` exits 0 (40-seed measured 43/70/78/25%; recorded table updated honestly 38/73/45/28 → 43/70/64/25 with 5v5 normal 64% from the 160-match check-balance run, every cell within ±25), `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1` records 75% wins, 2.4–1.1, digest `4a145914`, and `keeper-scenes.mjs`/`keeper-arena.mjs --difficulty normal --seed 1729` pass unchanged. Version stays 0.51.0. | A |
| SA-07 | Docs/evidence are consistent: `docs/architecture.md` records the near-ball assist and the `match-sim.mjs` same-frame handoff mirror contract (including open-play-only cooldown), `CHANGELOG.md`/`PROGRESS.md` record the new verification results and accurate commit/QA state (`7214ec1` committed/pushed, cycle-3 fixes in the working tree pending QA cycle 3), and every manual/visual criterion remains as approved by the user's preview. | R |

## Completion rule

A requirement in `GOAL.md` / `ROADMAP.md` is marked **Done** in `PROGRESS.md` only when:

1. Every criterion in its section above is **PASS** with linked evidence (manual criteria included).
2. Every applicable global gate **G-01…G-12** is **PASS**.
3. QA returns verdict **PASS** with the evidence matrix.
4. `PROGRESS.md` records the cycle, evidence, verdict, and any residual risk.

If after **5** implementation-review cycles the requirement is not passing, the Lead marks it **BLOCKED**, records the unresolved criteria and attempts, reports the blocker, and stops work on that requirement rather than lowering the bar.


## TET-2027 — Seasonal visual theme

| ID | Contract | Verification |
|---|---|---|
| TET-01 | Lobby displays a goat mascot, festive text, actual scene key art and local Vietnamese typography. It has no WebGL canvas and the entry CTA is usable. | `browser-tet-check.mjs` and desktop/phone screenshots |
| TET-02 | Date window follows Vietnam time, force-on/off toggles restore the appropriate presentation. | `check-tet.mjs`, browser opt-out |
| TET-03 | Lanterns, mai and goat props are static, beyond the far fence, with no colliders or additional lights; <13,000 seasonal triangles and 5v5 within 200,000 total triangles / 200 draws at kickoff. | `check-tet.mjs`, browser scene inspection |
| TET-04 | Preserve match rules, controls and animation timings. | Build, lint, `check-duel.mjs`; inspect visual-only diff |
| TET-05 | Actual iOS/Android play remains readable and smooth. | Real-device review, pending |
