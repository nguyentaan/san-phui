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

## Light

Late afternoon. One warm sun from the camera side and left, the only light that casts shadows, and a violet hemisphere fill, so shade is coloured and never black. Values are in [saigonNight.ts](../src/game/maps/configurations/saigonNight.ts). No tone mapping.

## Shading

Three tones (shade, half, sun) from one gradient map. Every lit surface uses `toon()` in [toon.ts](../src/game/scene/toon.ts). Glass and lamps glow only faintly.

## Texture

Painted on a canvas at load: broad soft patches, short brush strokes, hard-edged leaf shade. No photos and no per-pixel noise. Leaf shade stays on the corners and sides and never covers lines, ball or bodies.

## Characters

- Semi-chibi, about three heads tall: big round head, small body, chunky boots and hands. Original neighbourhood players, never a real footballer, a known character or a real club crest.
- Team colour, back number and facing direction must read at the match camera, on a phone too. Boots are dark so the ball stands out.
- Hair, skin and eyes come from team and number (`looks` in [PlayerRig.ts](../src/game/entities/player/PlayerRig.ts)). Hair is sculpted clumps with a light ring.
- Faces are painted in code ([PlayerArt.ts](../src/game/entities/player/PlayerArt.ts)): one patch per expression, each on its own bone, and only one has a size at a time.
- Most of the time a player is seen from the side: eyes sit well round the head, and running along the touchline the head turns up to 35 degrees towards the camera (`Look` bone, [Face.ts](../src/game/entities/player/Face.ts)). Body, feet and nose show the true direction.
- Outline: dark warm ink, the same width on screen at any distance and thinner on phone-sized views ([outline.ts](../src/game/scene/outline.ts)). It casts no shadow.
- Exaggerate: wind up, snap, follow through, squash and stretch. The keeper's arm and spine joints drive physics, so restyle the meshes and leave the joints.

## Names and labels

- Every player and keeper has a procedural nameplate sprite above the head: `#number · NAME` uppercase, dark ink pill with a thick team-coloured rim (`#DF2428` red, `#1266CD` blue) and warm cream text, matching the cel-shaded ink outline. The sprite is drawn into a canvas texture at mount with the `Be Vietnam Pro` stack and fallback, never an image or font asset.
- The plate keeps a readable screen height (about 27 CSS px desktop, 19 px phone landscape) regardless of camera distance, sits above the hair/head, renders above geometry (`depthTest: false`, high renderOrder) without covering the ball more than a small pill can, and disposes its texture/material on unmount. Budget delta at 5v5: 10 sprites, about +10 draw calls and +20 triangles (well under 200 draws / 200k triangles).
- HUD/controlled card and goal banners reuse the same roster and diacritics; own goals read `Phản lưới · #number NAME`.

## Goal cinematic

- Match goals use a 2.8 s two-beat anime sequence over the 3D pitch (practice/challenge stays 1.65 s and has no cinematic). The camera is a pure-TS read-only controller: a close-up of the goal net/ball impact at a corner with push-in, zoom and slight decaying shake for 0–0.8 s, then a hero angle on the scorer (human, AI or keeper, with goalmouth fallback), blending back to the broadcast camera in the last 0.45 s; an early reset eases back over 0.22 s rather than snapping. Both goals mirror symmetrically. The impact shot stays on the pitch side near the goal corner, tracks the real ball once it is inside the goal (or the predicted net impact while in flight), and uses the active pitch so 1v1 frames the small goal. The real 3D net ripple/pocket stretch stays visible; there is no CSS net sheet over it.
- Impact overlay: plain CSS varnish + white radial manga speed lines whose centre is projected from the real ball/impact point (`--burst-x/y`), leaving a clear hole around the ball; a localized white ring around the ball, white/cyan/gold sparks, a short white flash, subtle screen shake and a dark vignette/dim around the edges so the ball and rippling net read as the focus. Hero overlay: a skewed team-coloured ribbon (red/orange for Đội đỏ, blue/cyan for Đội xanh/cup) carrying a thick dark-ink outlined cyan/teal “VÀO!!!” title, halftone dot wedge, and a cream scorer card with dark ink border, coloured shirt-number box, scorer name, “Ghi bàn” or “Phản lưới”, team/cup name and a red score pill. A small rotating football ties the card to the match ball.
- During the match goal result the standard HUD/touch chrome (scoreboard, buttons, mode options, controlled card, radar, help text, touch pad) and in-world nameplates are hidden, so the hero frame shows only the title/ribbon, scorer card and pitch action (PauseMenu stays usable if paused).
- Everything is DOM/CSS/SVG procedural: no images, fonts or dependencies, and **zero added WebGL draw calls/triangles**. The layout fits 1280×800 and phone landscape 844×390 without clipping the title/card; `role="status"`, `aria-live` and an `sr-only` Vietnamese description carry the team, scorer and score for screen readers.
- Pause freezes the Match timeline, camera, JS-driven overlay clock and ambient CSS animations (`data-paused`, `--goal-play`, `animation-play-state`). Under `prefers-reduced-motion: reduce` (followed live via `matchMedia` change events) the cut/shake camera and impact burst are skipped (broadcast framing remains) and a calm static/fade title + scorer card is shown.

## Neighbourhood

- Old Vietnamese tube houses: yellow plaster leads, with cream, peach, mint, blue and lavender. The back row is paler and simpler.
- Three painted atlases, made in code when the scene mounts ([paint.ts](../src/game/scene/environment/paint.ts)): façades, lit ([facades.ts](../src/game/scene/environment/facades.ts), which also holds the list of houses); cut-outs for leaves, iron, washing and awnings ([cutouts.ts](../src/game/scene/environment/cutouts.ts)); and signs ([signs.ts](../src/game/scene/environment/signs.ts)).
- Geometry only where the outline or a shadow needs it. Cut-outs are flat cards facing the camera, which never turns.
- A shop board holds one short line: a second, smaller line loses its Vietnamese marks at 1280x800.
- Signs are hand lettered, with full diacritics and invented shop names: no brands, no phone numbers. New sign text also goes into `TEXT` in `signs.ts`, so the web font loads its letters.
- Neighbours share the players' proportions and faces, wear pastels and are one skinned mesh with an ink line ([Supporters.tsx](../src/game/scene/environment/Supporters.tsx)).

## Budget

- At a 5v5 kickoff, outlines and shadows included: at most 200 draw calls and 200,000 triangles. Today about 93 and 180,000.
- A player is about 4,000 triangles and three draws: body, outline and shadow.
- One shadowed light. No post-processing.
- Static scenery goes inside `<Baked>` ([Baked.tsx](../src/game/scene/environment/Baked.tsx)). Anything that moves stays outside it.

## Avoid

Photorealism, Western stadiums, faceted low-poly shapes, flat shading, night lighting, black shadows, and scenery that is louder than a shirt, the ball, the lines or the player ring.
