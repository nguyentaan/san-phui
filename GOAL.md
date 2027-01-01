# SÂN PHỦI — Project Goal

## Vision

Build a **stable, enjoyable 3D anime-style 5v5 football game** in the browser, inspired by Vietnamese amateur street football culture (*bóng đá sân phủi*): a neighbourhood artificial-turf pitch in Saigon by day or night, semi-chibi players with expressive faces, quick small-sided matches, and responsive arcade football that feels good on a keyboard first and remains playable on touch screens where supported.

The project already has a playable v0.34.0 prototype behind this vision. The goal is not to rewrite it; it is to raise each priority area from "works in the prototype" to "proven by measurable acceptance criteria and independent QA".

## Product-owner feedback sprint (current, 2026-12-29)

The product owner played v0.34.0 and gave four concrete improvements. This sprint runs before the original P1–P10 queue, in this order (the goalkeeper reflex item is marked **critical**):

| ID | Feedback item | Mapped priority | Acceptance contract | Status |
|---|---|---|---|---|
| **F1** | **Critical:** goalkeeper reflexes are too slow and the save/movement motion is not smooth; make the keeper visibly faster, more agile and fluid. | P5 Goalkeeper intelligence + P8 animation | `ACCEPTANCE_CRITERIA.md` § F1 | **Done** (cycle 2 QA PASS, 2026-12-30; `docs/reviews/2026-12-30-f1-goalkeeper.md`) |
| **F2** | Let the human control the goalkeeper while the keeper is holding the ball (move and distribute, not just charge a throw). | P5 + P4/P7 | § F2 | **Done** (cycle 2 QA PASS, 2026-12-30; `docs/reviews/2026-12-30-f2-keeper-control.md`) |
| **F3** | Add names for the players (on pitch, HUD and goal card). | P8/P9/P10 + P7 scorer state | § F3 | **Done** (cycle 1 QA PASS, 2026-12-30; `docs/reviews/2026-12-30-f3-player-names.md`) |
| **F4** | Add anime cinematic goal celebrations inspired by the product-owner reference frames: net-impact close-up with speed lines, then a cel-shaded “VÀO!!!” title with scorer name/number and score. | P9 visual effects + P8 animation + camera | § F4 | **Done** (cycle 2 QA PASS, 2026-12-30; `docs/reviews/2026-12-30-f4-goal-cinematics.md`) |

All global gates G-01…G-12 apply to every feedback item. Original P1–P10 work resumes after F4 unless the product owner changes order again.

## Prioritized requirements (product backlog)

Work proceeds in this order once the feedback sprint is complete. A lower priority is not started until the highest-priority incomplete requirement has either passed QA or is formally blocked and reported by the Lead.

| Priority | Requirement | Desired outcome | Acceptance contract |
|---|---|---|---|
| 1 | **Player movement** | Responsive, predictable movement and tackling on keyboard (and touch where supported) with no bounds/overlap/exploit bugs. | `ACCEPTANCE_CRITERIA.md` § P1 — **Done** via N1 (v0.38.1, QA PASS; `docs/reviews/2026-12-30-n1-movement-precision.md`; P1-10 human feel residual) |
| 2 | **Ball physics** | Weighty, readable ball behaviour: dribbling, bounce, friction, posts, net, no tunneling or wedging. | § P2 |
| 3 | **Passing and shooting** | Clear, skillful short/lob/through passes and normal/curl/low shots; charging and aiming always do what the input promises. | § P3 |
| 4 | **Player switching** | Switching and automatic handoff always put the human on the intended teammate, with no lost or duplicated possession. | § P4 |
| 5 | **Goalkeeper intelligence** | Both keepers make believable saves, parries, catches and distributions without teleporting or artificial stopping. | § P5 |
| 6 | **Team AI** | Teammates and opponents position, press, pass, dribble and shoot coherently across difficulty levels and team sizes. | § P6 |
| 7 | **Match rules** | Modes, phases, clock, restarts, challenge, cup and full-time behavior are consistent and testable. | § P7 |
| 8 | **Character animations** | Expressive, readable procedural movement, actions, celebrations and faces that stay in sync with gameplay and budget. | § P8 |
| 9 | **Anime visual effects** | Cel-shaded anime presentation, power-shot/trail/net/goal effects, reduced-motion support, no gameplay side effects. | § P9 |
| 10 | **Vietnamese football environments** | A convincing, performant Saigon neighbourhood pitch scene with authentic local details and a data-driven map path. | § P10 |

## Initialization scope (this task)

This initialization is complete only when:

- [x] The repository has been audited and the audit is recorded in `docs/repository-audit.md`.
- [x] Two reusable OpenCode subagents exist in `.opencode/agents/`: Game Developer and QA/Code Reviewer.
- [x] Project management docs exist and preserve prior content: `AGENTS.md`, `GOAL.md`, `ROADMAP.md`, `PROGRESS.md`, `ACCEPTANCE_CRITERIA.md`.
- [x] The autonomous development loop (ten steps, five-cycle limit, evidence rule, Git checkpoints) is documented and ready to run.
- [x] Actual subagent delegation support has been tested and reported.

**Explicit non-goals for initialization:** do not implement new gameplay features, do not balance or redesign AI, do not add dependencies, do not rewrite working systems, and do not push to a remote.

## Guardrails

- **Preserve working functionality.** All existing modes stay playable; existing checks must keep passing unless a requirement explicitly changes their contract.
- **Evidence or it did not happen.** A requirement is complete only when every acceptance criterion has PASS evidence produced by QA against the current working tree. "It compiles" or "the implementer says so" is not evidence.
- **Architecture discipline.** Follow `AGENTS.md` and `docs/architecture.md`: plain TypeScript rules in `src/game/systems/`, match state only through `Match.ts` commands, gameplay order through `useGameStep`, ball strikes only through `strikeBall`, input through `InputManager`, per-frame state in refs/runtime rather than React state.
- **Small increments.** One requirement per task; small, verifiable changes; no unrelated rewrites.
- **Independent review.** The Game Developer never approves their own work. QA runs the gates independently and must report FAIL or BLOCKED when evidence is missing.
- **Cycle limit.** Each task gets at most **five** implementation-review cycles. If it is not passing after cycle 5, the Lead stops and reports the blocker with evidence.
- **Honest art.** Existing art/audio is procedural; never claim GLB or authored assets exist.
- **Safe operations.** No destructive Git commands, no force-resets, no credential exposure, no remote push without explicit user authorization.
- **Versioning.** Gameplay-affecting change sets bump SemVer and sync `package.json`, `package-lock.json`, `index.html`, and `CHANGELOG.md`. Documentation/tooling-only changes do not bump the game version.
- **Language.** Code, comments, docs and changelog are written in English. Player-facing UI text stays in Vietnamese. Existing Vietnamese roadmap content is preserved as product-owner context.

## How the autonomous loop runs

See `AGENTS.md` → "Autonomous development workflow" and `PROGRESS.md` → "Operating the loop". In short: read goal → pick highest-priority incomplete requirement → define/confirm measurable acceptance criteria → delegate implementation to Game Developer → delegate independent verification to QA/Code Reviewer → evaluate → rework on failure → repeat (max 5 cycles) → record verified progress → move to the next requirement.

Current status lives in `PROGRESS.md`; do not rely on memory or chat history.
