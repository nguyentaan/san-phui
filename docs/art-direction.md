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

## Camera

One low broadcast camera from the near side ([GameConfig.ts](../src/game/core/GameConfig.ts), `CAMERA_CONFIG`): 5.4 m up, 15.8 m back, aimed 1.5 m above the grass, fov 42. It only translates, so arrow keys stay screen-relative. It follows the ball 3.5 m towards the near touchline (a ball there stays above the radar and key help) only 1 m towards the far one (near players would stand against the lens), and in matches 10.5 m towards either goal line (the challenge is not limited). The sky it sees is the band from the horizon up, about the top sixth of a wide screen.

## Light

Late afternoon. One warm sun from the camera side and left, the only light that casts shadows, and a violet hemisphere fill, so shade is coloured and never black. Values are in [saigonNight.ts](../src/game/maps/configurations/saigonNight.ts). No tone mapping.

## Shading

Scenery has three tones (shade, half, sun) from one gradient map; characters have two. Every lit surface uses `toon()` in [toon.ts](../src/game/scene/toon.ts). Glass and lamps glow only faintly.

## Texture

Painted on a canvas at load: broad soft patches, short brush strokes, hard-edged leaf shade. No photos and no per-pixel noise.

The turf is a much used neighbourhood pitch ([Turf.ts](../src/game/scene/environment/Turf.ts)): sandy wear in the goal mouths, at the centre spot and on the busy paths, tufts, and crisp sun patches. Shade is dense under the corner crowns and lighter, in a few large shapes, further in. Readability is the rule: white lines, ball, shadows and the player ring must read everywhere, on sand and in shade too, so sand stays a mid tone.

## Characters

- Japanese sports anime: about five heads tall, small head, long slim limbs, a real neck, loose sleeves, wide shorts, slim boots with a pale sole. Coolness comes from pose, line and hair, not from accessories or extra trim. Original neighbourhood players, never a real footballer, a known character or a real club crest.
- Flat colour with one crisp step of shadow (`celMap` in [toon.ts](../src/game/scene/toon.ts)) and a finer ink line (`fineInk` in [outline.ts](../src/game/scene/outline.ts)).
- Team colour, big italic back number and facing direction must read at the match camera, on a phone too. Boots are dark so the ball stands out.
- Skeleton sizes are in `BODY` ([PlayerRig.ts](../src/game/entities/player/PlayerRig.ts)). The head is a loft that tapers to a pointed chin (`headShape`), and its bone is scaled slightly down.
- Faces are painted in code ([PlayerArt.ts](../src/game/entities/player/PlayerArt.ts)) and projected straight from the front: sharp upper lash, tall layered iris with two highlights, slanted brows, a small nose shadow, a restrained mouth that opens wide for effort, joy and pain. No blush on players. One patch per expression, each on its own bone, and only one has a size at a time.
- Hair is one strong shape per player: a few large pointed locks (or round curls) and one jagged band of light, mostly black and dark brown with a few dyed accents. Hair, skin and eyes come from team and number (`looks`). Side locks stay behind the eyes, because most of the time a player is seen from the side.
- Running along the touchline the head turns part-way to the camera (`Look` bone, [Face.ts](../src/game/entities/player/Face.ts)). Body, feet and nose show the true direction.
- Poses have a clear line of action: staggered ready stance, forward-leaning sprint, deep wind-up and full follow-through, low slide.
- The keeper's spine, arm and leg joints drive physics, so restyle the meshes and leave the joints (`BODY.keeper`).

## Neighbourhood

- Old Vietnamese tube houses: yellow plaster leads, with cream, peach, mint, blue and lavender. The back row is paler and simpler.
- The roof line varies (mostly two floors) with one gap, so the sky and its painted clouds show. Clouds are one far card and the framing leaves are one card set placed on the screen, inside the top 15% ([Framing.tsx](../src/game/scene/environment/Framing.tsx)).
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
- Effects are flat shapes with an ink edge ([comic.ts](../src/game/entities/comic.ts)): sharp straight ticks and dust puffs, no glow. They listen to game events and never change the match. `prefers-reduced-motion` drops the bursts, speed lines and slam.
- Paper, chalk and wood are CSS. No image files.

## Budget

- At a 5v5 kickoff, outlines and shadows included: at most 200 draw calls and 200,000 triangles. Today 93 and about 177,000 at most in 5v5 play (kickoff 82 and 169,000).
- A player is at most 8,000 triangles in body and outline together (checked), and three draws: body, outline and shadow.
- One shadowed light. No post-processing.
- Static scenery goes inside `<Baked>` ([Baked.tsx](../src/game/scene/environment/Baked.tsx)). Anything that moves stays outside it.

## Avoid

Photorealism, Western stadiums, faceted low-poly shapes, flat shading, night lighting, black shadows, and scenery that is louder than a shirt, the ball, the lines or the player ring.
