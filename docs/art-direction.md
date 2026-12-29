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

## Budget

- At a 5v5 kickoff: aim for 300 draw calls and 200,000 triangles. Today about 345 and 227,000, most of it the player rig (ten bodies and their shadows: about 280 and 160,000).
- One shadowed light. No post-processing.
- Static scenery goes inside `<Baked>` ([Baked.tsx](../src/game/scene/environment/Baked.tsx)). Anything that moves stays outside it.

## Avoid

Photorealism, Western stadiums, faceted low-poly shapes, flat shading, night lighting, black shadows, and scenery that is louder than a shirt, the ball, the lines or the player ring.
