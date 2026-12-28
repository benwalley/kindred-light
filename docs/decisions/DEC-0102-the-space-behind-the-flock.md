---
id: DEC-0102
title: The space behind the flock (UI-015 rev 7, PH3.2 build)
status: Accepted
date: 2026-12-27
deciders: [Project owner, Lead developer]
supersedes: []
affects: [docs/design/visual-direction.md, docs/design/ui-mockups.md, docs/technical/rendering.md, docs/roadmap/phases.md, docs/open-questions.md, src/render/effects, src/render/shaders, src/render/styles, src/render/play-scene.ts, src/config/tuning.ts]
---

# DEC-0102: The space behind the flock (UI-015 rev 7, PH3.2 build)

## Context

PH3.2 is the style round. PH3.1's nebula and star layers (DEC-0100) were built off by default; the owner found the nebula "too blobby or blurry", the stars odd (some ride along with the flock, all jump when you zoom) and the backdrop lifeless as you move, and asked for something "so stunning you want to play it just for the visuals". Seven revisions of mockup UI-015 followed, with the owner's reference pictures. The owner approved rev 7 ("Approve, build it") and sent the values they had set on its Adjust dials.

Two things the mockup did not have to solve: a save lasts months over a huge area (DEC-0079), so the sky must be as exact a hundred million px out as at home, and the mockup's shaders worked in absolute sky coordinates, which lose precision in 32-bit floats far from home; and where two nebulae overlapped, the mockup blended their two hearts into one moving point, which can keep pace with the pixel along a line and draw a bright seam (rare in the mockup, plain in some places of the game's sky).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Build rev 7 as approved, with noise starts worked out in doubles and wrapped** | The approved look, exact anywhere; the cost is fixed by the screen | Every noise layer needs its starting point passed in, and each octave of the 3D gas noise its own |
| A sky that repeats every couple of thousand units, so the shader's numbers stay small | Simple shader | A visible change of picture each time the view wraps, about every 1.5 million px; the 3D noise's turned octaves can't repeat exactly |
| Keep PH3.1's nebula and star layers and restyle them | Already built | The owner turned that look down |

## Decision

- **The look is UI-015 rev 7:** volumetric nebulae (billowing gas round a hollow blown by a cluster of hot blue-white stars, lit gold where it faces them, magenta further out, deep blue where it shades itself, dark with dust inside, thin gas glowing cyan), small bubbles and knots between the great ones, a faint texture over all the sky, deep blue areas and a fine mottling over empty space, golden star clouds cut by dark lanes, many tiny stars with few bright, and three fields of depth stars behind the world. It replaces PH3.1's nebula and star layers (their files now hold the new nebula cache and depth stars) and, while on, the scene's star tile.
- **Colours are the style's** (REN-07): **Aurora** (the default, the owner's pick), **Violet** and **Plain**, switched by `fx.style`. Each style gains the colours the sky needs (`core`, `warm`, `cool`). Light, trail and bloom colours stay the game's own until those passes have their round.
- **The owner's dial values are the defaults** (`fx.*`): Brightness 1, Nebulae 1, Glow 1.05, Colour 1.05, Dark dust 1.5, Haze 1.15, Sky texture 0.65, Blue tint 1.25, Stars 0.2, Fine stars 0.75, Star clouds 0.9; the rest as in the mockup (crisp 0.6, scale 900 world px a sky unit, 3 back, coverage 0.08, area colour 0.12, 32 samples, full resolution). Stars and Dark dust were at the ends of the mockup's ranges, so the panel lets them go further.
- **How it is drawn:** the nebulae sit far back and move little, so `nebula.frag` draws them into a cache a quarter of the screen bigger than it each way, a few strips a frame (`fx.skyStrips`), each strip listing only the nebulae near it; a new cache is started when the view will soon near the edge or the zoom changes by a fifth, and fades in over 0.4 s. It is drawn all at once only when there is none, the settings changed or the view jumped out of it. `sky.frag` lays the stars and textures over it at full resolution, in one mesh behind everything. Depth stars and the hearts' clusters are pooled sprites.
- **Exact anywhere (DEC-0079):** every position reaches the GPU relative to the cache's middle or the screen; where each 2D noise layer starts, where each octave of the 3D gas noise starts (turned as the shader turns its octaves), and where each texture sample starts are worked out in doubles in `sky-place.ts` and wrapped where the noise repeats (every hash wraps at 289 cells) or the texture repeats. Nebulae are found by place from hashed cells; depth stars by hashed cells in levels by zoom.
- **Overlapping nebulae blend their distances, never their hearts,** so no seam can form; inside a single nebula the result is the mockup's.
- **One switch, `fx.sky`, on by default.** Off (or on a renderer other than WebGL) shows the scene's star tile, the look before PH3.2. Bloom, trails and the light map stay off (DEC-0100).
- **PH3.2's "four styles"** (Nebula, Ember, Aurora, Abyss) are now the approved backdrop with three palettes. Which of the other passes a style turns on, and the Gloom's look, stay open for PH3.4 ([OQ-06](../open-questions.md#oq-06)). *Answered (DEC-0106): Aurora as built, with those passes off; the Gloom's look waits for PH5.*

## Consequences

- The game looks as approved in UI-015 rev 7 on first load; the owner can adjust every dial on the tuning panel (search "sky" or "star").
- A frame draws one full-screen pass, up to `fx.skyStrips` strips of the cache, and a few dozen star sprites (about 35 to 75 depth stars on a phone screen at any zoom): fixed by the screen, never by the world or play time. The redraw all at once (on load, a settings change, a jump) is a hitch of a few strips' cost times 12; PH3.3's tiers can lower `fx.skySteps` and raise `fx.skyRes`.
- Checked: a redraw from a cache centred elsewhere matches the old picture to within dithering at home, a million and a hundred million sky units out (up to about 9 × 10¹⁰ px).
- Up to three cache textures the size of the screen and its margin live at once (about 4 MB each on a phone at full resolution), plus a 1024² star tile and a 256² noise tile, made the first time the sky shows.
- Later: area or danger palettes (the owner's note on rev 2), planets' look, and whether the hearts' stars should have their own dial apart from Stars.
