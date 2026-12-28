---
title: "Sân Phủi match architecture"
status: approved
created: "2026-12-28"
updated: "2026-12-28"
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
| 1 | Match rules live in components | [Football.tsx](../src/game/entities/Football.tsx) detects goals and runs restarts and timeouts. [ChibiPlayer.tsx](../src/game/entities/ChibiPlayer.tsx) runs the 1.65 s pause after a goal and picks the next kickoff team. |
| 2 | Many writers of match state | Five files write to the `duel` store: `HUD`, `Squad`, `ChibiPlayer`, `Football` (through `finish`) and `Duel`. |
| 3 | No explicit phase | Code infers the phase from `restart` and `result`. "Full time" would add a third flag to every check. |
| 4 | Implicit update order | Each component registers its own `useFrame`, so mount order decides what runs first. |
| 5 | Three copies of "strike the ball" | `touchBall`, `Squad.resume` and `Squad.update` each set velocity and the `strike*` fields. |
| 6 | `Squad.ts` mixes jobs | AI, passing, restart placement, foul tracking and player switching. |

## Target design

**Pattern:** a plain TypeScript game core with a thin React shell. The core decides, and components only connect it to physics, models and the screen.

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
  restart --> playing: ball struck
  restart --> restart: 4 s timeout, not at kickoff
  playing --> restart: ball out, foul or keeper holds
  playing --> result: goal, or save in shooting practice
  result --> restart: after 1.65 s (kickoff)
  result --> playing: after 1.65 s (shooting practice)
  playing --> fullTime: clock reaches 0
  fullTime --> restart: rematch
```

`fullTime` is new. Every other transition exists today. The R key and a mode change can restart play from any phase, as they do now.

## Decisions

### AD-1: One module owns the match

- **Binds:** all
- **Prevents:** the clock, the tackle and the HUD each keeping their own idea of the match state.
- **Rule:** `src/game/systems/Match.ts` owns mode, phase, score, clock and restart timer. It replaces `Duel.ts`. It imports no React, React Three Fiber or Rapier code.
- **Why:** match rules become testable in `check-duel.mjs`.

### AD-2: Others ask the match to change

- **Binds:** all
- **Prevents:** direct writes that skip a rule, such as scoring twice for one goal.
- **Rule:** only `Match.ts` calls `setState` on the store. Other files call named commands: `setMode`, `resetPlay`, `score`, `beginRestart`, `resumePlay`, `setShot` and `setControlled`. `resetPlay` starts a rematch after full time. A later step adds a command for pause. The exported store has no `setState`, so a direct write fails the build. Any file may read. A command that is illegal in the current phase does nothing.
- **Trade-off:** a few more function names, in exchange for one place to look when the score is wrong.

### AD-3: The phase is one value

- **Binds:** match ending, pause
- **Prevents:** impossible combinations, such as a restart during full time.
- **Rule:** the store holds one `phase`, and each kind carries only its own data. Pause is a separate flag, because any phase can be paused and must resume unchanged.

```ts
type Phase =
  | { kind: 'playing' }
  | { kind: 'restart'; restart: Restart }
  | { kind: 'result'; result: 'goal' | 'away' | 'save' }
  | { kind: 'fullTime' }
```

### AD-4: Time comes from the game loop

- **Binds:** match ending, pause, tackle
- **Prevents:** a clock that keeps running while the game is paused or the browser tab is hidden.
- **Rule:** `Match.tick(dt)` advances every match timer. Match code never uses `setTimeout` or `Date`. The store publishes whole seconds only, so the HUD does not re-render each frame. Pause sets `paused` on Rapier's `<Physics>` and skips gameplay updates.
- **Tie-break:** physics runs before `tick`, so a goal in the final frame counts.

### AD-5: One explicit update order

- **Binds:** tackle and later features
- **Prevents:** gameplay changing because someone moved a component.
- **Rule:** one `useFrame` calls gameplay in this order: input and player, ball touch, squad AI, match rules, then `Match.tick`. Camera and visual effects keep their own `useFrame` and never write game state.
- **Where:** `src/game/core/GameLoop.ts`. Components register a step with `useGameStep`.
- **Rejected:** `useFrame` priorities. They spread the order across files, and a positive priority turns off React Three Fiber's automatic rendering.
- **Note:** Rapier's step stays outside this loop and runs first in the frame, as today.

### AD-6: One way to strike the ball

- **Binds:** tackle, sound
- **Prevents:** a kick that has no sound or trail, or that credits the wrong team.
- **Rule:** one `strikeBall` function sets the ball's velocity and the `strike*` fields. Human kicks, AI kicks, restarts and tackles all call it.

### AD-7: Game events are one-way

- **Binds:** sound
- **Prevents:** sound or effects code changing the match.
- **Rule:** the core emits `kick`, `goal`, `save`, `whistle` and `fullTime` from `src/game/core/GameEvents.ts`. Listeners play sound or effects and never call match commands. This needs a list of callbacks, not a library.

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

Two type-only imports break the import rule today: `GameRuntime.ts` and `Squad.ts` both take animation types from `entities/player/`. Move those types to `shared/types` when either file is next changed.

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

Each step ships alone and leaves the game playable. Step 1 is implemented in v0.8.1, step 2 in v0.9.0, step 3 in v0.10.0 and step 4 in v0.11.0.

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
- Someone has played shooting practice, 1v1 and 5v5 and seen a goal, a kick-in, a corner and a restart timeout.

**Main risk:** `Football.tsx` and `ChibiPlayer.tsx` have no automated tests, so step 1 can change timing without a check failing. The manual play-through covers that gap.

## Deferred

| What | Decide when |
|---|---|
| Fouls and AI tackles | Playtests show the tackle needs them |
| Recorded sound files, crowd ambience and a volume slider | Playtests show the synthesised sounds are not enough |
| Difficulty settings | Difficulty levels |
| Input for touch or a second player | Either feature is chosen; `InputManager` serves one keyboard player today |
| Online multiplayer | Not planned; it would need a different design |

## Open questions

For the product owner. v0.9.0 uses the assumed answers, so change the code if an answer differs:

1. How long is a match? `[ASSUMPTION: 3 minutes]`
2. Does the clock stop during restarts and goal celebrations? `[ASSUMPTION: yes, it runs only in "playing"]`
3. What happens on a draw? `[ASSUMPTION: it stays a draw]`
4. Does shooting practice have a clock? `[ASSUMPTION: no]`
