# Independent QA Review — Upstream `origin/main` Merge (v0.37.1 + F1–F4 = v0.38.0)

- **Reviewer:** `qa-reviewer` custom subagent (session `ses_d3d65c87effetzc32VQrplnkC3`)
- **Date:** 2026-12-30
- **Merge:** `origin/main` `0a97a01` (v0.37.1) merged into `feature/f4-goal-cinematics` (`7e18b75`); merge commit `e462ac5`.
- **Verdict:** **PASS** — no Blocker/Major/Minor findings; merge safe to finalize.

## Evidence

- No conflict markers, no unmerged index entries, `git diff --cached --check` clean; 47 staged files from merge resolution.
- Gates all exit 0: `npm run build` (san-phui@0.38.0, 671 modules, JS 3,687.48 kB, CSS 38.52 kB, expected chunk warning), `npm run lint` + scoped lint, `node check-duel.mjs` (upstream camera/tackle assertions + F1–F4 suites), `node keeper-arena.mjs` normal/easy/hard seed 1729 (normal reaction 101.214 ms, easy 148.692, hard 50; zero error counters), `node keeper-scenes.mjs` (260 scenes, 212/212 attempts, 0 statues), `node browser-check.mjs` (26/26 checks true, 13 screenshots, errors []).
- Balance digests identical to pre-merge baseline: 5v5 normal 75% `e3e349f3`; run-in 3v3 normal 45% `290c27aa`, 3v3 hard 30% `1cfebbd9`, 4v4 normal 35% `6bdd97fc`, 4v4 hard 0% `3f118ca2`, 5v5 normal 15% `ab6ecd2b`, 5v5 hard 0% `b9596b3b`.
- Merge resolution verified: GoalMoment = F4 cinematic; index.css = upstream theme + F4 CSS with obsolete goal-splash rules removed; HUD/TouchHUD/TouchMatch = upstream theme + names/keeper hints/scorer/F4 hiding; version 0.38.0 synced; CHANGELOG has single v0.38.0 integrated section + upstream v0.37.1→v0.34.0; SDK entries preserved; upstream ComicBursts/Framing/Edges/player art/camera lower config preserved and guarded during goal results; architecture rules intact.
- Screenshots inspected: upstream notebook/comic HUD + taller sports-anime players + readable F3 nameplates; F2 keeper-hold HUD/name; F4 real-ball impact and clean hero/phone/own-goal/reduced screenshots over new sunny/worn pitch.

## Non-blocking nits

- `ROADMAP.md` Vietnamese intro still references v0.37.1 (upstream text); Lead may add a v0.38.0 note.
- `PROGRESS.md` merge follow-up recorded by Lead after merge commit.
- `NameTag.tsx` uses its own ink/team hexes rather than new paper-theme tokens; readable over brighter scene; cosmetic.
- `html/body` background remains old dark tone behind fullscreen canvas; harmless.
- Real device/touch hardware and screen-reader manual testing remain for release; preview production smoke optional.

## Residual risks

- Upstream visual redesign merged with F1–F4; all automated and headless-browser evidence passes; real phone hardware not re-tested.
- Upstream `ComicBursts` reduced-motion cache remains upstream behavior; F4 reduced-motion live handled separately.
