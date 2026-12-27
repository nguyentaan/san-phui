# AGENTS.md

## Project
- **SÂN PHỦI**: Vietnamese street-football (5v5) browser game prototype. Stack: React + TypeScript + Vite, Three.js via React Three Fiber/Drei, Rapier (`@react-three/rapier`), Tailwind v4 (`@tailwindcss/vite`), Zustand (match state).
- `legacy-echo-courier/` is an unrelated older prototype kept for reference. Ignore it for SÂN PHỦI work; `npm run lint` warnings from it are pre-existing noise, not regressions.

## Commands
- `npm run dev` — Vite dev server.
- `npm run build` — `tsc -b && vite build` (typecheck + production build). Must pass before handoff.
- `npm run lint` — `oxlint` (no ESLint). Filter out `legacy-echo-courier/` when judging SÂN PHỦI changes.
- `npm run preview` — serve production build.
- Run `node check-duel.mjs` to verify ball physics, dribbling, shot direction, camera motion, squads, restarts and match phases.

## Architecture (non-obvious)
- Read `docs/architecture.md` before changing match rules, shared state or update order. It holds the agreed design and rollout.
- `src/game/systems/Match.ts` owns the phase, score, restart timer and controlled number. Other files read `match` and change it only through that file's commands.
- `src/game/` = simulation/rendering (core, systems, entities, controls, camera, maps, scene). `src/app/` = React UI shell/HUD. `src/shared/` = types/constants/utils. Keep gameplay logic out of React components; keep React UI state separate from sim state.
- Per-frame game state lives in mutable refs / `src/game/core/GameRuntime.ts` and is updated inside R3F `useFrame` (and Rapier bodies). Do **not** drive player/ball positions with React state per frame.
- Coordinate system (verified): pitch plane is **XZ**. `X` = goal-to-goal length (`-X` left goal, `+X` right goal). `Z` = sideline-to-sideline width. `Y` is up. Movement/bounds use X/Z (`MovementSystem.ts`, `FieldBounds.ts`, `GameConfig.ts`).
- Camera: ball-following sideline camera with smooth automatic zoom in `src/game/camera/SidelineCamera.tsx`, tuned via `CAMERA_CONFIG` in `src/game/core/GameConfig.ts`. Camera sits on the `+Z` long sideline looking toward `-Z`. WASD is world-mapped to match this view (`A/D` = `-X/+X` screen left/right, `W/S` = `-Z/+Z` toward far/near sideline); keep movement camera-relative in feel when changing camera.
- Gameplay steps register with `useGameStep` in `src/game/core/GameLoop.ts`, which sets their order. Do not add gameplay to `useFrame`. Strike the ball only through `strikeBall`.
- Input is polled via `src/game/controls/InputManager.ts` (window key listeners) from the frame loop, not React events.
- Maps are data-driven: add config under `src/game/maps/configurations/` and register in `MapRegistry.ts`. Load only the active map/assets.

## Conventions / gotchas
- Write code, comments, docs and the changelog in English. Text that players see in the game stays in Vietnamese.
- For each future change set, bump the SemVer version (patch for fixes, minor for features), sync `package.json`, `package-lock.json` and `index.html`, and document changes from the previous version in `CHANGELOG.md`.
- TypeScript is strict about unused locals/params (`noUnusedLocals`, `noUnusedParameters`); unused values fail `npm run build`.
- Placeholder art is procedural Three.js geometry and is intentionally labelled as placeholder; do not claim GLB/animation assets exist.
- Prefer small, verifiable gameplay increments. Do not rewrite unrelated systems or reintroduce the old isometric camera unless asked.
- Vite build warns about large Three/Rapier chunks; this is expected for now (not a build failure).
- The Vite scaffold `README.md` is generic; trust code/config over it.
