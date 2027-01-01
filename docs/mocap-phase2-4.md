# Phase 2–4 mocap preview (field + goalkeeper)

Status: **preview / derived-clip infrastructure** for Phases 2–4, plus live `Power_Kick_Shot`,
`Side_Foot_Pass`, `Live_Dribble`, and `First_Touch` segments (v0.55.0). The retargeted clips below are generated from the licensed Anderson
Rohr football mocap pack (`D:\mocap`, Rokoko export) and can be inspected in the browser at
`/?mocapDebug=1`. Only small derived action segments are wired into live gameplay; action clip
timings and ball physics are unchanged. Raw FBX stays outside the repository; only derived clip modules under
`src/game/entities/player/mocap/clips/` are committed.

## 1. Clip mapping

| Derived clip id | Source FBX (`D:\mocap\Rokoko_Default\`) | Role / preview rig | Purpose | Source duration | Samples @ 30 fps |
|---|---|---|---|---|---|
| `Dribble_01` | `01_Dribble_01.fbx` | field / `buildPlayer('home', 10)` | Phase 2 dribbling | 5.93333 s | 179 |
| `Side_Foot_Kick` | `08_Side_Foot_Kick.fbx` | field / `buildPlayer('home', 10)` | Phase 3 pass | 4.51667 s | 136 |
| `Power_Kick` | `09_Power_Kick.fbx` | field / `buildPlayer('home', 10)` | Phase 3 shot (full preview clip) | 4.45 s | 134 |
| `Power_Kick_Shot` | `09_Power_Kick.fbx` | field / `buildPlayer('home', 10)` | **Live charged-shot segment** (source 2.05–2.70 s) | 4.45 s (0.65 s segment) | 21 |
| `Side_Foot_Pass` | `08_Side_Foot_Kick.fbx` | field / `buildPlayer('home', 10)` | **Live human open-play pass** (source 1.427–1.927 s) | 4.51667 s (0.5 s segment) | 16 |
| `Live_Dribble` | `01_Dribble_01.fbx` | field / `buildPlayer('home', 10)` | **Live controlled-carry cycle** (source 2.71667–3.45 s) | 5.93333 s (0.73333 s segment) | 23 |
| `First_Touch` | `01_Dribble_01.fbx` | field / `buildPlayer('home', 10)` | **Render-only first-touch cue** (source 0.4–0.9 s) | 5.93333 s (0.5 s segment) | 16 |
| `Goalkeeper_Save_01` | `15_Goalkeeper_Save_01.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 7.18333 s | 216 |
| `Goalkeeper_Save_02` | `16_Goalkeeper_Save_02.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 4.38333 s | 132 |
| `Goalkeeper_Save_03` | `17_Goalkeeper_Save_03.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 8.91667 s | 268 |

The source durations in the table are the full FBX lengths. The six full clips trim the single
1-frame bind/T-pose lead-in (`sourceStart = 0.01667 s`) so the real take spans
`sourceStart → sourceDuration` at 1x playback (`duration = sourceDuration - sourceStart`; derived
playback durations: 5.91667, 4.5, 4.43333, 7.16667, 4.36667, 8.9 s). `Power_Kick_Shot` is a derived
source **segment**: `sourceStart = 2.05 s`, `sourceEnd = 2.70 s`, `sourceDuration = 4.45 s` recorded
for reference, `duration = sourceEnd - sourceStart = 0.65 s` at 1x (trim only, no time scaling),
21 samples at 30 fps. Its kick swing contacts the ball at source ~2.30 s, i.e. 0.25 s from clip start,
matching `STRIKE_CONTACT.kick` and the existing `ACTION_DURATION.kick = 0.65 s` (see section 2.1).

### Retarget contract

- Target: the shared 19-bone semi-chibi skeleton (`PlayerRig`). Field and goalkeeper use the same
  skeleton; the keeper differs only by kit, gloves and cap, so the same retarget rest pose applies.
- Animated joints (11): `Hips`, `Spine`, `Head`, `LeftArm`, `LeftForearm`, `RightArm`, `RightForearm`,
  `LeftThigh`, `LeftShin`, `RightThigh`, `RightShin`.
- Source mapping (`target ← source`): `Hips ← Hips`, `Spine ← Spine2`, `Head ← Head`,
  `LeftArm ← RightArm`, `RightArm ← LeftArm`, `LeftForearm ← RightForeArm`, `RightForearm ← LeftForeArm`,
  `LeftThigh ← RightThigh`, `RightThigh ← LeftThigh`, `LeftShin ← RightShin`, `RightShin ← LeftShin`.
  Left/right is mapped by world side because the Rokoko anatomical Left sits on `+X` while the game rig
  names its `+X` side `Right`.
- Rotations are sampled as world orientation deltas from the source's rest (bind) pose and applied
  to the target calibration pose, then converted to local bone quaternions (rounded to 6 decimals,
  unit length). Rokoko's rest pose is a T-pose (arms out sideways) while the game rig rests with
  arms hanging down, so the arm/forearm target calibration is a ±90° roll about Z to T-pose before
  applying the source delta; without it, lowering the mocap arms rotated the target arms ~90° past
  arms-down through the torso (gloves looked detached/floating).
- Hips translation: vertical bob only, scaled from source centimetres to the game hip height
  (`heightScale ≈ 0.009149`, rest hip height 0.86 m). **Horizontal root travel is stripped**: the
  derived data has no X/Z position arrays and the built `Hips.position` track keeps `x = z = 0`.
  Gameplay (or a future visual offset) owns horizontal translation, so nothing moves twice.

## 2. 1× real-time playback contract

- Every source FBX clip starts with one bind/T-pose frame at `t = 0`, then jumps to the take on
  frame 1 (`1/60 s`). The retargeter trims that single lead-in frame: `sourceStart = 0.01667 s`,
  `duration = sourceDuration - sourceStart` (≈ 0.01667 s shorter than the full FBX clip;
  `sourceDuration` still records the full source length). Playback stays 1x real time.
- Sample spacing is uniform in trimmed source time: `times[i] = duration * i / (frameCount - 1)`
  from `0` to `duration`. Sampling at 30 fps does not change speed. `frameCount` counts both
  endpoints (`round(duration * 30) + 1`), so `(frameCount - 1) / fps` matches `duration` within half
  a frame.
- `playbackSpeed: 1` is part of the data. `buildMocapClip` creates a `THREE.AnimationClip` whose
  `duration` is `data.duration`; preview playback keeps `action.timeScale = 1` and advances the
  timeline directly in seconds. A one-shot clip therefore takes the full trimmed source span to
  play. Sampling uses `LoopOnce` + `clampWhenFinished`, so the last key is the true source end pose
  (not a `LoopRepeat` wrap to frame 0), and the first key is the take pose at `1/60 s` (no bind
  snap).
- **Do not** time-scale these clips above 1× when wiring Phases 2–4. Gameplay timing (ball impulse,
  contact window, etc.) must be aligned to the clip at 1× (markers / source seconds), not by speeding
  the animation up.

### 2.1 `Power_Kick_Shot` segment and live charged-shot wiring

- **Segment/contact alignment.** In `09_Power_Kick.fbx` (4.45 s at 60 fps source, sampled at 30 fps),
  the right-toe forward extension relative to the hips rises to ~0.40 m at 2.30 s and peaks ~0.49 m at
  ~2.37 s. The derived segment covers source **2.05 → 2.70 s** = **0.65 s** at 1x (21 samples incl.
  endpoints), so source 2.30 s lands exactly at **0.25 s** clip time: `STRIKE_CONTACT.kick = 0.25`,
  follow-through continues to 0.45 s and recovery to 0.65 s. No time scaling is applied; the segment
  is sampled uniformly over the trimmed span (`times[i] = 0.65 * i / 20`).
- **Threshold.** `POWER_SHOT_THRESHOLD = 0.65` in `GameConfig.ts` is shared by
  `BallControlSystem.strikeBall` (`powerShot = shotPower >= POWER_SHOT_THRESHOLD` for red kicks) and
  the animation selector. `usesPowerKick(power)` / `selectPowerKick(strike, power, special)` in
  `mocap/PowerKickClip.ts` require `strike === 'kick'`, `!special`, and `power >= 0.65`.
- **Gameplay selection.** `ChibiPlayer` sets `powerKick` on the `kick` action on release (and for
  direct charged restart shots) when `selectPowerKick(strike, gameRuntime.shotPower)` is true, and
  clears it on action end, reset/restart, result, handoff and the special X close-up. Passes, tackles,
  low/cross styles below 0.65 and the special close-up stay procedural. Ball physics, impulses,
  `ACTION_DURATION`, `STRIKE_CONTACT`, `STRIKE_TIMING` and the 0.25 s contact are unchanged.
- **Restart path.** The restart branch uses `selectRestartPowerKick(action, shotPower, keeperHold)`:
  keeper-held restarts (`keeperRestart(r)`: `keeper` or `clearance` with `squad.hasKeepers`) are
  distribution throws/punts that `BallStep`/`SquadRestarts` already strike as `pass`, so they never set
  `powerKick` / `gameRuntime.powerKick` or request `Power_Kick_Shot`. Direct charged restart shots
  (corner, 3v3–5v5 kickoff) set the flag via the same 0.65 threshold, but the restart branch resumes
  play the same frame like the existing procedural restart kick, so the restart kick action itself is
  only visible for one frame (pre-existing limitation; no stuck state). Open-play charged shots play
  the full 0.65 s mocap segment.
- **Live playback.** `PlayerModel` keeps a dedicated one-shot action for the derived clip created by
  `mocap/PowerKickClip.ts` → `mocap/MocapBuilder.ts`; only the 21-sample segment module
  (`clips/Power_Kick_Shot.ts`) is bundled into the match chunk (the full preview catalog stays lazy
  in `MocapClips.ts`). The action crossfades 0.06 s like `kick`, uses `LoopOnce` + `clampWhenFinished`,
  `timeScale = 1`, and is excluded from stride/phase sync, additive lean and foot IK. Its logical clip
  stays `kick`; `root.userData.animationState` exposes `source: 'mocap:Power_Kick_Shot'` vs
  `'procedural'` (and `powerKick` boolean), with a dev-only `window.__sanPhuiAnimation.human` probe for
  browser checks, and `gameRuntime.powerKick` mirrors the live flag.

## 3. Deriving and regenerating clip data

### v0.55.0 live ball-action segments

- `Side_Foot_Pass` is the 0.50 s trim of `08_Side_Foot_Kick.fbx`, source 1.427–1.927 s at 1x. Source inspection of `RightToeTip` relative to `Hips` finds the forward strike apex around 1.617 s; the derived `contactTime = 0.19 s` aligns `sourceStart + contactTime` to 1.617 s and unchanged `STRIKE_CONTACT.pass`. `ACTION_DURATION.pass` remains 0.5 s. Normal open-play human passes use the mocap segment; restart/set-piece paths retain procedural fallback. `strikeBall`, charge, aim, impulse and ball timing remain authoritative.
- `Live_Dribble` uses a 23-sample 0.73333 s segment at 1x. The maximum joint endpoint seam is <0.5 rad. It selects only while the human is in playing phase, actually controlling the ball, moving 0.35 m/s through `PLAYER_CONFIG.walkSpeed` (6.4 m/s), and not in an action. Sprint above normal walk speed (including the configured 9.2 m/s sprint) retains procedural locomotion; the live segment stays at its source 1x cadence. Root X/Z remain stripped; normal crossfade returns to locomotion when carrying/action state changes.
- `First_Touch` is a 0.5 s segment from the dribble take, used as a render-only in-place cue when `touchBall` accepts a new human control transition from a live red pass. This covers both a human already controlling the intended receiver and a receiver who just took a human handoff; it does not depend on a Squad handoff flag. A strike id plus shirt number prevents the passer from cueing on their own release/recapture while permitting a different controlled receiver. The pack has no clearly distinct trap take; this is not represented as an authored trapping action and does not affect ball physics or timing.
- `LiveBallClips.ts` imports only the three small segments into the live player. The full `MocapClips.ts` catalog remains in the lazy preview route. `mocap-retarget.mjs --only Side_Foot_Pass,First_Touch,Live_Dribble` regenerates only these modules, without rewriting the existing six full clips.
- The face atlas adds a restrained cheek tone and hair receives sparse deterministic vertex-colour glints; existing footballFace identity and five simple approved haircuts remain intact. Hair is still procedural geometry.

`mocap-retarget.mjs` is the offline Node tool (`FBXLoader` from the existing Three.js dependency,
no new packages). It stays out of the runtime bundle and CI.

```powershell
# Regenerate the committed runtime clip modules (1x, 30 fps; six full source clips + Power_Kick_Shot segment):
node mocap-retarget.mjs --pack D:\mocap\Rokoko_Default --out-dir src/game/entities/player/mocap/clips --fps 30

# Single ad-hoc clip to JSON (debugging / future clips):
node mocap-retarget.mjs --in D:\mocap\Rokoko_Default\01_Dribble_01.fbx --out retargeted\dribble01.json --fps 30
```

- Batch mode writes one `src/game/entities/player/mocap/clips/<ClipId>.ts` module per preset clip,
  typed by `MocapClipData` from `MocapTypes.ts`. Preset entries may carry `segment: { start, end }`
  (`Power_Kick_Shot`: 2.05 → 2.70 s) to sample a derived source range at 1x while keeping the full
  `sourceDuration`; `sourceEnd` is written only for segments. The tool validates finite values, unit
  quaternions, strictly increasing times, `duration === (sourceEnd ?? sourceDuration) - sourceStart`
  (trim only, 1x speed), frame-count consistency, no horizontal root arrays, positive finite hips
  height, and endpoint continuity (first/last step < 0.45 rad, end pose differs from start) before
  writing. The batch run reproduces the six existing clip modules unchanged and adds
  `Power_Kick_Shot.ts`.
- Runtime loading/building lives in `src/game/entities/player/mocap/MocapClips.ts`:
  `MOCAP_CLIPS` (catalog, includes `Power_Kick_Shot`), `MOCAP_CLIP_BY_ID`, `buildMocapClip(data)`
  (re-exported from `MocapBuilder.ts`) and `createMocapClips()`. `buildMocapClip` produces 11
  `QuaternionKeyframeTrack`s plus one `Hips.position` track carrying vertical bob only (`x = z = 0`).
  The live match imports only `PowerKickClip.ts` (which uses `MocapBuilder.ts` + the segment), never
  `MocapClips.ts`.

## 4. Mocap Preview

Open `/?mocapDebug=1` on the dev server or production build (the route is lazy-loaded into its own
chunk, so the normal match bundle does not include mocap data). The match route is unaffected.

- Clip selector: **Field · Phase 2–4** (`Dribble_01`, `Side_Foot_Kick`, `Power_Kick`,
  `Power_Kick_Shot`) and **Goalkeeper** (`Goalkeeper_Save_01/02/03`). Default clip is
  `Goalkeeper_Save_01` on the yellow
  keeper (`buildPlayer('goalkeeper', 1)`); field clips use `buildPlayer('home', 10)`. No appearance,
  hair or proportion changes.
- Playback is locked to **1× real-time** (speed control disabled at ×1.00). Controls: Play/Pause,
  frame step (one source frame, 1/30 s), Replay, timeline scrub. The panel shows playback state,
  source duration, sample count/rate and "1× real-time".
- Front, side and three-quarter cameras. Stage matches the Phase 1 animation lab (clean dark ground
  circle + grid + two directional lights).
- Keyboard: `Space` play/pause, `,` / `.` frame step, `R` replay.
- A one-shot clip clamps on its final frame at `t = duration` and shows paused; Replay/Play restarts.

## 5. Tests

- `node motion-checks.mjs` section 9 (derived mocap clips):
  - all ten clip ids exist with expected role/rig/source file (six full clips + four derived segments);
  - full clips: `sourceStart = 1/60 s` trims the bind lead-in; `duration = sourceDuration - sourceStart`
    keeps 1x speed and matches the audited full FBX source duration; `Power_Kick_Shot`: source
    2.05–2.70 s of the 4.45 s clip, `duration = 0.65 s`, 21 samples at 30 fps, 1x (no time scaling);
    `playbackSpeed === 1`;
    frame count matches `duration × 30` (half-frame rounding) and sample times are uniform and span
    `0 → duration`;
  - endpoint continuity: first/last frame joint angular step < 0.45 rad (no bind/T-pose start
    snap, no `LoopRepeat` end wrap) and end pose differs from start;
  - arm calibration probes: ~1.36 s forearms hang below shoulders on their own side;
  - every joint has `frameCount` finite unit-length quaternions (`|q|` within 1e-4 of 1);
  - no horizontal root translation (no X/Z arrays; built `Hips.position` has `x = z = 0` every key)
    while hips height stays positive, in rig range and animated (variation > 0.02 m);
  - built `THREE.AnimationClip` has `duration === data.duration`, 11 quaternion tracks + 1 position
    track, finite values, keys from `0` to `duration`;
  - a real `AnimationMixer` with default `timeScale = 1` advances half the playback duration in half
    a playback duration of mixer time and finishes at that duration;
  - `Power_Kick_Shot` alignment: `sourceStart + 0.25 = 2.30 s` (mocap contact ↔ `STRIKE_CONTACT.kick`),
    `duration = ACTION_DURATION.kick = 0.65 s`, a real mixer reaches 0.25 s in 0.25 s and clamps at
    0.65 s; `POWER_SHOT_THRESHOLD = 0.65`, `usesPowerKick`/`selectPowerKick`/`playbackSource` keep
    below-threshold, pass, special and hero-close-up requests procedural;
  - `check-duel.mjs` repeats the segment/mixer checks and asserts the shared constant in
    `BallControlSystem` plus the live `ChibiPlayer`/`PlayerModel` wiring and bundle boundary;
  - the keeper rig builds and carries all 11 mapped joints.
- `npm run build`, `npx oxlint` on touched files, `node check-duel.mjs` (gameplay regression gate).
- Browser check: `/?mocapDebug=1` loads with zero console errors, clip selector works for field and
  keeper clips, playback runs at 1× (≈1 s timeline per 1 s wall clock), pause holds, frame step moves
  1/30 s, replay restarts, one-shot ends at the source duration, cameras switch, and screenshots show
  the keeper in yellow kit for saves and home #10 for field clips.

## 6. Known limitations

- 11 animated joints only: no ankle, toe, clavicle, finger or face motion; rigid two-bone legs mean
  shoe pitch follows the shin (existing rig limitation).
- Horizontal root travel is stripped, so a dive or approach plays in place. Keeper dives look like a
  pose in place until gameplay adds the lateral visual offset (or the keeper body is moved by the
  save controller).
- 30 fps derived data sampled from 60 fps source clips: smooth for preview and 1× actions; explore
  60 fps if a fast kick/save shows interpolation issues in-engine.
- `Power_Kick_Shot` is hooked into charged kicks (`kick` at ≥ 65% charge); `Side_Foot_Pass`,
  `Live_Dribble`, and `First_Touch` provide the live pass/carry/receiver cue. Full `Dribble_01`,
  `Side_Foot_Kick`, full `Power_Kick` and the goalkeeper saves remain preview-only. Contact for
  `Power_Kick_Shot` is aligned by the documented segment trim (source 2.30 s → 0.25 s), not by a
  general marker table yet; `STRIKE_TIMING`/`CLIP_EVENTS` for the procedural `kick` are unchanged.
- Live preview smoke and the rest of the live animation state machine, locomotion, ball physics,
  keeper AI and character art are unchanged by this hook.

## 7. Next steps — wiring mocap into live gameplay (Phases 2–4)

1. **Markers first (shared seam).** Extend the retarget tool to emit per-clip marker times in source
   seconds (foot plant/lift, ball contact, follow-through, recovery) by inspecting the source foot
   trajectories in the same 1× timeline. Consume them through `CLIP_EVENTS` in `PlayerAnimations.ts`
   (or a mocap event table) so ball impulse and animation contact share one timestamp.
2. **Phase 2 — dribbling (`Dribble_01`).** Keep the Phase 1 locomotion state machine for travel.
   Add a `dribble` action request that plays `Dribble_01` at 1× as a one-shot on ball approach/touch
   (crossfade from locomotion 0.12–0.14 s, return to locomotion/ready on `RecoveryEnd`), and align
   `BallControlSystem` touch timing to the derived contact marker. `Hips` X/Z stay zero; movement
   remains gameplay-driven.
3. **Phase 3 — pass/shot (`Side_Foot_Kick`, `Power_Kick`).** Charged shot half done: `Power_Kick_Shot`
   (trimmed 2.05–2.70 s segment, 1×, contact 0.25 s) now plays for open-play `kick` at ≥ 65%
   charge with procedural fallback below threshold and for special shots. Remaining: wire
   `Side_Foot_Kick` for passes and/or lower-power shots with the same trimmed-segment/marker
   approach, and keep `STRIKE_CONTACT`/`BallControlSystem` in sync in the same change.
4. **Phase 4 — goalkeeper (`Goalkeeper_Save_01/02/03`).** Map saves by ball side/height after
   studying each clip's dive direction and reach, play the chosen clip at 1× from the keeper's
   `set`/`ready` state, add a visual-only lateral offset matching the dive while the keeper's
   gameplay collider stays authoritative, and fall back to the current procedural keeper pose for
   shots outside the clip's coverage. Re-run `node keeper-arena.mjs` and `node keeper-scenes.mjs`.
5. **Bundle/loading.** Load mocap clip modules through dynamic `import()` only when a mocap action
   is first requested (the debug route already splits them into a separate chunk), and keep the
   derived data small; consider 60 fps only for the clips that need it.
6. **Rig follow-up.** If planted mocap feet read poorly with shin-only feet, add a foot/ankle bone
   and re-weight in a dedicated rig task (no silhouette change) before retargeting those clips.
