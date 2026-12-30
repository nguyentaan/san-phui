# Phase 2–4 mocap preview (field + goalkeeper)

Status: **preview / derived-clip infrastructure** for Phases 2–4. The six retargeted clips below are
generated from the licensed Anderson Rohr football mocap pack (`D:\mocap`, Rokoko export) and can be
inspected in the browser at `/?mocapDebug=1`. **Live gameplay, `PlayerModel`, the locomotion state
machine, action clip timings and character art are unchanged.** Raw FBX stays outside the repository;
only the small derived clip modules under `src/game/entities/player/mocap/clips/` are committed.

## 1. Clip mapping

| Derived clip id | Source FBX (`D:\mocap\Rokoko_Default\`) | Role / preview rig | Purpose | Source duration | Samples @ 30 fps |
|---|---|---|---|---|---|
| `Dribble_01` | `01_Dribble_01.fbx` | field / `buildPlayer('home', 10)` | Phase 2 dribbling | 5.93333 s | 179 |
| `Side_Foot_Kick` | `08_Side_Foot_Kick.fbx` | field / `buildPlayer('home', 10)` | Phase 3 pass | 4.51667 s | 136 |
| `Power_Kick` | `09_Power_Kick.fbx` | field / `buildPlayer('home', 10)` | Phase 3 shot | 4.45 s | 134 |
| `Goalkeeper_Save_01` | `15_Goalkeeper_Save_01.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 7.18333 s | 216 |
| `Goalkeeper_Save_02` | `16_Goalkeeper_Save_02.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 4.38333 s | 132 |
| `Goalkeeper_Save_03` | `17_Goalkeeper_Save_03.fbx` | goalkeeper / `buildPlayer('goalkeeper', 1)` | Phase 4 keeper save | 8.91667 s | 268 |

The source durations in the table are the full FBX lengths. Every clip trims the single 1-frame
bind/T-pose lead-in (`sourceStart = 0.01667 s`) so the real take spans
`sourceStart → sourceDuration` at 1x playback (`duration = sourceDuration - sourceStart`; derived
playback durations: 5.91667, 4.5, 4.43333, 7.16667, 4.36667, 8.9 s).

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

## 3. Deriving and regenerating clip data

`mocap-retarget.mjs` is the offline Node tool (`FBXLoader` from the existing Three.js dependency,
no new packages). It stays out of the runtime bundle and CI.

```powershell
# Regenerate the six committed runtime clip modules (1x, 30 fps, full source clips):
node mocap-retarget.mjs --pack D:\mocap\Rokoko_Default --out-dir src/game/entities/player/mocap/clips --fps 30

# Single ad-hoc clip to JSON (debugging / future clips):
node mocap-retarget.mjs --in D:\mocap\Rokoko_Default\01_Dribble_01.fbx --out retargeted\dribble01.json --fps 30
```

- Batch mode writes one `src/game/entities/player/mocap/clips/<ClipId>.ts` module per preset clip,
  typed by `MocapClipData` from `MocapTypes.ts`. The tool validates finite values, unit quaternions,
  strictly increasing times, `duration === sourceDuration - sourceStart` (trimmed bind lead-in,
  1x speed) and frame-count consistency before writing.
- Runtime loading/building lives in `src/game/entities/player/mocap/MocapClips.ts`:
  `MOCAP_CLIPS` (catalog), `MOCAP_CLIP_BY_ID`, `buildMocapClip(data)` and `createMocapClips()`.
  `buildMocapClip` produces 11 `QuaternionKeyframeTrack`s plus one `Hips.position` track carrying
  vertical bob only (`x = z = 0`).

## 4. Mocap Preview

Open `/?mocapDebug=1` on the dev server or production build (the route is lazy-loaded into its own
chunk, so the normal match bundle does not include mocap data). The match route is unaffected.

- Clip selector: **Field · Phase 2–4** (`Dribble_01`, `Side_Foot_Kick`, `Power_Kick`) and
  **Goalkeeper** (`Goalkeeper_Save_01/02/03`). Default clip is `Goalkeeper_Save_01` on the yellow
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
  - all six clip ids exist with expected role/rig/source file;
  - `sourceStart = 1/60 s` trims the bind lead-in; `duration = sourceDuration - sourceStart` keeps
    1x speed and matches the audited full FBX source duration; `playbackSpeed === 1`;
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
- No contact markers (`BallContact`, follow-through, recovery) are derived yet, so these clips are
  not hooked into live actions.
- Preview-only: `PlayerModel`, live animation state machine, `STRIKE_CONTACT`/`STRIKE_TIMING`,
  ball physics, keeper AI and character art are untouched.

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
3. **Phase 3 — pass/shot (`Side_Foot_Kick`, `Power_Kick`).** Add mocap variants behind the existing
   `pass`/`kick` action requests in `PlayerModel` (keep procedural fallback). Set the ball contact
   time from the derived marker and keep `STRIKE_CONTACT`/`BallControlSystem` in sync in the same
   change; start the clip early enough that contact lands on the gameplay strike time without
   altering `timeScale`. Audit wind-up duration at 1× (source clips are several seconds long — plan a
   trimmed, explicitly documented segment or a faster approach transition if full-length clips
   read as slow; trimming keeps 1× speed).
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
