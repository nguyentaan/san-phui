# Goalkeeping in Sân Phủi v0.43.0

Both teams have a goalkeeper in 2v2 through 5v5. Shooting practice and the challenge use the blue keeper alone. In 1v1 the small goals are unguarded.

## Simulation and rendering

Visual glove variants are selected in `Goalkeeper.tsx`: coral for the home keeper and mint/navy for the away keeper. `createKeeper` defaults to coral for existing callers; both variants use identical skeletons, glove centres and collider proxies. Shoulder/elbow/knee skin and neck-to-head blending is render-only.

Since v0.48.3 the gloves hang on `LeftWrist`/`RightWrist` joints (children of the forearms, introduced in `PlayerRig.ts`) and `KeeperRig.pose` flexes them per phase: ready sway, coil, dive reach and arc whip, catch cradle, parry snap, landing cushion, recovery, gather and throw wind-up/follow-through. The physical glove proxy (radius 0.125 at the palm anchor from the forearm matrix) is unchanged, so wrist motion is purely visual and does not change save outcomes.

Since v0.60.0 a distance-driven presentation-only leg solve levels the support sole against the turf for the middle of each step, lifts the swing foot and prevents the trailing boot crossing during a shuffle. It is disabled during committed saves and fades near the ball to preserve the physical contact pose. Distribution uses a planted support leg, distinct ground-pass and punt ankle articulation and post-release wrist accents without moving the sampled ball/hand anchors or changing the release schedule.

Since v0.60.1 the visible keeper uses the shared outfield gait parameters for normal walk/jog/backpedal movement, turning toward travel and bringing the feet under the pelvis instead of moving in a broad triangle. In committed saves the visible glove normal follows the observed ball: shoulder/forearm axial pronation, continuous angle selection, and wrist flexion/deviation limited to an anatomical envelope replace the old wrist's 180-degree roll. Contact proxies remain sampled from the unchanged physical pose; actual glove fingers remain part of the existing mesh rather than a new finger rig.

Each keeper owns a `KeeperMotion` instance. Before each Rapier step, `Goalkeeper.tsx` advances it by the physics timestep, poses the shared field-player skeleton and moves the kinematic collision shapes to the resulting joint positions. `GameRuntime` shares the ball, player observations, keeper positions and hand anchors with the ball rules. React renders the scene while the simulation keeps its timers and movement in mutable objects.

While play is stopped (`result` or `fullTime`), `Goalkeeper.tsx` and `match-sim.mjs` skip `KeeperMotion.update`, so physical keeper state, collision pose, position, fatigue and timers stay frozen for the whole result (2.8 s in matches, 1.65 s in practice/challenge). A detached render-only presentation may finish a locked dive, land and return to ready without writing to the physical keeper or its collision anchors. On the first frame of every kickoff restart, `KeeperMotion.resetForKickoff()` sets a canonical ready stance/position directly (state `READY`, depth 1, lateral 0, lock/reach/action pose cleared) without logging an invalid transition. This keeps kickoff conditions identical regardless of celebration length or a pre-goal dive, and keeps the headless and browser paths aligned.

The pitch uses X along its length, Z across it and Y for height. Red defends `-X` and blue defends `+X`. For team sign `s` (+1 red, -1 blue), the keeper reads depth as `halfLength + s * worldX` and lateral position as `-s * worldZ`. Depth zero is the goal plane. An incoming ball has negative depth velocity at either end. Positive local lateral Z is the keeper's right side, so a dive to the left always has a negative local offset regardless of which end of the pitch is defended.

### Why v0.33 missed real corner shots

The v0.33 keeper committed `diveRight`, landed and recovered while the ball crossed the goal line. The root cause was geometric, not a missing state trigger:

- The lateral dive shift was capped at `0.59 * ability`, so the pelvis stopped short of the corner and the lead glove saturated around `1.3 m` from the goal centre while a real right-corner shot crossed near `1.8 m`.
- The whole character was rolled around the field X axis to fake a dive. That put the lead glove about `0.4 m` below a high ball while the other glove was high but nearly `0.5 m` short in Z.
- Prediction was refreshed at 15 Hz during the reaction and treated a rolling ball too lightly. Real ground shots slow down quickly through Coulomb friction, so the predicted interception point stayed too far and the keeper reached full extension after the ball had passed.
- The reaction delay and old save choice also treated a lateral offset inside `1.02 m` as a standing catch, although the chibi gloves can only cover about `0.62 m` from the pelvis without a step or dive.

v0.34 fixes those causes in the shared systems rather than raising save probability. Standing reach is measured from the rig, a dive gets its range from pelvis shift plus a real overhead arm reach, dives are posed through bones, and the predictor simulates ground friction from the observed spin.

## State machine

`KeeperConfig.ts` defines the states, the legal transition table and `isValidKeeperTransition`. `KeeperMotion.transition` rejects anything outside the table; `invalidTransitions` stays zero in the arena and gameplay checks.

| State | Meaning and allowed next states |
| --- | --- |
| `READY` | Set stance or idle after a save. Goes to `TRACKING`, `POSITIONING`, `PREPARE_SAVE`, `HOLDING_BALL` or `DISTRIBUTION`. |
| `TRACKING` | Reading the ball, shuffling or waiting for a reaction. Goes to `READY`, `POSITIONING`, `PREPARE_SAVE` or `HOLDING_BALL` (loose-ball gather). |
| `POSITIONING` | Closing down, dropping back or rushing a loose ball. Goes to `READY`, `TRACKING`, `PREPARE_SAVE` or `HOLDING_BALL`. |
| `PREPARE_SAVE` | A committed save in its preparation phase. Locomotion is locked. Goes only to one of the save states. |
| `STANDING_CATCH` | Standing chest catch or `lowCatch` scoop (same state, different selected action and pose blend). Goes only to `LANDING`. |
| `JUMP_CATCH` | Vertical interception with both gloves overhead. Goes only to `LANDING`. |
| `SPREAD_BLOCK` | Wide, low block for a close attacker or very little time. Goes only to `LANDING`. |
| `PARRY` | Fast or off-balance ball redirected by a stiff lead arm. Goes only to `LANDING`. |
| `DIVING_LOW_LEFT`, `DIVING_LOW_RIGHT` | Committed low dive. Goes only to `LANDING`. |
| `DIVING_HIGH_LEFT`, `DIVING_HIGH_RIGHT` | Committed high dive. Goes only to `LANDING`. |
| `LANDING` | Absorbing the fall from the save pose. Goes only to `RECOVERY`. |
| `RECOVERY` | Tucking the legs under the body and pushing up. Goes to `READY`, or directly to `HOLDING_BALL` if the keeper has caught the ball. |
| `HOLDING_BALL` | Carrying the ball after a catch. Goes to `DISTRIBUTION` or `READY`. |
| `DISTRIBUTION` | Roll, ground pass, underarm, overarm or punt windup and release. Goes to `HOLDING_BALL`, `READY`, `TRACKING` or `POSITIONING`. |

Once a save is committed, `locked` is true from `PREPARE_SAVE` through `RECOVERY`. While locked:

- Locomotion, tactics, idle overrides and stoppage resets do not run.
- The selected action and timing plan cannot be replaced by a rebound or a new shot event.
- The timeline is stored once (preparation, extension, contact hold, landing duration, recovery duration). Per-frame updates read that plan instead of restarting an animation.
- Ball gravity, collisions and contact resolution continue normally. A later shot can be read while the keeper is committed, but it cannot interrupt the sequence.
- The only exits are the planned save state, `LANDING`, `RECOVERY`, then `READY` or `HOLDING_BALL`.

## Prediction and save decision

`KeeperVision` converts the ball, velocity and angular velocity into keeper-local coordinates every physics step. Axial vectors use the mirrored-frame transform `(-team * wx, -wy, team * wz)` so that rolling spin has the correct sign. A velocity jump from a strike or first observation does not feed the deflection-acceleration window (the previous velocity must already be moving); the vision scan runs once per tick (no duplicate `age = 0` scan that produced NaN actor velocities), and the chip/drop-back tactical read only treats slower lofted balls (`speed < 14`) as chips rather than fast rising shots.

`KeeperPrediction.predict` samples up to two seconds at 1/30 s:

- Gravity and linear damping integrate the flight.
- Scripted curl (`view.bend`) is applied while active. When no scripted curl is active, a small Magnus nudge uses the transformed spin.
- A short observed-acceleration window follows deflections quickly.
- When the ball is on the ground it solves the contact slip from linear and angular velocity. Kinetic friction decelerates the slide and spins the ball up until it rolls; damping then slows the roll. This is what makes rolling ground shots reachable at the right depth and time.
- Ground bounces use the ball restitution plus tangential friction.
- The goal-plane crossing and the predicted interception point near the keeper's depth are stored separately, along with sample times and bounce count. `intercept(depth)` interpolates the trajectory crossing at the keeper's depth plane for late-response decisions.

Reach is timed: the keeper's standing reach and diving reach are scaled by diving/jumping ratings and skill (the skill factor now scales up to the challenge bonus cap of `1.8` instead of stopping at `1.2`), and the allowed dive distance/height grows with the time left after reaction and preparation. `KeeperPrediction` exposes `standingReachable`, `divingReachable`, `allowedDiveReach` and `allowedHeight` for both the decision and the debug overlay.

Timed reach only decides the quality/technique of a normal save; it is no longer an eligibility gate that leaves the keeper standing. In v0.34.1 `decide()` commits as soon as the reaction ends when the shot is on target and the keeper can reach the interception with the full physical dive, even if the remaining window is short. The keeper commits `PREPARE_SAVE`, holds a split-step coil during any anticipation remainder (`anticipationDuration`), then pushes off in time for the predicted contact. If the timed `SaveChoice` rejects a late ball, `SaveChoice.desperate()` still chooses an honest visible attempt (catch, jump, spread, parry or low/high dive) toward the interpolated intercept. Full-reach eligibility requires the predicted intercept to be on target, within the full scaled diving reach/height, and the shot flight to be at least `preparationDuration + minExtensionDuration` from the strike, so impossible close rockets and wide/off-target shots stay untouched (arena case 9 and wide fixtures still produce zero attempts). Footwork `targetZ` only nudges toward an incoming shot while tracking flight or committing; the stance is planted on a new strike.

The lateral dive shift is limited by both the smoothstep peak lateral speed and a lateral accent (34 × scale, matching 6 × shift / T² over the extension window), which keeps short-window reflex saves physically plausible and preserves the challenge shot envelope.

`SaveChoice` scores legal actions and records why each rejected action was discarded:

1. No interception window or a predicted miss wide of the goal: no save action.
2. Close attacker or very little time with a low enough ball inside spread reach: `spreadBlock`.
3. Reachable with the hands and a fast or off-balance ball above the catch limit: `parry`.
4. Reachable with the hands in the jump zone above the normal standing catch height: `jumpCatch` (also used for central high shots by the late policy when the timed jump height is short).
5. Low ball within standing reach: `lowCatch` (state `STANDING_CATCH`).
6. Mid-height ball within standing reach: `standingCatch` (state `STANDING_CATCH`).
7. Low point outside standing reach but inside timed diving reach: `diveLowLeft` or `diveLowRight`.
8. Elevated point outside standing reach but inside timed diving reach: `diveHighLeft` or `diveHighRight`.
9. Unreachable, impossible or wide shots are left alone: the keeper does not teleport, dive from an impossible distance or stop the ball artificially.
10. Late on-target shots inside full reach use `SaveChoice.desperate`, which picks a valid save state toward the interpolated intercept without relaxing any physical contact or transition rule.

Controlled dribbles are handled by close-down footwork and the low scoop rather than a locked `spreadBlock`: committing a body block while the attacker keeps moving let them step around a stationary keeper, so the non-incoming spread attempt was removed (incoming close-range shots still choose `spreadBlock`).

Physical contact still decides the outcome. `KeeperHandling` only runs after a real Rapier contact from the ball, and `Match` judges the goal line before contact resolution. A catch requires glove contact (or a fresh chest catch close to the hands) and a speed below the handling limit; hard or poorly aligned contacts become a parry, block, spill or foot/leg rebound.

## Unified field-skeleton body

The goalkeeper uses the same current field-player body as the outfielders: `PlayerRig.build` reads the single `BODY.field` skeleton for every team and number. The old shorter `BODY.keeper` proportions and its separate hips/torso branch were removed. Keeper identity now lives only in the kit, gloves and cap:

- `BODY.field` (metres): `hips 0.86`, `spine 0.08`, `head 0.48`, `shoulder [0.218, 0.35]`, `elbow 0.27`, `hand 0.255`, `hip 0.098`, `knee 0.4`, `sole 0.43`, plus the shared torso lathe profile. Head geometry, face atlas/expression patches, hair/cap system and bone names are the same five-head anime rig used by field players.
- Keeper kit identity: yellow/black `kits.goalkeeper`, dark shorts, and the `cap` hair style over the same head shape. `KEEPER_GLOVE` fixes the glove palm centre in forearm space (`-(hand + 0.007)`, `z 0.015`) and the glove mesh offsets follow that centre; glove collider proxies use the same point.
- Measured rest/idle mesh box (Three.js `Box3`, scale 1): field player height `1.889 m` (min y `0.001`, max `1.890`), keeper height `1.776 m` (min y `0.001`, max `1.777`, the cap sits lower than the tallest hair spikes). Before unification the keeper measured `1.536 m` (min y `0.021`, max `1.557`). Keeper still-pose standing height is now around `1.79 m` at pelvis height `0.84 m` (vs `1.56 m` at pelvis `0.70 m` before); the keeper is visually the same proportions as the outfielders.
- Proxy offsets scale the old fractions to the field limbs: forearm `-elbow * 0.07/0.24` (`-0.0788`), thigh `-knee * 0.6` (`-0.24`), shin `-sole * 0.09/0.35` (`-0.1106`), foot `-(sole - 0.075)` (`-0.355`), glove `KEEPER_GLOVE` (`-0.262`, `z 0.015`), chest `y 0.17`, `z 0.025`, radius `0.225`. The torso capsule in `Goalkeeper.tsx` / `match-sim.mjs` is `KEEPER_BODY` (`halfHeight 0.55`, `radius 0.265`, centre `(0, 0.07, 0.02)` on the spine, initial centre y `1.025`). Collider proxies and the rendered skeleton still come from the same posed bone matrices every step.
- Grounding/height mapping: `KeeperConfig.save` now carries `standHeight 0.875`, `readyDrop 0.027`, `strideDrop 0.04`, `scoopDrop 0.20`, `landingHeightDive 0.46` and `landingHeightStand 0.84`; the save contact drop uses `0.95 * extension + 0.05 * settle` so the pelvis follows the reaching limbs down to the turf instead of hovering over low balls. Fresh catch/landing heights are `lowCatch 0.72`, `spreadBlock 0.82`, `parry lerp(0.68, 0.86, high)`. The ground-contact pose checks show boots on the turf in idle, ready, scoop and movement (foot proxy bottom about `-0.019` to `-0.029 m` during footwork and `-0.151 m` worst case in the shot/naturalness matrix), with no root roll.
- Pose folds for the longer limbs: dive arms keep the recorded contact envelope (low dive roll up to `1.02`, high dive roll `0.64 + 0.38 * (1 - high)` so the high-dive lateral reach matches the old body, and the elbow/shoulder folds are unchanged at contact); the close-down scoop folds deeper (`spine.x 1.45`, `arm.x -1.72`, `elbow.x -0.08`, `thigh.x -1.08`, `knee.x 1.86`) so the gloves return to ground-ball height while the boots stay planted. This also keeps the run-in player from walking the ball past the keeper and lets the challenge bonus keeper still concede on 78–80% placed corner shots.

## Procedural animation and colliders

There are no authored goalkeeper animation clips or GLB assets in the repository. `KeeperRig.pose` animates the shared field-player skeleton procedurally:

- Root: position and yaw only. `root.rotation.x` and `.z` are always zero; a dive never rotates the whole character model sideways. Yaw eases with damped turning toward the ball while clamped to the configured turn rate.
- Pelvis and spine: `Hips.rotation.z` and `Spine.rotation.z` carry the dive roll, with `Spine.x` adding torso curl/arch for low, high, spread and recovery poses. `bank` and `pitch` from lateral/forward acceleration and speed add weight transfer/bank into movement, direction changes and braking.
- Arms: ready gloves out and forward, with breathing sway and arm counterbalance; standing catches bring both gloves together in front of the chest, low catches bend the torso and reach down-forward, jump catches go overhead, parry uses a stiff lead arm across the body, dives reach both arms overhead along the tilted torso toward the ball side. During a dive `arc` adds lead-arm whip, a trailing off-arm and scissored legs while pelvis/hip roll leads; endpoints at contact remain exact so collider contact is unchanged.
- Legs: alternating footwork with planted push, knee/foot lift, counter-swinging arms and side-shuffle steps while shuffling, tracking, advancing and backpedalling (forward and backward use the same stride phase model so the swing foot lifts in both directions). Wide splayed legs and bent knees for spread, counter-tilted trailing legs for dives, a tuck during recovery, and a cushioned landing compress (`landBlend`) with chest/knee/arm absorb before `recoverBlend` pushes back up. Feet are animated from the shared field-player skeleton; the deeper scoop crouch keeps the boots on the turf while bringing the gloves down for loose balls (the lowest boot proxy still dips slightly below the proxy tolerance during sharp dynamic poses, about `-0.15 m` worst case).
- Head: counter-rotates against the dive tilt, follows the ball yaw and scans subtly in ready/tracking states; `anticipate` adds a split-step coil bob/arm spread while waiting for push-off.
- Presentation polish (v0.41.0): the dive/jump flight arc adds torso arch, lead-arm whip, off-arm balance and scissor legs while the arc weight is zero at commit and contact, preserving the collision contact pose. Clean catches cradle the dead ball with elbows and a side roll through landing and recovery. Kick distributions use a bounded wind-up arc; arm deliveries add a post-release follow-through sweep (zero at the release frame).
- Transitions: locomotion (`forward`, `lateral`, `stride`, `scoop`) damps out instead of snapping when a save commits (`commit()` no longer resets forward/lateral), the small stance offset at commit is folded into the save pelvis height and eased out, distribution follow-through keeps the wind-up pose phase (`Math.max(windup, follow)`) and the carried-ball gather blend decays smoothly, so release and re-gather do not pop elbows or spine. During a hold the ball-carry blend ramps with the carry timer. Every pose weight is continuous and damped, including idle breathing (`breath`) and landing/recovery blends.

Committed save phases are visible in `savePhase` and `savePhases`:

| Phase | What happens |
| --- | --- |
| `preparation` | Knees bend, pelvis drops about 9 cm, the body coils slightly away from the ball side and gloves come to ready. `prepBlend` quickly ramps to a held coil (split-step bob via `anticipate` during any wait) and blends into push-off with no pop. |
| `pushOff` | Lead leg and torso begin the lateral/vertical drive while arms start upward. |
| `extension` | Pelvis travels laterally with a smoothstep capped by lateral speed and acceleration, rises with a quarter-sine jump capped by vertical dive speed, torso rolls with `arc` lead/whip, and arms extend toward interception at the predicted contact time (extension can run up to 0.5 s for anticipation shots). |
| `contact` | Full extension is held briefly for glove, forearm, chest or leg contact; this is where catch or parry outcome is resolved physically. |
| `landing` | Pelvis lowers to the side-landing height with cushioned compress (`landBlend`), roll stays, and jump height decays from contact to the turf over the landing window (no hanging lift through recovery). |
| `recovery` | The tuck brings knees under the body, roll unwinds, `recoverBlend` adds a push-up and the pelvis rises back to stance. |

The torso capsule centre is computed from the spine bone (`Spine` local `(0, 0.07, 0.02)`) with `KEEPER_BODY` (`halfHeight 0.55`, `radius 0.265`) and its kinematic rotation is the spine's world quaternion (`rig.bodyQuaternion`). Gloves, forearms, thighs, shins, boots and chest proxies are sampled from their bone world matrices every step. Rendering and physics therefore use the same animated pose; there is no oversized invisible save volume. Entities `Goalkeeper.tsx` and the headless `match-sim.mjs` both apply `rig.bodyQuaternion`.

## Tuning

Edit `saveConfig` and `keeperAttributes` in `src/game/systems/KeeperConfig.ts`. Values are in pitch units or seconds. The defaults are derived from `PLAYER_ASSET_CONFIG.scale`, `PLAYER_CONFIG.height`, `DEFAULT_PITCH` goal dimensions and `BALL_CONFIG`:

| Setting | Default | Effect |
| --- | --- | --- |
| `standingReach` | `0.62 * scale` | Lateral reach of the gloves from the pelvis without a dive. |
| `standingHeight` | `1.03 * PLAYER_CONFIG.height * scale` | Highest ball the standing catch covers; above this the jump zone starts. |
| `divingReach` | `2.18 * scale` | Maximum total lateral reach of a full dive (pelvis shift plus posed arm reach). |
| `divingHeight` | `goalHeight - 0.1 * ballRadius` | Maximum reachable height after full extension. |
| `reachSafety` | `0.45 * ballRadius` | Contact-radius allowance added to reach checks. |
| `lowDiveHeight`, `highDiveHeight` | `0.45 * goalHeight`, `0.60 * goalHeight` | Low vs high dive/catch thresholds. |
| `lateralDiveSpeed`, `verticalDiveSpeed` | `6.5 * scale`, `4.1 * scale` | Caps on lateral push-off speed and jump rise. |
| `lateralDiveAcceleration` | `34 * scale` | Smoothstep-compatible lateral dive accent cap (`maxShiftByTime <= 6 * shift / T²`); keeps short-window reflex dives physically plausible and preserves the challenge shot envelope at the faster reaction profiles. |
| `anticipationDuration` | `0.30 s` | Maximum split-step coil held before push-off so a save can commit immediately at reaction end while contact still lands on the predicted arrival. |
| `blendDuration` | `0.11 s` | Presentation blend window for pose blending. |
| `preparationDuration` | `0.05 s` | Knee load, lower centre, coil and ready arms before push-off (cycle 1 was `0.07 s`, baseline `0.09 s`). |
| `timeToHandContact` | `0.26 s` | Default extension window; timed reach scales with the predicted interception time. |
| `minExtensionDuration`, `maxExtensionDuration` | `0.09 s`, `0.50 s` | Clamp for the planned extension window; the longer max lets early commits still meet long-flight shots exactly. |
| `contactHold` | `0.08 s` | Contact hold before landing begins. |
| `landingDuration` | `0.20 s` | Time from contact hold to settled side landing (was `0.27 s`). |
| `recoveryDuration` | `0.40 s` | Base recovery time, scaled by recovery rating, fatigue, lateral momentum and skill (was `0.52 s`). Base landing + recovery is now `0.60 s`. |
| `spreadTime`, `spreadReach` | `0.26 s`, `1.0 * scale` | Close-range and little-time spread block window; incoming close-range shots still block, controlled dribbles stay on footwork. |
| `catchMaxSpeed`, `parryMinSpeed`, `parrySpeedWindow` | `0.81 * kickSpeed`, `0.80 * kickSpeed`, `5` | Catch-vs-parry speed limits, further adjusted by handling, balance and difficulty error. |
| `diveShiftCap`, `armReachDive` | `1.25 * scale`, `0.60 * scale` | Split of pelvis travel vs overhead arm reach in the dive target. |
| `landingHeightDive`, `landingHeightStand` | `0.46 * scale`, `0.84 * scale` | Pelvis height at the lowest landing/recovery point, keeping gloves, torso and boots off the turf. |
| `standHeight`, `readyDrop`, `strideDrop`, `scoopDrop` | `0.875`, `0.027`, `0.04`, `0.20` × scale | Grounded pelvis height for the shared field skeleton: rest stance, ready crouch, footwork step and deep loose-ball scoop. |
| `goalHalfWidth`, `goalHeight` | from `DEFAULT_PITCH` | Goal dimensions exposed alongside the derived save tuning. |
| `KEEPER_BODY` | `{ halfHeight: 0.55, radius: 0.265, centerY: 1.025 }` × scale | Torso capsule used by the entity and the headless harness. |

Reaction delay uses the profiles in `keeperConfig`: easy `0.09–0.20 s`, normal `0.06–0.135 s`, hard `0.03–0.07 s`, plus readiness, fatigue, screening, deflection, facing and lateral-momentum terms. All profile minimums stay strictly above zero, and the seeded estimate error per shot is `0.24` at normal (`0.32` easy, `0.07` hard) before ratings scaling. Reaction times in `keeper-arena.mjs` are measured in 60 Hz frames, so means move in about 16.7 ms steps; at seed 1729 the measured means are easy 148.7 ms, normal 101.2 ms and hard 50 ms. Footwork tuning is `shuffle 3.2`, `sprint 5.8`, `retreat 2.2`, `acceleration 19` and `turn 4.6` (effective pace and acceleration still scale with the keeper skill, agility and acceleration ratings). Tune reach, dive shift, lateral dive accent, error and catch speed together; changing the rig geometry means updating the pose checks in `check-duel.mjs` and the naturalness matrix in `keeper-scenes.mjs`.

## Human control while the red keeper holds the ball (v0.35.0)

In matches with keepers (`size >= 2`), a red keeper restart (`kind` `keeper` or `clearance`, `team === 1`) is controlled by the human. The red keeper is `team === 1` in `KeeperMotion.update`, so `hold()` runs the controlled carry path; the blue keeper keeps the AI hold and its auto-walk toward the outlet. 1v1, the challenge and shooting practice have no keeper restart and are unchanged.

- Input: `KeeperMotion` reads `gameRuntime.keeperMove` when a headless script/test sets it, otherwise `inputManager.getMoveDirection()` (arrow keys or the touch stick). `ChibiPlayer` clears `gameRuntime.keeperMove` each frame and polls `InputManager`; `match-sim.mjs` copies the scripted `control(rig).move` into `gameRuntime.keeperMove` for the next frame's keeper update. Outfield movement is parked during the restart (`ChibiPlayer` sets velocity zero; `match-sim` skips `updateMovement`) and `gameRuntime.playerPosition`/`playerVelocity` remain the parked outfield avatar. After release the restart branch ends and the human controls the outfield player again.
- Carry tuning lives in `KEEPER_CARRY_CONFIG` (`GameConfig.ts`): `speed 3.6 m/s`, `acceleration 18 m/s²`, `stopAcceleration 30 m/s²`, `goalMargin 0.75 m`, `areaMargin 0.55 m`, `holdOffset 0.01 m`, `windupOffset 0.36 m`, `holdFollow 120`, `windupFollow 120`; blue AI keeps its original `aiHoldOffset 0.09`, `aiWindupOffset 0.36`, `aiHoldFollow 23`, `aiWindupFollow 58` so its hold/release stays unchanged. Diagonal input is normalized; analog stick magnitudes scale speed.
- Penalty-area containment: the human-controlled carry is clamped to the same 6 m penalty arc as `Restarts.inArea` with post `goalWidth / 2`: local `(depth, z)` must satisfy `hypot(depth, max(0, |z| - post)) <= PENALTY_RADIUS - areaMargin` (5.45 m) and `depth >= goalMargin` (or the shallow hold floor). `KeeperMotion.carryStep` projects the next position into that region, removes the outward velocity component at the boundary while keeping the tangential component so the keeper slides along the arc, and never crosses the centre line or touchlines. The carry uses the existing gait fields (`forward`, `lateral`, `stride`, `gait`, `bank`, `pitch`, `yaw`), so the rig shows alternating steps, foot lift, weight bank and movement-facing yaw capped by the keeper turn rate. Releasing input decelerates at `stopAcceleration` and stops within ~0.2 s.
- Ball attachment: for the human-carried red keeper, `BallStep`'s held branch follows the glove midpoint plus `holdOffset` (and `windupOffset` during distribution wind-up) at `holdFollow`/`windupFollow` instead of the old rate 23/58. The measured error is ≤ 0.025 m from the hands while carrying in all four directions. Blue's AI keeper keeps its original 0.09 m offset and 23/58 rates so its distribution release is unchanged. The set-piece origin for release and range selection is the current ball/keeper position, not the original restart coordinate. Dead-ball restarts have had no timeout since F5-01 (v0.46.0, merged in v0.48.0): a red keeper who carries the ball keeps the restart until the human releases it or commits an intended violation (double touch, throw touched inside the area); there is no 4 s turnover, and blue AI keeps its original restart spot logic.
- Distribution: `Squad.aimRestart` accepts an optional `origin` (the current keeper/ball position); the ringed teammate and pass angle are selected from that spot, and `outletRange(origin)` chooses roll/ground/underarm/overarm/punt from the current range. S and D use charge/release (short pass and long throw/punt); A/W keep their existing keeper-restart lob/through rules; `Squad.resume` still calls `strikeBall` once, emits the `kick` event and resumes `playing`. The ball is disabled and the restart branch never runs tackle logic, so the keeper cannot be tackled while holding.
- Release and rebound safety: possession release transitions both `HOLDING_BALL` and `DISTRIBUTION` to `READY` immediately, before the incoming-shot/rebound path and tactics. `commit()` now checks the `PREPARE_SAVE` transition result before setting `locked`, technique/action, attempts or the save timeline, so an illegal state can never lock the keeper. This covers a close deflection/rebound returning on target in the first frames after S/D distribution.
- Hold-entry bounds: the carry floor is `min(goalMargin, currentDepth)`. A keeper who collected the ball shallower than the carry margin (e.g. after a close save) keeps his current spot on the first hold frame instead of snapping forward, cannot retreat further toward his goal line, and walks out normally once forward input is applied; the normal `goalMargin` floor applies once above it. The smoothed first-frame jump is bounded by normal carry speed (`speed × dt`), and the shallow spot stays inside the penalty arc.
- Input hygiene: pause clears all held keys, stick and charge through `InputManager.clearHeld()` (called from the paused loop); blur and visibility loss already clear pressed keys, stick and charge. `HUD.tsx` and `TouchMatch.tsx` show keeper `#1` with name from `Roster` (`#1 · BẢO`) and a Vietnamese hint (`↑↓←→ Di chuyển · S chuyền / D ném xa` on desktop; `Cần di chuyển thủ môn · S chuyền · D ném xa` on touch, with the D button labelled `NÉM XA` while the keeper holds). The keeper's procedural nameplate sprite follows the rig root during ready, movement, dives and holds. The touch pad keeps its stick + S/D path through `InputManager`.
- Headless coverage in `check-duel.mjs` (`Keeper hold control checks passed`): direct carry motion in all four directions, diagonal normalization, acceleration ≥ 14 m/s², quick stop, penalty-arc/goal-line/touchline clamps plus a 16-heading sweep from inside the arc asserting `Restarts.inArea`, arc margin (`5.45 m`), centre-line/touchline never reached and the `goalMargin` floor, smooth shallow hold entry (no first-frame snap, still inside the arc), facing, blue AI auto-walk unchanged, rig/ball/collider tracking with gait/foot-lift/bank/pitch and continuity bounds, `InputManager` touch-stick path in 3v3 with S pass and D punt from moved positions, long holds staying in the keeper restart past the old 4 s limit (no timeout turnover), scripted `runInPlayer` release through `strikeBall`, ring selection/origin, pause/blur/visibility key and charge clearing, the illegal-commit state guard, and S/D close-deflection regressions (nearby parked opponent returns the ball on target immediately after release: keeper leaves `DISTRIBUTION` on the first frame, `invalidTransitions = 0`, reacts/commits a save and is never left locked or stuck). `keeper-scenes.mjs` also asserts `invalidTransitions = 0` after every distribution and that the red keeper hold scene stays in the restart without timing out. The old auto-advance check now asserts the keeper stays still with no input and moves only under human input. Measured carry report at seed 1729: travel 2.37 m (right/up/down) and 2.25 m (left) per 45 frames, stride range 1.08, foot lift 0.096–0.188 m, bank 0.8 / pitch 0.656, target error 0.0094–0.015 m, hand error 0.0103–0.025 m, collider error < 0.001 m.

## Development overlay

Append `?keeperDebug` to the development URL (or `&keeperDebug` after existing parameters). The overlay is development-only (`import.meta.env.DEV`) and toggles with the query parameter.

It displays:

- AI state, animation clip name, playback progress, previous state, save phase, selected/last action and animation lock status.
- Save decision reason and rejected action reasons.
- Ball velocity components and speed.
- Predicted interception time, goal-plane time, on-goal flag and interception point.
- Standing/diving/base reach values, keeper stance, roll, reach, catchable flag and last outcome.
- Recent state transitions and non-zero action scores.
- 3D visualisation: yellow sampled trajectory and velocity line, cyan movement target, orange positioning target, red goal-plane estimate, green interception marker, yellow torso capsule wireframe oriented with the spine, and cyan collider proxy spheres for gloves, forearms, legs, boots and chest.

`KeeperDebug` logs `console.debug` only when the latest state transition changes, never every frame. `KeeperMotion.transitionLog` keeps the last 96 transitions for inspection.

## Regression checks

Run from the project root with Node 24:

```sh
node keeper-arena.mjs --difficulty normal --seed 1729
node keeper-arena.mjs --difficulty easy --seed 1729
node keeper-arena.mjs --difficulty hard --seed 1729
node keeper-scenes.mjs
node check-duel.mjs
npm run lint -- src keeper-arena.mjs keeper-scenes.mjs
npm run build
```

`keeper-arena.mjs` runs 14 world-space scenarios. The first 12 match the requested regression set and 13–14 cover goal-line and outside-area handling. Custom debugging is still available:

```sh
node keeper-arena.mjs --case 1 --trace
node keeper-arena.mjs --case 1 --origin 3.6,0.18,0 --direction 14,5,0 --keeper 12.6,0
```

Scenario list:

| # | Scenario | Normal seed 1729 result |
| ---: | --- | --- |
| 1 | low left corner | `PREPARE_SAVE → DIVING_LOW_LEFT → LANDING → RECOVERY`, saved |
| 2 | low right corner | `DIVING_LOW_RIGHT`, saved |
| 3 | high left corner | `DIVING_HIGH_LEFT`, saved |
| 4 | high right corner | `DIVING_HIGH_RIGHT`, saved |
| 5 | central chest shot | `STANDING_CATCH`, caught and released |
| 6 | central ground shot | `STANDING_CATCH` with `lowCatch`, caught and released |
| 7 | close-range 1v1 | `SPREAD_BLOCK`, blocked |
| 8 | powerful shot parry | `PARRY`, parried |
| 9 | unreachable shot | no attempt, no contact, goal |
| 10 | rebound after dive | second shot arrives while locked, dive not restarted, no goal |
| 11 | shot while repositioning | keeper was moving, commits through the state machine and saves |
| 12 | shot outside goal | no attempt, no contact, no goal |
| 13 | late contact after goal | goal stands, no keeper contact registered before the line |
| 14 | outside area block | glove/body contact is a block, not a catch |

Every scenario also asserts zero `falseSaves`, zero invalid state transitions, zero save-sequence errors, valid dive/action/landing/recovery order, locked-phase step size below the lateral dive speed limit (no teleport), full preparation → push-off → extension → contact → landing → recovery phases, and pose continuity. The strict action/save assertions are tied to the reference normal/1729 profile; other seeds and difficulty profiles still run the rule invariants and print their totals.

Continuity is sampled every 60 Hz frame from glove and pelvis world positions and the world rotations of the hips, spine, head, arms, forearms, thighs and shins. Every fixture asserts per-frame glove and pelvis jump ≤ 0.70 m, major-joint rotation jump ≤ 0.90 rad, the same caps on frames where the state or save phase changes (no boundary pop), and zero root roll (`rotation.x`/`rotation.z`). The JSON summary adds `meanPreparationMs`, `meanLandingMs`, `meanRecoveryMs`, `maxGloveJump`, `maxPelvisJump`, `maxJointJump`, `maxBoundaryGloveJump`, `maxBoundaryPelvisJump`, `maxBoundaryJointJump` and `maxRootRoll` alongside the existing keys.

Reference summary at seed 1729 on the unified body (normal): 14 cases, 10 attempts, 12 saves, 3 catches, 1 parry, 2 goals (unreachable and late-contact fixtures), 0 false saves, 0 invalid transitions, 0 sequence errors, mean completed reaction 101.2 ms (`easy` 150 ms, `hard` 50 ms), mean position error 0.184 (`easy` 0.2, `hard` 0.169), mean preparation 47.5 ms, mean landing 166.4 ms, mean recovery 320.9 ms (`easy` 367.6 ms, `hard` 283.4 ms), max glove jump 0.179 m (`easy` 0.180, `hard` 0.183), max pelvis jump 0.112 m (`easy` 0.106, `hard` 0.113), max joint rotation 0.525 rad (`easy` 0.528, `hard` 0.531), max boundary joint 0.502 rad and root roll 0. The pre-unification cycle-2 v0.34.1 maxima were 0.154 m glove, 0.104 m pelvis and 0.593 rad joint; easy and hard complete with the same invariants. `keeper-scenes.mjs` (see below) adds a wider 60 FPS base: max joint 0.827 rad and boundary joint 0.722 rad across 260 shot scenes plus footwork/dive/hold scenes, all under the F1-04 limits.

`check-duel.mjs` additionally verifies keeper pose/collider geometry (golden values for the unified field skeleton), mirrored left/right dives, upright root (no sideways root roll), spine-driven torso quaternion, legal jump-catch transition, close-down scoop, and the full match/restart/contact integration. The synthetic shot matrix keeps the keeper contestable: slow placed corners are covered, at least one hard 65% corner still beats the keeper, and a full-power shot does not score cleanly in that test. A deterministic 60 FPS pose-continuity check runs idle chest catch → hold/distribution, low-corner dive → landing/recovery, and dribble close-down → shot → save, asserting the same per-frame and state-boundary limits and printing the measured maxima in the `Keeper pose continuity passed {...}` summary line (`maxGloveJump`, `maxPelvisJump`, `maxJointJump`, boundary maxima and `maxRootRoll`; unified-body final maxima: glove 0.199 m, pelvis 0.07 m, joint 0.499 rad, boundary glove 0.199 m, boundary pelvis 0.068 m, boundary joint 0.499 rad).

`keeper-scenes.mjs` is the cycle-2 exhaustive keeper scene and naturalness matrix (`--seed 1729`, `--quick` subset), updated for the unified field skeleton. It runs 260 deterministic world-space shot scenes across both goal sides/keepers, normal difficulty plus easy/hard spot checks (~30 scenes each): straight and angled close/mid/long deliveries, low/mid/high central and corner targets, and wide/over-target misses at three speed bands; plus raw fixtures for chest catch, ground catch, close spread and power parry. For every scene it records the first predicted trajectory crossing at the keeper depth, independent full-reach eligibility (on target, flight ≥ prep + min extension, lateral within scaled `divingReach`, height within scaled `divingHeight`), attempts, action, contact/save, goal, false saves, invalid transitions, first-response/commit timing, and per-frame glove/pelvis/joint continuity. Unified-body summary: 260 scenes, 212 on-target/within-reach, 212 attempts (0 statues in full reach), 0 off-target/unreachable attempts, 0 false saves, 0 invalid transitions, 73.6% save rate (56 goals on the v0.48.0 branch), mean commit (PREPARE_SAVE) 99.6 ms / max 133.3 ms, first visible pose/yaw response 16.7 ms; maxima glove 0.543 m, pelvis 0.119 m, joint 0.827 rad, boundary glove 0.333 m, boundary pelvis 0.119 m, boundary joint 0.722 rad, root roll 0, lowest proxy -0.151 m. All 48 no-attempt cases are wide/off-target (outside posts/over the bar) and are listed with reasons in the JSON. The script also covers all nine save techniques (standing/low/jump catch, spread, parry and four dive sides), all five distributions (`roll`, `ground`, `underarm`, `overarm`, `punt`), a keeper-hold long hold proving no 4 s timeout (6 s / 360 frames still holding), locked-dive rebounds, 2v2–5v5 matches at normal and 5v5 easy/hard, 1v1 without keepers, challenge and shooting-practice shots, and cup round difficulty/keeper profiles. Naturalness assertions require alternating stride/foot-lift/weight-bank while moving in all four directions (stride range 1.29–1.50, foot lift 0.183–0.336 m, bank/pitch range 0.485–0.83, zero static-slide frames), idle breathing/arm sway (spine 0.0215 rad, arm 0.0699 rad, glove 0.032 m), `arc`/`landBlend`/`recoverBlend` on every technique, landing drop/settle (max 0.87 m), root-upright and continuity across hold/distribution. Footwork lowest proxy is now about -0.019 to -0.029 m; live scoop/dive poses still dip to -0.151 m worst case.

## Animation assets

The keeper uses the shared procedural field-player skeleton and `KeeperRig.pose`. No authored clips or external animation packages were added. The following assets would replace the procedural curves if the project later acquires matching rig animations:

- Idle, ready stance, forward walk/jog/sprint, left/right shuffle and backpedal.
- Standing chest catch, low scoop catch, high standing catch and jump catch.
- Low, medium and high dives to each side with push-off, extension, contact and landing markers.
- Spread block, parry, left/right foot saves and reaction saves.
- Side landing and get-up variants from the left, right and front.
- Ball hold and roll, underarm, overarm, ground-pass and punt distributions.

## Limitations

- The predictor approximates ground friction with a rigid-sphere contact model and does not predict future collisions with players, posts or the net. It refreshes every physics step for incoming balls and resets its reaction on detected deflections, but deflections caused by another body still need the next observation to settle.
- Spin is used as a small Magnus nudge only when scripted curl is inactive; the main physics still uses scripted curl and Rapier damping. Tune this if free-kick spin physics changes.
- The keeper now shares the taller field-player proportions (five heads; longer legs and arms). Dive coverage depends on pelvis shift plus overhead arm reach; the high-dive roll (`0.64 + 0.38 * (1 - high)`) and deep scoop fold keep the recorded physical envelope close to the old shorter body, but very fast or near-post corners can still beat the keeper depending on difficulty, error and reaction delay. The taller standing/air reach raises the `keeper-scenes.mjs` save-rate metric from 51.9% to 69.8%; targeted `check-balance.mjs --size 5 --level normal --matches 20 --seed 1` on the unified tree is 50% scripted wins (3.4–3.1) and run-in-only 5v5 normal is 38% (3.0–3.4, seeds 1–8), still below the 50% exploit limit.
- Procedural poses are tuned for the current shared field skeleton and collider radii. Changing character scale, arm lengths or goal size requires re-running the arena and pose checks.
- Seeded decisions make local scenarios repeatable, but full-match replays still depend on squad AI and physics timing.
- Reaction times in telemetry are quantised to the 60 Hz arena frame (about 16.7 ms), so small profile edits can move the reported mean by a whole frame at the `ceil(delay / dt)` boundary. The reaction profile minimums remain non-zero (`0.03 s` hard, `0.06 s` normal, `0.09 s` easy) and easy > normal > hard ordering holds at seed 1729 (148.7 / 101.2 / 50 ms).
- The lateral dive accent cap (`lateralDiveAcceleration` 34) and normal error (0.24) are calibrated so faster reactions do not make the challenge keeper overtake the existing checks (a 60% normal shot still scores, 78–80% shots still beat the 1.8 bonus keeper, while a 60% shot is stopped by that keeper). It affects short-window dives; long full-extension dives still reach the `diveShiftCap`. The skill factor for reach/shift now scales up to 1.8.
- The continuity/naturalness checks are headless at 60 FPS; they cannot prove how the motion reads on a real display or how interpolation behaves between render frames. Browser/manual F1-06/F1-09/F1-10 remain manual.
- Foot/boot proxies can still dip slightly below the proxy tolerance in dynamic scoop/dive poses (lowest about -0.151 m in the scene matrix and -0.019 to -0.029 m during footwork); idle/ready/scoop standing contact is grounded on the turf. The previous root-lift clamp was removed because raising the keeper root lifted gloves/torso off low dribbles and turned close-range collection into a major run-in regression; the unified scoop pose instead folds deeper while the boots stay planted.
- Targeted balance after v0.34.1 cycle 2: 5v5 normal scripted player wins 70% over seeds 1–20 (score 4.6–3.1) versus 70% (5.7–3.5) at v0.34.0 baseline; run-in-only 3v3 normal is 35% wins (score 2.5–2.4) versus 55% at baseline.
- v0.35.0 hold-control balance after the cycle-2 release/entry fixes: 5v5 normal is 65% wins (score 4.6–2.8, seeds 1–20) versus 70% (4.6–3.1) in v0.34.1, and 3v3 normal run-in is 40% (score 2.3–2.3) versus 35% (2.5–2.4). The win-rate shift remains within 5 percentage points of the v0.34.1 baseline; the scripted run-in player stays below 50%. Because the red keeper no longer auto-walks before distributing and no longer snaps out of a shallow catch on hold entry, deterministic match trajectories change slightly; the 0.01 m hold offset, 120/s red follow and preserved blue AI hold placement keep the held ball attached without destabilising match outcomes.
- Human keeper carry is tested headlessly through the shared systems. The headless-Chrome `browser-check.mjs` smoke (WebGL render, shot reaching the keeper, mode switching, pause, console errors) passed on the final tree, but interactive manual gameplay/visual/touch checks (F2-02 feel, F2-03/HUD wording, F2-04 touch, F2-06) were not performed here and remain for QA's browser pass, reported as NOT VERIFIED rather than assumed.
- Accepted limitation (QA Minor #4): the human-carried keeper root moves without separating from stationary outfield bodies, so he can overlap a parked player while carrying. No rule requires keeper-outfield collision during the hold and adding separation could block or jitter controls near the touchline/goal area; this is documented rather than changed.

## v0.34.1 tuning, coverage and continuity changes (cycles 1–2)

- Faster reaction profiles (easy `0.09–0.20`, normal `0.06–0.135`, hard `0.03–0.07`), `preparationDuration 0.05`, `anticipationDuration 0.30`, landing 0.20 and recovery 0.40, footwork `shuffle 3.2`, `sprint 5.8`, `acceleration 19`, `retreat 2.2`, `turn 4.6`.
- Cycle 2 moved diagnostics: `KeeperVision` ignores first-strike acceleration spikes, scans once per tick (no NaN actor velocities), only treats slower balls as chips; `KeeperPrediction.intercept` interpolates the keeper-depth crossing; `KeeperMotion` commits on-target full-reach shots as soon as the reaction ends, holds split-step anticipation, and uses `SaveChoice.desperate` for late balls inside full reach while keeping wide/beyond-reach shots at zero attempts. Controlled dribbles no longer lock into `spreadBlock`.
- `KeeperMotion`: smooth locomotion blend-out and stance carry into saves, damped scoop/forward/lateral/stride, smoothed carry/gather after release, tracking-only footwork nudge, no-nudge on refused saves, `savePlan` reader for telemetry, lateral dive acceleration cap, damped `bank`/`pitch`/`breath`, `arc`, `landBlend`, `recoverBlend`, `anticipate`, and no hard reset in `commit()` (QA Minor 1 fixed: forward/lateral damp out through the save).
- `KeeperRig`: follow-through carries the wind-up phase so release does not snap the arm, elbow and spine; alternating forward/back stride and lateral side-shuffle with foot lift, arm counterbalance, bank/pitch lean, idle breathing, split-step anticipation, dive arc lead/whip/scissor and cushioned landing/recovery curves.
- `keeper-arena.mjs` continuity telemetry/assertions, `check-duel.mjs` 60 FPS continuity block, and new `keeper-scenes.mjs` 260-scene shot/naturalness/hold/distribution/no-timeout long-hold/rebound/mode matrix.

## v0.35.0 keeper hold control changes

- `GameConfig.ts`: `KEEPER_CARRY_CONFIG` for carry speed/acceleration/stop, own-half/pitch margins, red hold/windup offsets and ball-follow rates, plus the preserved blue AI hold/release constants.
- `GameRuntime.ts`: `keeperMove` override for headless/scripted movement.
- `KeeperMotion.ts`: controlled red carry in `hold()`/`carryStep()` (acceleration, clamps, stride gait, bank/pitch, movement yaw), use `runtime.keeperMove ?? InputManager`, blue AI hold unchanged, widened post-release depth clamp so a keeper who carried forward walks back instead of snapping.
- `BallStep.ts`: tight held-ball follow for the red controlled keeper from `KEEPER_CARRY_CONFIG` (blue AI keeps its original placement/rates); the later F5-01 change removed the timeout turnover entirely, so long holds stay in the restart.
- `Squad.ts`: optional `aimRestart` origin for current-position ring and pass angle.
- `ChibiPlayer.tsx`, `match-sim.mjs`: pass the current keeper origin to `aimRestart`, keep the outfield human parked during keeper restarts, bridge scripted `control.move` into `keeperMove`; browser reads `InputManager` directly.
- `InputManager.ts`, `GameLoop.ts`: `clearHeld()` and paused-loop clearing of held keys/stick/charge.
- `HUD.tsx`, `TouchMatch.tsx`: keeper `#1`/hint text and `NÉM XA` label while the keeper holds; touch stick + S/D path unchanged.
- `check-duel.mjs`: updated auto-advance assertion and new deterministic carry/control suite.
- `docs/goalkeeper.md`, `docs/architecture.md`, `CHANGELOG.md`, `index.html`, `package.json`, `package-lock.json`: v0.35.0 documentation and version bump.

## Files changed for v0.34.1

- `src/game/systems/KeeperConfig.ts`: v0.34.1 reaction profiles, error, preparation/anticipation/landing/recovery/max-extension timing, footwork tuning and `lateralDiveAcceleration`.
- `src/game/systems/KeeperMotion.ts`: `savePlan` diagnostics, stance-entry easing and locomotion damping during saves, tracking-nudge gating, smooth hold/carry blend, lateral dive acceleration-limited shift, anticipation wait timeline, full-reach late-response policy, vision/target/skill-scale fixes.
- `src/game/systems/KeeperPrediction.ts`: `intercept()` depth-plane interpolation and `SaveChoice.desperate` late attempt selection.
- `src/game/systems/KeeperVision.ts`: strike acceleration guard, chip speed gate and scan-age guard.
- `src/game/entities/player/KeeperRig.ts`: wind-up continuity, alternating footwork/foot lift, bank/pitch, breathing, split-step, dive whip/scissor, landing cushion/recovery, proxy update.
- `keeper-arena.mjs`: additive save-plan and continuity metrics, per-fixture continuity assertions, boundary-phase tracking.
- `keeper-scenes.mjs`: new deterministic shot-scene grid, naturalness assertions, distributions/long-hold (no timeout)/rebound/mode coverage.
- `check-duel.mjs`: deterministic 60 FPS pose-continuity suite (catch/hold, dive, dribble then shot) and reported maxima.
- `match-sim.mjs`: guard arena disable for size 0 (challenge) used by the scene matrix (test harness only; no gameplay code).
- `docs/goalkeeper.md`, `CHANGELOG.md`, `index.html`, `package.json`, `package-lock.json`: v0.34.1 documentation and version bump.

## Files changed for v0.34.0

- `src/game/systems/KeeperConfig.ts`: explicit state/save types, transition table, derived save tuning, profiles and attributes.
- `src/game/systems/KeeperMotion.ts`: state machine, locked save timeline, prediction loop, action commit, procedural phase controller, transition log and diagnostics.
- `src/game/systems/KeeperPrediction.ts`: friction/spin/bounce trajectory prediction, timed reach, save scoring and rejected-reason reporting.
- `src/game/systems/KeeperVision.ts`: keeper-local spin transform.
- `src/game/systems/KeeperHandling.ts`: new action names, catch/parry/spread handling and physical outcomes.
- `src/game/entities/player/KeeperRig.ts`: bone-driven stance, catches, parries, low/high dives, landing, recovery, hold and distribution; spine-based torso collider.
- `src/game/entities/KeeperDebug.tsx`: compact overlay with full decision/reach/transition diagnostics and transition-only logging.
- `src/game/entities/Goalkeeper.tsx`: torso quaternion for kinematic collider, locked dive expression.
- `keeper-arena.mjs`: rewritten 14-scenario seeded regression arena and telemetry.
- `match-sim.mjs`, `check-duel.mjs`: torso quaternion physics, updated shell/pose/balance regression checks.
- `docs/goalkeeper.md`, `CHANGELOG.md`, `index.html`, `package.json`, `package-lock.json`: v0.34.0 documentation and version bump.
