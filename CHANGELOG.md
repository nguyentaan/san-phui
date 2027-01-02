# SÂN PHỦI · Version history

## v0.60.2 - Moving pass animation recovery

- A moving passer now returns to locomotion after actual contact and the authored 0.27 s follow-through, instead of holding the planted pass pose for the entire 0.50 s input/gameplay action. The recovery latches until the action ends, so slowing down cannot restart the pass. Standing or missed passes retain their original duration; kick, tackle, restart and ball physics are unchanged.
- Stop stale completed pass poses, cancel interrupted first-touch cues, and restrict the live dribble clip to the ball-carrying human. The receiving handoff only seeds locomotion clips; record the passer at the actual strike before a control swap so first-touch effects are attributed correctly. A moving AI passer can resume gait while its contact cooldown continues.
- Added deterministic frame-rate, mixer, strike-attribution and real browser pass/handoff checks.

## v0.60.1 - Natural keeper gait and glove anatomy

- Replace the exaggerated triangular lateral gait with a compact, direction-facing walk/jog using the outfield gait parameters and existing distance-driven two-link foot placement. Retreat keeps the keeper facing play; proximity fades the visible motion back into the proven contact stance.
- Replace artificial 180-degree wrist roll with continuous shoulder/forearm pronation, a stable ball-facing palm target, realistic wrist flex/deviation limits and a gentler hand brace. No changes to physical limb/ball anchors, interception timing or save decisions.
- Extend the existing footwork and shot tests to measure stance width, travel alignment, actual glove normals and wrist angle; add a real WebGL keeper walk/catch browser check.

## v0.60.0 - Keeper footwork and distribution polish

- Distance-synchronised support and swing phases use a two-link leg solve and independently level the boots. Lateral steps close the stance without crossing; forward and retreat steps move with the real body speed. Near a live ball and during a committed save the keeper returns to the original contact pose.
- Distinguish the five existing delivery styles with a planted support leg, trailing-foot weight transfer, an open side-foot ground pass, an extended punt instep and soft post-release wrist accents. Release timing, held-ball anchor, target selection and velocity are unchanged.
- Added world-space support-foot measurements on both teams, distribution pose and contact checks, and the two new goalkeeper presentation scripts to CI. No assets, geometry or dependencies added.

## v0.59.0 - Goalkeeper dive and recovery polish

- Anticipating arms, shoulder and hip drive, and trailing-leg takeoff make low and high dives flow more naturally. A free hand braces on the turf as the keeper tucks a knee and gets back to ready; catches keep both hands around the ball.
- A detached presentation timeline lets an interrupted dive finish after a goal while actual keeper motion and collision anchors remain frozen. Kickoff state and save physics are unchanged.
- Added deterministic render-pose and frozen-result tests and a real match browser recovery check. No new mesh, texture, animation asset or dependency.

## v0.58.0 - Living neighbourhood ambience

- Two scooters with seated low-poly helmeted riders circulate on the actual closed road loop in separate right-hand lanes, ease around corners and yield at a crossing. One existing parked scooter is reused as active scenery; no traffic colliders, pathfinding, moving lights or additional shadow casters.
- Existing spectator skeletons add staggered sipping, vendor serving gestures and chest-height claps triggered by goals. No new audience rig, texture or draw.
- Animated fixed-edge flag and central wire spans, eight GPU steam points from the food cart/phở shop, and night-only warm decals under storefront lighting. The ambient frame callback uses fixed geometry, no per-frame React state, and stops on pause or reduced motion. Cloth and wires update at 20 Hz.
- Deterministic traffic-envelope, separation and stop checks; real browser movement, goal, pause, reduced-motion and render-budget evidence.

## v0.57.0 - Two distinct, fully framed neighbourhoods

- Hẻm Sài Gòn now has a newer emerald striped artificial-turf surface, clay-coloured runoff, covered spectator stands, original GLB shopfronts and a layered apartment district. Sân khu phố keeps its leafy, lived-in turf and planted side courts.
- Both maps gain a closed access-road loop behind the shop/house rows, continuous kerbs, sidewalks and crosswalks. Buildings and street furniture are set back from the travel lanes. Quiet corner gardens and a dedicated motorbike parking parcel provide useful open space; residential facades have no repeated shop signs. A low, hazy skyline supplies distant depth. A compact deterministic facade atlas renders the entire neighbourhood in one mesh; no generated external asset, extra light, new dependency or additional model download.
- Added geometric coverage checks and actual browser venue views (normal, both ends, reverse and wide), preserving day/night, Tết, map choice and existing football behaviour.

## v0.56.1 - Face the ball at every ground restart

- A throw-in, corner or keeperless clearance taker now stands 0.64 m behind the stationary ball in the actual selected delivery direction, looking towards it. The small runoff outside the painted line is available only for the designated dead-ball taker, with the normal B40 fence clearance preserved. Direct shots and changes of aim update the stance rather than leaving the player facing away. Both teams use the same geometry.
- After release, the taker walks back into the ordinary movement bounds; the existing launch shield and second-touch rules remain intact. At a keeper-held release, the keeper faces the actual selected throw/punt and the ball stays in front of the hands during wind-up. No change to kick power or restart timing.
- Added deterministic stance, fence-clearance, pitch-reentry and real clearance checks; existing 123-case red set-piece release suite now also checks alignment. Browser staging exercises real boundary crossings in the actual match scene.

## v0.56.0 - Hẻm Sài Gòn: a second map

- Added a separate neighbourhood venue in the map registry and compact lobby selector, with a remembered choice and the `?map=saigon-street` preview flag. The original venue remains selectable and the pitch geometry, camera, rules, all modes and day/night controls are shared.
- Four original low-poly, texture-free GLBs (phở house, café, repair shop and new single-storey grocery) replace old facade houses; one merged toon mesh uses their packed vertex colours. Added a narrow alley, curb and crossing, street-specific signage, lit shop bulbs at night, wider skyline gaps and properly supported seasonal lanterns. The models load only when the new match scene mounts; lobby uses actual 3D WebP stills.
- Four models total 10,905 triangles / 639,868 bytes before browser transport compression. Blender source and GLB optimiser are under `docs/assets/saigon-street/`. No new dependency, decoder, texture, dynamic light, collider or animation required.

### Day / night match atmosphere (included in v0.56.0)

- Choose Ngày or Đêm in the waiting lobby, with immediate matching scenery and remembered preference. The selected atmosphere carries into the match and rematches. The same pitch, arena, cameras and game rules apply to both options. The original warm afternoon palette and cloud artwork return in day mode; dark skies and lit LEDs remain in night mode.
- Both Tết lobby key-art stills are local WebP files; only the selected image and atmosphere render. Tết date/override and day/night are independent; `?time=day` or `?time=night` previews a choice.

### Saigon under the floodlights (included in v0.56.0)

- Deep indigo night sky, lavender city haze, sparse stars and dark painted clouds. Warm floodlight panels and a cooler ambient fill retain field and team readability without adding a shadow pass. Painted facade windows mix warm interiors and cool dark glass. Nighttime lobby copy and sky, updated seasonal 3D key art. No changes to physics, controls or camera.

### Tết Đinh Mùi 2027 seasonal street art (included in v0.56.0)

- Seasonal waiting lobby: a lightweight still rendered from the decorated 3D neighbourhood, local Vietnamese-capable OFL display/serif/body fonts, original inked goat mascot, red and gold lanterns, gold apricot branches and Vietnamese New Year copy through the waiting and match-intro cards. The existing controls and modes are unchanged.
- Seasonal pitch surroundings: batched static red lanterns, yellow mai blossoms, a decorative goat in red ao dai, banh chung gift packages, and a new banner cell in the existing sign atlas. No extra physics, audio, lights, dependencies or external textures.
- Automatically enabled during Jan 1–Feb 21 Vietnam time; `?tet=1` previews the theme and `?tet=0` restores the regular visual treatment.

## v0.55.1 - Normal-speed live dribble selection

- Expanded the live carry selector through `PLAYER_CONFIG.walkSpeed` (6.4 m/s), so sustained normal-speed possession uses the root-stripped dribble clip at its authored 1x cadence. Sprint above walk speed retains procedural locomotion.
- Added deterministic checks for normal carry, idle, sprint, action priority, and retained pass-receive one-shot regressions. Version synced to **0.55.1**.

## v0.55.0 - Live ball-action mocap and subtle face polish

- Added a 0.50 s, 1x side-foot pass segment from the licensed local `08_Side_Foot_Kick.fbx` take. Its inspected toe-tip strike apex at source 1.617 s aligns with the existing 0.19 s pass contact; the 0.5 s pass duration and all ball strike/charge/aim behavior are unchanged. Set-piece actions retain their procedural pass.
- Added a carry-speed-only, root-stripped 1x Dribble 01 cycle segment (0.73333 s) with a checked <0.5 rad loop seam and smooth transition to locomotion. Added a render-only 0.5 s first-touch cue from the dribble take on a successful human control transition for an incoming red pass, whether the receiver was already controlled or just received a player handoff. This source has no clearly distinct trap take; the cue is an in-place touch gesture, not a claim of an authored trapping action.
- Only three small derived segments are imported by the live player; preview catalog stays in its lazy route. `mocap-retarget.mjs --only` supports reproducible selected-segment regeneration without rewriting the existing six full derived assets.
- Added restrained deterministic cheek tone to the existing footballFace atlas and sparse vertex-colour hair glints; the five approved short haircuts and face identity remain intact.
- Added motion checks for segment metadata, 1x/no-root/unit quaternions, pass contact/priority and dribble loop seam. Version synced to **0.55.0**.

## v0.54.0 - Clavicle render joints and smoother shoulder/waist deformation

- Added `LeftClavicle`/`RightClavicle` between `Spine` and the existing arms at the original shoulder origins; arms remain zero-offset children, preserving rest-world limb anchors and leaving procedural clips and mocap track hierarchies intact.
- Sleeve vertices now blend across arm, clavicle and spine; torso waist vertices blend smoothly between `Hips` and `Spine`. Weights stay normalized and use the existing skeleton.
- Added standalone `LeftArmTwist`/`RightArmTwist` branches with gradually blended distal upper-arm skin; the forearm/collider chain remains parented to `Arm`. Axial roll support and damped action-aware clavicle/twist follow-through are tuned in `PLAYER_POSE_CONFIG` (`AssetConfig.ts`). Mocap `Power_Kick_Shot` zeros both procedural layers; keeper offsets remain after proxy sampling.
- Extended `joint-checks.mjs` to measure both arm surfaces through 0–120° twist (minimum section radius 0.65× rest; max local edge stretch 1.144×), anchor invariance, normalized weights, two meshes and triangle budget. `motion-checks.mjs` covers finite transitions, resets and exact mocap bypass. The visible cream band on home #10's left upper arm is the unchanged `#F6EEE1` armband from the v0.53 base, not exposed skin. The preview shows run, raised arms, both shoulder/armpit angles and keeper poses.
- Version synced to **0.54.0** in `package.json`, both `package-lock.json` root entries and `index.html`.

## v0.53.0 - Grounded ankle and toe articulation

- Added render-only ankle and toe joints to the procedural player rig. Boot weights blend from the ankle to the toe; the existing shin-based leg IK and gameplay contact remain unchanged.
- Planted-foot orientation now derives a ground-facing quaternion from the world-space shin forward vector, avoiding Euler-axis assumptions under root yaw or pitch. Toe roll is bounded and swing poses reset both joints.
- Added joint hierarchy/weight/finite-geometry checks and direct skinned-outsole measurements for run, stop and pivot poses at four root yaws, plus pitched-root orientation assertions.

## v0.52.0 - Stronger ground/lofted passes and smoother receiving

- Added `PASS_CONFIG` in `GameConfig.ts` centralising open-play passing/receiving tuning: pass charge hold 0.6 s (shots keep 0.95 s), ground pass speed 10.4–16.4 m/s (was 9.36–15.36), pass selection range up to 19 m, receiver run time 1.8 s / through 2.5 s, moving-receiver lead 0.26 s / max 2 m, loft flight scaling with distance (`flightPerMetre 0.015`, clamp 0.9–1.3 s, lead share 0.6 / max 3.2 m), human first-touch trap on red passes (`trapReach 1.18`, `trapSpeed 17`, `trapLift 5.5`, `softTouchSpeed 9.5`) and red AI receive speed 18. Removed stale `BALL_CONFIG.passSpeed` from `AssetConfig.ts`.
- `BallControlSystem`: linear charged `passSpeed`, drag-aware `loftFlight`/`loftedPass` (lofted passes now land on the target with +0.02–0.27 m error at 3–18 m instead of 0.17–0.80 m short), `predictBallLanding`, and a cushioned first touch in `touchBall` for struck red passes only (`strikeKind === 'pass'` and `strikeTeam === 1`) with a soft-touch speed cap that kills vertical bounce; blue clearances, shots and tackles keep the old strict control, and `BallStep.touched` attributes deflected passes to the touching team. `KickControl` uses the 0.6 s open-play pass charge; `Squad` leads moving teammates, scales lofted lead/flight, tracks outfielder velocity and uses config receive radius/speed; `Outfielder` tracks `vx`/`vz`.
- Deterministic checks: `check-duel.mjs` adds `Pass power, loft arc and receiving checks passed` covering linear ground speed, 0.6 s charge, loft landing/flight/peak at 4/8/12/16 m, moving-receiver lead, AI collection/handoff, human cushioning a full-power red pass while rejecting a blue clearance and a red shot, and 10 m lofted reception. Verification: build/lint/motion-checks/check-duel exit 0; keeper-arena normal seed 1729 exit 0 (12 saves, 2 goals, 0 errors); `check-levels.mjs` exit 0; recorded cells updated to the post-merge 40-seed measurement 45/88/75/50 (3v3 normal, 5v5 easy/normal/hard); 20-seed balance 5v5 normal 80% (was 65%), 3v3 run-in 20% (was 40%), 5v5 run-in 45% (was 40%). Version synced to **0.52.0** in `package.json`, both `package-lock.json` root entries and `index.html`.

## v0.51.3 - Keep feet planted and make ball-receive handoffs seamless

- Fixed the user-reported bug where a player's legs flew up when the team received the ball: `FootPlantIK` stored plant locks in world space and a fresh or handoff-replaced controller read a stale root transform, dragging both legs toward the old spot. `FootPlantIK` now reads this frame's root position, skips locks on a controller's first update, resets stale locks on a teleport larger than `11 m/s * dt + 0.08 m`, and re-anchors any lock farther than 0.85 m from the root. Normal matched-cadence plant-lock accuracy is unchanged (2.6 mm).
- Fixed the follow-up report that the receiver disappeared for one frame and stuttered on reception: rendered handoffs are now atomic (`Outfielder.snapPending` holds the outgoing bot's rendered anchor until `takeHandoff` releases it in `ChibiPlayer`'s player step, so the human appears at the receiver spot and the outgoing bot at the old spot in the same rendered frame); `PlayerModel` resets action state synchronously on controller change, starts the rebuilt controller at weight 1 (no bind-pose flash), carries same-clip normalized phase/time, consumes the receiver's playback/motion snapshot via `PlayerHandoffSeed`, and `LocomotionStateMachine.seedHandoff` resumes an in-flight brake/pivot or seeds incoming speed so a runner brakes instead of snapping to ready. `transitionFade(clip)` provides non-zero crossfades for held one-shots after a seeded cyclic frame.
- Moved `PlayerMotionSample` to `src/shared/types/animation.ts` so `systems/` no longer imports from `entities/` (architecture contract); `match-sim.mjs` mirrors the bot `snap` flag; `docs/animation-system.md` documents the teleport-safe IK and paired same-frame handoff contract.
- Tests: `check-duel.mjs` adds `Foot IK handoff/teleport safety checks passed` (mid-clip teleport, fresh-controller pivot snap, injected stale lock), `snapPending`/handoff pairing + playback/motion snapshot assertions, `seedHandoff`/`transitionFade` checks; existing IK accuracy, mocap `Power_Kick_Shot`, locomotion and gameplay suites unchanged. Verification: build/lint/motion-checks/check-duel/joint-checks exit 0; clean-tree browser frame captures in `v3-final-*` show no empty/overlapping receiver frame and continuous stop/jog pose; version synced to **0.51.2** in `package.json`, both `package-lock.json` root entries and `index.html`. QA PASS (code) on v3; residual non-blocking follow-up: held outgoing bot pose still crossfades toward idle for the single held frame during a running reception.

## v0.51.2 - Fix red throw-in and corner passes turning over on release

- Fixed the user-reported bug where pressing pass on a red throw-in (`line`) or corner (`corner`) immediately gave the opponent a restart: the human taker had been placed along the ball's launch line and clamped inside the line, so the ball touched the taker on release and `recordTouch` flagged a false `twice` violation (or deflected the ball out).
- Added `SET_PIECE_CONFIG` in `GameConfig.ts` (`shieldRadius 3 m`, `lineAlong 0.95`, `lineInset 0.45`, `lineFallback 1.55`, `cornerAlong 1.55`, `cornerInset 0.45`): `SquadRestarts.humanSetPieceSpot` now places the human throw-in/corner taker legally inside the pitch beside the ball and clear of it; `ChibiPlayer` temporarily shields the taker collider during red line/corner setup and launch until another touch or the ball leaves the shield radius (restored on reset/result/unmount/open play); `BallStep`'s human-touch launch guard uses the same 3 m shield; `match-sim.mjs` mirrors the shield and restart lofted/through input. Genuine double-touch (`twice`) and throw-inside-area rules still apply.
- While a restart pass is still untouched (in flight to the taker/receiver), `SquadRestarts.updateSwitchAssist` is gated off so the new near-ball assist does not override the ringed set-piece target before first touch; after first touch normal assist/cooldown rules apply.
- Tests: `check-duel.mjs` adds 123 red set-piece pass release cases (throw-in/corner × S/A/W × 3v3/4v4/5v5 × arrows + both touchlines + D arrows) and genuine double-touch checks; the existing set-piece receiver assertion stays exact when the assist did not intervene and checks red control when it did. Verification: build/lint/motion-checks/check-duel exit 0; keeper-arena easy/normal/hard seed 1729 and keeper-scenes exit 0; balance cells within ±25 (3v3 normal 43%, 5v5 easy 83%, normal 75%, hard 25%; run-in 3v3–5v5 normal/hard ≤50%). Version synced to **0.51.1** in `package.json`, both `package-lock.json` root entries and `index.html`.


## v0.51.1 - Start screen for phones and a goalkeeper who closes down loose dribbles

Notes for two changes that were merged after v0.49.0 without a changelog entry (PR #36 and PR #61). They are already in v0.50.0; this release only adds the notes and the version.

- Phones: "Tập sút" is no longer offered on touch devices. It has no touch controls, so choosing it left the player on a pitch without any button, not even pause.
- Phones: the start screen shows "Cách chơi" for the chosen mode instead of keyboard keys and the Enter hint. Mode and level buttons are at least 44 px high and help text is 12 px. **VÀO SÂN** is visible without scrolling at 390×844 and 844×390; held sideways, the help is hidden to make room.
- Phones: the last key letters are gone from the goalkeeper's restart hint and the pause menu.
- All devices: the start screen's poster shows the real team size instead of always 5 VS 5, and is left out for practice and the five-shot challenge.
- Goalkeeper: a dribble that rolls loose is not a shot until somebody strikes it, so he keeps closing it down. He starts when the ball is within 3 units instead of 4.2 and comes up to 2.5 units off his line instead of 2.05. In 40 simulated 2v2 matches on Vừa, a player who only runs at goal won 19 instead of 33 (measured on v0.49.0); in 3v3 and 5v5 the difference was too small to be sure of.


## v0.51.0 - Near-ball player switching assist

- Added `SWITCH_ASSIST_CONFIG` in `GameConfig.ts` (`radius 6.5 m`, `hysteresis 1.2 m`, `dwell 0.15 s`, `cooldown 1.5 s`, `receiverBonus 1.5 m`) and `SquadRestarts.updateSwitchAssist(ball, human, dt, allowed)`, called from `ChibiPlayer`'s player step behind the existing `canSwitch && !controllingBall` guard and mirrored in `match-sim.mjs` `playerStep` **before** the handoff-consume block (same guard and read-only telemetry `switchAssistTarget`, `switchAssistCooldown`, `switchAssistCount`), so an assist handoff is consumed in the same `playerStep` exactly as `ChibiPlayer` does. The user-approved constants and visible UX are unchanged.
- When play is open, the human does not control the ball and a red AI teammate within 6.5 m is at least 1.2 m closer to the ball than the controlled player, the assist switches control to that teammate after a stable 0.15 s dwell. Candidate eligibility is per teammate: only mates with raw ball distance ≤ 6.5 m are considered, then the pass-receiver bonus (while `receiveTime > 0`) ranks those eligible mates, so an out-of-range receiver cannot mask an eligible nearer teammate; manual `nearestMate` switching keeps the approved receiver preference across all red mates. The switch reuses the same rematch/restart control-reassignment path (`SquadRestarts.switchPlayer` → `swap` → `Match.setControlled` + handoff) without resetting score, clock or phase. Any control change (manual Q/S/touch switch, auto assist, restart handoff, AI pickup) starts a 1.5 s cooldown that ticks only in open-play game time (phase `playing`, not paused; paused frames and dead-ball restarts do not tick it); manual switches always win.
- Guards: no auto-switch while the human controls the ball, is charging/in an action, during restart/kickoff/keeper-hold/`holdingStep`, pending handoff, pause, result/fullTime, active Q called run, or in 1v1/2v2 (`alone`). Rematch (`resetPlay`/`startMatch`) resets the controlled number to 10 and `Squad.reset()` clears dormant assist state.
- Tests: `check-duel.mjs` adds near-ball switching assist checks (switch + handoff, hysteresis, exact radius boundary 6.50 m eligible / 6.51 m ineligible, receiver-bonus eligibility masking regression, receiver bonus expiry, cooldown open-play-only tick, flicker/dwell, ball-control/action/phase/pause/keeper-hold/holding-step/called-runner/handoff guards, 1v1/2v2 no-op, receiver-preferred manual switch, rematch/reset path, ChibiPlayer + match-sim wiring, a headless `createRig`/`playerStep` integration test that drives a real same-frame auto-switch + handoff through `match-sim.mjs`, and a 24-seed 3v3 normal run-in guard that must stay **<50%** while proving the mirrored assist fired: measured 7/24 wins, 658 switches in 24/24 matches, full check-duel 59.3 s). `check-duel.mjs` imports `match-sim.mjs` before any check mutates `gameRuntime`, so the harness's pristine runtime snapshot matches standalone `check-balance`/`check-levels`. Run-in matrix after exact same-frame mirroring (40 seeds seed 1): 3v3 normal 35% (1.0–0.9, `850dfff4`), 3v3 hard 23% (0.9–1.8, `b2080e12`), 4v4 normal 10% (0.8–2.7, `6d298eea`), 4v4 hard 0% (0.6–4.1, `1c595873`), 5v5 normal 45% (1.1–0.7, `21e33eef`), 5v5 hard 0% (0.5–2.3, `4dfbd746`); the QA cycle-2 late-handoff mirror had 3v3 normal at 73% and is fixed by exact same-frame mirroring without changing any user-approved constant. `node check-levels.mjs` exits 0: 3v3 normal 43%, 5v5 easy 70%, 5v5 normal 78% (40 seeds) vs recorded 64% from the required 160-match `check-balance --size 5 --level normal --matches 160 --seed 1` (64%, 2.3–1.1, digest `3e2c5948`), 5v5 hard 25%; recorded table updated honestly from 38/73/45/28 to 43/70/64/25 (every cell within ±25). `node check-balance.mjs --size 5 --level normal --matches 20 --seed 1`: 75% wins, score 2.4–1.1, digest `4a145914` (pre-same-frame 35%, 1.8–1.4, `99fd7d90`; pre-mirror 65%, 2.0–0.9, `0cf3977a`). `node keeper-scenes.mjs` (260 scenes, 0 falseSaves/invalidTransitions) and `node keeper-arena.mjs --difficulty normal --seed 1729` (14 cases, `falseSaves:0`, `invalidTransitions:0`, `sequenceErrors:0`) exit 0; `npm run build`, scoped `oxlint`, `node motion-checks.mjs`, `node check-duel.mjs` exit 0. Browser probe (v0.51.0 preview) confirmed staged #10 → #9 auto switch and cooldown → #4 switch with 0 console errors. Version stays **0.51.0** (`package.json`, both `package-lock.json` root entries and `index.html` synced).

## v0.50.0 - Character model v2 from feature/human-hands (simple haircuts, soft joints, wrist gloves)

- Integrates the character model built on `feature/human-hands` (local v0.48.1–v0.48.3 art commits, folded into main's v0.50.0 because main had already released v0.48.0–v0.49.1) onto the current 40x22 m / F5 / mocap gameplay tree. All main fixes and the newer v0.49.1 browser-check harness are kept.
- Hair: replaced the anime spikes/curls/mane/topknot and keeper cap with one smooth sculpted hair surface per player (30 x 12 grid, faded sides, soft sheen band, painted strand grooves) in five simple cuts from the product-owner references: `buzz` (đầu cua, uniform clipper cut), `quiff` (short textured crop brushed up and forward), `fringe` (short forward fringe swept slightly to one side), `sidepart` (rolled top combed across with a dark parting groove) and `curtain` (parted bangs opening at the forehead, flaring to the temples, longer sides/nape, soft centre parting line). Cuts, skins, hair colours and eye colours are spread across both squads and the keeper in `PlayerRig.ts` (`lookOf`); no spikes, cap or dyed tips.
- Faces: players use the adult-proportioned painted `footballFace` in `PlayerArt.ts` (small almond eyes, relaxed brows, a visible nose bridge and restrained expressions; no painted forehead fringe spikes); neighbours keep the softer `gentle` face.
- Body, hands and joints: continuous skin across elbows and knees with normalized two-bone weights, sleeve/shoulder blends onto the spine, one blended neck-to-head surface, relaxed human outfield hands (rounded palm facing the thigh, four continuous gently curled fingers of individual length and a soft opposed thumb), keeper gloves with wrist-tapered cream latex palm, coral (home) or mint/navy (away) padded backhand, gussets/cuff, simple protective ribs, four continuous frosted fingers and outward-facing thumbs. Added `LeftWrist`/`RightWrist` joints (children of the forearms); hands/gloves hang on them while cuffs and collider anchors stay on the forearms. `KeeperRig` animates wrist flex/twist through ready, reach, catch, parry, landing, recovery and throw phases and rolls raised gloves 180 degrees about the forearm for diving/jump catches (render-only; glove colliders, palm anchor and save physics unchanged).
- Tests/previews: added `joint-checks.mjs` (ten roster/colourway models: normalized weights, blended joints, finite posed surfaces at 0-120 degrees, edge stretch, glove cache isolation and the 8,000-triangle budget; outfield 7,173-7,217, keeper 7,963 triangles); `check-duel.mjs` keeps the all-look 8,000-triangle check and adds the wrist-weighted outward-thumb regression. Review pages live under `docs/previews/`: `hair-styles.html`, `keeper-hands.html`, `keeper-motion.html`, `soft-joints.html`. Version synced to **0.50.0** in `package.json`, both `package-lock.json` root entries and `index.html`.

## v0.49.1 - Pitch-relative pass lead and keeper-hold restart mocap fix

- Pass lead near goal now follows the active pitch instead of the old 28x18 m constant: `Squad.passTarget` derives its stop line from the current field bounds (`halfLength - CALL_RUN_CONFIG.goalMargin`: 12.4 m on 28x18, 18.4 m on the 40x22 m pitch bounds of 19.6 m half-length), refreshed by `Squad.update` during open play and optionally accepted per call. Through passes keep the 3.4 m cap and the called runner keeps the 1.8 m `CALL_RUN_CONFIG.passLead`, so Q/called-runner and through passes still lead in the final third instead of losing all lead from x >= 12.4 m; the lead still stops at the goal margin line. `callRunner` defaults to the stored active bounds too. `check-duel.mjs` updates the Q-runner expectation and adds deterministic final-third, goal-margin cap and old 28x18-compatibility checks.
- Keeper-held restarts no longer select the mocap power-kick: `selectRestartPowerKick(action, power, keeperHold)` in `PowerKickClip.ts` gates the restart branch in `ChibiPlayer.tsx` so red `keeper`/`clearance` restarts (distribution throws/punts, which `BallStep`/`SquadRestarts` already strike as passes) never set `powerKick`, `gameRuntime.powerKick` or request `Power_Kick_Shot`. Open-play charged shots, corners, direct kickoff shots and 1v1/2v2 centre-drop paths keep the same 0.65 threshold behaviour. Direct charged restart shots still use the same threshold, but the restart branch resumes play on the same frame as the existing procedural restart kick, so the restart kick action is only visible for one frame (pre-existing limitation; no stuck state), while open-play charged shots play the full 0.65 s mocap segment. `check-duel.mjs` covers the new helper and the keeper-held gate; `docs/mocap-phase2-4.md` records the restart-path wiring and limitation.
- Character mesh budget: away #4's curly hair front curls use `ball(6,4)` instead of `ball(7,5)`, reducing that look from 8,023 to 7,903 triangles so every look stays at or below 8,000 triangles; `check-duel.mjs` now checks all eight anime hair styles plus the keeper cap instead of only home #8 and the keeper.
- Browser smoke harness: `browser-check.mjs` now stages F4 goals from the active pitch (`GameConfig`/`FieldBounds`) instead of the old 28x18 coordinates (`x = 13.25` missed the 40x22 goal at x ~19.76 and spun the 1500-frame wait forever), bounds in-page waits with wall-clock deadlines, waits for real charge/keeper state instead of fixed sleeps, adds CDP command timeouts and connection-close diagnostics, and writes `summary.json` on failure so a stalled headless run reports the exact step.
- Docs/progress refresh: `PROGRESS.md` reflects main after PR #53/#58/#59 at `68c1f3e` (v0.49.0), the active `fix/post-merge-followups` branch and the CH1/anime-hair/keeper-cap outcome; `docs/architecture.md` records the pitch-relative pass-lead contract. Version synced to **0.49.1** in `package.json`, both `package-lock.json` root entries and `index.html`.

## v0.49.0 - Mocap Power_Kick_Shot for charged power shots

- Added the derived mocap segment `Power_Kick_Shot` from the licensed Anderson Rohr `09_Power_Kick.fbx` (raw FBX stays outside the repository): source **2.05 s → 2.70 s** of the 4.45 s clip at **1× real-time (trim only, no time scaling)**, 0.65 s duration, 30 fps, 21 samples including endpoints. The kick swing's ball contact at source ~2.30 s lands at **0.25 s** from clip start, matching `STRIKE_CONTACT.kick = 0.25` and `ACTION_DURATION.kick = 0.65`. Finite unit quaternions, monotonic times, vertical hips only, stripped horizontal root motion and endpoint continuity are validated.
- Extended `mocap-retarget.mjs` with segment presets (`segment: { start, end }`, optional `sourceEnd`, full `sourceDuration` kept) and endpoint-continuity/span validation in the tool; batch regeneration reproduces the six existing clip modules unchanged and adds `clips/Power_Kick_Shot.ts`. `MocapTypes.ts` adds `sourceEnd?` and `Power_Kick_Shot`; `MocapClips.ts` lists it in the preview catalog and `MocapBuilder.ts` extracts the shared clip builder.
- Added shared `POWER_SHOT_THRESHOLD = 0.65` in `GameConfig.ts`; `BallControlSystem.strikeBall` (`powerShot`) and the new `usesPowerKick(power)` / `selectPowerKick(strike, power, special)` / `playbackSource` helpers use the same boundary. Open-play human charged shots released as `kick` at ≥ 65% charge (not the special X close-up; passes/tackles unaffected) set a `powerKick` action flag and play mocap `Power_Kick_Shot`; below 0.65 and all other actions keep the procedural clips. Low/curl shot physics, all ball impulses, `ACTION_DURATION`, `STRIKE_CONTACT`, `STRIKE_TIMING` and the 0.25 s ball contact are unchanged. Direct charged restart shots use the same threshold.
- `PlayerModel` gets a dedicated one-shot mocap action (0.06 s crossfade like kick, `LoopOnce` + clamp, `timeScale = 1`, no stride/phase sync, no lean/IK) fed by the small `mocap/PowerKickClip.ts` + `MocapBuilder.ts` path so only the 21-sample segment enters the match bundle while the preview catalog stays lazy. Debug state `root.userData.animationState.source` reports `mocap:Power_Kick_Shot` vs `procedural` (dev probe `window.__sanPhuiAnimation.human`); `gameRuntime.powerKick`, the action field and the animation ref clear on action end, reset/restart, result, handoff and special close-up so the animation cannot stick.
- Tests: `motion-checks.mjs` and `check-duel.mjs` cover segment metadata (sourceStart 2.05, sourceEnd 2.70, sourceDuration 4.45, duration 0.65, 21 frames/0.65 s @ 30 fps), contact alignment, finite unit quaternions, endpoint continuity, no horizontal root, 1× mixer playback (0.25 s contact, 0.65 s clamped end), threshold boundary helper (below stays procedural, at/above mocap, special/pass/hero excluded), shared constant wiring in `BallControlSystem` and live `ChibiPlayer`/`PlayerModel` wiring. Docs updated (`docs/mocap-phase2-4.md`, `docs/animation-system.md`). Version synced to **0.49.0** in `package.json`, both `package-lock.json` root entries and `index.html`.

## v0.48.0 - Merge feedback v0.46.0 (lobby/F5/map/art) with animation, mocap and latest main

- Brings the parallel `feature/street-football-feedback-v046` checkpoint (commit `c3b08b3`, merged at `4cd7d48`) together with main's Animation Phase 1 fix (v0.46.1), mocap preview (v0.47.0) and latest main through **v0.47.2** (winnable 5v5 on Khó, five-shot keeper start 0.94, scorer names on the full-time card, last-ten-seconds tick, remembered level, cached libraries chunk, `check-levels.mjs` CI). Both parallel lines had independently labelled a release **v0.46.0**; this merge resolves the collision as **0.48.0** in `package.json`, both root `package-lock.json` entries and `index.html`.
- **F5-01 — no restart timeout:** holding a corner, throw-in, goalkeeper/clearance or other dead-ball restart never counts down, times out or turns the ball over; the HUD shows no restart countdown. Blue AI still takes its restart after the short 2.2 s delay; only intended violations (double touch, throw touched inside the area) change possession.
- **F5-02 — 1v1/2v2 centre drop:** kickoffs in 1v1 and 2v2 (initial kickoff and after goals) drop the ball from 4 m over the centre spot with both outfield players 2.5 m into their own halves and no taker, possession or second-touch rule. The first touch starts normal play; 3v3–5v5 kickoffs keep their taker/support flow.
- **F5-03 — Q called runner:** Q while the human has the ball in open play calls the best red teammate to sprint into open space ahead toward goal (`CALL_RUN_CONFIG`: 2.3 s, 7.4 m/s, pitch-margin clamped), ringed in-world; passes prefer and lead that runner. Off-ball Q still switches players, off-ball S switches once, and restart/swap/reset clear the call.
- **F5-04 — 40×22 m pitch and adapted AI/environment:** `DEFAULT_PITCH` grows from 28×18 m to 40×22 m; bounds, goals, markings, radar, camera follow limits, keeper lines/penalty arc, restarts, challenge spawn, physics fence and Saigon environment (turf, fences, floodlights, signage, stalls, crowd, poles, wires, trees, side courts) follow the new footprint. Team AI formation depths/shifts/lanes scale from the original 28×18 m reference bounds (`PITCH_AI_CONFIG`), with configurable pitch-growth shares for opponent chase/support/carry and shot range so the larger pitch remains balanced; `match-sim`/`check-balance` gates re-verified.
- **F5-05 / F5-09 — lobby and pause flow:** a Vietnamese street-football waiting lobby (`StreetLobby`) precedes gameplay and gates mounting the simulation/clock until **VÀO SÂN**; the pause dialog offers **Tiếp tục**, **Chơi lại** and **Về màn hình chính** plus Dev mode, unmounting the running match cleanly and returning to a fresh match on re-entry while `MatchIntro` keeps working. Desktop/phone layouts, focus containment and reduced motion are covered.
- **F5-06 — Dev inspection overlay:** `?dev=1` (or pause-menu toggle) shows a read-only overlay of live phase/mode/clock, controlled player, ball/player positions and velocity, restart/possession/keeper state, FPS/frame time and renderer draw calls/triangles from `DevInspector`/`GameCanvas`, with no per-frame React state and no simulation writes.
- **Look unchanged:** at this release the anime faces and hair stay as they were (the CH1 everyday look was tried and not kept at that point; superseded by the v0.50.0 character model from `feature/human-hands`).
- **5v5 Khó at its recorded difficulty:** blue no longer chases slower at this size (the 6.5 override is removed, back to the level's 7.4). On the 40×22 m pitch the scripted player won 35 of 80 with 6.5 and 23 of 80 with 7.4 (seeds 1–80); the recorded rate is 23%.
- Review follow-up on the merged branch: scaled team-AI formation/decision ranges to the 40×22 m pitch (F5-04 AI contract, `PITCH_AI_CONFIG`: formation share 1, AI shot range share 0.7, opponent chase share 0.4 and support share 0.25; opponent carry share 0 so deterministic tackle-step geometry stays at the tuned baseline), restoring `check-duel.mjs`'s "only running at goal won ≤ 4 of 8" 3v3 gate without loosening it; adapted the moving-special-shot fixture to F5-02 (1v1/2v2 centre drop starts in `playing`, 3v3+ starts in a kickoff `restart`); docs (`docs/architecture.md`, `docs/goalkeeper.md`, `docs/art-direction.md`, `PROGRESS.md`) updated for the F5 contracts and no-timeout restarts. All automated Node gates and balance checks recorded in the PR review evidence; browser smoke was attempted but is NOT VERIFIED/BLOCKED (captured lobby/intro/keeper/pause/reduced screenshots then stalled in CDP wait without summary output; QA to rerun in a quiet workspace). Targeted balance on the 40×22 m pitch (normal, 20 seeds from seed 1): 3v3/4v4/5v5 run-in 20/20/40% (pre-fix 95% on 3v3, 70% on 5v5; all ≤50%), scripted 5v5 normal 75% (pre-fix 85%); check-duel's 3v3 run-in gate passes (4 of 8 wins allowed, 4 observed).

## v0.47.3 - Human-like player hands, keeper glove fingers and forearm taper

- Reworked player hands in `PlayerRig.ts` from simple mitten blobs into readable relaxed hands: palm, four separate slightly curled two-segment fingers (index/middle/ring/pinky with individual proportions), a two-segment thumb angled forward and a tapered wrist/forearm profile. Keeps existing skin tones, outlines, wristband and kit identity; all vertices still single-bone skinned to the existing 19-bone rig with no new bones.
- Rebuilt goalkeeper gloves with a padded palm/backhand, orange palm pad, four distinct two-segment white fingers, a two-segment thumb and a wrist strap, matching the reference glove silhouette more closely than the previous mitten blob.
- Geometry stays procedural and low-poly within the existing 8k triangle budget (home #10: 7415 tris, goalkeeper #1: 7587 tris); `npm run build` passes and T-pose/preview checks show natural arms/hands. Version synced to **0.47.3** in `package.json`, `package-lock.json` and `index.html`.

## v0.47.2 - Winnable 5v5 on Khó, scorers at full time and a ten-second countdown

- 5v5 on Khó is winnable again: blue chases at 6.5 instead of 7.4. The scripted red player wins 19 of 80 matches instead of 5 (31 in 0.39.1). A player who only runs at goal also wins more, 14 of 80 instead of 7.
- Five-shot challenge: the goalkeeper starts at 0.94 instead of 1.05 (`CHALLENGE_CONFIG.keeperStart`), because the taller body of 0.43.0 had cut scoring shots in the first five from 38.0% to 25.4%. It is now 39.4%.
- The full-time card names who scored, one line per team, with `×2` for repeat scorers and `(phản lưới)` for own goals.
- A short tick for each of the last ten seconds of a match; the last three are higher and louder. It stops whenever the match clock stops.
- Phone held upright: the name tag no longer covers the sound button.
- The chosen level (Dễ, Vừa, Khó) is remembered after a reload.
- Libraries load from their own file, so after a release that keeps the same libraries, returning players download about 111 KB instead of 1.27 MB (compressed).
- CI now fails when 3v3 on Vừa or 5v5 on Dễ, Vừa or Khó moves more than 25 points from its recorded win rate (`check-levels.mjs`), and runs the goalkeeper arena at all three levels.
- Known: 3v3 on Vừa and several other modes are still harder than in 0.39.1 because of the goalkeeper's larger body. This release does not change that.

## v0.47.0 - Phase 2–4 mocap preview (field + goalkeeper) at 1x real-time

- Generated the first committed derived mocap clips from the licensed Anderson Rohr pack (raw FBX stays outside the repo): field `Dribble_01` (dribble), `Side_Foot_Kick` (pass), `Power_Kick` (shot) and goalkeeper `Goalkeeper_Save_01/02/03`, sampled at 30 fps with 1x real-time playback (each clip trims the source's 1-frame bind/T-pose lead-in while keeping real-time speed; full source duration is recorded). Each clip maps 11 joints onto the shared semi-chibi rig with finite unit-length quaternions, vertical hips bob kept and horizontal root travel stripped.
- Extended `mocap-retarget.mjs` with a `--pack <dir> --out-dir <dir>` batch preset that writes the typed clip modules into `src/game/entities/player/mocap/clips/` and validates finite/unit quaternions, monotonic times, trimmed span `duration === sourceDuration - sourceStart` (1x) and endpoint continuity (LoopOnce/clamped end sampling, no T-pose start or rest wrap); single-clip JSON mode still works. Added `MocapClips.ts` (`buildMocapClip`, `createMocapClips`) to build `THREE.AnimationClip`s so playback stays at 1x.
- Added Mocap Preview at `/?mocapDebug=1` (lazy-loaded chunk, match route and bundle unaffected): selector for the 3 field clips and 3 goalkeeper clips, 1x-locked playback with play/pause, frame step (1/30 s), replay and timeline, label showing 1x real-time and source duration, front/side/three-quarter cameras, keeper clips on `buildPlayer('goalkeeper', 1)` (yellow kit/gloves/cap) and field clips on `buildPlayer('home', 10)`. No changes to `PlayerModel`, live animation state machine, gameplay action timings, ball physics, keeper AI or character art.
- Fixed retargeted arm poses: Rokoko's rest pose is a T-pose while the game rig rests arms-down, so `mocap-retarget.mjs` now calibrates the target arms/forearms ±90° about Z before applying the source world delta. Previously lowered mocap arms rotated the target arms ~90° past arms-down into the torso, making keeper gloves look detached/floating and folding field-player arms. `motion-checks.mjs` now verifies the calibrated T-pose arm directions at frame 0 and lowered-arm shoulder-to-forearm height at ~1.36 s; all six derived clip modules were regenerated.
- Added mocap checks to `motion-checks.mjs`: all six clips present, full source duration metadata + trimmed bind lead-in keeps 1x speed, frame count/time consistency, finite unit quaternions for all 11 joints, no start bind/T-pose snap and no end `LoopRepeat` wrap (endpoint angular-step limits + end differs from start), arm T-pose calibration/hanging-forearm probes, no horizontal root translation, built `AnimationClip` track/duration checks and a real mixer playback check at default `timeScale = 1`. Added `docs/mocap-phase2-4.md` (clip mapping, 1x contract, generation commands, preview, tests, integration plan). Version synced to **0.47.0** in `package.json`, `package-lock.json` and `index.html`.

## v0.46.1 - Fix running animation flicker/pop and play locomotion at natural 1x

- Fixed the running-glitch regression in the Phase 1 state machine: pivots now require a real facing-relative heading error while facing is rotating (only at ≤ 3 m/s) and cancel once heading resolves instead of firing `turn180` on every steering correction; strafe/backpedal need a stable facing plus a 0.08 s hold; accelerate/decelerate use smoothed acceleration with hysteresis and align with facing (accelerate only below jog speed); `stop` cancels early when moving again. Zero single-frame shuffle/pivot flashes in runtime traces.
- Locomotion playback is now natural **1x** (`LOCOMOTION_REFERENCE` matches typical gameplay speeds, timeScale clamped 0.75–1.15×, damped) instead of the previous 2.2–3.2× spin. Strides return near the original silhouette and flight hip-height no longer dips toward the lifted swing foot, removing the large body bounce/pop.
- Added `isPlantLockFeasible` / `authoredStanceSpeed` so cyclic gait IK only locks when turf speed matches the authored stance sweep; pelvis drop is capped at 4 cm so mismatches never snap the body. One-shot/stop/pivot IK and tests remain.
- Updated Phase 1 tests: `check-duel.mjs` adds no-flicker guards (high-speed cuts, small corrections, resolved pivots, stop cancel, acceleration noise, cooldown) and matched/capped-mismatch IK checks; `motion-checks.mjs` validates natural 1x cadence. Mocap retarget output documented as real-time 1x. Version synced to **0.46.1** in `package.json`, `package-lock.json` and `index.html`.

## v0.46.0 - Animation Phase 1: 15-clip locomotion, state machine, markers, foot IK and debug lab

- Added the full Phase 1 locomotion set (`idle`, `athleticReady`, `walk`, `jog`, `run`, `sprint`, `accelerate`, `decelerate`, `stop`, `turnLeft90`, `turnRight90`, `turn180`, `strafeLeft`, `strafeRight`, `backpedal`) on the existing semi-chibi rig without changing proportions, clothing, hair, skeleton, camera or gameplay rules.
- Added a pure deterministic `LocomotionStateMachine` (direction-aware strafes/backpedal, acceleration/braking clips, hysteresis speed bands, stop/pivot one-shots with cooldowns, calm/hero idle) and threshold-driven crossfades; cyclic clips remain speed-synced to real ground speed with normalized stride phase carried across switches.
- Added configurable `FootPlant`/`FootLift`/`BallContact`/`FollowThrough`/`RecoveryEnd` markers shared by clips, tests and debug tools. Existing `kick`/`pass` ball-contact timing is unchanged (`STRIKE_CONTACT`), preserving "no ball movement before BallContact".
- Added runtime two-bone plant-foot lock/IK after `AnimationMixer.update` with pelvis drop instead of leg stretch; deterministic tests cover matched-cadence and cadence-mismatch lock accuracy versus unlocked drift. The existing 19-bone rig has no ankle bone, so shoe pitch still follows the authored shin (documented limitation).
- Added Animation Debug Mode at `/?animDebug=1`: clip selector, speed slider, play/pause, frame step, timeline, front/side/three-quarter cameras, skeleton overlay, foot-contact rings, ball-contact marker, root-motion arrow and live marker readout.
- Added `docs/animation-system.md` (audit, architecture, marker contract, mocap pack audit, limitations) and `mocap-retarget.mjs`, an offline Three.js `FBXLoader` tool that rebases the licensed Rokoko/Anderson Rohr mocap pack onto the game skeleton for future phases. The supplied pack has no locomotion cycles, so Phase 1 locomotion stays procedural planted-foot gait behind the clip/event seam; raw FBX is not committed.
- Tests: `check-duel.mjs` verifies all 15 clips (duration, no XZ root motion, ground penetration/lift, strafe mirroring), marker coverage/wrap timing, state-machine transitions/hysteresis/one-shots, and real-rig IK lock. `motion-checks.mjs` updated run duty/stride tuning for the mixer-rate check. Version synced to **0.46.0** in `package.json`, `package-lock.json` and `index.html`.

## v0.46.0 · Street-football feedback, lobby and pause presentation (parallel branch; version collision merged in v0.48.0)

- Parallel-branch entry for the street-football feedback work first checkpointed at `c3b08b3`; main separately released the Animation Phase 1 v0.46.0 above. Both histories are combined under the single release **v0.48.0**; see that entry for the full F5-01…F5-09 and CH1 description.
- Refined the waiting lobby into a Vietnamese street-football poster with a warm Saigon backdrop, oversized lettering, clear match choices and a prominent **VÀO SÂN** entry action; gameplay and the match clock stay unmounted until entry.
- Redesigned the pause dialog with a matching cream, red and deep-green palette, current-match context, a primary resume action, replay/home/Dev-mode actions and organized controls, rules and settings.
- Added responsive lobby/pause screenshots and real keyboard focus-containment checks to the browser smoke suite. Both menus support narrow screens and reduced motion without adding assets, dependencies or music.
- This branch entry also carried F5-01/02/03/04/06/09 and CH1 changes (CH1 was later not kept); their detailed bullet list lives in the v0.48.0 merge entry above. UI1 presentation work was reviewed separately and adds no simulation rules, dependencies or audio.

## v0.45.0 · Visible net ripples, clear “VÀO!!!” title, S switch and match intro

- Goal net impact is now unmistakable: the 1px line net was replaced with a lightweight procedural ribbon mesh (back, roof and sides; ~2.1k triangles for a full goal, ~604 for 1v1) that bulges around the real ball and sends a travelling ripple across the back panel with in-plane sway. Physics unchanged; the existing back-net spring tests still pass, and vertices reset after the result.
- Goal impact camera keeps the goalkeeper out of the shot: it now sits closer to the goal line on the pitch side and offsets to the side away from the goal-side keeper, solving for at least 0.85 m perpendicular sightline clearance while preserving mirroring, pitch bounds, focus framing and 1v1 small-goal support. `motion-checks.mjs` adds a 300-case clearance suite.
- “VÀO!!!” keeps its Vietnamese diacritics: the ribbon clip-path moved to pseudo-elements so the grave accent is no longer clipped, the title is now pale yellow with a heavier ink outline on a darker red/blue ribbon, and expensive full-screen blend/filter effects were removed. Layout still fits desktop 1280x800 and phone landscape 844x390.
- Off-ball player switch on **S**: a fresh `S` press when the human does not have the ball in open play switches once to the nearest red teammate and discards its charge, so releasing S cannot pass/tackle; holding S does not repeat, on-ball S still charges/passes as before, and Q still works. HUD and pause help mention S/Q; touch `Chuyền` shares the same `InputManager` edge.
- New comic match-intro transition on entering/starting a play: shown on initial load after the first drawn frame, on mode changes (1v1–5v5, 5 cú sút, cup), cup rounds and rematches, but not on kickoffs/restarts/goals/R resets. `matchSerial` increments only in `startMatch`; the overlay auto-dismisses in 1.6 s (1.4 s reduced motion), can be skipped by pointer or key, never pauses the clock or changes rules, and sits below PauseMenu and above GoalMoment.
- Tests: `check-duel.mjs` adds InputManager S-edge/discard and matchSerial trigger checks; `motion-checks.mjs` adds keeper-clearance; `browser-check.mjs` verifies the match intro appears/skips and dismisses it before screenshots. Version synced to **0.45.0** in `package.json`, both root `package-lock.json` entries and `index.html`; all existing gates and keeper/balance suites pass.

## v0.44.0 · Speed-synced strides and additive lean from Three.js animation built-ins

- Walk/run/sprint playback cadence now follows each player's real ground speed through `AnimationAction.timeScale` (human uses the movement velocity; bots measure visual displacement and ignore teleport/reset jumps). Stride phase still carries across clip changes.
- Added an upper-body additive lean/bank layer built with `THREE.AnimationUtils.makeClipAdditive` from a neutral reference clip and played as an additive `AnimationAction`; it scales with speed, fades out for idle/kick/pass/tackle/celebrate, and never changes Hips/Thigh/Shin tracks or gameplay contact timing.
- Added `motion-checks.mjs` deterministic checks for stride sync, additive clip deltas/fades/reset, leg safety, timing constants and bot speed measurement. No new dependency was added.

## v0.43.0 · One model for every player, and keeper control inside the penalty arc

- Goalkeepers now use the same current field-player skeleton, proportions, head, face and hair system as outfield players (`BODY.field`), keeping only the yellow/black keeper kit, gloves and cap as identity. The old shorter `BODY.keeper` rig was removed; keeper proxies, torso capsule (`KEEPER_BODY`), pelvis/landing heights and the debug overlay follow the shared body.
- When the human controls the red goalkeeper while carrying the ball, movement is confined to the game's 6 m penalty arc around the posts (same shape as `Restarts.inArea`) with a 0.55 m body margin. Input slides along the arc, cannot cross the goal-line floor, centre line or touchline, and the 4 s timeout still projects the indirect restart onto the arc.
- Updated keeper scene/arena/duel continuity checks, golden pose values, carry-area sweep tests and documentation for the shared body and penalty-area restriction.

## v0.42.0 · Standard gamepad support

- Added standard-mapping (`Gamepad.mapping === "standard"`) gamepad support through the shared `InputManager` path. `GameLoop.ts` polls `InputManager.pollGamepads(paused)` once per frame before pause handling; no React state, component rules or simulation changes. Missing/throwing Gamepad APIs, no pad, disconnected pads and non-standard mappings are safe no-ops.
- Mapping: left stick axes 0/1 = analog movement with radial dead zone 0.18 and magnitude clamped to 1, >0.9 sets sprint; left stick never changes aim. D-pad left/right/up sets aim -1/+1/0 (matches/penalty/challenge shot corners). A = KeyD shoot (hold charges, release commits once; double-tap within 240 ms is a low shot); B = KeyS pass; X = KeyA tackle/loft (including set-piece charge); Y = KeyQ switch player; LB = KeyW through ball/set-piece charge; RB = KeyZ curl modifier for shots (not the keyboard-arrow close-dribble modifier); RT = KeyE sprint; Start = Escape pause/resume. Other buttons ignored.
- Input source discipline: a separate pad stick field leaves the touch stick untouched (touch stick wins while active; pad stick is next; keyboard direction is fallback; documented in AD-8). Gamepad actions call the existing `hold`/`release`/`press`/`setAim`/`setPadStick` methods with per-source tracking, so simultaneous keyboard + pad holds on the same key stay alive until both release and release commits once. Edge detection means holding a button does not repeat. While paused only Start is read; action holds/stick are ignored and dropped, and a button held across pause must be released and pressed fresh after resume (no ghost shots). Blur, visibility loss and disconnect drop pad keys, cancel pending charges without firing and clear the pad stick; neutral input is required after blur/reset before acting again. `clearHeld()` clears pad stick and per-source holds.
- UI/docs: added Vietnamese gamepad mapping to `README.md` and compact controller rows to `PauseMenu.tsx` help; updated `docs/architecture.md` AD-8 with gamepad polling/mapping/precedence/cleanup.
- `check-duel.mjs` adds deterministic mock-`navigator.getGamepads` checks (saving/restoring the property descriptor; fake standard pads; explicit timestamps) for absent/throwing APIs, non-standard/disconnected pads, stick dead zone/analog magnitude/diagonal/sprint/no-aim/touch precedence, D-pad aim edges, A charge/release/single-commit/double-tap low, B pass, X tackle-vs-loft/set-piece, Y switch, LB through, RB+A curl, RT sprint, Start/paused behavior and no-ghost resume, blur/visibility cleanup, disconnect charge/stick cancellation and simultaneous keyboard+pad holds. Summary line: `Gamepad input checks passed {...}`.
- Version **0.42.0** (originally numbered 0.39.0 on v0.38.0) synced in `package.json`, both root `package-lock.json` entries and `index.html`; `@opencode-ai/sdk` entries preserved. No simulation/balance changes: targeted 5v5 normal scripted `75% (4.8–2.4) e3e349f3` and run-in matrix `45/30/35/0/15/0%` are byte-for-byte identical to v0.38.0. Build, lint (full + scoped), `check-duel.mjs`, `keeper-arena.mjs` (normal/easy/hard seed 1729), `keeper-scenes.mjs` and `browser-check.mjs` (all 26 checks, no errors) pass.

## v0.41.1 · Frame-rate independent player movement (P1)

Originally numbered 0.39.2 on v0.39.1; merged after v0.41.0 as 0.41.1.

- Fixed the P1-08 integration gap: `MovementSystem.updateMovement` now advances position with trapezoidal integration (`0.5 * (v_old + v_new) * dt`) after limiting the velocity change, and `updateTackle` integrates the slide speed curve `10 * max(0, 1 - (t/0.5)^2)` trapezoidally over `[t, t + dt]` along the fixed facing. Steady speeds stay 6.4 m/s walking / 9.2 m/s sprinting, acceleration/deceleration/plant-foot 2.6 m/s cap and facing rotation `1 - exp(-16 * dt)` are unchanged; tackle/follow-through/stun timings are unchanged.
- Kept the gameplay sequence parity after the integration fix: `ChibiPlayer.tsx` and `match-sim.mjs` publish `gameRuntime.playerVelocity` from the movement state's velocity instead of the old `displacement / dt` shortcut (the old semi-implicit integrator made those identical), so ball-touch prediction behaves as before. (`ChibiPlayer.tsx` also drops the now-unneeded pre-movement position snapshot for that calculation.)
- `SquadRestarts.takeHandoff()` now clamps the human restart handoff inside the active pitch minus the player radius, and `BallStep` passes its bounds to `startRestart(r, bounds)`; red line/corner takers are no longer placed outside the fence before the restart resolves (P1-09).
- Measured P1-08 sequence (2 s: walk ramp, sprint ramp, 0.2 s turn, 0.3 s turn back, 0.5 s slide) at 30/60/120 FPS from an unclamped start: walk and sprint steady speed spread 0, slide peak speed spread 0, final position difference **0.0163 m** (30 vs 120 FPS) and **0.0055 m** (60 vs 120 FPS), versus the audit baseline of about 0.114 m sprint / 0.122 m slide / 0.113 m mixed (> the 0.10 m limit).
- Added deterministic P1 checks to `check-duel.mjs` (no wall clock/RNG, fresh `MovementState`, Rapier worlds freed): P1-01 keyboard/opposite-cancel/diagonal/analog stick; P1-02 speeds, ball-control cap and plant-foot cut; P1-03 acceleration/stop responsiveness at 30/60/120 FPS; P1-04 facing rotation formula and convergence; P1-05 corner/direction/FPS bounds and finite positions; P1-06 separation 0.72 m, tangential slide, boundary clamp cases and tackle skip; P1-07 slide curve/straight line/no-steer, reach/cone/time/height boundaries, `strikeBall` 6 m/s along facing, durations and stun; P1-08 scripted 2 s comparison; P1-09 restart exclusions sizes 1–5, both-team handoff legality and corner/fence conflict revert. Summary line: `Player movement precision checks passed {...}`.
- Balance before (v0.38.0 base, 20 seeds from seed 1) and after (v0.38.1; all exits 0; deterministic trajectories shift because accurate integration changes path timing):

  | Mode / scripted player | v0.38.0 before | v0.38.1 after | Delta |
  |---|---|---|---|
  | Run-in 3v3 normal | 45% (2.8–1.9) `290c27aa` | 40% (2.7–2.7) `818fdb1e` | −5 pp |
  | Run-in 3v3 hard | 30% (2.6–3.5) `1cfebbd9` | 30% (2.9–3.6) `187f6b38` | 0 pp |
  | Run-in 4v4 normal | 35% (4.3–4.3) `6bdd97fc` | 35% (4.0–5.0) `a00aa4b1` | 0 pp |
  | Run-in 4v4 hard | 0% (1.6–6.2) `3f118ca2` | 0% (1.3–8.1) `032261e6` | 0 pp |
  | Run-in 5v5 normal | 15% (1.7–2.9) `ab6ecd2b` | 30% (1.9–2.9) `33441aae` | +15 pp |
  | Run-in 5v5 hard | 0% (1.2–5.2) `b9596b3b` | 0% (1.0–5.2) `25ae35e2` | 0 pp |
  | Scripted 5v5 normal | 75% (4.8–2.4) `e3e349f3` | 60% (5.0–2.5) `07be35d0` | −15 pp |

  All run-ins remain ≤40% (under the 50% G-05 ceiling) and no row moves by more than 15 pp from the v0.38.0 baseline; the 5v5 normal run-in (+15 pp) and scripted normal (−15 pp) sit exactly at the 15 pp boundary after deterministic trajectory divergence.
- `npm run build`, `npm run lint` (full and scoped), `node check-duel.mjs`, `node keeper-arena.mjs` (normal/easy/hard seed 1729), `node keeper-scenes.mjs` and `node browser-check.mjs` (all 26 checks incl. upstream theme, F1–F4 and goal cinematics; no console errors) pass. Version synced to 0.38.1 in `package.json`, root `package-lock.json` entries and `index.html`; `@opencode-ai/sdk` preserved.
- 5v5 on Vừa eased after this change: blue chases the ball at 6.3 m/s instead of 6.8 (Dễ 5.8). Scripted player, seeds 7001–7160: 55% wins (4.8–3.3) before, 79% (5.7–1.9) after, main 78%. Run-in, seeds 7001–7080: 16% before, 29% after. Other sizes and levels are unchanged.

## v0.41.0 · Goalkeeper dive and distribution polish

- Keeper dives and jump catches now carry a stronger airborne arc: shoulders, arms and legs scissor toward the ball while the commit and contact poses stay on then-established collision path.
- Clean catches are cushioned and cradled onto the landing side while the ball is dead; recovery unwinds the chest and brings the gloves back up.
- Keeper kick deliveries use a smoother bounded wind-up arc, and arm deliveries add a post-release follow-through sweep without changing release velocity or origin.
- Keeper scene checks now split metre and radian channels and sample post-release follow-through.

## v0.40.0 · Smoother footwork and strikes

- Refined outfield strides, shot wind-up and follow-through, and the shorter inside-foot pass.
- Ball contact timing, movement speeds, and controls are unchanged.

## v0.39.1 · A ball you can see on a phone

Physics, rules, AI, camera and controls are unchanged.

- On a small screen the ball is drawn larger so that it stays about 12 CSS pixels across, at most 1.6 times its size. On an 844×390 screen the ball at the far line grows from about 7 to 11.5 pixels. Only the drawing changes: touches, saves and goals use the same 0.17 m ball.
- A window where the ball already has 12 pixels, such as 1440×900 or a 1280×800 match, looks as before.

## v0.39.0 · The special shot (NỘ)

- A gauge named NỘ fills as red plays: shot +6, tackle won +12, goal +10, goal conceded +15, and 0.6 for each second on the ball. A new match starts empty; shooting practice is always full; the five-shot challenge has none.
- With the gauge full and the ball in the other half, X (or the round NỘ button on touch screens) freezes play for 0.95 s for a close-up of the shooter with speed lines, the player’s name and the name of the move, then the kick. It goes into a corner 1.45 times as fast as the hardest normal shot and almost always scores. With the aim in the middle it picks the corner farther from the blue keeper. A goal from it plays the goal cinematic as usual.
- On a phone held sideways the gauge sits under the score board, so it does not cover the red goalkeeper.
- The shot has a bigger, hotter trail and burst, and a rising synth stab.
- Without X, rules and match results are unchanged.

## v0.38.0 · Integrated feedback sprint (F1–F4) on v0.37.1

Built on upstream **v0.37.1** (notebook/comic panels, Grandstander lettering, sports-anime players and faces, lower camera and worn sunny pitch, share picture and clear end cards). This release integrates the complete product-owner feedback sprint **F1–F4** with that visual redesign; all F1–F4 features, HUD/nameplate additions and tests are preserved. Version **0.38.0** syncs `package.json`, both root `package-lock.json` entries and the `index.html` title; the pre-existing `@opencode-ai/sdk` entries are preserved.

### F1 · Goalkeeper reflex speed and smoothness

- Goalkeeper reaction windows are more than twice as fast as v0.34.0: easy 0.09–0.20 s, normal 0.06–0.135 s, hard 0.03–0.07 s (was 0.30–0.45 / 0.20–0.32 / 0.14–0.24 s). At seed 1729 `keeper-arena.mjs` mean reaction is easy 148.7 ms, normal 101.2 ms and hard 50 ms (was 367 / 266 / 183 ms).
- Preparation drops to 0.05 s with up to 0.30 s of split-step anticipation before push-off so late reactions still land on the predicted contact time; base landing + recovery is 0.60 s (landing 0.20 s, recovery 0.40 s).
- More agile footwork: shuffle 3.2 (was 2.75), sprint 5.8 (was 5.1), acceleration 19 (was 16), retreat 2.2 and turn 4.6, with alternating steps, foot lift, weight bank and arm counterbalance instead of a gliding mannequin.
- No more statue on angled or late on-target shots: the keeper commits immediately when the reaction ends and, for late balls inside full physical diving reach, uses a desperate visible save/dive toward the intercepted depth crossing. Wide, off-target and impossible shots still produce zero attempts (arena case 9/wide invariants); controlled dribbles stay on close-down footwork instead of locking into a failed spread block. Vision no longer turns the first strike into a fake deflection acceleration or scans twice into NaN velocities, and the chip read now ignores fast rising shots.
- Natural motion: damped forward/lateral/stride/scoop out of saves (the commit reset is removed), bank/pitch lean, idle breathing, split-step coil, dive arc with lead-arm whip/off-arm balance/scissor legs, cushioned landing compression, push-up recovery, damped yaw and continuous follow-through/hold blends.
- `keeper-arena.mjs` reports and asserts pose continuity and save-plan timings; `check-duel.mjs` adds a deterministic 60 FPS continuity suite; `keeper-scenes.mjs` runs a 260-scene shot grid across both goals/keepers and easy/hard spot checks plus all nine save techniques, footwork directions, five distributions, hold timeout, rebound, 2v2–5v5, 1v1, challenge/shooting practice and cup profiles, with naturalness and continuity assertions.
- Physical honesty preserved: contacts still come only from real Rapier contacts, no fake saves or teleports. Targeted 5v5 normal scripted balance was 70% wins (score 4.6–3.1, seeds 1–20) at F1; run-in-only 3v3 normal was 35% wins (2.5–2.4), and the check-duel 3v3 run-in gate stays under 50%.

### F2 · Control the goalkeeper while holding the ball

- In matches with keepers (2v2–5v5), when the red keeper holds the ball (`keeper` / `clearance` restart) arrow keys or the touch stick move the keeper directly over the pitch and own half, while the outfield human avatar stays parked. Blue keeper AI, 1v1, the challenge and shooting practice are unchanged.
- Carry tuning lives in `KEEPER_CARRY_CONFIG` (`GameConfig.ts`): 3.6 m/s, 18 m/s² acceleration, 30 m/s² quick stop, own-half/goal-line/touchline margins, normalized diagonals, movement-facing yaw and the existing carried walking/side-shuffle gait (stride, foot lift, bank/pitch, continuity).
- For the human-carried red keeper the held ball follows the hands closely (`holdOffset 0.01 m`, `holdFollow 120`; measured error ≤ 0.025 m while moving) and release/timeout positions use the keeper's current spot instead of the original restart coordinate; the blue AI keeper keeps its previous hold placement and smoothing so its distribution stays unchanged. `Squad.aimRestart` accepts the current origin for ring selection, pass angle and delivery range (`roll`/`ground`/`underarm`/`overarm`/`punt`).
- Distribution keeps S and D charge/release (short pass and long throw/punt) and A/W's existing keeper-restart lob/through rules; releasing commits once through `strikeBall`, emits the `kick` event and resumes `playing`, after which the human regains the outfield player. Release clears both `HOLDING_BALL` and `DISTRIBUTION` to `READY` before any incoming shot/rebound is read, and `commit()` refuses to lock the keeper unless the `PREPARE_SAVE` transition is legal, so a close deflection after a throw cannot freeze the keeper. A holder who collected the ball shallower than the carry margin stays put and can only walk out. The 4 s limit still turns over to an indirect opponent restart from the current ball position, and the keeper cannot be tackled while holding.
- Pause/blur clears held keys, stick and charge (`InputManager.clearHeld()`); the HUD and touch UI show keeper `#1` and Vietnamese hints for moving and distributing (`S chuyền` / `D ném xa`, touch D labelled `NÉM XA`).
- `check-duel.mjs` gains deterministic keeper-hold control checks (all directions, clamps, ball attachment, gait naturalness, 3v3 touch stick + S/D from moved spots, timeout turnover, scripted release, pause clearing) and the old red-keeper auto-advance assertion is updated to the new stationary-without-input/controlled movement behavior. `keeper-arena.mjs` and `keeper-scenes.mjs` keep passing.

### F3 · Player names and scorer attribution

- `src/game/core/Roster.ts` is the single source of truth for both teams and shirt numbers `{1, 4, 7, 9, 10}` (keepers are `#1`): invented Vietnamese names with full diacritics, unique across the ten players, plus `playerName(team, number)` with a safe `Cầu thủ #n` fallback and `playerTag` (`#10 · TUẤN`).
- Procedural canvas-sprite nameplates above every outfield player and both keepers (`NameTag.tsx`), drawn in code as dark inked pills with a team-coloured rim and warm cream uppercase `#number · NAME` text. Plates follow movement, shirt swaps/handoffs, keeper rig root position and dives, scale to a readable screen height on desktop and phone landscape, render above geometry (`depthTest: false`, renderOrder 12), hide during the F4 goal cinematic and dispose their CanvasTexture/SpriteMaterial on unmount. No new images, fonts, or dependencies.
- HUD controlled-player card shows `#number · NAME` (updating on Q switching and red keeper holds `#1 · BẢO`); TouchMatch shows the controlled name in the score bar and keeper `#1 · BẢO` during keeper restarts; desktop result banner and `GoalMoment` show the scorer (`#number NAME`, with `Phản lưới ·` for own goals). Vietnamese diacritics are preserved through uppercase labels, inside the upstream notebook/comic theme classes.
- Match stores `scorer: { team, number, ownGoal, name } | null` in `MatchState`. `BallStep`/`Squad` track the signed last touch id (`team * shirt number`; human uses the controlled number, keepers are `#1`, non-player bodies do not overwrite it); `score(result, goalZ, touchId?)` and `judgeBall` use it to attribute goals and own goals, with a deterministic scoring-team `#10` fallback when no touch is known. Scorer is kept during the result phase and cleared on reset/new play/startMatch/save/miss. Only `Match.ts` writes the store.
- `check-duel.mjs` adds deterministic roster/scorer tests (all ten entries, uniqueness, diacritics, fallback, human/AI/blue/own/keeper goals, direct-score fallback, save/miss/reset clears, `BallStep` touch-name mapping); `browser-check.mjs` adds HUD/nameplate/scorer-name checks and nameplate screenshots.

### F4 · Cinematic goal celebrations

- Match goal results last **2.8 s** (`celebrationDuration()` for size > 0, including cup and 1v1); shooting practice and the 5-shot challenge keep **1.65 s**. Read-only `celebrationDuration()`, `celebrationElapsed()` and `celebrationProgress()` helpers are driven by Match's game-time clock; `Match.tick` does not advance while paused. Clock stays frozen in result, players stay locked/celebrating, R/reset still works early, and kickoff/cup golden-goal/full-time flows are unchanged.
- Pure-TS `GoalCamera` controller: 0–0.8 s pitch-side close-up at the goal corner tracking the real ball once it is inside the goal (or predicted `netImpact` while in flight), with faster push-in, zoom, decaying deterministic shake and symmetrical mirroring for both goals; 0.8 s–end hero framing targets the scorer (human via `gameRuntime.playerPosition`, AI red/blue via `fieldPlayers` numbers, keepers via keeper positions, goalmouth/ball fallback), all poses grounded/sanitised inside pitch bounds using the active pitch (`pitchFor(DEFAULT_PITCH, size)`, so 1v1 frames the small goal); last 0.45 s blends back to the broadcast pose and an early R/reset eases back over 0.22 s instead of snapping. Reduced motion returns the broadcast framing; the controller only reads scene snapshots. The controller uses the upstream lower-camera `CAMERA_CONFIG` values where it returns to broadcast.
- `GoalMoment.tsx` + `index.css` implement the anime goal cinematic: impact layer relies on the real 3D net/ripple (no generic CSS net sheet), a dark vignette/dim with a clear centre, a localized impact ring and radial manga speed lines whose centre (`--burst-x/y`) is the projected ball/impact screen point written by `SidelineCamera` (`gameRuntime.goalFocusX/Y`), plus white/cyan/gold sparks, a short flash and subtle shake; hero layer keeps the skewed team-coloured ribbon with thick-ink cel-shaded “VÀO!!!” title, halftone wedge, rotating football and cream scorer card (coloured number box, scorer name, “Ghi bàn” / “Phản lưới”, team/cup name and score pill). Layout fits 1280×800 and phone landscape 844×390; CSS/SVG only, zero new image/font/dependency cost and no WebGL draws. Upstream's obsolete goal splash/card markup is superseded by this F4 overlay; upstream `ComicBursts` and related comic effects remain active for shots, saves, posts, tackles and slides, and are suppressed during the goal cinematic to avoid double-rendering.
- During a match goal result the standard HUD/touch chrome (scoreboard, top buttons, mode options, controlled card, radar/help text, touch pad) and all in-world `NameTag` sprites hide so the hero frame shows only the ribbon/card and celebrating player (PauseMenu/TouchPauseMenu stay functional when paused); `GoalMoment` uses Match elapsed via a DOM RAF loop (no per-frame React state), keeps `role="status"`, adds `aria-live`/`aria-label` and `sr-only` Vietnamese team/scorer/score text (including own-goal wording). Pause freezes Match time, physics, camera, RAF overlay and ambient CSS animations (`data-paused`, `--goal-play`, `animation-play-state`); `prefers-reduced-motion: reduce` is followed live via `matchMedia` change events in both `SidelineCamera` and `GoalMoment`, skips the camera cut/impact/shake and shows a calm fading title/card.
- Result-duration independence: `Goalkeeper.tsx` and `match-sim.mjs` skip `KeeperMotion.update` while `playStopped()` (result/fullTime) so keeper state, pose, position, fatigue and timers freeze for the whole result, and `KeeperMotion.resetForKickoff()` sets a canonical ready stance/position on the first frame of every kickoff restart without logging an invalid transition. `check-duel.mjs` proves frozen keeper state and identical kickoff conditions for 1.65 s vs 2.8 s results, and adds deterministic GoalCamera real-ball/impact tracking, projected-focus framing, 1v1 small-goal and partial-scene tests.
- `browser-check.mjs` stages a match goal through the real Rapier ball (`window.__sanPhuiBallBody` dev hook, close-range corner shot judged by `BallStep`/`judgeBall`), asserts the rendered ball is physically inside the goal with real `netImpact` data, captures impact/hero/phone/blue-own-goal/reduced screenshots, verifies HUD/nameplate hiding, pause freeze, projected burst vars, live reduced-motion emulation and clearing, and restores a clean unpaused state.
- Balance after integration (`check-balance.mjs`, 20 seeds from seed 1, all exit 0; upstream visual changes do not touch simulation). Cycle 1 (no freeze) had regressed to 4v4 normal run-in 55% and 3v3 normal 50% because result length changed keeper recovery; both are now independent of result length:

  | Scripted player / mode | F3 baseline | v0.38.0 (freeze + kickoff reset) | Delta |
  |---|---|---|---|
  | Run-in 3v3 normal | 35% (2.5–2.4) | 45% (2.8–1.9) `290c27aa` | +10 pp |
  | Run-in 3v3 hard | 25% | 30% (2.6–3.5) `1cfebbd9` | +5 pp |
  | Run-in 4v4 normal | 35% | 35% (4.3–4.3) `6bdd97fc` | 0 pp |
  | Run-in 4v4 hard | 0% | 0% (1.6–6.2) `3f118ca2` | 0 pp |
  | Run-in 5v5 normal | 10% | 15% (1.7–2.9) `ab6ecd2b` | +5 pp |
  | Run-in 5v5 hard | 5% | 0% (1.2–5.2) `b9596b3b` | −5 pp |
  | Scripted 5v5 normal | 70% (65% in F2/F3) | 75% (4.8–2.4) `e3e349f3` | +5 pp vs 70% / +10 pp vs F2–F3 |

  All run-in rows stay at or below the 50% G-05 ceiling and within 15 percentage points of the F3 baseline; the scripted 5v5 normal player remains inside 0–100% and within 15 pp of both recorded baselines.

## v0.37.1 · New share picture and clear end cards

Rules, physics, AI, camera and controls are unchanged.

- The share picture shows the anime street: red 10 shooting at goal under the SÂN PHỦI title. Its address carries the version, so chat apps fetch it again, and it has an image description.
- The page title names the afternoon match.
- With a mouse and keyboard, the challenge and full-time cards no longer cover the mode bar or the score. On windows up to 500 px tall they put the result and the buttons side by side. Touch screens are unchanged.

## v0.37.0 · Lower camera and a worn, sunny pitch

Rules, physics, AI, controls and match results are unchanged.

- The camera sits lower and closer (height 5.4 m, 15.8 m back, fov 42), so players are bigger and faces show. It follows further towards the near side, so a ball on that touchline stays above the radar and key help, and stops 1 m towards the far side, so near players never stand against the lens. In matches it also stops 10.5 m towards either goal line, so the side yards stay small.
- The pitch is worn like a loved neighbourhood one: sandy patches in the goal mouths, at the centre spot and along the busy paths, grass tufts, and larger sun and shade patches.
- Lower houses and one gap open the sky, with big warm clouds behind. Leaves of near-side trees frame the top of the picture.
- A row of hand-painted boards with neighbourhood lines stands at the foot of the far fence, and grass tufts and wild flowers grow along the near edge.
- The two near floodlight towers stand further out, clear of the closer camera at the corners.

## v0.36.0 · Sports-anime players

- Players are redrawn in a sports-anime style: about five heads tall, slim long legs, a real neck, loose sleeves, wide shorts and slim boots.
- New faces with sharp lash lines, tall layered eyes, slanted brows and a pointed chin, in seven expressions.
- Every named player has a new hairstyle of a few large locks with one band of light: swept spikes with a crimson streak (red 10), a high knot and tail with a silver streak (blue 10), bowl, side sweep, crop in a headband, bob, curls and a shaggy cut with teal tips.
- Characters have one crisp step of shadow and a finer ink line. New ready stance, sprint, kick and three goal celebrations. Kick and tackle timing is unchanged.
- The neighbours share the new faces, about four heads tall.
- Keeper saves are unchanged: the joints that drive the contact zones did not move.

## v0.35.0 · Notebook panels and comic effects

Fourth step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI, camera, wording and keys are unchanged.

- Panels look like school things drawn in the street's ink: a wooden chalkboard for the score and radar, torn squared notebook paper for menus and messages, brush-stroke buttons, and end cards marked like a school test with the score circled in red.
- Lettering is Grandstander. Big messages are slanted on a torn brush strip in the team colour. Key help is round dark keys with outlined words.
- The goal splash slams in with speed lines at the screen edge. A goal against droops in blue under gloom lines.
- Shot effects are flat and ink-edged. Hard shots, saves, the post and won tackles throw sharp strokes, and slides raise dust. Reduced motion shows none of them.
- Before kickoff on a wide screen the mode and difficulty bar sits in the top row, clear of the street's banner and signs.

## v0.34.0 · Goalkeeper dives that reach the corner

- Goalkeepers now use an explicit save state machine with preparation, committed low/high dives, landing, ground recovery, holding and distribution. A committed save locks locomotion and always finishes landing and recovery before the next action.
- Dives are posed through the pelvis, spine, arms, legs and head while the root stays upright; the torso capsule follows the animated spine and the glove, forearm, leg, boot and chest proxies follow the same skeleton.
- Shot reading now predicts interception with gravity, bounces, scripted curve, angular spin and Coulomb ground friction in keeper-local coordinates. Standing, low, jump, spread, parry and low/high dive saves are chosen from timed reach, height and ball speed rules.
- Tunable save settings live in `KeeperConfig.ts` and derive from character scale, character height, goal dimensions and ball physics. The `?keeperDebug` overlay shows states, clips, progress, decisions, rejected actions, trajectory, interception and collider volumes, and logs state transitions only when they change.
- Extended the seeded keeper arena to 14 scenarios covering low/high corners both sides, central chest and ground shots, close-range 1v1, parry, unreachable and wide shots, rebounds, repositioning, late contacts and outside-area blocks.

## v0.33.0 · Reading the shot

- Both keepers read shooting angles, cover and loose balls, with difficulty-dependent reactions and committed saves.
- Added bone-driven contact zones, low and high saves, spread blocks, handling outcomes and recovery. Proximity alone no longer takes possession.
- Added outlet selection, animated distribution, a development overlay and a seeded goalkeeper test arena.

## v0.32.0 · Goalkeeper movement and power shots

- Both keepers close down attackers, crouch for low balls, jump for high shots and gather manageable glove contacts. Hard rebounds stay live.
- Keepers carry the ball forward before releasing it. Aim with the arrows and use S for a pass or D for a longer throw.
- Shots charged to at least 65% trigger a shock ring and team-coloured speed lines. Reduced motion suppresses the extra burst.
- The goal net absorbs the ball and stretches around the impact. A team-coloured banner shows the scorer's team and updated score on desktop and touch screens.

## v0.31.0 · A painted neighbourhood

Third step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- The houses are painted in code: yellow and pastel plaster with stains and worn patches, green louvred shutters, folding iron gates, flower grilles, breeze-block vents, house numbers and meters. Balconies, washing, bougainvillea, awnings, old tiled and tin roofs keep their shape.
- A bánh mì cart and a pavement café with low stools, and hand-lettered signs with invented shop names, one big line each.
- Rounded, outlined stools, tables and benches around the pitch, and a near pavement with painted joints, stains and fallen leaves.
- Trees, potted plants, banana plants and areca palms are painted leaf cut-outs.
- Eighteen neighbours in the players' style stand and sit behind the fence. They idle, and hop with raised arms after either side scores.
- A 5v5 kickoff went from about 104 draw calls and 196,000 triangles to about 93 and 180,000.

## v0.30.0 · Players with faces

Second step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- New semi-chibi players: big heads, chunky boots and gloves, seven hairstyles, four skin tones and an ink outline, which the ball has too. A player always looks the same for their team and number.
- Faces follow the match: focused, straining, joy, dismay, pain and blinking.
- Livelier movement: a wind-up and follow-through on kicks and passes, a low slide, a bouncy run, three goal celebrations and a slumped pose for the team that conceded. Action timing is unchanged.
- Each player is one skinned mesh: a 5v5 kickoff went from about 345 draw calls and 227,000 triangles to about 104 and 196,000.

## v0.29.0 · A cartoon afternoon

First step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- The night match is now a late afternoon: a warm sun, violet shade and a painted sky with clouds.
- Cel shading for the scenery, players, crowd and ball. The floodlight towers stay, switched off.
- Painted turf with mowing stripes and leaf shade that sways slightly. With reduced motion it stays still.
- Rounder tree crowns, and the crowd wears pastels so the shirts stand out.
- The camera is lower, at the touchline (18 degrees down instead of about 27). It stops short of the near side, so the pitch keeps filling the screen, and the near fence is a low rail.
- Static scenery is merged after loading: a 5v5 kickoff went from 1,579 to about 345 draw calls. Triangles went from 194,000 to about 227,000.

## v0.28.1 · The blue keeper holds a dribbled ball

- In 2v2 to 5v5, the blue keeper now takes a low ball within 0.75 m, whether you are dribbling it or it is rolling slowly, then throws it out. A struck ball is still saved only by contact.
- A sprint with the ball no longer makes the blue keeper dive early. The dive starts once the ball is struck.
- Before, a player who never shot and only ran the ball in won 93, 100 and 87% of 3v3 matches on Dễ, Vừa and Khó. In the same test it now wins about 53, 20 and 9%.
- Some goals of the scripted shooting player were run-ins too, so it now wins less in places: 4v4 Khó about 5% instead of 12%.
- Shooting practice, 1v1, the challenge and the red keeper are unchanged.
- Measured with `check-balance.mjs`. Nobody has played this by hand.

## v0.28.0 · 3v3 matches by touch

- On a touch device, `Đá trận 3v3` in the pause menu or on the challenge end card starts a match. `Chơi 5 cú sút` in the pause menu goes back.
- A stick on the left moves and aims: a light push keeps the ball close, a full push sprints, and up or down aims the shot. Buttons are `Chuyền`, `SÚT`, `Xoạc / Bổng` and `Đổi người`.
- Pausing, full time, a hidden page and a rotated screen let go of the stick and buttons. A hidden page also pauses the match.
- On narrow screens the match camera zooms out to keep more of the pitch in view.
- Portrait works; the first kickoff suggests turning the phone.
- Out of scope for touch: 1v1, 2v2, 4v4, 5v5, shooting practice, through balls, curl and low shots.
- No real phone has been tested. Speed and feel are unknown until one is.

## v0.27.5 · A Khó level that can be won

- Khó in 3v3, 4v4 and 5v5 now closes down the ball with one player instead of two. In 5v5, including the cup final, blue also pushes the ball further ahead when dribbling.
- Blue on Khó runs, reads, shoots and keeps goal as before. Dễ, Vừa, 1v1 and 2v2 are unchanged.
- Tuned with a scripted player in `check-balance.mjs`. Nobody has played these levels by hand.

## v0.27.4 · Pause and messages with a keyboard or a screen reader

- On a computer, opening the pause screen focuses `Tiếp tục`, so Enter resumes. The buttons behind the dialog cannot be reached.
- Choosing a level in the pause screen keeps the focus on it.
- The message area is for goals, restarts and results. The restart seconds, key hints and power bar are no longer part of it.
- Desktop buttons show an outline when focused from the keyboard.
- Touch screens are unchanged.

## v0.27.3 · Whole matches in the tests

Apart from the fix below, the game plays as it did.

- The ball rules (goals, restarts, touches, the red keeper’s hold and the missed-shot timer) moved from the `Football` component to `src/game/systems/BallStep.ts`, unchanged.
- `match-sim.mjs` plays whole matches without a browser, with goal posts, both keepers and their gloves, a scripted red player and a fixed seed.
- `check-duel.mjs` now plays every team size at every level to full time, and checks kickoffs, late restarts, the keeper’s hold and the challenge through the real ball rules.
- Fixed: after switching between the cup and 5v5, a teammate could be taken for you, and your kickoff was whistled as a second touch.

## v0.27.2 · Passes reach the ringed teammate

- A high pass (A) in open play is weighted to the ringed teammate, who runs to where it comes down. Before, it always flew about 12 m.
- On a red kick-in or corner, the arrows choose who is ringed, and S, A and W pass to that teammate. D still follows the arrows.
- A short high pass is slower than before, so blue can cut it out more easily.
- 1v1, 2v2, the challenge and blue's passes are unchanged.

## v0.27.1 · No model rebuilds during play

- A player model is built once per team and shirt number. Switching to a teammate no longer rebuilds two models in the middle of play.
- Face parts, hair locks, elbows and knees use coarser spheres: a player has at most 7,366 triangles, down from 14,710.
- Players look the same at the camera distance of the game.

## v0.27.0 · The neighbourhood cup

- `Giải khu phố` is a run of three 5v5 matches against Hẻm 47 FC (easy), Cà Phê Cóc FC (normal) and Xưởng Gỗ FC (hard). A win moves on, a loss repeats the match, and winning all three makes you champion.
- A cup match that is level at 0:00 goes on until the next goal. Ordinary matches still end as draws.
- The next match is saved in the browser at full time, so a reload keeps your wins.
- The cup sets the opponent's level and leaves your own difficulty choice unchanged.
- The cup needs a keyboard, so touch devices do not offer it.

## v0.26.0 · Small goals in 1v1

- 1v1 is now `1v1 gôn tôm`, with goals 1.6 m wide and 1.2 m high.
- In 1v1 the shot goes where the player faces. Nothing corrects the aim, and keys 1, 2 and 3 do not matter there.
- Blue aims at the small posts.
- Kicking off with D in 1v1 is a short tap, because the goal is empty.
- Other modes are unchanged.

## v0.25.0 · Challenge a friend

- After a perfect 10 the five-shot challenge goes on until the first shot that misses the marked corner. The keeper gets better with each bonus shot.
- On a touch screen, the good power range on the bar is narrower during bonus shots.
- `THÁCH BẠN BÈ` on the end card shares a link with your score. If the browser cannot share, the link is copied, or shown so you can copy it by hand.
- A friend's link opens the challenge with their score as the target. The end card says who won, and `Thử lại` keeps the target.
- The challenge now uses normal shots only and the same keeper at every difficulty level, so scores can be compared. Curl (Z + D) and low shots (D twice) still work in matches and shooting practice.
- The best score can go above 10. It is saved during the bonus run too.
- Links to the game show a title, a description and a picture.

## v0.24.0 · The five-shot challenge by touch

- On a touch device the game opens in the five-shot challenge. Tap `Trái`, `Giữa` or `Phải` to aim, then hold `SÚT` and release to shoot.
- The touch screen marks the corner to aim for, shows the good power range and says when a shot was too soft or too hard. The end card announces a new record.
- If the phone interrupts a touch or hides the page, the shot is dropped and the attempt is not used.
- On narrow screens the challenge camera zooms out until the player, the ball and both posts fit.
- The page shows `Đang vào sân…` until the pitch is drawn. If the game cannot load, the browser has no 3D or the graphics stop, it says so and offers a reload.
- Sound resumes after a phone call or another interruption.
- Add `?fps` to the address to show the median and 95th percentile frame time.
- Matches and shooting practice still need a keyboard. Touch was not tested on real phones for this entry.

## v0.23.0 · Three real difficulty levels

- Blue is faster at every level and runs to where the ball is going. Before, a sprinting player could simply outrun it.
- **Dễ** forgives mistakes, **Vừa** is a contest, and on **Khó** two blue players close down the ball together.
- Blue is harder to read: it varies when it shoots, which corner it picks, who it passes to and when it dribbles. Every level now looks for open space.
- In 1v1, blue chases faster and shoots from further out, because there is no goalkeeper.
- Red teammates also run faster. They play the same at every level.
- After you win a tackle, no other player can take the ball for 0.8 seconds. Before, a second opponent could take it at once.
- The blue keeper no longer throws to a teammate inside its own area, which could be retaken for ever.

## v0.22.0 · Defending restarts and match presentation

- Move with the arrow keys while the opposition prepares a kickoff, kick-in or corner. The player stays outside the required distance.
- Hold S, A or W on kick-ins and corners to charge a pass. Release the key to play the ball. The HUD shows the power and highlights a teammate.
- Smoothed diagonal acceleration, turns and transitions between running animations. The camera looks ahead on passes.
- Added a pitch radar, a marker above the selected player, turf texture, new player details and animated spectators.
- Added a five-shot challenge with alternating targets, two points for a goal on the correct side, one for other goals and a local best score.
- Added a post impact sound, net movement and team celebrations after goals.
- Enabled mode and difficulty selection from the pause screen and after the final whistle.
- Aligned the centre circle and penalty markings with the match rules.

## v0.21.0 · Shot power, through balls and set pieces

- Hold E to sprint. Press W to play a through ball ahead of a teammate.
- Shots automatically target the opposing goal. Hold D to control power and height. Hold Z with D for curl or tap D twice for a low drive.
- Ground passes travel faster. Hold S to adjust the strength of a kick-in or corner while teammates run into space and defenders mark them.
- The whole ball must clear the outer edge of the line. A rebound off the post stays in play, and contact with the home keeper's body no longer triggers a throw.

## v0.20.0 · Arrow controls, charged passes and shot assistance

- Move and aim with the arrow keys. Press Q without the ball to switch to the teammate marked by the white ring.
- Hold S to charge a ground pass and release to play it. Hold D and release to shoot. The HUD shows the power of the selected action.
- Press A to loft a pass when in possession or slide tackle when defending.
- Aim near the goal to get assistance based on the space between the posts. Use 1, 2 or 3 to target the left side, centre or right side. Shots away from goal keep their chosen direction.
- Added Vercel configuration for the static Vite build.

## v0.19.2 · Project roadmap

- Added a Vietnamese [roadmap](ROADMAP.md) with priorities, reproduction steps and acceptance criteria for pitch markings, match rules, controls and browser performance.
- Linked the roadmap and local startup instructions from the README. This release updates documentation and version metadata.

## v0.19.1 · Continuous integration

- GitHub now runs lint, the build and `check-duel.mjs` on every pull request.

## v0.19.0 · Full-time summary

- The full-time card shows shots and possession for both teams, and how many tackles red won.

## v0.18.0 · Accident protection

- Leaving the game window pauses the match.
- Changing the mode during a match asks first, because it starts again from 0 – 0.
- Pressing R in open play gives the kickoff to blue. Before, red always got it, so R could rescue a lost ball.

## v0.17.0 · Whistle reasons

- When the referee stops play, the message now says why: over 4 seconds, a second touch, a goal that does not count, or a throw touched inside the area.
- Restart hints offer a shot only where a direct goal counts, and mention passing only when there is a teammate to pass to.
- The controls list hides Q and X where they do nothing.

## v0.16.0 · Teammate marker

- With the ball, a blue ring shows which teammate E will pass to. Without it, a white ring shows which teammate X will switch to.

## v0.15.0 · Smarter blue team

- On Normal, blue now dribbles around red players and passes through open gaps, as it already did on Hard.
- On Normal and Hard, a blue defender under pressure clears the ball up the wing instead of losing it in front of goal.
- At every level, a spare blue player stands between the ball and the goal when red attacks.
- In simulated 5v5 matches on Normal, a simple scripted player now wins by about 6 goals instead of 15.

## v0.14.1 · Match fixes

- A ball wedged on top of players now bounces clear. Before, nobody could reach it and the match stood still while the clock ran.
- In 2v2, a restart is a short tap and the taker may play on, as in 1v1. Before, every restart gave the ball away.
- Bots no longer foul themselves by touching their own restart twice.
- Pressing X repeatedly no longer stops blue from playing.
- The controlled player keeps its running animation after a switch.
- A kickoff that brushes its own taker is no longer a foul, and hiding the browser tab no longer uses up the 4-second limit.
- Space can press a focused button.

## v0.14.0 · Pause and how to play

- Press P or Escape, or use the button in the bottom right corner, to pause. The match resumes exactly where it stopped.
- The pause screen lists every control and the house rules in Vietnamese.
- Keys pressed while paused are ignored on return. There is nothing to pause after full time.

## v0.13.0 · Manual player switching

- Press X without the ball to control the teammate nearest the ball. The player you leave becomes a bot in the same place.
- X does nothing while you control the ball, during a restart, or in the middle of a tackle or shot.

## v0.12.0 · Difficulty levels

- Choose Easy, Normal or Hard next to the mode buttons. The change takes effect at once and keeps the score.
- Difficulty changes only the blue team: running speed, stealing distance, shooting and the keeper. Normal plays as before.
- On Hard, blue also dribbles around red players and passes through open gaps.
- `Squad.ts` is split: `SquadRestarts.ts` handles restarts and `Squad.ts` keeps the AI.

## v0.11.1 · Keeper throws and 1v1 restarts

- Keepers now throw over nearby players. Before, running at the blue keeper blocked every throw, and the throw was retaken for ever.
- The blue keeper aims at the teammate with the most space instead of straight down the middle.
- In 1v1, a restart is a short tap and the taker may play the ball again. Before, every restart gave the ball to the opponent.

## v0.11.0 · Sound

- Kicks, saves, goals, restarts and full time now have sound. The cheer for a red goal differs from the groan for a blue goal.
- A sound button in the bottom right corner turns sound off and on. The browser remembers the choice.
- All sounds are synthesised, so there are no audio files. The match emits events and `Sound.ts` listens to them.

## v0.10.0 · Working tackle

- Press Q to slide in the direction you face. A slide that reaches a low ball in front of you wins it, and nearby opponents cannot take it back for 0.8 seconds.
- A missed tackle leaves you on the ground for the rest of its 0.85 seconds. You cannot steer or cancel a slide.
- Q does nothing while you control the ball.
- Player, ball, AI and match rules now run in one fixed order each frame, and every kick, pass, restart and tackle goes through one function.

## v0.9.0 · Match clock, full time and rematch

- Matches from 1v1 to 5v5 last 3 minutes. The clock runs only while the ball is in play and stops for restarts and goal celebrations.
- At full time, play stops and the HUD shows the final score and the winner, or a draw. Press R or the rematch button to start again from 0–0.
- During a match, R still restarts play from the centre and keeps the score and the clock.
- Shooting practice has no clock.

## v0.8.1 · Separate match rules

- Match state, the score and restarts now live in `src/game/systems/Match.ts`, which replaces `Duel.ts`. Gameplay is unchanged.
- Added the architecture document at `docs/architecture.md`.
- `check-duel.mjs` now also checks the transitions between match phases.
- Translated the changelog and code comments into English. In-game text stays in Vietnamese.

## v0.8.0 · Centre kickoffs and ball trails

- From 1v1 to 5v5, the Red team kicks off from the centre spot at the start of a match. After a goal, the team that conceded kicks off. Opponents stand at least 3 m from the centre. Under a house rule, press E to pass back towards your own half by default, WASD to change direction or Space to shoot. A kickoff can score directly.
- Passes leave a short blue trail and shots a longer yellow-orange one. The effect follows the ball's path and does not change the physics.
- Shooting practice keeps its original starting point.

## v0.7.0 · Kick-ins, receiving and shot assistance

- In a match, a ball that fully crosses a sideline is placed where it went out, for the team that did not touch it last. The goal lines have corners and goal clearances. Aim with WASD, then press E or Space to put the ball in play.
- Following the [1998 VFF five-a-side rules](https://vff.org.vn/luat-van-ban/luat-bong-da-5-nguoi-do-uy-ban-the-duc-the-thao-ban-hanh/), a team that takes longer than 4 seconds over a kick-in loses it, and opponents must stay 5 m away. A direct kick-in does not count as a goal. A corner can score directly. A second touch before another player touches the ball gives away an indirect free kick.
- Control switches automatically when a red teammate receives the ball. The HUD shows the shirt number. When the home goalkeeper holds the ball, you choose where to release it.
- Light aim assistance applies within 20° of the direction of the goal. Sideways and backward shots remain free.

## v0.6.0 · Team sizes and matches against AI

- Choose 1v1, 2v2, 3v3, 4v4 or 5v5 on the pitch. Changing mode resets the score. Shooting practice keeps the goalkeeper drill from v0.5.0.
- 1v1 has two outfield players. From 2v2 up, each side has one goalkeeper and the rest are outfield players.
- You control red number 10 and attack to the right. Teammates make runs and receive passes with E. The blue team presses, passes and shoots at the left goal.
- Goals count at both ends. In a match, a rebound off the goalkeeper stays in play.

## v0.5.0 · Dribbling, free shooting and a ball-following camera

### Changes since v0.4.0

- **Dribbling** — The ball stays closer to the feet on turns and slows down when you release the keys. Hold **Z** for close control or **Shift** to push the ball further ahead while sprinting.
- **Free shooting** — The ball follows the WASD direction at the moment you release **Space**, or the direction the player faces when standing still. Previously, shots always went towards the opponent's goal. Keys **1 / 2 / 3** now adjust the shot 6° left, straight or 6° right of the shot direction. A yellow arrow shows the ball's direction before the shot.
- **Ball-following camera** — The view is closer and keeps the horizon steady. The camera zooms in by almost 10% when the player and goalkeeper both close in on the ball, and zooms out by 12% when a pass travels at least 3.5 m and by 17% on a shot. Speed limits and hold times reduce constant changes of framing.
- **Visibility** — The part of the ball hidden behind players or scenery appears as a faded ball.
- **Ends of the pitch** — Added walkways, planters, wooden benches and tea tables with parasols outside the fence. Static details share one mesh and one material.

### Testing

Run `node check-duel.mjs` to check 9 goalkeeper duels, 8 shot directions, 12 dribbling cases and camera motion at a simulated 20, 30, 60 and 120 FPS.

This version is still a 1-on-1 practice mode against a goalkeeper.
