# Football animation system

Status: **Animation Phase 1 — Idle & locomotion** implemented behind the existing procedural
character rig. No character proportions, clothing, hair, camera or match rules were changed in
this change set.

Reference direction: 80% grounded football biomechanics (support leg, hip/shoulder counter-
rotation, arm drive, weight transfer) and 20% arcade-anime readability (clear silhouettes,
slightly stronger lean and arm pump in sprint, snappy pivots and stops).

## 1. Audit of the previous system

### Character hierarchy

`src/game/entities/player/PlayerRig.ts` builds one `FootballPlayer` group per team/number/kit:

- `Hips` → `Spine` → `Head` → `Look` → `Face0…N` expression bones.
- `Spine` → `LeftClavicle`/`RightClavicle` → `LeftArm`/`RightArm` → `LeftForearm`/`RightForearm`, with independent `LeftArmTwist`/`RightArmTwist` render branches below each upper arm.
- `Hips` → `LeftThigh`/`RightThigh` → `LeftShin`/`RightShin`.
- Each leg now continues through render-only `Ankle` and `Toe` bones below `Shin`. Boot vertices
  blend from ankle to toe across the forefoot; socks remain on `Shin`. Each clavicle occupies the
  former arm origin and the arm is its zero-offset child, preserving arm/forearm/wrist rest-world
  anchors. Twist bones do not parent the forearm chain; a smoothly tapered share of distal upper-arm skin follows each branch. Sleeves and the torso waist use normalized multi-bone blends on the shared skinned mesh
  and ink outline mesh. Materials, geometry and skeleton are cached and cloned per player.

Consequences for animation:

- Leg articulation is a two-bone IK chain (`Thigh` + `Shin`) followed by render-only ankle/toe
  articulation. Planted feet counter the solved shin pitch at the ankle, with a small toe roll;
  gameplay contacts and the IK sole lock remain on the existing leg chain.
- All motion must stay in `Hips.position[y]`, quaternion tracks and squash/stretch tracks. Root
  `position[x/z]` is never animated, so gameplay movement is the single source of translation
  (no double movement/root motion).

### Previous controller and clips

- `PlayerAnimations.ts` generated procedural 40-sample clips (`createPlayerClips`) from a pose
  table covering only `idle`, `walk`, `run`, `sprint` and the action clips `kick`, `pass`,
  `tackle`, `fall`, `celebrate` (+ view-only `celebrate2`, `celebrate3`, `dejected`).
- `PlayerModel.tsx` owned a Three.js `AnimationMixer`, one `AnimationAction` per clip, additive
  lean/bank (`AnimationUtils.makeClipAdditive`) and crossfades. It selected a clip directly from
  `animation.current` supplied by `ChibiPlayer`/`FieldBot`; there was no state machine.
- Walk/run/sprint playback rate followed ground speed (`syncStrideTimeScale`), with phase carried
  across clip switches. `motion-checks.mjs` covered stride sync, additive lean, leg safety, foot
  slip proxy and goal-net tests; `check-duel.mjs` covered clip timings, gameplay regressions and
  animation polish.
- Root causes of the old feel:
  1. Only four locomotion clips; no distinct athletic ready stance, jog, accelerate, decelerate,
     stop, pivots, strafes or backpedal. The gameplay layer sent the same `run` request for most
     movement, so speed changes were only visible as playback-rate changes.
  2. No animation events or contact phases: ball impacts were timed by gameplay constants only,
     with no shared marker table for foot plant/lift, ball contact, follow-through or recovery.
  3. No foot-plant locking. Foot swings were periodic sine curves matched to average speed, so
     acceleration, braking or cadence mismatch slid the support shoe over the turf.
  4. No animation inspection tool; fine tuning required test probes or gameplay screenshots.

## 2. Phase 1 architecture

### Files and responsibilities

| File | Responsibility |
|---|---|
| `src/shared/types/animation.ts` | Shared `PlayerAnimation` request names, including all Phase 1 locomotion names. |
| `src/game/entities/player/LocomotionConfig.ts` | Single source of truth for gait parameters, authored reference speeds, clip durations, speed/threshold constants, crossfade times and cyclic marker schedule. |
| `src/game/entities/player/AnimationEvents.ts` | Marker types (`FootPlant`, `FootLift`, `BallContact`, `FollowThrough`, `RecoveryEnd`), `eventsBetween`, `nextEventTime`, `hasBallContact`. Handles looping wrap-around and one-shot single fire. |
| `src/game/entities/player/PlayerAnimations.ts` | Procedural clip generator extended with the 15 Phase 1 clips, `CLIP_EVENTS` marker table, `LOOPING_CLIPS`, and re-exported stride helpers. Existing action clips and `STRIKE_CONTACT` timings are unchanged. |
| `src/game/entities/player/LocomotionStateMachine.ts` | Pure deterministic locomotion state machine (no Three.js/React imports). |
| `src/game/entities/player/FootPlantIK.ts` | Runtime plant-foot lock and analytic two-bone leg IK on the existing `Thigh`/`Shin` bones, after `AnimationMixer.update`. |
| `src/game/entities/player/PlayerModel.tsx` | Mixer/actions integration: state machine for locomotion requests, existing clips for actions, threshold-driven crossfades, damped speed sync, IK pass, debug summary in `root.userData.animationState`. |
| `src/game/entities/ChibiPlayer.tsx`, `FieldBot.tsx` | Publish a per-frame `PlayerMotionSample` through a mutable ref (speed, local right/forward, acceleration, turnRate); never React state. |
| `src/app/pages/AnimationDebugPage.tsx` + `animationDebug.css` | `?animDebug=1` animation laboratory (see section 5). |

### Phase 1 clip set

`idle`, `athleticReady`, `walk`, `jog`, `run`, `sprint`, `accelerate`, `decelerate`, `stop`,
`turnLeft90`, `turnRight90`, `turn180`, `strafeLeft`, `strafeRight`, `backpedal`.

- Cyclic clips (`walk`, `jog`, `run`, `sprint`, `accelerate`, `decelerate`, `strafeLeft`,
  `strafeRight`, `backpedal`) are authored as two-step cycles with a planted stance phase and a
  lifted swing phase. `GAITS` stores duration, duty factor, stride, hip drop, lift, arm/elbow
  amplitudes, lean, hip/shoulder counter-rotation, pelvis/spine roll, flight height and direction.
- `LOCOMOTION_REFERENCE` stores the natural playback speed of each cyclic clip (explicit table,
  not a stride formula); `cycleTimeScale(name, speed)` is the speed/reference ratio clamped to
  0.75–1.15 (damping happens in `PlayerModel` with `AnimationAction.timeScale`).
- `accelerate` is a low, forward-leaning drive cycle; `decelerate` is a braking cycle with a
  slight backward lean and wider base; `backpedal` reverses the leg cycle while the torso stays
  upright; strafes use planar lateral leg IK with a lean into the step and square chest.
- One-shots (`stop`, `turnLeft90`, `turnRight90`, `turn180`) start/end in the shared
  `readyBase` stance so crossfades stay clean. `stop` braces and settles; 90° pivots plant the
  support foot and arc the other leg; `turn180` is a two-step reversal.

### State machine

Input (`LocomotionInput`): requested clip, `speed`, `localRight`, `localForward`,
`acceleration`, `turnRate`, `calm`, `hero`.

Priority:

1. A one-shot stop/pivot plays only while justified: pivots hold at least 0.14 s and cancel once
   heading error resolves (or speed stops), stop cancels once speed rises again; otherwise it
   finishes and returns to normal selection.
2. Hero close-up/calm play settles to `idle`.
3. A real heading error while facing is rotating at ≤ 3 m/s (`|heading error| ≥ 0.9 rad`,
   `≥ 2.2 rad` for 180°, `|turnRate| ≥ 1.8 rad/s`, 0.45 s cooldown) selects
   `turnRight90` / `turnLeft90` / `turn180`.
4. Crossing below `0.8 m/s` after moving triggers one `stop` (0.18 s cooldown).
5. Local movement direction with a stable facing (0.08 s hold) selects `backpedal` or
   `strafeLeft`/`strafeRight`; otherwise forward movement uses smoothed acceleration
   (`+10 → +5 m/s²`) → `accelerate` (below jog speed) or (`−14 → −6 m/s²`) → `decelerate`
   while aligned with facing, else speed bands walk (< 2.8), jog (< 5.0), run (< 7.6), sprint,
   each with ±0.22 m/s hysteresis so speeds near a boundary cannot flicker.
6. Stationary in play → `athleticReady`; calm/no play → `idle`.

The state machine returns the clip, whether it changed, one-shot flag, speed-synced `timeScale`,
crossfade duration and a human-readable reason. `PlayerModel` still handles action clips
(`kick`, `pass`, `tackle`, `fall`, `celebrate*`) before the machine so existing gameplay timing
is preserved.

#### Stability guards (running-glitch fix)

Early Phase 1 tuning clicked every couple of frames while running because instantaneous yaw rate
and speed derivatives were used raw. The state machine now guards transitions:

- **Pivots key off facing-relative heading error, not yaw rate.** `atan2(localRight, localForward)`
  must exceed 51° (126° for `turn180`) while facing is actually rotating, at ≤ 3 m/s. A 180 pivot
  can no longer fire on a small steering correction or at sprint speed. Pivots cancel once the
  heading error resolves (after a 0.14 s minimum play), so a pivot never drags on while the player
  is already running again; a 0.45 s cooldown blocks chained pivots.
- **Strafe/backpedal need a stable facing and a 0.08 s hold.** A one-frame facing lag during a
  cut no longer flashes `strafeLeft/Right` or `backpedal`.
- **Accelerate/decelerate use smoothed acceleration with hysteresis** (`+10 → +5`,
  `−14 → −6 m/s²`), apply only while movement is aligned with facing (`≤ 0.5 rad`), and
  `accelerate` only below jog speed. Alternating physics jitter cannot flicker them.
- **One-shots recover early when gameplay moves on:** `stop` cancels if speed rises above
  1.05 m/s after its minimum 0.06 s, and turn clips cancel when heading resolves.
- **Natural 1x locomotion playback.** `LOCOMOTION_REFERENCE` maps typical gameplay speeds to
  playback rate 1.0 (`walk 2.5`, `jog 4.6`, `run 6.4`, `sprint 9.2`, `accelerate 4.2`,
  `decelerate 3.2`, strafes/backpedal `3.0 m/s`), clamped to 0.75–1.15× and damped. Previously
  the formula-derived references (~0.6–4.2 m/s) spun the legs at 2.2–3.2×, which read as frantic
  limb flailing and 8–11 cm body pops. Strides return near the original silhouette so the boot
  does not tilt 45° on the shin-only rig, and flight hip height now interpolates stance height +
  airborne rise instead of grounding the lowest swing foot (removing the downward body dip).
- **Plant-lock IK is feasibility-gated in game.** `isPlantLockFeasible` locks a cyclic gait foot
  only while turf speed stays within the authored stance sweep (`authoredStanceSpeed`): enter at
  0.78–1.30×, hold until 0.68–1.45× so the lock cannot toggle frame-to-frame at the boundary.
  Arcade run/sprint speeds use natural authored strides (accepting some short-leg slide) instead
  of over-extending the leg; when the lock is active, pelvis drop is capped at 4 cm total per
  frame (shared across both legs) so an unexpected mismatch slides slightly instead of snapping.

### Crossfades, phase continuity and IK

- Transition crossfades: locomotion 0.14 s, accelerate 0.11 s, stop 0.10 s, turn 0.10 s,
  kick/pass action 0.06 s, other actions 0.12 s, recovery 0.12 s. Crossfades use
  `AnimationAction.fadeIn/fadeOut`.
- Normalized stride phase (`time / duration`) is carried across cyclic locomotion switches; a
  per-player deterministic phase offset (number/team) keeps NPC legs from moving in lockstep.
- `cycleTimeScale` is damped each frame (`LOCOMOTION_SYNC.damp = 10`) and clamped to
  0.75–1.15× so clips stay at natural 1x; paused frames (`dt = 0`) do not change timeScale or
  advance the mixer.
- `FootPlantIK` runs after `mixer.update` and before rendering for outfield/field bots (skipped
  for the special close-up hero, paused frames, and cyclic gaits whose turf speed is outside the
  feasibility band). For cyclic clips it uses the exact marker schedule
  (`FootPlant`→`FootLift` is planted); for one-shots it uses a sole-clearance window. While
  planted it remembers the world-space sole point at contact and solves the two-bone
  `Thigh`/`Shin` chain toward it. If the hip is too high for the locked foot, the pelvis sinks by
  at most 4 cm per frame with the mixer rewriting height next frame; larger mismatches are
  rejected by the feasibility gate instead of dragging the body.
- **Render-only shoulder and upper-arm follow-through.** `PlayerModel` applies small damped clavicle
  and axial upper-arm twist offsets after the mixer for locomotion and procedural kick/pass poses;
  transitions and idle settle smoothly. Mocap `Power_Kick_Shot` zeros both procedural layers without
  altering its sampled arm pose. `KeeperRig` applies subtle action-aware clavicle offsets only after
  sampling its glove/limb proxies, leaving collider and held-ball anchors fixed; keeper twist bones
  remain neutral. Tuning lives in `PLAYER_POSE_CONFIG` (`AssetConfig.ts`). No clip hierarchy, root motion or
  gameplay action timing changes.
- **Teleport-safe plant locks (handoff/receive/restart fix).** Plant locks are world-space, so a
  handoff that moves the rig in one step (pass reception swap, Q switch, restart placement) must
  not keep or seed a lock at the old spot. `FootPlantIK` reads the root from the current frame's
  transforms, skips lock creation on a freshly built controller's first update (its parent
  transform can still be stale), drops all locks when the root moves farther than a physical
  frame step (`11 m/s × dt + 0.08 m`), and re-anchors any lock found more than 0.85 m from the
  root. Without this, the leg IK dragged both legs up toward the previous position when the team
  received the ball. `check-duel.mjs` covers the teleport, fresh-controller and stale-lock cases.
- **Seamless control handoff (receive / Q switch).** A handoff swaps which shirt number is
  human-controlled, which rebuilds the human `PlayerModel` and the receiver's `FieldBot` model.
  To keep the reception from blinking or stuttering:
  - The rendered rig follows the authoritative gameplay position every frame (the Rapier physics
    stepper runs before the game steps and interpolates across ticks), removing physics-sync lag.
    A `swap` also sets the outgoing body's `snap` flag so its rigid body teleports instead of
    sliding, and holds its **rendered** spot/rotation (`snapPending`) while the human handoff waits
    for the player step. `takeHandoff()` (the human's player step) releases that hold in the same
    frame the human moves to the receiver's spot, so the human appears at the receiver spot and the
    swapped-out body appears at the old human spot in the **same rendered frame** — no empty
    receiver frame, no overlap frame (pass reception, Q/S switch and restart taker swaps all use
    `swap`).
  - `Outfielder` publishes its live `playback` snapshot (clip, time, duration, timeScale, loop) and
    measured `motion` on its `playbackRef`/motion fields; `Squad.swap` copies both into the handoff.
  - On a controller rebuild `PlayerModel` resets its action state synchronously, starts the new
    action at full weight in that frame (no one-frame bind pose and no fade from bind pose), and
    consumes the handoff seed: the new human avatar continues the receiver's clip at its live time
    and phase, and `LocomotionStateMachine.seedHandoff` resumes an in-flight brake/pivot one-shot or
    seeds the incoming speed so a runner brakes instead of snapping to the ready stance. A
    same-controller transition that arrives without a machine fade (for example a held one-shot
    after a cyclic seed frame) uses `transitionFade(clip)` so it still crossfades instead of cutting.
    Same-clip rebuilds (e.g. the swapped-out AI body) also carry their normalized phase.
- The IK uses no per-frame allocations. `Ankle` and `Toe` are render-only joints: they do not
  change root motion, collision, ball contact or animation clip timing. Boot weights blend across
  the forefoot, while the ankle counter-rotates the shin during stance and the toe follows a
  bounded heel-to-toe roll; swing resets both joints to neutral.

### Markers and ball contact

`CLIP_EVENTS[clip]` (via `clipEvents(clip)`) is the configurable marker table used by debug
tools, tests and future gameplay consumers:

- `FootPlant` / `FootLift` for every cyclic gait from the same duty factor that generates the
  clip's stance/swing split; `idle`/`athleticReady` mark both feet planted; pivots mark support
  plant/lift.
- `kick` and `pass` keep `BallContact` at `STRIKE_CONTACT.kick = 0.25 s` and
  `STRIKE_CONTACT.pass = 0.19 s`, with `FollowThrough` after contact and `RecoveryEnd` at clip
  duration. The existing ball impulse path still consumes `STRIKE_CONTACT`; the marker and the
  impulse share the same constant, so the ball cannot move before `BallContact`.
- `eventsBetween(config, from, to)` returns markers crossed in `(from, to]`; looping clips wrap
  across the cycle boundary and one-shots fire once. `nextEventTime` and `hasBallContact` are
  available for event-driven consumers. Tests assert no marker fires early and that every
  required marker kind exists.

## 3. Mocap pack audit and retargeting path

Source pack: `D:\mocap` (Anderson Rohr football mocap; license permits personal/commercial game
use, no attribution required, but the standalone pack must not be redistributed). Raw FBX stays
outside the repository; only derived/retargeted motion data may be embedded.

Audit of the three copies (`Rokoko_Default`, `iClone`, `UE5`): each contains the same 21 FBX
clips — `Dribble 01–03`, `Juggling 01–03`, `Throw_In`, `Side_Foot_Kick`, `Power_Kick`,
`Penalty_Kick 01–02`, `Goal_Celebration 01–03`, `Goalkeeper_Save 01–03`, `Defending 01–02`,
`Yellow_Card`, `Yellow_And_Red_Card`. Rokoko clips are 60 fps, 61 source bones (Root, Hips,
Spine1–4, Neck, Head, arms/shoulders/hands/fingers, thighs/shins/feet/toes) with root and hips
travel. **The pack contains no idle or locomotion cycles**, so Phase 1 locomotion cannot be
sourced from it; the Phase 1 cycles are procedural planted-foot gaits with a clip/event seam
ready for mocap clips later.

For Phases 2–4, `mocap-retarget.mjs` is the offline retarget tool (root-level Node script, not
part of the runtime bundle or CI):

```
node mocap-retarget.mjs --in D:\mocap\Rokoko_Default\01_Dribble_01.fbx --out retargeted\dribble01.json
node mocap-retarget.mjs --in D:\mocap\Rokoko_Default\06_Side_Foot_Kick.fbx --out retargeted\pass.json --fps 30
```

It parses the FBX with Three.js `FBXLoader` (no new dependency), maps the Rokoko skeleton to the
11 animated game joints (`Hips`, `Spine`, `Head`, arms/forearms, thighs/shins), rebases world
rotations from the source's first frame onto the target rest pose from `buildPlayer`, scales
hips translation from centimetres to the semi-chibi hip height, strips horizontal root travel
(gameplay owns translation), and writes a JSON track set (target joint names, sample times,
quaternions, scaled hips height) for a future `AnimationClip` builder. The source clip duration
is preserved at real-time **1x** (sampling at 30 fps does not change speed); do not time-scale
retargeted clips above 1x when wiring them into Phases 2–4. The game rig's `Left`/`Right` bone
names sit on opposite world X sides from the Rokoko naming, so the tool maps by world side
(source Left ↔ target Right). Phase 2+ should add foot-bone/IK and per-clip contact markers when
those mocap clips are first wired in. Idle/locomotion mocap still requires a separately licensed
locomotion pack (for example Mixamo) if fully mocap locomotion is required later.

**Live mocap charged shot (v0.49.0).** `POWER_SHOT_THRESHOLD = 0.65` (shared with
`BallControlSystem.strikeBall`'s `powerShot` flag) gates a live mocap variant of the `kick` action.
Open-play human charged shots released as `kick` at ≥ 0.65 power (not the special X close-up, and
not passes/tackles) set a `powerKick` ref that makes `PlayerModel` play the derived 0.65 s
`Power_Kick_Shot` segment (source `09_Power_Kick.fbx` 2.05 → 2.70 s at 1×, 21 samples at 30 fps,
mocap contact source 2.30 s = 0.25 s clip time matching `STRIKE_CONTACT.kick`) through a dedicated
action: 0.06 s crossfade like `kick`, `LoopOnce` + clamp, `timeScale = 1`, no stride/phase sync, no
lean/IK. Below 0.65, special close-ups, passes and all other actions use the procedural clips
unchanged. Only the small derived segment (`mocap/PowerKickClip.ts` + `MocapBuilder.ts`) enters the
match bundle; `root.userData.animationState.source` reports `'mocap:Power_Kick_Shot'` or
`'procedural'`. See `docs/mocap-phase2-4.md` §2.1.

## 4. What is intentionally not in this PR

- No Phase 2/3/4 features: no new ball-interaction clips, no shooting/receiving overhaul, no
  changes to pass/kick physics or timing. Existing action clips are byte-for-byte equivalent in
  timing (`ACTION_DURATION`, `STRIKE_TIMING`, `CONTACT_TIME` unchanged).
- No character model, hair, clothing, proportions, camera or map changes.
- No mocap locomotion data or raw FBX in the repo.
- `AnimationDebugPage` plays the authored clips in place for inspection; runtime foot-lock IK is
  not applied on that stage because the debug actor does not travel over the pitch.

## 5. Animation Debug Mode

Open `/?animDebug=1` (dev server or build). The normal match route is unaffected.

- Clip selector with Phase 1 clips and existing action clips.
- Playback speed slider (×0.10–×2.00), play/pause, frame step (1/60 s), restart, timeline scrub
  and keyboard shortcuts (`Space` play/pause, `,`/`.` frame step, `R` replay).
- Front, side and three-quarter cameras.
- Overlays: skeleton (`SkeletonHelper`), foot-contact rings (green when the shoe is grounded,
  amber in swing), ball-contact marker (for clips with `BallContact`, brighter during contact)
  and root-motion arrow. Toggles can disable each layer.
- Live readout: current state/mode, clip, time/duration, active markers at the playhead, and
  root-motion status (clips strip XZ root motion so gameplay drives movement).

## 6. Verification

Run in the worktree:

- `node motion-checks.mjs` — 1x stride reference/cadence, additive lean, foot-slip proxy/goal
  impact (existing).
- `node check-duel.mjs` — includes Phase 1 checks: all 15 clips exist with matching durations,
  no horizontal root translation, natural 1x references and plant-lock feasibility, ground
  penetration/foot lift/mirroring metrics, marker coverage and timing, state-machine
  transitions/hysteresis/one-shots/cooldowns, no-flicker running/turn/stop guards, and real-rig
  foot-plant IK lock accuracy (matched cadence = 0.9 mm max; capped cadence mismatch stays
  bounded) vs unlocked drift.
- `npm run build` — TypeScript strict build + production bundle.
- `npm run lint -- src ...` — no new errors.
- `node keeper-arena.mjs` / `node keeper-scenes.mjs` — keeper regressions (expected unaffected).
- Browser verification: `?animDebug=1` smoke test of selector, play/pause, frame step, camera
  buttons, marker readout and zero console errors; normal game smoke test for console errors.

Known limits / follow-ups:

- Planted feet lock at the sole reference point; ankle/toe orientation is render-only and the
  gameplay IK/contact chain remains `Thigh`/`Shin`.
- Because the short semi-chibi legs cannot plant at arcade run/sprint speeds without spinning
  them faster than 1x, locomotion now prioritizes natural 1x cadence; feet can slide somewhat at
  top speed and cyclic gait IK is skipped when the turf speed does not match the authored stance
  sweep. A rig with foot bones plus longer stride geometry (or slower gameplay speeds) would
  close that gap without reintroducing the jitter regression.
- The performance is tuned on desktop browser checks; 60 fps target is maintained by reusing
  mixer actions and no per-frame allocations in IK (see browser smoke results in PR).
