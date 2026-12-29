# Goalkeeping in Sân Phủi v0.34.0

Both teams have a goalkeeper in 2v2 through 5v5. Shooting practice and the challenge use the blue keeper alone. In 1v1 the small goals are unguarded.

## Simulation and rendering

Each keeper owns a `KeeperMotion` instance. Before each Rapier step, `Goalkeeper.tsx` advances it by the physics timestep, poses the Chibi skeleton and moves the kinematic collision shapes to the resulting joint positions. `GameRuntime` shares the ball, player observations, keeper positions and hand anchors with the ball rules. React renders the scene while the simulation keeps its timers and movement in mutable objects.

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

`KeeperVision` converts the ball, velocity and angular velocity into keeper-local coordinates every physics step. Axial vectors use the mirrored-frame transform `(-team * wx, -wy, team * wz)` so that rolling spin has the correct sign.

`KeeperPrediction.predict` samples up to two seconds at 1/30 s:

- Gravity and linear damping integrate the flight.
- Scripted curl (`view.bend`) is applied while active. When no scripted curl is active, a small Magnus nudge uses the transformed spin.
- A short observed-acceleration window follows deflections quickly.
- When the ball is on the ground it solves the contact slip from linear and angular velocity. Kinetic friction decelerates the slide and spins the ball up until it rolls; damping then slows the roll. This is what makes rolling ground shots reachable at the right depth and time.
- Ground bounces use the ball restitution plus tangential friction.
- The goal-plane crossing and the predicted interception point near the keeper's depth are stored separately, along with sample times and bounce count.

Reach is timed: the keeper's standing reach and diving reach are scaled by diving/jumping ratings and skill, and the allowed dive distance/height grows with the time left after reaction and preparation. `KeeperPrediction` exposes `standingReachable`, `divingReachable`, `allowedDiveReach` and `allowedHeight` for both the decision and the debug overlay.

`SaveChoice` scores legal actions and records why each rejected action was discarded:

1. No interception window or a predicted miss wide of the goal: no save action.
2. Close attacker or very little time with a low enough ball inside spread reach: `spreadBlock`.
3. Reachable with the hands and a fast or off-balance ball above the catch limit: `parry`.
4. Reachable with the hands in the jump zone above the normal standing catch height: `jumpCatch`.
5. Low ball within standing reach: `lowCatch` (state `STANDING_CATCH`).
6. Mid-height ball within standing reach: `standingCatch` (state `STANDING_CATCH`).
7. Low point outside standing reach but inside timed diving reach: `diveLowLeft` or `diveLowRight`.
8. Elevated point outside standing reach but inside timed diving reach: `diveHighLeft` or `diveHighRight`.
9. Unreachable shots are left alone: the keeper does not teleport, dive from an impossible distance or stop the ball artificially.

Physical contact still decides the outcome. `KeeperHandling` only runs after a real Rapier contact from the ball, and `Match` judges the goal line before contact resolution. A catch requires glove contact (or a fresh chest catch close to the hands) and a speed below the handling limit; hard or poorly aligned contacts become a parry, block, spill or foot/leg rebound.

## Procedural animation and colliders

There are no authored goalkeeper animation clips or GLB assets in the repository. `KeeperRig.pose` animates the existing Chibi skeleton procedurally:

- Root: position and yaw only. `root.rotation.x` and `.z` are always zero; a dive never rotates the whole character model sideways.
- Pelvis and spine: `Hips.rotation.z` and `Spine.rotation.z` carry the dive roll, with `Spine.x` adding torso curl/arch for low, high, spread and recovery poses.
- Arms: ready gloves out and forward, standing catches bring both gloves together in front of the chest, low catches bend the torso and reach down-forward, jump catches go overhead, parry uses a stiff lead arm across the body, dives reach both arms overhead along the tilted torso toward the ball side.
- Legs: crouch and shuffle stride in the stance, wide splayed legs and bent knees for spread, counter-tilted trailing legs for dives, and a tuck during recovery to bring the knees under the body.
- Head: counter-rotates against the dive tilt and follows the ball yaw.

Committed save phases are visible in `savePhase` and `savePhases`:

| Phase | What happens |
| --- | --- |
| `preparation` | Knees bend, pelvis drops about 9 cm, the body coils slightly away from the ball side and gloves come to the ready position. `prepBlend` blends this crouch into the push-off so there is no pop at the state change. |
| `pushOff` | Lead leg and torso begin the lateral/vertical drive while arms start upward. |
| `extension` | Pelvis travels laterally with a smoothstep capped by the lateral dive speed, rises with a quarter-sine jump capped by vertical dive speed, torso rolls and arms extend toward the interception point at the predicted contact time. |
| `contact` | Full extension is held briefly for glove, forearm, chest or leg contact; this is where catch or parry outcome is resolved physically. |
| `landing` | Pelvis lowers to the side-landing height, roll stays and jump height returns to the turf over the landing duration. |
| `recovery` | The tuck brings knees under the body, roll unwinds and the pelvis rises back to the stance. |

The torso capsule centre is computed from the spine bone (`Spine` local `(0, 0.07, 0.02)`) and its kinematic rotation is the spine's world quaternion (`rig.bodyQuaternion`). Gloves, forearms, thighs, shins, boots and chest proxies are sampled from their bone world matrices every step. Rendering and physics therefore use the same animated pose; there is no oversized invisible save volume. Entities `Goalkeeper.tsx` and the headless `match-sim.mjs` both apply `rig.bodyQuaternion`.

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
| `blendDuration` | `0.11 s` | Presentation blend window for pose blending. |
| `preparationDuration` | `0.09 s` | Knee load, lower centre, coil and ready arms before push-off. |
| `timeToHandContact` | `0.26 s` | Default extension window; timed reach scales with the predicted interception time. |
| `minExtensionDuration`, `maxExtensionDuration` | `0.09 s`, `0.38 s` | Clamp for the planned extension window. |
| `contactHold` | `0.08 s` | Contact hold before landing begins. |
| `landingDuration` | `0.27 s` | Time from contact hold to settled side landing. |
| `recoveryDuration` | `0.52 s` | Base recovery time, scaled by recovery rating, fatigue, lateral momentum and skill. |
| `spreadTime`, `spreadReach` | `0.19 s`, `1.0 * scale` | Close-range and little-time spread block window. |
| `catchMaxSpeed`, `parryMinSpeed`, `parrySpeedWindow` | `0.81 * kickSpeed`, `0.80 * kickSpeed`, `5` | Catch-vs-parry speed limits, further adjusted by handling, balance and difficulty error. |
| `diveShiftCap`, `armReachDive` | `1.25 * scale`, `0.60 * scale` | Split of pelvis travel vs overhead arm reach in the dive target. |
| `landingHeightDive`, `landingHeightStand` | `0.42 * scale`, `0.52 * scale` | Pelvis height at the lowest landing/recovery point, keeping gloves, torso and boots off the turf. |
| `goalHalfWidth`, `goalHeight` | from `DEFAULT_PITCH` | Goal dimensions exposed alongside the derived save tuning. |

Reaction delay uses the existing profiles in `keeperConfig`: easy `0.30–0.45 s`, normal `0.20–0.32 s`, hard `0.14–0.24 s`, plus readiness, fatigue, screening, deflection, facing and lateral-momentum terms. The seeded estimate error per shot is `0.16` at normal before ratings scaling. Tune reach, dive shift and catch speed together; changing the rig geometry means updating the pose checks in `check-duel.mjs`.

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
node check-duel.mjs
npm run lint -- src keeper-arena.mjs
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

Every scenario also asserts zero `falseSaves`, zero invalid state transitions, zero save-sequence errors, valid dive/action/landing/recovery order, locked-phase step size below the lateral dive speed limit (no teleport), and full preparation → push-off → extension → contact → landing → recovery phases. The strict action/save assertions are tied to the reference normal/1729 profile; other seeds and difficulty profiles still run the rule invariants and print their totals.

Reference summary at seed 1729 (normal): 14 cases, 10 attempts, 12 saves, 3 catches, 3 parries, 2 goals (unreachable and late-contact fixtures), 0 false saves, 0 invalid transitions, 0 sequence errors, mean completed reaction about 266 ms, mean AI update tens of microseconds on this machine. Easy and hard complete with the same invariants; difficulty changes reaction time, error and therefore whether tight corners are reached cleanly.

`check-duel.mjs` additionally verifies keeper pose/collider geometry, mirrored left/right dives, upright root (no sideways root roll), spine-driven torso quaternion, legal jump-catch transition, close-down scoop, and the full match/restart/contact integration. The synthetic shot matrix keeps the keeper contestable: slow placed corners are covered, at least one hard 65% corner still beats the keeper, and a full-power shot does not score cleanly in that test.

## Animation assets

The keeper uses the existing procedural Chibi skeleton and `KeeperRig.pose`. No authored clips or external animation packages were added. The following assets would replace the procedural curves if the project later acquires matching rig animations:

- Idle, ready stance, forward walk/jog/sprint, left/right shuffle and backpedal.
- Standing chest catch, low scoop catch, high standing catch and jump catch.
- Low, medium and high dives to each side with push-off, extension, contact and landing markers.
- Spread block, parry, left/right foot saves and reaction saves.
- Side landing and get-up variants from the left, right and front.
- Ball hold and roll, underarm, overarm, ground-pass and punt distributions.

## Limitations

- The predictor approximates ground friction with a rigid-sphere contact model and does not predict future collisions with players, posts or the net. It refreshes every physics step for incoming balls and resets its reaction on detected deflections, but deflections caused by another body still need the next observation to settle.
- Spin is used as a small Magnus nudge only when scripted curl is inactive; the main physics still uses scripted curl and Rapier damping. Tune this if free-kick spin physics changes.
- The chibi proportions have short arms and a large head. Dive coverage therefore depends on pelvis shift plus overhead arm reach; very fast or near-post corners can still beat the keeper depending on difficulty, error and reaction delay.
- Procedural poses are tuned for the current skeleton and collider radii. Changing character scale, arm lengths or goal size requires re-running the arena and pose checks.
- Seeded decisions make local scenarios repeatable, but full-match replays still depend on squad AI and physics timing.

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
