# SÂN PHỦI — Repository Audit (Initialization)

- **Date:** 2026-12-29
- **Branch / HEAD:** `fix/goalkeeper-reflexes-v0.34` @ `32d992ba0974ae5800270bd41e675f8a00ecda56` ("Release Sân Phủi v0.34.0 with reliable goalkeeper dives")
- **Version:** 0.34.0 (`package.json`)
- **Environment:** OpenCode 1.19.6, Node v24.21.0, npm 11.19.0, Windows / PowerShell
- **Pre-existing worktree state:** `package.json` and `package-lock.json` were already modified before this audit by adding `@opencode-ai/sdk@^1.19.6`. This is unrelated to the game runtime; it was left untouched and is not part of the initialization commit.

## 1. Technology stack

| Area | Technology | Version / evidence |
|---|---|---|
| UI | React, React DOM | 19.3.1 (`package.json`) |
| 3D rendering | Three.js, `@react-three/fiber`, `@react-three/drei` | 0.188.0 / 9.8.2 / 10.7.9 |
| Physics | Rapier via `@react-three/rapier`, `@dimforge/rapier3d-compat` in headless tests | 2.2.0 |
| State | Zustand vanilla stores (`match`, `sound`) | 5.1.1 |
| Styling | Tailwind CSS v4 with `@tailwindcss/vite` | 4.3.5 |
| Build | Vite + `@vitejs/plugin-react`, TypeScript | Vite 8.4.6 (build output), TS ~7.1.2 |
| Lint | Oxlint (`.oxlintrc.json`, no ESLint) | 1.98.0 |
| Audio | Web Audio API, synthesised in code | `src/game/audio/Sound.ts` |
| Tests | Node 24 scripts using `node:module` hooks + `node:assert/strict` | `check-duel.mjs`, `match-sim.mjs`, `keeper-arena.mjs`, `check-balance.mjs` |
| CI | GitHub Actions (`ubuntu-latest`, Node 24) | `.github/workflows/ci.yml` |

No test framework, browser automation, or GLB/asset pipeline is installed.

## 2. Architecture

```text
src/
  main.tsx                 Boot: touch/link opens the 5-shot challenge before first render
  App.tsx                  Renders MatchPage
  app/                     React UI shell only (HUD, touch HUD, pause, radar, canvas, goal banner)
  game/
    core/                  GameConfig, AssetConfig, FieldBounds, GameRuntime, GameLoop, GameEvents, CupConfig
    systems/               Match, BallStep, BallControlSystem, KickControl, MovementSystem, Restarts,
                           Squad, SquadRestarts, Outfielder, KeeperConfig/Vision/Prediction/Motion/Handling
    entities/              Football, ChibiPlayer, FieldBot, Goalkeeper, PlayerModel/Rig/Animations/Art/Face,
                           KeeperRig, TeammateMarker, BallTrail, PowerShot, KeeperDebug
    controls/              InputManager (keyboard + shared touch input path)
    camera/                SidelineCamera, BroadcastMotion
    scene/                 GameScene, Pitch, Environment, toon/outline, procedural environment/ props
    maps/                  MapRegistry + configurations/saigonNight
    audio/                 Synthesised event sounds
  shared/                  Types, math helpers, palette constants
```

Key architectural rules confirmed in code and `docs/architecture.md`:

- **Match owns match state.** `src/game/systems/Match.ts` creates a vanilla Zustand store, exports a read-only `match` surface, and changes state only through its commands and helpers. Commands include `setMode`, `setDifficulty`, `resetPlay`, `score`, `beginRestart`, `resumePlay`, `setShot`, `setControlled`, `startChallenge`, `startCup`, `togglePause`, `pauseMatch`, `recordStrike` and `tick`; conditional/timer helpers include `restartTimedOut`, `awayRestartReady`, `celebrationOver` and `judgeBall`. Phases are a tagged union: `playing`, `restart`, `result`, `fullTime`.
- **Single gameplay order.** `core/GameLoop.ts` registers two steps with `useGameStep`: `player` (`ChibiPlayer`) then `ball` (`BallStep.step`, which runs ball touch, squad AI, match tick). Rapier's physics step runs outside this loop. Camera/effects use their own `useFrame` and must not mutate match state.
- **Single strike path.** Every human/AI/restart/tackle strike goes through `strikeBall` in `BallControlSystem.ts`, which sets velocity, strike runtime fields, records the strike and emits a `kick` event.
- **Runtime state, not React state.** Per-frame values live in the mutable `gameRuntime` object (`core/GameRuntime.ts`), exposed as `window.__sanPhuiRuntime` in dev.
- **Data-driven maps.** `MapRegistry.ts` registers `saigonNight`; `GameScene` mounts only the active map config.
- **Events are one-way.** `GameEvents.ts` emits `kick`, `goal`, `save`, `post`, `whistle`, `fullTime`; listeners (sound/effects) never call match commands.

### Frame flow (observed)

1. `main.tsx` selects the initial mode (touch or friend challenge link → challenge).
2. `GameCanvas` mounts `<Physics>` with `GameScene`; `useBeforePhysicsStep` poses keepers and bends the ball, Rapier steps.
3. `useAfterPhysicsStep` runs `BallStep.afterPhysics` (goal-line/boundary judgement).
4. `useGameLoop` handles pause keys and skips work while paused; otherwise `player` step then `ball` step run in order.
5. `BallStep.step` may reset the ball, start restarts, run `touchBall`, update `Squad`, and tick the match clock.
6. `SidelineCamera`, `BallTrail`, `PowerShot`, `PlayerModel`, `FieldBot`, `Radar`, etc. update visuals from runtime state.

## 3. Existing gameplay systems

| System | Main files | Current behavior |
|---|---|---|
| Player movement | `systems/MovementSystem.ts`, `entities/ChibiPlayer.tsx`, `core/GameConfig.ts` | Arcade acceleration/deceleration, walk 6.4 m/s, sprint 9.2 m/s (hold E or full touch stick), plant-foot cut when controlling ball, smooth facing, pitch clamp, 0.72 m player separation, committed slide tackle 10 m/s for 0.5 s with reach/cone/win window and 0.8 s stun, restart defence exclusions. |
| Ball physics | `entities/Football.tsx`, `systems/BallStep.ts`, `systems/BallControlSystem.ts`, `entities/FootballModel.tsx` | Rapier dynamic ball (radius 0.17, mass 0.43, friction 0.65, restitution 0.52, damping 0.18/0.28, CCD). Discrete velocity-change dribble touches; charged pass/shot; lob (A), through ball (W), curl (Z + D), low shot (double D); ball curl via impulse; goal/post/net handling; anti-wedge bounce; keeper catch/parry/rebound handling. |
| Match rules | `systems/Match.ts`, `systems/Restarts.ts`, `systems/BallStep.ts`, `systems/SquadRestarts.ts` | Modes: shooting practice (size 0), 1v1 small goals, 2v2–5v5, 5-shot challenge, 3-match neighbourhood cup. 3-minute clock (180 s) in matches, running only in `playing`. Restarts: kickoff, line, corner, clearance, keeper, indirect; 4 s non-kickoff limit with timeout turnover; reasons `late`, `twice`, `direct`, `area`; second-touch rule from 3v3; direct-goal restrictions; full-time summary (shots, possession, tackles); pause; localStorage records for challenge/cup/mute. |
| Passing and shooting | `core/GameConfig.ts`, `core/AssetConfig.ts`, `systems/KickControl.ts`, `systems/BallControlSystem.ts`, `systems/Squad.ts` | Charge model 0.95 s (pass 1.2 s on set pieces), power bar in HUD, aim corners with 1/2/3 or arrows, assisted aim in matches and facing-based aim in 1v1, lob weighted to receiver over `LOB_FLIGHT` 1.06 s, through-ball lead, shot speed/lift formulas. |
| Player switching | `systems/SquadRestarts.ts`, `entities/ChibiPlayer.tsx`, `entities/TeammateMarker.tsx` | Q switches when off the ball and not mid-action/charging/holding; nearest teammate ringed; handoff resets state; automatic handoff/swap on AI control; model cache keyed by team/number/colour. |
| Team AI | `systems/Squad.ts`, `systems/SquadRestarts.ts`, `systems/Outfielder.ts`, `systems/Match.ts` (`blueSkill`) | Formation shift by ball position, nearest chaser, second presser and goal cover on hard settings, receiver runs under high/through balls, wing overlap, clearance under pressure, pass/shoot/carry decisions with clearance scoring, blue difficulty profiles (easy/normal/hard) plus per-team-size overrides; red teammates play at normal profile. |
| Goalkeeper AI | `systems/KeeperConfig.ts`, `KeeperVision.ts`, `KeeperPrediction.ts`, `KeeperMotion.ts`, `KeeperHandling.ts`, `entities/Goalkeeper.tsx`, `entities/player/KeeperRig.ts` | Explicit state machine (`READY` → `TRACKING`/`POSITIONING` → `PREPARE_SAVE` → save states → `LANDING` → `RECOVERY`, plus `HOLDING_BALL`/`DISTRIBUTION`). Vision samples ball/players, prediction includes gravity, damping, bounces, scripted curl, spin and Coulomb friction; timed reach and save scoring; committed saves lock locomotion; physical Rapier glove/limb proxies decide catch/parry/block/spill; outlets by range; difficulty reaction profiles; challenge keeper scaling; `?keeperDebug` overlay. |
| Input | `controls/InputManager.ts`, `app/components/TouchControls.tsx`, `TouchMatch.tsx`, `touch.ts` | Keyboard listener polling: arrows move/aim, E sprint, D/S/A/W charge keys, Q switch, 1–3 aim, Z curl/modifier, R reset, P/Esc pause, F/C emotes. Touch stick/buttons use the same InputManager methods; sticky/blur/visibility handling; charge commits once. |
| Camera | `camera/SidelineCamera.tsx`, `camera/BroadcastMotion.ts`, `core/GameConfig.ts` | Ball-following sideline camera at +Z looking toward −Z with two-stage smooth zoom, close/shot/pass framing, look-ahead, vertical ball-height follow, limited near-touchline pan, aspect-based `fitZoom` for desktop/mobile/challenge; paused camera stops updating. |
| Audio | `audio/Sound.ts` | Synthesised kick, post ping, save, goal crowd (cheer/groan), whistle, full-time triple whistle; muted state persisted. Audio context unlocks on first gesture. No audio files. |
| UI / HUD | `app/components/*.tsx`, `app/pages/MatchPage.tsx`, `app/layouts/GameLayout.tsx` | Desktop HUD + touch HUD + touch controls, scoreboard, clock, power bar, restart/result messages, pause dialog with focus trap, mode/difficulty/mode selection, challenge end card with share link, cup flow, radar, goal banner, `?fps` frame meter, WebGL context-lost notice. |

### Modes

- **Tập sút** (shooting practice, size 0): blue keeper only, no clock, no out-of-bounds loss.
- **1v1 gôn tôm**: small goals 1.6 × 1.2 m, no keepers, shot follows player facing.
- **2v2, 3v3, 4v4, 5v5**: keepers in every size ≥ 2, 3-minute match, difficulty selectable.
- **5 cú sút** (challenge): five marked-corner shots, 2 points for marked corner, 1 for other goal, bonus shots after a perfect 10 until first miss; best score stored; shareable rival link.
- **Giải khu phố** (cup): three 5v5 rounds (easy/normal/hard, invented Vietnamese team names); win advances (winning final wraps), loss repeats, level at 0:00 in the cup is golden goal; saved round in localStorage; keyboard only.

## 4. Assets and animations

- **No authored 3D, image, or audio assets.** `public/` contains only `favicon.svg` and `og.jpg`; `src/assets/` is empty. There are no `.glb`, `.gltf`, sprite, or audio files.
- **Procedural art:** every player, keeper, ball, pitch line, goal net, building, food cart, drink shop, fence, floodlight, tree, sign and supporter is generated in code with Three.js geometry and `CanvasTexture` atlases (`src/game/scene/environment/*`). This is intentional placeholder/procedural art under the direction in `docs/art-direction.md`: cel-shaded late-afternoon Saigon neighbourhood, semi-chibi players, painted tube houses, B40 fence, street food/drink stall, plastic furniture, motorbikes, supporters.
- **Players:** one skinned mesh per player (body + ink outline) built once per team/number/colour and cloned with shared geometry/materials; procedural hairstyles, skin tones, faces, expressions and blinking; three team kits; shirt numbers.
- **Animation:** procedural `THREE.AnimationClip`s in `PlayerAnimations.ts` for `idle`, `walk`, `run`, `sprint`, `kick`, `pass`, `tackle`, `fall`, `celebrate`, `celebrate2`, `celebrate3`, `dejected`; `PlayerModel` uses `AnimationMixer` with cross-fades and stride phase matching. Action durations: kick 0.65 s, pass 0.5 s, tackle 0.85 s, fall 1.3 s, celebrate 1.8 s; ball contact timing is 0.25 s for kicks, 0.19 s for passes.
- **Goalkeepers:** procedural skeleton posing in `KeeperRig.ts` — root stays upright, pelvis/spine carry dive roll, arms/legs/head follow pose phases (preparation, pushOff, extension, contact, landing, recovery); glove/forearm/chest/leg/boot proxies are moved from the animated skeleton and used as real Rapier colliders.
- **Environment:** one map, `saigon-night` (display name "Sài Gòn — Bóng Đá Chiều"), with 23 environment modules. Art direction budget target: ≤ 200 draw calls and ≤ 200,000 triangles at a 5v5 kickoff (docs report ~93 draws / ~180k triangles in v0.31.0; not automatically measured in CI).
- **Effects:** `BallTrail` ribbon, `PowerShot` shock ring + instanced speed lines (team-coloured), goal net stretch impact, `GoalMoment` banner, supporter hops, `TeammateMarker` ring, keeper debug overlay. Reduced motion suppresses the power-shot burst and turf sway.

## 5. Physics implementation

- Rapier world: gravity `[0, -9.81, 0]`, mounted inside `<Physics paused={paused}>` in `GameScene.tsx`.
- **Ball:** dynamic rigid body, `BallCollider` radius 0.17, mass 0.43, friction 0.65, restitution 0.52, linear damping 0.18, angular damping 0.28, CCD enabled. Ball control applies discrete impulses (never parented or teleported while dribbling); `strikeBall` sets linear velocity; curl is a per-step impulse in `BallStep.beforePhysics`; goal-net pocket stretches the ball back via spring velocity in `beforePhysics`.
- **Humans:** `ChibiPlayer` is a kinematic-position capsule (radius 0.42, height 1.32) moved by `MovementSystem` each gameplay step; `FieldBot` skinned AI players are kinematic capsules whose positions come from `Squad`; `Goalkeeper` is a kinematic torso capsule plus kinematic proxy colliders for gloves/forearms/chest/thighs/shins/boots; collision groups `0x00020001` on keeper shapes.
- **Static world:** fixed ground/fence cuboids in `GameScene` and pitch/goal-frame/net colliders in `Pitch.tsx` (posts, crossbar, net; collision rules for goal frame events).
- **Determinism/timing:** fixed Rapier timestep from R3F physics; gameplay delta is clamped to 0.05 s in systems. Headless tests use `DT = 1/60`; keeper arena uses the same substeps.
- **Goal/boundary judgement:** `Match.judgeBall` checks whole-ball crossing using bounds + radius + half line width, then boundary restart rules, after Rapier physics; `BallStep.afterPhysics` stores previous position and detects parries.

## 6. Player and goalkeeper AI

### Team AI (`Squad.ts`)

- Not a pathfinding/behaviour-tree system: lightweight role/utility steering on the XZ plane.
- Every tick each outfielder has a formation target `(lane, depth)` shifted by ball `x/z` and attacking/defending state; nearest red/blue chases the ball (with anticipation lead on blue), others hold shape/overlap/cover.
- Blue difficulty from `DIFFICULTY_CONFIG` (chase, support, anticipate, doublePress, steal, shotRange, shotSpeed, shotError, carry, passLead, keeper) with `SIZE_CONFIG` overrides; red teammates always use `normal`.
- Decisions on taking possession: shoot (range/corner/error), pass to best gain/clearance mate with optional lead, clear up the wing under pressure, or carry using sampled turn candidates; `clearance()` scores passing lanes.
- Restart behaviour, second-touch rule, handoff, passing ring selection, keeper outlet selection, dispossession/switch logic live in `SquadRestarts.ts`.

### Goalkeeper AI (`Keeper*.ts`)

- `KeeperMotion.update` runs every pre-physics step for both keepers (red at −X; blue at +X).
- `KeeperVision` transforms ball/velocity/spin/players into the keeper-local mirrored frame each physics step and scans every `1/15 s` for shot angle, screen, cover, attacker speed/facing and lane.
- `KeeperPrediction` samples up to 2 s at 1/30 s with gravity, damping, curl/Magnus, acceleration window, Coulomb sliding/rolling friction and bounces; computes timed standing/diving reach.
- `SaveChoice` scores legal techniques (`standingCatch`, `lowCatch`, `jumpCatch`, `spreadBlock`, `parry`, four low/high dive directions) and records rejected reasons; reaction delay uses difficulty profiles + fatigue/readiness/screen/momentum/skill error.
- Committed saves cannot be interrupted until landing/recovery; physical contact in `KeeperHandling` decides catch/parry/spill/block, and `Match.judgeBall` decides goals before contact handling.
- Outlet selection picks roll/ground/underarm/overarm/punt by distance and animates wind-up; challenge increases keeper skill per bonus shot up to `CHALLENGE_CONFIG.keeperMax` 1.8.

## 7. Camera system

- `SidelineCamera` uses a single perspective camera with `fov 44`, `near 0.1`, `far 200`, base position `(0, 6.36, 18.09)` looking at `(0, 0.48, 0)`.
- `BroadcastMotion` smooths target and zoom in `useFrame`: follows ball X/Z with velocity look-ahead, clamps near-touchline follow, raises target slightly with ball height, zooms out for shots/long passes and in during 1v1 duels (hysteresis thresholds), challenge framing 0.8× zoom, rate-limited zoom transitions, two cascaded filters.
- `fitZoom(aspect, halfWidth)` guarantees the configured half-width fits each side of the target on any aspect ratio (challenge 7 m, match 5.5 m); phone rotation is applied on the next frame without waiting for smoothing.
- Arrow keys remain screen-relative because the camera only translates parallel to the pitch +X direction.

## 8. Existing tests and baseline verification

### Scripts

| Script | Role | In CI? |
|---|---|---|
| `check-duel.mjs` (90 KB) | Headless suite covering ball physics, dribbling, 8 shot directions, camera timing at 20/30/60/120 FPS, squads (1v1–5v5), both goal lines, restarts/handoff/assists, kickoffs, keeper throws, match phases, clock/full time/rematch, tackle, events, difficulty, player switching, pause, restart follow-up, blue defending, pass markers, whistle reasons, accident protection, match summary, rebounds/through balls/shot styles, keyboard/charged restart, touch/challenge, bonus/challenge link, small goals, cup, player model cache, keeper poses, faces/clips, ringed set pieces, whole matches via `BallStep`, team-size levels, touch stick, blue keeper, keeper footwork. | Yes |
| `match-sim.mjs` | Headless match harness (Rapier world, colliders, frame order, scripted `redPlayer`/`runInPlayer`); imported by `check-duel.mjs`, `keeper-arena.mjs`, `check-balance.mjs`. | Indirectly |
| `keeper-arena.mjs` | 14 seeded keeper scenarios across easy/normal/hard; asserts transitions, save outcomes, catches, parries, rebounds, repositioning, boundary rules; prints JSON summary. Supports `--case`, `--seed`, custom inputs and `--trace`. | **No** |
| `check-balance.mjs` | Win-rate benchmark of scripted red player across sizes/levels/seeds; tuning tool, not an assertion gate. | **No** |

### Baseline results (before any repository edit)

| Command | Result | Key evidence |
|---|---|---|
| `npm run build` | **PASS**, exit 0 | Pre-docs baseline: `tsc -b` + Vite build; 664 modules; `dist/assets/index-CErLgLA_.js` 3,640.71 kB (gzip 1,243.72 kB); CSS 27.96 kB (gzip 6.37 kB); large-chunk warning only (expected). Post-docs QA re-run (after initialization Markdown files existed): 664 modules; `dist/assets/index-M0xKpVN0.js` 3,640.71 kB (gzip 1,243.72 kB); `dist/assets/index-E10guK_P.css` 28.00 kB (gzip 6.39 kB), deterministic across repeat runs. Hashes differ because Tailwind auto-scans the new non-ignored Markdown files (+0.04 kB CSS). |
| `npm run lint` | **PASS**, exit 0 | No diagnostics. |
| `npm run lint -- src keeper-arena.mjs match-sim.mjs check-duel.mjs check-balance.mjs` | **PASS**, exit 0 | No diagnostics. |
| `node check-duel.mjs` | **PASS**, exit 0 | All suites printed "passed" through "Keeper footwork, catches, throws and jumps passed". "Ringed set pieces 220 of 300 possible" is deterministic and asserted (`assert.ok(ringed > 200)` at `check-duel.mjs:1666`). |
| `node keeper-arena.mjs` | **PASS**, exit 0 | `{"seed":1729,"difficulty":"normal","cases":14,"attempts":10,"saves":12,"catches":3,"parries":3,"goals":2,"falseSaves":0,"invalidTransitions":0,"sequenceErrors":0,"meanReactionMs":265.583,"meanPositionError":0.36,"meanUpdateUs":19}`. |
| `node check-balance.mjs` (full default matrix: 5 sizes × 3 levels × 40 matches, seed 1–40) | **PASS / completed**, exit 0 | Took longer than the 5-minute foreground wait and finished in the background. Results are a statistical baseline, not an assertion gate: `1v1` easy 95%, normal 0%, hard 0%; `2v2` 100/85/18%; `3v3` 100/100/65%; `4v4` 98/100/23%; `5v5` 88/70/28% (easy/normal/hard win rates). Digest hashes per row were printed. |

Notes:
- `check-duel.mjs` and `keeper-arena.mjs` emit a Node stderr warning from Rapier initialization (`using deprecated parameters for the initialization function; pass a single object instead`) on Node 24; exit code remains 0. In PowerShell, piping stderr can make the tool surface a red error/exit 1 even when the script exits 0 — always check the real exit code with output redirected to a file.
- CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm run lint`, `npm run build`, `node check-duel.mjs` on Node 24. It does **not** run `keeper-arena.mjs` or balance checks.
- Baseline balance observation (not a failure, to revisit under P6): the scripted red player wins 0% of 1v1 matches on normal/hard and 100% of 3v3/4v4 matches on normal in the default 40-seed matrix. These are starting points for P6 AI/balance work, not acceptance verdicts.

## 9. Bugs, technical limitations and risks

No failing assertion or crash was found in the baseline suite or production build. The following are verified limitations, architectural debt, unverified risks or confirmed geometry issues (R-13).

| ID | Type | Finding | Evidence / impact |
|---|---|---|---|
| R-01 | Workspace state | `package.json` / `package-lock.json` already had an uncommitted `@opencode-ai/sdk@^1.19.6` dependency. | `git status` / `git diff` before edits. Unrelated to game runtime; preserved untouched and excluded from the initialization commit. |
| R-02 | Test gap | No browser/E2E automation, no DOM/UI tests, no real-device tests. Touch 3v3 and challenge are unverified on physical phones. | `package.json` has no Playwright/Vitest; `CHANGELOG.md` v0.28.0 and `ROADMAP.md` state real-phone testing is outstanding; `docs/architecture.md` notes visual/component timing gaps. |
| R-03 | CI gap | `keeper-arena.mjs` is not in CI, and balance checks are manual. Keeper regressions rely on `check-duel.mjs` coverage when CI runs. | `.github/workflows/ci.yml`; `docs/goalkeeper.md` regression commands are manual. |
| R-04 | Performance | Single production JS chunk is ~3.64 MB minified (~1.24 MB gzip) and triggers Vite's chunk-size warning. Mobile frame time is unverified. | Baseline build; `ROADMAP.md` P2 asks for device/browser frame-time measurements with `?fps`, median ≤ 34 ms target on phones. |
| R-05 | Test determinism | `check-duel.mjs` is deterministic at its risk points: the "Ringed set pieces 220 of 300 possible" check is a fixed-loop assertion (`ringed > 200` at `check-duel.mjs:1666`) and random-sensitive checks fix or restore `Math.random` (for example lines 504–524, 1354–1355, 1678–1685, 1698–1744). `check-balance.mjs` is seeded/deterministic by default (`--seed 1`, `--matches 40`) via `withSeed` in `match-sim.mjs` and prints a digest, but it remains a statistical benchmark, not a pass/fail assertion gate. | Source inspection of `check-duel.mjs`, `check-balance.mjs` and `match-sim.mjs`; QA review 2026-12-29. |
| R-06 | Architecture debt | `ChibiPlayer.tsx` still ticks the result timer and calls `resetPlay`/celebration reset; some gameplay timing lives in the component instead of a plain system. | `ChibiPlayer.tsx` (`if (result) tick(dt)`, `celebrationOver()`, `resetPlay()`); acknowledged in `docs/architecture.md` ("ChibiPlayer still owns the pause and reset after a goal"). |
| R-07 | Architecture debt | `FieldBot` syncs kinematic bodies and visuals in its own `useFrame`; `match-sim.mjs` mirrors the component frame order and can drift from `Football.tsx`/`ChibiPlayer.tsx`. | `FieldBot.tsx`, `GameScene.tsx`, `match-sim.mjs`; `docs/architecture.md` explicitly says to change the copy when the component changes. |
| R-08 | Tooling noise | Rapier logs a deprecated-initialization warning on Node 24 stderr in headless scripts. | Observed in baseline runs; non-fatal, exit code 0. |
| R-09 | Product scope | Existing ROADMAP items still open: real-phone performance/controls, broader touch modes, extended rules (fouls/cards/penalties), UI polish for narrow screens. Only one map exists. | `ROADMAP.md`; `CHANGELOG.md` v0.28.0; `src/game/maps/MapRegistry.ts`. |
| R-10 | Environment / tooling | `opencode agent list` in this environment exited with `Unexpected error: Database is not empty and has no session table`. The local OpenCode state DB was **not** modified. | CLI output on 2026-12-29; custom agents are defined as `.opencode/agents/*.md` and validated separately via actual subagent delegation (see `PROGRESS.md`). |
| R-11 | Assets | No authored GLB, texture, animation, or audio files exist; all current art/audio is procedural. Any claim of authored anime assets would be false. | `public/` has only `favicon.svg`, `og.jpg`; `src/assets/` empty; `docs/art-direction.md`; `CHANGELOG.md`. |
| R-12 | Docs language | `ROADMAP.md` is in Vietnamese while `AGENTS.md` asks for future docs in English. | Existing content preserved verbatim; new roadmap section appended in English. |
| R-13 | Visual/physics mismatch (found in audit, not covered by tests) | Physics back-stop length and visual B40 fence length disagree at both ends of the pitch. `GameScene.tsx` sets `fenceHalfL = halfLength + Math.max(1.2, pitch.goalDepth + 0.85)` (15.95 m for the default pitch with 1.5 m goal depth), while `Environment.tsx` still sets `fenceHalfL = halfLength + 1.2` (14.8 m) with the comment "Must match the physics fence collider in GameScene.tsx". The commit `32d992b` (v0.34.0) changed only `GameScene.tsx` to leave room for the goal-net pocket. Effect: the visual end fence sits ~1.15 m inside the physics back-stop and inside the net pocket/back-net collider zone, so a scored ball can visibly pass through the end fence geometry. Headless tests do not render meshes, so they cannot catch this. Treat as a confirmed geometry/visual bug to fix under P10 (or a dedicated bug-fix task) with a visual check. | `GameScene.tsx:37`, `Environment.tsx:44-46`, `Pitch.tsx` goal/net colliders, `git show 32d992b -- src/game/scene/GameScene.tsx`. |

## 10. Preservation constraints for future work

- Keep all existing modes playable: shooting practice, five-shot challenge, 1v1, 2v2–5v5, cup, keyboard and touch paths.
- Keep `Match.ts` as the only store writer, `strikeBall` as the only ball strike, `useGameStep` as the gameplay order, and `InputManager` as the shared input path.
- Do not add gameplay logic to React components or move per-frame positions into React state.
- Preserve the procedural art direction and budgets; do not claim GLB/authored assets that do not exist.
- Preserve existing Vietnamese UI copy and player-visible strings; code/docs/comments stay in English.
- Do not touch `legacy-echo-courier/`; do not overwrite existing docs without preserving relevant content.
- For gameplay-affecting changes, bump SemVer and sync `package.json`, `package-lock.json`, `index.html`, `CHANGELOG.md`.
- Never commit, push, reset hard, clean, delete user data, or expose credentials from subagents or QA.
