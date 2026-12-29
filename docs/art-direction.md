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

## Neighbourhood

- Old Vietnamese tube houses: yellow plaster leads, with cream, peach, mint, blue and lavender. The back row is paler and simpler.
- Three painted atlases, made in code when the scene mounts ([paint.ts](../src/game/scene/environment/paint.ts)): façades, lit ([facades.ts](../src/game/scene/environment/facades.ts), which also holds the list of houses); cut-outs for leaves, iron, washing and awnings ([cutouts.ts](../src/game/scene/environment/cutouts.ts)); and signs ([signs.ts](../src/game/scene/environment/signs.ts)).
- Geometry only where the outline or a shadow needs it. Cut-outs are flat cards facing the camera, which never turns.
- A shop board holds one short line: a second, smaller line loses its Vietnamese marks at 1280x800.
- Signs are hand lettered, with full diacritics and invented shop names: no brands, no phone numbers. New sign text also goes into `TEXT` in `signs.ts`, so the web font loads its letters.
- Neighbours share the players' proportions and faces, wear pastels and are one skinned mesh with an ink line ([Supporters.tsx](../src/game/scene/environment/Supporters.tsx)).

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
- Effects are flat shapes with an ink edge ([comic.ts](../src/game/entities/comic.ts)): curved tapered strokes and dust puffs, no glow. They listen to game events and never change the match. `prefers-reduced-motion` drops the bursts, speed lines and slam.
- Paper, chalk and wood are CSS. No image files.

## Budget

- At a 5v5 kickoff, outlines and shadows included: at most 200 draw calls and 200,000 triangles. Today about 93 and 180,000.
- A player is about 4,000 triangles and three draws: body, outline and shadow.
- One shadowed light. No post-processing.
- Static scenery goes inside `<Baked>` ([Baked.tsx](../src/game/scene/environment/Baked.tsx)). Anything that moves stays outside it.

## Avoid

Photorealism, Western stadiums, faceted low-poly shapes, flat shading, night lighting, black shadows, and scenery that is louder than a shirt, the ball, the lines or the player ring.
