# Art direction

Sân Phủi should feel like a playable Vietnamese animated film: cel-shaded, hand-painted, warm and vibrant.

## Palette

| Use | Colours |
|---|---|
| Turf | `#519E31` and `#68B537` mowing stripes, yellow-green brush strokes |
| Plaster | yellow `#F6BE4F`, cream `#F7E3B5`, peach `#F4A67C`, mint `#9FD8BC`, lavender `#C9B4E3`, blue `#94C6DC` |
| Foliage | `#2E7D46`, `#4FA63F`, `#93C94A` |
| Sky and haze | blue `#3F8FE0` to peach `#F9DDB2`, fog `#F6DDB8` |
| Teams | red `#DF2428`, blue `#1266CD`, keeper `#F5BE19` |

Strong red and blue belong to the players. The crowd wears pastels.

## Hẻm Sài Gòn venue (v0.56.0)

The new selectable venue places four genuinely modelled, modular Vietnamese shopfronts beyond the B40 fence: a mint café with balcony, tall phở house, single-storey grocery with sloped tiled roof, and a repair bay with corrugated shade. Their varied silhouette replaces the old facade strip, keeping the original scene available. A slim alley with a curb and crossing, distinct shop signs and night-only emissive bulbs support the visual story. No additional dynamic lights, colliders or camera changes. Tết remains an independent theme, with the centre garland supported by its own cable. Local WebP lobby stills show the real new venue in both atmospheres.

The GLBs contain no textures, external URIs or decoder extensions and use packed vertex colours. The active model row is merged once into the existing cel-shaded material. Source and rebuild notes: [street asset sources](assets/saigon-street/README.md).

## Camera

One low broadcast camera from the near side ([GameConfig.ts](../src/game/core/GameConfig.ts), `CAMERA_CONFIG`): 5.4 m up, 15.8 m back, aimed 1.5 m above the grass, fov 42. It only translates, so arrow keys stay screen-relative. It follows the ball 5.5 m towards the near touchline (a ball there stays above the radar and key help) and 3 m towards the far one (near players would stand against the lens), and in matches 16.5 m towards either goal line (the challenge is not limited), following the 40×22 m pitch introduced with F5-04. The sky it sees is the band from the horizon up, about the top sixth of a wide screen.

## Light

Day or night selectable at the lobby (v0.55.0, product owner request). Day retains the original afternoon palette with warm clouds and unlit LEDs. Nighttime: A deep indigo sky, subdued clouds and sparse stars sit behind the houses; warm floodlight illumination from the camera side and left is the only shadow caster. A cool hemisphere fill keeps the shade readable, while the facade interiors and lit LED panels give warm accents. Values are in [saigonNight.ts](../src/game/maps/configurations/saigonNight.ts). No tone mapping.

## Shading

Scenery has three tones (shade, half, sun) from one gradient map; characters have two. Every lit surface uses `toon()` in [toon.ts](../src/game/scene/toon.ts). Glass and lamps glow only faintly.

## Texture

Painted on a canvas at load: broad soft patches, short brush strokes, hard-edged leaf shade. No photos and no per-pixel noise.

The turf is a much used neighbourhood pitch ([Turf.ts](../src/game/scene/environment/Turf.ts)): sandy wear in the goal mouths, at the centre spot and on the busy paths, tufts, and crisp sun patches. Shade is dense under the corner crowns and lighter, in a few large shapes, further in. Readability is the rule: white lines, ball, shadows and the player ring must read everywhere, on sand and in shade too, so sand stays a mid tone.

## Characters

- Japanese sports anime: about five heads tall, small head, long slim limbs, a real neck, loose sleeves, wide shorts, slim boots with a pale sole. Coolness comes from pose, line and hair, not from accessories or extra trim. Original neighbourhood players, never a real footballer, a known character or a real club crest.
- Flat colour with one crisp step of shadow (`celMap` in [toon.ts](../src/game/scene/toon.ts)) and a finer ink line (`fineInk` in [outline.ts](../src/game/scene/outline.ts)).
- The ball never shrinks to a dot: on a small screen it is drawn up to 1.6 times its size to stay about 12 CSS pixels across (`ballScale` in [BroadcastMotion.ts](../src/game/camera/BroadcastMotion.ts)).
- Team colour, big italic back number and facing direction must read at the match camera, on a phone too. Boots are dark so the ball stands out.
- Skeleton sizes are in `BODY` ([PlayerRig.ts](../src/game/entities/player/PlayerRig.ts)). The head is a loft that tapers to a pointed chin (`headShape`), and its bone is scaled slightly down.
- Faces are painted in code ([PlayerArt.ts](../src/game/entities/player/PlayerArt.ts)) and projected straight from the front: players use the adult `footballFace` below, while neighbours use the softer `gentle` drawing (shaded fringe, tall layered iris with highlights, relaxed brows). One patch per expression, each on its own bone, and only one has a size at a time.
- **Character model v0.50.0 (current):** faces use adult proportions in `PlayerArt.ts` (`footballFace`): small almond eyes, relaxed brows, a visible nose bridge and restrained expressions; no painted forehead fringe spikes. Hair is one smooth sculpted surface per player (a 30 × 12 grid shaped by cut, no separate lumps) in five simple everyday cuts from the v0.48.2 references — `buzz` (đầu cua, uniform clipper cut), `quiff` (short textured crop brushed up and forward), `fringe` (short forward fringe swept slightly to one side) and `sidepart` (rolled top combed across with a dark parting groove) and `curtain` (v0.48.3: parted bangs opening at the forehead and flaring to the temples, longer sides and nape, soft centre parting line). All keep faded sides (the cap blends toward skin just above the hairline), a soft sheen band over the crown and subtle painted strand grooves; no spikes, cap or dyed tips. Hair colours are natural black/dark browns (`#171719`, `#30231D`, `#231E1B`, `#38271E`); the five cuts, skins, hair colours and eye colours are spread across both squads and the keeper in `PlayerRig.ts` (`lookOf`). Skeleton joints (`Hips`, `Spine`, `Head`, arms, forearms and the v0.48.3 `LeftWrist`/`RightWrist` hand joints), `BODY.field` proportions, keeper colliders and animation contracts are unchanged from the unified body; the keeper has no cap and differs only by yellow kit and gloves.
- Earlier v0.36 sports-anime hair (swept spikes, high knot, dyed tips) is superseded by CH1; the cell-shaded face/kit/ink style above still applies.
- Running along the touchline the head turns part-way to the camera (`Look` bone, [Face.ts](../src/game/entities/player/Face.ts)). Body, feet and nose show the true direction.
- Poses have a clear line of action: staggered ready stance, forward-leaning sprint, deep wind-up and full follow-through, low slide.
- The keeper's spine, arm and leg joints drive physics, so restyle the meshes and leave the joints (`BODY.field` since v0.43; the old shorter `BODY.keeper` rig was removed).
- Keeper gloves use a rounded, wrist-tapered cream latex palm, coral padded backhand, blue-violet gussets/cuff and simple protective ribs. Four continuous gently curved fingers have distinct lengths; thumbs face outward in the palms-forward bind pose. Finger roots overlap inside the palm with internal outline seams suppressed. No logos, lettering or brand stripes. Keep the anime silhouette and the existing glove collider centre.
- The home keeper uses coral/blue-violet gloves; the away keeper uses mint/navy with the same cream latex palm. Colourway is explicit in the cached model key, never a mutation of shared materials.
- Outfield players have relaxed human hands: a rounded palm facing the thigh, four continuous gently curled fingers of individual length and a soft opposed thumb, with the wrist tucked into the palm. No mitten or ball-shaped fist.
- Shoulder sleeves blend across Spine, clavicle and arm; each clavicle sits at the former arm origin and the arm has zero local offset. Elbow and knee skin is a continuous surface with normalized two-bone weights over a short transition. The upper neck blends onto `Head` so head turns and tilts carry the neck under the jaw without a seam. Wrists overlap the palm and lower knees tuck into the sock cuffs. Avoid exposed tube caps, separate kneecap balls and black internal outline rings; keep gameplay physics anchors.
- Hands and gloves hang on the `LeftWrist`/`RightWrist` joints (children of the forearms); the keeper's padded cuffs stay on the forearm and a small joint sphere keeps the glove sealed while the wrist flexes. Keeper wrist motion is render-only — glove collider proxies, the palm anchor and all physics stay on the forearm.
- Player boots use render-only `Ankle`/`Toe` joints under each `Shin`; boot vertices blend into the toe over the forefoot. Planted-foot leveling is view-only and does not move gameplay contacts or keeper anchors.
- Clavicle and upper-arm twist follow-through is subtle and render-only: locomotion/action offsets ease to neutral, mocap `Power_Kick_Shot` bypasses procedural offsets, and keeper clavicle motion runs after proxy sampling so save/contact anchors stay fixed.
- The rig also has standalone `LeftArmTwist`/`RightArmTwist` branches below each upper arm. Gradually blended distal upper-arm skin can roll without inserting these bones into the forearm/collider chain; keeper twist branches stay neutral and all keeper anchors remain fixed.
- The cream `#F6EEE1` band on the home #10 left upper arm is an intentional armband: it is a separate white mesh created in the v0.53.0 base `PlayerRig.ts`, not exposed skin or a gap in the red sleeve.
- `LeftClavicle`/`RightClavicle` sit between `Spine` and the existing arms at the same rest-world shoulder positions; the earlier v0.50.0 skeleton statement above describes that release before this render-rig extension.

## Names and labels

- Every player and keeper has a procedural nameplate sprite above the head: `#number · NAME` uppercase, dark ink pill with a thick team-coloured rim (`#DF2428` red, `#1266CD` blue) and warm cream text, matching the cel-shaded ink outline. The sprite is drawn into a canvas texture at mount with the `Be Vietnam Pro` stack and fallback, never an image or font asset.
- The plate keeps a readable screen height (about 27 CSS px desktop, 19 px phone landscape) regardless of camera distance, sits above the hair/head, renders above geometry (`depthTest: false`, high renderOrder) without covering the ball more than a small pill can, and disposes its texture/material on unmount. Budget delta at 5v5: 10 sprites, about +10 draw calls and +20 triangles (well under 200 draws / 200k triangles).
- HUD/controlled card and goal banners reuse the same roster and diacritics; own goals read `Phản lưới · #number NAME`.

## Goal cinematic

- Match goals use a 2.8 s two-beat anime sequence over the 3D pitch (practice/challenge stays 1.65 s and has no cinematic). The camera is a pure-TS read-only controller: a close-up of the goal net/ball impact with push-in, zoom and slight decaying shake for 0–0.8 s, then a hero angle on the scorer (human, AI or keeper, with goalmouth fallback), blending back to the broadcast camera in the last 0.45 s; an early reset eases back over 0.22 s rather than snapping. Both goals mirror symmetrically. The impact shot stays close to the goal line on the pitch side, offsets laterally away from the goal-side keeper so he never blocks the ball/net, tracks the real ball once it is inside the goal (or the predicted net impact while in flight), and uses the active pitch so 1v1 frames the small goal. The real 3D net is a procedural white ribbon mesh (back, roof, sides) that visibly bulges around the ball and ripples across the back panel; there is no CSS net sheet over it.
- Impact overlay: plain CSS varnish + white radial manga speed lines whose centre is projected from the real ball/impact point (`--burst-x/y`), leaving a clear hole around the ball; a localized white ring around the ball, white/cyan/gold sparks, a short white flash, subtle screen shake and a dark vignette/dim around the edges so the ball and rippling net read as the focus. Hero overlay: a skewed team-coloured ribbon (dark orange/red for Đội đỏ, dark cyan/blue for Đội xanh/cup) carrying a thick dark-ink outlined pale-yellow “VÀO!!!” title with full Vietnamese diacritics (clipping lives on ribbon pseudo-elements, never on the text), halftone dot wedge, and a cream scorer card with dark ink border, coloured shirt-number box, scorer name, “Ghi bàn” or “Phản lưới”, team/cup name and a red score pill. A small rotating football ties the card to the match ball.
- During the match goal result the standard HUD/touch chrome (scoreboard, buttons, mode options, controlled card, radar, help text, touch pad) and in-world nameplates are hidden, so the hero frame shows only the title/ribbon, scorer card and pitch action (PauseMenu stays usable if paused).
- This F4 cinematic supersedes v0.35's goal splash (`.goal-lines`/old goal card); their CSS is removed so it cannot clash with `.goal-moment`/`.goal-ribbon`/`.goal-card`. Upstream comic shot/save/tackle/slide effects (`ComicBursts`, `PowerShot`, `BallTrail`) stay active in play but hide while a match goal result plays so they never double-render over the cinematic.
- The goal overlay is DOM/CSS/SVG procedural: no images, fonts or dependencies, and **zero added WebGL draws** (the net replacement stays one mesh per goal, about 2.1k triangles for a full goal and 604 for 1v1). The layout fits 1280×800 and phone landscape 844×390 without clipping the title/card; `role="status"`, `aria-live` and an `sr-only` Vietnamese description carry the team, scorer and score for screen readers.
- Pause freezes the Match timeline, camera, JS-driven overlay clock and ambient CSS animations (`data-paused`, `--goal-play`, `animation-play-state`). Under `prefers-reduced-motion: reduce` (followed live via `matchMedia` change events) the cut/shake camera and impact burst are skipped (broadcast framing remains) and a calm static/fade title + scorer card is shown.

## Match intro

- Entering a play (initial load after the first drawn frame, mode change, challenge/cup start, cup round, rematch) plays a 1.6 s comic transition: layered diagonal ink/red/yellow sheets sweep away like torn paper while a cream school-card pops in with “SÂN PHỦI”, the mode label, “VÀO TRẬN!”, teams and a small “chạm hoặc nhấn phím để bỏ qua” hint. It is skippable by pointer or any key, display-only (never pauses or changes rules), sits above GoalMoment and below PauseMenu, fits desktop and phone landscape, and under `prefers-reduced-motion: reduce` becomes a calm 1.4 s fade with a static card. Ordinary kickoffs, restarts, goals and R-resets do not replay it.

## Neighbourhood

- Old Vietnamese tube houses: yellow plaster leads, with cream, peach, mint, blue and lavender. The back row is paler and simpler.
- The roof line varies (mostly two floors) with one gap, so the sky and its painted clouds show. Clouds are one far card and the framing leaves are one card set placed on the screen, inside the top 15% ([Framing.tsx](../src/game/scene/environment/Framing.tsx)). For the 40×22 m pitch (F5-04) the turf, fences, floodlights, signage, stalls, crowd, poles, wires, trees and side courts are positioned from the map/pitch footprint so they ring the larger field without overlapping it or floating.
- At the foot of the far fence, knee-high boards carry invented neighbourhood lines in muted mid tones with cream letters, darker than the ball. Tufts and wild flowers grow outside the touchlines ([Edges.tsx](../src/game/scene/environment/Edges.tsx)); those nearest the line stay low.
- Three painted atlases, made in code when the scene mounts ([paint.ts](../src/game/scene/environment/paint.ts)): façades, lit ([facades.ts](../src/game/scene/environment/facades.ts), which also holds the list of houses); cut-outs for leaves, iron, washing and awnings ([cutouts.ts](../src/game/scene/environment/cutouts.ts)); and signs ([signs.ts](../src/game/scene/environment/signs.ts)).
- Geometry only where the outline or a shadow needs it. Cut-outs are flat cards facing the camera, which never turns.
- A shop board holds one short line: a second, smaller line loses its Vietnamese marks at 1280x800.
- Signs are hand lettered, with full diacritics and invented shop names: no brands, no phone numbers. New sign text also goes into `TEXT` in `signs.ts`, so the web font loads its letters.
- Neighbours are about four heads tall, share the players' faces in a gentler drawing, wear pastels and are one skinned mesh with an ink line ([Supporters.tsx](../src/game/scene/environment/Supporters.tsx)).

## Panels, lettering and effects

School-yard things drawn with the street's ink line ([index.css](../src/index.css)).

| Class | Look | Used for |
|---|---|---|
| `.board` | green chalkboard, wooden frame | score, radar |
| `.panel`, `.sheet` | torn squared paper; `.sheet` adds the red margin line | messages; menus and end cards |
| `.btn` | brush stroke with an ink edge; `.btn-main` is red, `.btn-yellow` yellow | buttons |
| `.chip.on` | yellow with ink edge | the selected choice |
| `.key`, `.say` | round dark key; white outlined words | key help, touch pad |
| `.strip` + `.shout` | torn strip in team colour, slanted triple-outlined lettering | big messages |

- Font: Grandstander 800/900 for scores, buttons, titles and calls. Long hints, rules and tables stay in Be Vietnam Pro.
- `.shout` is for 24 px and up. Smaller lettering is plain: the outlines close up the Vietnamese marks.
- Text on paper uses ink, `team-red` or `team-blue`. Yellow is a fill, never small text on paper.
- A side is always named, never shown by colour alone.
- Effects are flat shapes with an ink edge ([comic.ts](../src/game/entities/comic.ts)): sharp straight ticks and dust puffs, no glow. They listen to game events and never change the match. `prefers-reduced-motion` drops the bursts, speed lines and slam; the F4 goal cinematic falls back to the calm title/card above.
- Paper, chalk and wood are CSS. No image files.

The special shot cuts to a three-quarter close-up of the shooter, slightly low, with only that player on the pitch. Over it lie DOM speed lines with a clear middle and a torn red strip with the shirt number, the player's name and the move's name, lettered like the neighbourhood boards. Each red outfield number has its own name in [SpecialCut.tsx](../src/app/components/SpecialCut.tsx). Reduced motion keeps the cut and stills the lines, the strip and the gauge.

## Budget

- At a 5v5 kickoff, outlines and shadows included: at most 200 draw calls and 200,000 triangles. Today 93 and about 177,000 at most in 5v5 play (kickoff 82 and 169,000).
- A player is at most 8,000 triangles in body and outline together (checked), and three draws: body, outline and shadow.
- One shadowed light. No post-processing.
- Static scenery goes inside `<Baked>` ([Baked.tsx](../src/game/scene/environment/Baked.tsx)). Anything that moves stays outside it.

## Avoid

Photorealism, Western stadiums, faceted low-poly shapes, flat shading, unlit pitch, black shadows, and scenery that is louder than a shirt, the ball, the lines or the player ring.


## Seasonal Tết Đinh Mùi 2027

From Jan 1 through Feb 21 Vietnam time, the Saigon neighbourhood celebrates Lunar New Year. A batched static toon mesh places muted red lanterns, golden mai blossoms, a goat mascot in a red ao dai and banh chung packages behind the far fence; the existing painted sign atlas gains a festive venue banner. The mesh has no colliders, lights, animation or gameplay state. The display-only match intro carries the same seasonal wording.

The lobby uses a single 1280×800 WebP rendered from the real game scene (see the optional `--poster` capture in `browser-tet-check.mjs`), not another 3D canvas. Layered gradients, an original goat SVG, seasonal lanterns, and local Vietnamese-capable OFL display/serif/body font subsets form a warm burgundy-and-gold poster. The five fonts and their licenses are under `public/tet/fonts`; the key art is `public/tet/saigon-poster.webp`. This is intentionally not an external image-generation asset. Use `?tet=0` to compare the regular look, or `?tet=1` to preview the season outside the date window.


### Venue contrast and depth (v0.57.0)

Sân khu phố keeps the warm worn turf, patchy leaf shadows and leafy side courts; Hẻm Sài Gòn is an urban emerald-turf ground with a terracotta apron, teal sheet-metal goal-end shelters, original detailed shop models and taller apartment facades. The roads form a closed four-sided loop, with the far segment behind the commercial/heritage row, curb cuts, crosswalks, storefront and residential setbacks. Corner parcels serve as small gardens and a market motorbike parking court. A lower, quieter skyline closes the distant horizon, not the actual street; residential façades contain no duplicated shop lettering. The façade atlas is procedural, one draw, 804 triangles; no new network-fetched assets or shadow casters. The same pitch size, goals, collisions, lighting modes, and camera remain in use.


### Living neighbourhood (v0.58.0)
Ambient movement belongs to the street, not the playing area. Two baked scooter/rider groups travel along reserved opposite lanes and round the actual road corners, with a short stop before one turn. Existing crowd bones handle sipping, serving and clapping. One flag grid and a line batch deform at 20 Hz, eight small shader steam points suggest cooking, and night-only additive decals suggest shop warmth without a real light. All additions are visual only, pause/reduced-motion aware, zero new shadow casters or physics bodies. The full living layer is approximately 3.6k triangles (often culled outside the broadcast camera), with no extra downloaded model.
