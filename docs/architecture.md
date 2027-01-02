---
title: "Sân Phủi match architecture"
status: approved
created: "2026-12-28"
updated: "2026-12-31"
sources:
  - AGENTS.md
  - CHANGELOG.md
  - src/ (v0.8.0)
  - check-duel.mjs
---

# Sân Phủi match architecture

**Purpose:** settle who owns the match before we add a match ending, a working tackle and sound.
**Scope:** match rules, shared state and update order. Scenery, player models and the camera stay as they are.
**Not proposed:** a new framework, an entity-component system or a rewrite.
**Look:** colours, light and the drawing budget are in [art-direction.md](art-direction.md).

Lines tagged `[ASSUMPTION]` are proposals that the product owner has not confirmed.

## Table of Contents

1. [Where we are today](#where-we-are-today)
2. [Target design](#target-design)
3. [Decisions](#decisions)
4. [Conventions](#conventions)
5. [Stack](#stack)
6. [Rollout](#rollout)
7. [Deferred](#deferred)
8. [Open questions](#open-questions)

## Where we are today

This section describes v0.8.0, before the rollout started.

Worth keeping, and ratified here:

- `src/app` is UI, `src/game` is the game, `src/shared` is common types and helpers.
- Per-frame values live in the mutable `gameRuntime` object, never in React state.
- Several systems are plain TypeScript and run without a browser in [check-duel.mjs](../check-duel.mjs).
- Maps are data, registered in [MapRegistry.ts](../src/game/maps/MapRegistry.ts).

Problems this document fixes:

| # | Problem | Evidence |
|---|---|---|
| 1 | Match rules live in components | [Football.tsx](../src/game/entities/Football.tsx) detects goals and runs restarts and timeouts. [ChibiPlayer.tsx](../src/game/entities/ChibiPlayer.tsx) runs the goal pause (2.8 s in matches, 1.65 s in practice) and picks the next kickoff team. |
| 2 | Many writers of match state | Five files write to the `duel` store: `HUD`, `Squad`, `ChibiPlayer`, `Football` (through `finish`) and `Duel`. |
| 3 | No explicit phase | Code infers the phase from `restart` and `result`. "Full time" would add a third flag to every check. |
| 4 | Implicit update order | Each component registers its own `useFrame`, so mount order decides what runs first. |
| 5 | Three copies of "strike the ball" | `touchBall`, `Squad.resume` and `Squad.update` each set velocity and the `strike*` fields. |
| 6 | `Squad.ts` mixes jobs | AI, passing, restart placement, foul tracking and player switching. |

## Target design

**Pattern:** a plain TypeScript game core with a thin React shell. The core decides, and components only connect it to physics, models and the screen.

Since v0.27.3 the ball rules are in [BallStep.ts](../src/game/systems/BallStep.ts): the goal check, restarts (no timeout since v0.46/v0.48 F5-01, with the 1v1/2v2 centre drop F5-02), the release, ball touch, the keepers’ holds and the missed-shot timer. `Football.tsx` only connects it to Rapier and draws the ball. `ChibiPlayer.tsx` still owns the pause and reset after a goal.

```mermaid
flowchart TD
  UI["app/ (HUD, menus)"] -->|commands, reads| MATCH["systems/Match.ts"]
  ENT["entities/ (player, ball, keeper)"] -->|commands, reads| MATCH
  ENT --> SYS["other systems (ball control, squad, movement)"]
  SYS --> MATCH
  MATCH --> CORE["core/ and shared/"]
  SYS --> CORE
```

Arrows point from the importer to what it imports. Nothing points back up.

**Match phases**

```mermaid
stateDiagram-v2
  [*] --> restart: match modes (kickoff)
  [*] --> playing: shooting practice
  restart --> playing: ball struck or centre drop touched
  restart --> restart: intended violation (double touch or throw in area)
  playing --> restart: ball out, foul or keeper holds
  playing --> result: goal, or save in shooting practice
  result --> restart: after 2.8 s match / 1.65 s practice (kickoff)
  result --> playing: after 1.65 s (shooting practice)
  result --> fullTime: last shot of the challenge, or first bonus shot off target
  playing --> fullTime: clock reaches 0
  result --> fullTime: golden goal in the cup
  fullTime --> restart: rematch
```

`fullTime` is new. Every other transition exists today. The R key and a mode change can restart play from any phase, as they do now.

## Decisions

### AD-1: One module owns the match

- **Binds:** all
- **Prevents:** the clock, the tackle and the HUD each keeping their own idea of the match state.
- **Rule:** `src/game/systems/Match.ts` owns mode, phase, score and clock (dead-ball restarts have no timer or timeout since F5-01). It replaces `Duel.ts`. It imports no React, React Three Fiber or Rapier code.
- **Why:** match rules become testable in `check-duel.mjs`.

### AD-2: Others ask the match to change

- **Binds:** all
- **Prevents:** direct writes that skip a rule, such as scoring twice for one goal.
- **Rule:** only `Match.ts` calls `setState` on the store. Other files call named commands: `setMode`, `setDifficulty`, `resetPlay`, `score`, `beginRestart`, `resumePlay`, `setShot`, `setControlled`, `startSpecial`, `tickSpecial`, `startChallenge`, `startCup`, `pauseMatch`, `recordStrike` and `tick`. A start from the address or the device type is one command in `main.tsx`, before React renders. `resetPlay` starts a rematch after full time. `togglePause` does nothing after full time. The exported store has no `setState`, so a direct write fails the build. Any file may read. A command that is illegal in the current phase does nothing.
- **Trade-off:** a few more function names, in exchange for one place to look when the score is wrong.

### AD-3: The phase is one value

- **Binds:** match ending, pause
- **Prevents:** impossible combinations, such as a restart during full time.
- **Rule:** the store holds one `phase`, and each kind carries only its own data. Pause is a separate flag, because any phase can be paused and must resume unchanged.

```ts
type Phase =
  | { kind: 'playing' }
  | { kind: 'restart'; restart: Restart }
  | { kind: 'result'; result: 'goal' | 'away' | 'save' | 'miss' }
  | { kind: 'fullTime' }
```

### AD-4: Time comes from the game loop

- **Binds:** match ending, pause, tackle
- **Prevents:** a clock that keeps running while the game is paused or the browser tab is hidden.
- **Rule:** `Match.tick(dt)` advances every match timer. Match code never uses `setTimeout` or `Date`. The store publishes whole seconds only, so the HUD does not re-render each frame. Pause sets `paused` on Rapier's `<Physics>`, and `GameLoop.ts` skips gameplay updates.
- **Tie-break:** physics runs before `tick`, so a goal in the final frame counts.

### AD-5: One explicit update order

- **Binds:** tackle and later features
- **Prevents:** gameplay changing because someone moved a component.
- **Rule:** one `useFrame` calls gameplay in this order: input and player, ball touch, squad AI, match rules, then `Match.tick`. Camera and visual effects keep their own `useFrame` and never write game state.
- **Where:** `src/game/core/GameLoop.ts`. Components register a step with `useGameStep`.
- **Rejected:** `useFrame` priorities. They spread the order across files, and a positive priority turns off React Three Fiber's automatic rendering.
- **Note:** Rapier's step stays outside this loop and runs first in the frame, as today.
- **Keeper hold control (v0.35.0):** while the red keeper holds the ball, the keeper's pre-physics motion reads the scripted `gameRuntime.keeperMove` override when present, otherwise `InputManager.getMoveDirection()` directly (arrow keys or touch stick), so the carried keeper does not wait for another game step. The `player` step keeps the outfield avatar parked and passes the current keeper/ball spot to `Squad.aimRestart`; `ChibiPlayer` clears the scripted override every frame. Blue keeper AI, 1v1 and the challenge do not use this path.

### AD-6: One way to strike the ball

- **Binds:** tackle, sound
- **Prevents:** a kick that has no sound or trail, or that credits the wrong team.
- **Rule:** one `strikeBall` function sets the ball's velocity and the `strike*` fields. Human kicks, AI kicks, restarts and tackles all call it.

### AD-7: Game events are one-way

- **Binds:** sound
- **Prevents:** sound or effects code changing the match.
- **Rule:** the core emits `kick`, `post`, `goal`, `save`, `tackle`, `special`, `whistle`, `fullTime` and `tick` from `src/game/core/GameEvents.ts`. Listeners play sound or effects and never call match commands. This needs a list of callbacks, not a library.

### AD-8: Every input source goes through InputManager

- **Binds:** keyboard, touch, standard-mapping gamepads and any later device
- **Prevents:** on-screen buttons or gamepads with their own charge, aim or shooting rules.
- **Rule:** devices call `hold`, `release`, `cancel`, `setAim`, `setStick`/`setPadStick` and `press`. The touch stick is an analogue direction at most 1 long: it moves, sprints near full length and aims, and only the component that set it, blur or a hidden page clears it, not `clearQueue`. The gamepad left stick is a separate analogue direction (dead zone 0.18, magnitude clamped to 1, >0.9 sprints) that never changes aim; the touch stick wins while active and the keyboard direction is the fallback. Standard-mapping gamepads are polled once per frame by `useGameLoop` through `InputManager.pollGamepads(paused)`: A/B/X/Y/LB/RB/RT map to the existing `KeyD/KeyS/KeyA/KeyQ/KeyW/KeyZ/KeyE` hold/release path, D-pad left/right/up calls `setAim(-1/+1/0)`, and Start queues Escape. Keyboard and pad holds are tracked per source so releasing one does not cancel the other. While paused only Start is read; blur, visibility loss and disconnect drop pad-held keys/charges without firing and require neutral input/fresh press; a held key or stick does not ghost-fire on resume. The game loop polls the result and does not know which device was used. `release` commits a charge once. `cancel`, blur and a hidden page drop it. `clearQueue` drops held charges, and a later `release` then does nothing. A fresh key-down edge is exposed by `consumePress(code)` (one-shot; holding never repeats) and `discard(code)` drops that key's charge/release/held state without acting on it. `ChibiPlayer` reads Q and a fresh S before `readCharge`: in open play off the ball (same guards as Q) S switches to the nearest red teammate once and discards its charge so the later key-up cannot pass/tackle; on-ball/restart S still charges and releases like before, and Q keeps its queued path.
- **Where:** key listeners stay in `InputManager.attach`; gamepad polling (`navigator.getGamepads`, standard mapping only) lives in `InputManager.pollGamepads` called by `GameLoop.ts`. Pointer handlers live in `app/components/TouchControls.tsx`, `TouchMatch.tsx` and `touch.ts` and hold no rules. Only `app/` and `main.tsx` ask whether the device is a touch device. The mapping is documented in `README.md` and `PauseMenu.tsx`.
- **Trade-off:** buttons use key codes such as `KeyD` as names. That is less pretty than action names, but adds no second vocabulary.

### AD-9: The camera fits the shape of the screen, not the device

- **Binds:** challenge camera, matches on phones
- **Prevents:** separate phone and desktop cameras.
- **Rule:** `CAMERA_CONFIG` states how many metres must fit each side of the target. `challengeHalfWidth` covers the challenge and `matchHalfWidth` covers matches, where the camera follows the ball. `fitZoom` turns that into the largest allowed zoom. `SidelineCamera` applies it after smoothing. It only ever widens the view.

### AD-10: One place says how strong the opponent is

- **Binds:** difficulty levels, challenge bonus shots, cup
- **Prevents:** components choosing a level or changing the player's own choice.
- **Rule:** `Match.ts` exports `level`, the opponent's difficulty (set by the cup, otherwise the player's choice), and `keeperSkill`, the skill of the blue keeper. `blueSkill(size)` adds the changes in `SIZE_CONFIG` for that team size to the level; red teammates stay on the normal level. `Squad` and `Goalkeeper` only read them. The challenge ignores the difficulty, so that shared scores can be compared. The `difficulty` in the store changes only through `setDifficulty`.

### AD-11: Goals record the scorer

- **Binds:** HUD banners, goal moments, future F4 celebrations
- **Prevents:** UI guessing a scorer or duplicating roster names.
- **Rule:** `src/game/core/Roster.ts` is the single roster (team + shirt number → invented Vietnamese name, with fallback). `Squad` tracks the signed last touch id (`team * shirt number`; human uses the controlled number, keepers are `#1`; non-player bodies keep the previous toucher). `Match.score(result, goalZ, touchId?)` and `judgeBall` derive `MatchState.scorer = { team, number, ownGoal, name } | null`: same-team touch → that player, other-team touch → own goal on that player, no touch → scoring team `#10`. Scorer stays during the `result` phase and clears on reset/new play/startMatch/save/miss. Only `Match.ts` writes the store.

### AD-12: Goal cinematic is a read-only visual

- **Binds:** `SidelineCamera.tsx`, `GoalCamera.ts`, `GoalMoment.tsx`, `HUD.tsx`, `TouchHUD.tsx`, `TouchMatch.tsx`, `NameTag.tsx`, `PowerShot.tsx`, `BallTrail.tsx`, `ComicBursts.tsx`, `index.css`
- **Prevents:** camera/overlay code changing match state or fighting the broadcast camera, and HUD/nameplate clutter over the cinematic.
- **Rule:** `Match.ts` owns the result duration: `celebrationDuration()` is **2.8 s** in matches/cup (size > 0) and **1.65 s** in practice/challenge; `celebrationElapsed()`, `celebrationProgress()` and `celebrationOver()` use Match's game-time `elapsed`, which pauses with `Match.tick`. `GoalCamera` is pure TS reading a scene snapshot (goal side, net impact/ball, scorer, positions, active pitch `pitchFor(DEFAULT_PITCH, size)` so 1v1 uses the small goals) and returns pose/zoom/blend; it never reads or writes the store itself. `impactPoint()` frames the real ball once it is inside the goal mouth, else the predicted `netImpact` spot; the impact close-up sits close to the goal line on the pitch side (never behind the net), clamps within pitch bounds, offsets laterally away from the goal-side keeper (`scene.keepers`, team `-side`) with a closed-form sightline clearance solver (at least 0.85 m when the keeper is within 4.5 m of the defended goal) so the keeper cannot block the ball/net, tracks that point and mirrors both goals. The goal net itself is a procedural ribbon-quad mesh (back, roof, sides; no new assets/dependencies) built from pure math in `src/game/scene/netMotion.ts` and rendered by `Pitch.tsx`: the back panel bulges around the real ball while it pushes into the net and a travelling ripple with in-plane sway spreads from `netImpact`, pinned to the frame, clamped and reset to rest positions when the result ends (deterministic geometry/pocket/ripple/reset checks live in `motion-checks.mjs`). `SidelineCamera` keeps feeding `BroadcastMotion` every non-paused frame, overrides the pose while a match goal result is active, blends back to broadcast during the last 0.45 s and eases back over 0.22 s if the result is cut short (R/reset) to avoid a snap. It projects `impactPoint()` through the live camera into `gameRuntime.goalFocusX/Y`; `GoalMoment` reads those in its DOM `requestAnimationFrame` loop (no per-frame React state) and writes `--burst-x/y` so the overlay speed lines converge on the projected ball. Both camera and overlay subscribe to `prefers-reduced-motion: reduce` live; under reduced motion the broadcast framing stays, the impact burst is skipped and a calm fade title/card is shown. `GoalMoment` sets `data-paused`/`data-phase`/`data-reduced`/`--goal-play`/`animation-play-state` and calls no Match commands or `setState`. It renders only for `size > 0` goal/away results; during that result the standard HUD/touch HUD chrome and in-world `NameTag` sprites hide, and the upstream comic shot/save effects (`PowerShot`, `BallTrail`, `ComicBursts`) suspend, so they cannot double-render over the cinematic (PauseMenu still works when paused); challenge/practice keep the short banner-free result. Upstream v0.35's old `.goal-lines`/goal-card CSS is removed and `GoalMoment` owns the goal overlay with the upstream theme's hidden-token/global classes intact.

### AD-13: Result duration never changes kickoff state

- **Binds:** `Goalkeeper.tsx`, `KeeperMotion.ts`, `match-sim.mjs`, `BallStep.ts`, `ChibiPlayer.tsx`
- **Prevents:** balance drifting when the goal celebration length changes.
- **Rule:** `Goalkeeper.tsx` and `match-sim.mjs` skip `KeeperMotion.update` while `playStopped()` (goal result or full time), so physical keeper state, collision pose, position, fatigue and timers are frozen for the whole result; a detached render-only presentation can finish a locked dive without updating those values; `KeeperMotion.update` also early-returns when passed `finished`. On the first frame of every kickoff restart, `KeeperMotion.resetForKickoff()` sets a canonical ready stance/position directly (state `READY`, depth 1, z 0, no lock/reach/action pose) without logging an invalid transition. The squad rests during the result and the ball resets at kickoff, so 1.65 s and 2.8 s results produce identical kickoff conditions (covered by `check-duel.mjs` `Result-duration independence passed`).

### AD-14: A close-up is a freeze, not a phase

- **Binds:** special shot
- **Prevents:** a cut that changes the phase it must return to, or a clock that runs behind it.
- **Rule:** `startSpecial` sets `special` in the store and `tickSpecial` clears it after its time, from the game loop's `dt` (AD-4). While it is set, `<Physics>` is paused, `GameLoop.ts` runs no gameplay step and the camera shows the close-up; `paused` works on top of it. Any change of phase clears it. Name tags hide during it, as in the goal cinematic (AD-12), and a goal from the special shot plays that cinematic like any other. The shot itself is a normal kick after the cut, struck through `strikeBall` (AD-6).
- **Gauge:** `Match.ts` owns `energy`, filled by `recordStrike`, `score` and `tick`, and published in steps of 5.

### AD-15: Movement integrates by trapezoid, independent of frame rate

- **Binds:** `MovementSystem.ts`, `ChibiPlayer.tsx`, `SquadRestarts.ts`, `check-duel.mjs`
- **Prevents:** frame-rate-dependent travel distance from semi-implicit Euler or an off-pitch restart handoff.
- **Rule:** `updateMovement` advances position with `0.5 * (v_old + v_new) * dt` after limiting the velocity change, preserving the 6.4/9.2 m/s caps, acceleration/deceleration, plant-foot 2.6 m/s turn cap and `1 - exp(-16 * dt)` facing rotation. `ChibiPlayer.tsx` and `match-sim.mjs` publish `gameRuntime.playerVelocity` from the new movement state velocity instead of the old `displacement / dt` shortcut, so ball-touch prediction keeps its pre-trapezoid behaviour. `updateTackle` integrates the slide speed curve `10 * max(0, 1 - (t/0.5)^2)` trapezoidally over `[t, t + dt]` along the fixed facing (won speed capped at 6 m/s), without carrying pre-slide velocity into the first slide step. `SquadRestarts.startRestart(r, bounds)` stores the active pitch bounds and `takeHandoff()` clamps ordinary human handoffs inside the pitch minus the player radius; only the designated dead-ball ground taker uses the narrow runoff behind the ball (`BallStep.ts` passes its bounds). `check-duel.mjs` `Player movement precision checks passed` covers P1-01…P1-09 and reports steady-speed spreads and 30↔120 FPS position drift.

### AD-16: Street-football feedback rules, larger pitch AI, Q runner and dev inspector (F5)

- **Binds:** `Match.ts`, `Restarts.ts`, `BallStep.ts`, `Squad.ts`, `SquadRestarts.ts`, `GameConfig.ts`, `ChibiPlayer.tsx`, `match-sim.mjs`, `DevOverlay.tsx`, `DevInspector.ts`, `MapRegistry`/`saigonNight.ts`
- **Prevents:** restart timers returning, 1v1/2v2 kickoffs having a taker, unscaled AI on the larger pitch, Q switching away the human while on the ball, or dev inspection changing the match.
- **No-timeout restarts (F5-01):** dead-ball restarts (`line`, `corner`, `clearance`, `keeper`, `indirect`) wait indefinitely for the taker or an intended violation (`twice`, `area`). `Match.ts` has no restart timeout helper; `Restarts.ts` has no `timeoutRestart`; the HUD shows no restart countdown. Blue AI still takes its restart after `AWAY_RESTART_DELAY` (2.2 s). `judgeBall`/`beginRestart` are unchanged as commands.
- **1v1/2v2 centre drop (F5-02):** `centreDropFor(r, squad.alone)` is true only for an alone side's `kickoff`. `BallStep` then calls `SquadRestarts.startCentreDrop(bounds)` (both outfield players 2.5 m into their own halves, facing the centre, no taker/possession/second-touch restriction), bumps `gameRuntime.kickoffSerial`, enables the ball and drops it from `CENTRE_DROP.height` (4 m) over the centre spot; 3v3–5v5 kickoffs keep their taker/support flow and `Restart` kickoff rules.
- **Near-ball switching assist (v0.51.0):** `SquadRestarts.updateSwitchAssist(ball, human, dt, allowed)` is called from `ChibiPlayer` under the existing `canSwitch && !controllingBall` guard and mirrored in `match-sim.mjs` `playerStep` **before** the handoff-consume block (same guard and telemetry), so an assist handoff is consumed in the same `playerStep` as in `ChibiPlayer`. It filters red AI outfield teammates by raw distance ≤ `SWITCH_ASSIST_CONFIG.radius` (6.5 m), ranks only those eligible mates with `receiverBonus` (1.5 m) for an in-flight pass receiver (`receiveTime > 0`), and requires the chosen mate to be at least `hysteresis` (1.2 m) closer than the human and stable for `dwell` (0.15 s). Manual `nearestMate` switching keeps the receiver preference across all red mates (no radius filter). Any control change starts a `cooldown` (1.5 s) that ticks only in open-play game time (phase `playing`, not paused; paused frames and dead-ball restarts do not tick it), so manual Q/S/touch switching and recent switches always win. The switch reuses the rematch/restart control reassignment path (`switchPlayer` → `swap` → `Match.setControlled` + handoff) without calling `resetPlay`/`startMatch`; it is disabled while the human controls the ball, during actions/charging, restarts/keeper holds/`holdingStep`, handoff, pause, result/fullTime, active Q called runs, and in 1v1/2v2. `GameRuntime` exposes read-only `switchAssistTarget`, `switchAssistCooldown` and `switchAssistCount` for tests/debug; `check-duel.mjs` exercises the mirrored headless `playerStep` path end to end.
- **Red set-piece launch shield and stance (v0.56.1):** `restartTakerPose` places a ground-restart taker exactly 0.64 m behind the ball along the actual selected delivery angle. The designated taker may use the narrow runoff outside the pitch lines (fence margin is preserved); `returnRestartTaker` walks back to ordinary movement bounds after release. Keeper-held releases retain their carry mechanics and face the chosen distribution direction. `ChibiPlayer` zeroes the taker collider collision groups only while a red `line`/`corner` is setting up or its launched ball is within `SET_PIECE_CONFIG.shieldRadius` (3 m) before another touch, restoring the saved groups otherwise; `BallStep`'s human launch guard uses the same radius and `match-sim.mjs` mirrors the shield and restart `lofted`/`through` input. `updateSwitchAssist` is gated off while `untouched` is set so the near-ball assist does not override a set-piece pass in flight; genuine double-touch/area violations still apply through `recordTouch`.
- **Q called runner (F5-03):** on the ball in open play, Q calls `SquadRestarts.callRunner(ball, bounds)` instead of switching. `runTarget` picks open space ahead toward +X bounded by the active pitch (`CALL_RUN_CONFIG`: duration 2.3 s, speed 7.4 m/s, goal/touchline margins); the called teammate sprints to `calledTarget` in `Squad.update`, `findPass` prefers it and `passTarget` leads it toward goal. `passTarget(ball, facing, through, bounds)` derives its goal-margin lead cap from the active pitch bounds (`halfLength - CALL_RUN_CONFIG.goalMargin`: 12.4 m on 28×18, 18.4 m on the 40×22 bounds of 19.6 m half-length), defaults to the bounds stored on `SquadRestarts` (`startRestart`/`startCentreDrop`/`callRunner` and refreshed by `Squad.update` each frame), keeps the 3.4 m through cap and the 1.8 m called-runner `passLead`, and stops leading at the goal-margin line. Off the ball Q still switches; S off the ball switches once; `swap`/restart/reset clear the call, and `TeammateMarker` rings the called runner. Call state lives on `SquadRestarts` (plain TS) and never in React.
- **40×22 m pitch and AI scaling (F5-04):** `DEFAULT_PITCH` is 40×22 m (field bounds 19.6×10.6 m). Bounds, goals, markings, radar, camera follow limits, keeper lines/penalty arc, restarts, challenge spawn and physics/visual fences use `DEFAULT_PITCH`/`getFieldBounds`; Saigon environment components are positioned from the map/pitch footprint. Team AI was tuned on the old 28×18 m bounds (`PITCH_AI_CONFIG.referenceHalfLength 13.6`, `referenceHalfWidth 8.6`): formation depths, attacking/defending shifts and lanes scale with the active bounds, and `chaseShare`/`supportShare`/`carryShare`/`shotRangeShare`/`formationShare` control how much pitch growth carries into opponent movement, decision ranges and shape. `match-sim.mjs` and `check-balance.mjs` stay the balance evidence; `check-duel.mjs` covers the 40×22 bounds and the 3v3 run-in gate.
- **Dev inspection (F5-06):** `?dev=1` opens the read-only `DevOverlay` by default (`?skipLobby=1` skips the lobby for direct testing); the pause menu can enable/open it through the UI-only `matchSession`. It reads `match.getState()`, `gameRuntime` and the renderer bridge published by `GameCanvas` (`DevInspector.getDevScene()` — draw calls/triangles from `renderer.info`) on its own DOM RAF cadence, never writes simulation state and uses no per-frame React state. Hidden unless enabled; pause state/input are untouched.
- **Lobby/pause (F5-05/F5-09):** `StreetLobby` gates mounting the simulation/match clock until `VÀO SÂN`; returning to the lobby unmounts/stops the canvas, clears input/pause, and re-entry starts a fresh match while `MatchIntro` still keys off `matchSerial` (AD-17).
- **Higher-level UI:** these are UI/sim boundary rules; the lobby/pause visuals remain in `src/app/` and read/command through `Match.ts` + `matchSession.ts` per AD-1/AD-2.

### AD-17: Match intro is a display-only transition keyed by `matchSerial`

- **Binds:** `Match.ts`, `MatchIntro.tsx`, `MatchPage.tsx`, `GameCanvas.tsx`
- **Prevents:** intro overlays pausing or changing gameplay, re-running on ordinary kickoffs/restarts/goals, or being blocked by the loading splash.
- **Rule:** `MatchState.matchSerial` starts at 0 and is incremented only inside `startMatch` (mode change, challenge/cup start, cup next round, rematch). `MatchIntro` watches `matchSerial` and a `ready` flag set by `GameCanvas` after the first drawn frame removes `#loading`; it mounts a full-screen comic wipe/card (z-index 7, above `GoalMoment` z-5 and below `PauseMenu` z-10), auto-dismisses through the root CSS animation (`match-intro-lifetime` 1.6 s, or `match-intro-reduced` calm 1.4 s fade with `prefers-reduced-motion`; no wall-clock JS timer so paused-animation captures stay deterministic) and skips on pointer/key without stopping that key from reaching `InputManager`. It never calls Match commands, changes phase/clock or pauses physics; it renders on desktop and touch.

## Conventions

| Concern | Convention |
|---|---|
| New rule or AI logic | Plain TypeScript in `src/game/systems/`, never in a component |
| Per-frame values | `gameRuntime`; one file owns the writes to each field |
| Values the HUD shows | The match store, changed through commands |
| Tuning numbers | `GameConfig.ts` or `AssetConfig.ts`, not inline |
| Imports | `core/` and `shared/` never import from `entities/` or `app/` |
| Teams | `1` is red (home, attacks +X), `-1` is blue (away) |
| Tests | Each new rule adds a case to `check-duel.mjs` |

Animation types live in `shared/types/animation.ts`, so `core/` and `systems/` do not import from `entities/`.

Outfield animation runs on Three.js built-ins: `AnimationMixer`/`AnimationAction` play `AnimationClip`/`QuaternionKeyframeTrack` clips, `AnimationAction.timeScale` synchronises stride cadence to ground speed, and `AnimationUtils.makeClipAdditive` builds the upper-body lean/bank additive layer. Keeper motion remains the procedural `KeeperRig.pose` driven by `KeeperMotion` so its skeleton and kinematic colliders stay in step. Phase 1 locomotion (15-clip set, pure state machine, marker/event table and runtime plant-foot IK) is specified in `docs/animation-system.md`; `?animDebug=1` opens the animation laboratory.

## Stack

No additions. Installed versions, read from `node_modules` on 2026-12-28:

| Name | Version |
|---|---|
| React | 19.3.1 |
| Three.js | 0.188.0 |
| React Three Fiber / Drei / Rapier | 9.8.2 / 10.7.9 / 2.2.0 |
| Zustand | 5.1.1 |
| TypeScript / Vite | 7.1.2 / 8.4.6 |

## Rollout

Each step ships alone and leaves the game playable. Step 1 is implemented in v0.8.1, step 2 in v0.9.0, step 3 in v0.10.0, step 4 in v0.11.0 and step 5 in v0.12.0.

| Step | Change | Decisions | Ships with |
|---|---|---|---|
| 1 | Move rules and state into `Match.ts`; gameplay unchanged | AD-1, 2, 3, 4 | Its own change |
| 2 | Add clock, full time, rematch | AD-3, 4 | Match ending |
| 3 | Single game loop and `strikeBall` | AD-5, 6 | Working tackle |
| 4 | Game events | AD-7 | Sound |
| 5 | Split `Squad.ts` into AI and restarts | AD-1 | Difficulty levels |

**Step 1 is done when:**

- No file except `Match.ts` calls `setState` on the store.
- `check-duel.mjs` covers every phase transition in the diagram except those for full time.
- `npm run build`, `npm run lint` and `node check-duel.mjs` pass.
- Someone has played shooting practice, 1v1 and 5v5 and seen a goal, a kick-in, a corner and a restart (since F5-01 restarts wait for the taker instead of timing out).

**Main risk:** `Football.tsx` and `ChibiPlayer.tsx` have no automated tests, so step 1 can change timing without a check failing. The manual play-through covers that gap.

Since v0.27.3 [match-sim.mjs](../match-sim.mjs) plays whole matches through `BallStep`, so the ball rules are tested. It copies the frame order (physics, contacts, player step, ball step) and the parts of `ChibiPlayer.tsx` that change the match, including the guarded near-ball `updateSwitchAssist` call before the handoff-consume block (same `canSwitch && !controllingBall` guard; the swap sets `handoff`, which the handoff block consumes in that same `playerStep`, matching `ChibiPlayer`) and its read-only telemetry fields. Change that copy when the component changes (`check-duel.mjs` has a headless integration check for the switch assist and a 24-seed 3v3 run-in guard), and check `ChibiPlayer.tsx` itself by hand.

Before tuning a level, run `node check-balance.mjs` (options `--size`, `--level`, `--matches`, `--seed`): it prints how often the scripted player wins. Run it again with `--run-in`, a player who never shoots and only dribbles into the goal: it should seldom win.

CI runs `node check-levels.mjs`, which fails when a watched level moves more than 25 points from the win rate recorded in that file; after a meant change, record the new one.

## Deferred

| What | Decide when |
|---|---|
| Fouls and AI tackles | Playtests show the tackle needs them |
| Recorded sound files, crowd ambience and a volume slider | Playtests show the synthesised sounds are not enough |
| Touch controls beyond 3v3, through balls, curl and low shots | A real phone shows that 3v3 by touch is fast enough and feels right. None has been tested yet |
| Second player on one device | The feature is chosen; `InputManager` still serves one player |
| Online multiplayer | Not planned; it would need a different design |

## Open questions

For the product owner. v0.9.0 uses the assumed answers, so change the code if an answer differs:

1. How long is a match? `[ASSUMPTION: 3 minutes]`
2. Does the clock stop during restarts and goal celebrations? `[ASSUMPTION: yes, it runs only in "playing"]`
3. What happens on a draw? `[ASSUMPTION: it stays a draw]`
4. Does shooting practice have a clock? `[ASSUMPTION: no]`

### AD-18: Moving pass presentation is not the gameplay action timer

A red pass remains an authoritative 0.50 s action for input/collision logic and makes contact at 0.19 s. After actual consumption and the authored 0.27 s follow-through, a moving player's visual request may crossfade to locomotion and stays recovered for the rest of that action. This does not write to gameRuntime.action, actionTime or ball velocity. A clamped pass cannot hold a moving rig indefinitely; an interrupted receive cue is not replayed, and only the controlled human can use the live dribble clip. Record humanPassStrikeId and the shirt number at actual contact in touchBall, before any Squad handoff. The receiver seeds locomotion only; the outgoing player remains an ordinary outfielder. The AI contact cooldown is unchanged, while its moving pass pose can recover after follow-through.
