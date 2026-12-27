---
title: Rendering
status: approved
owner: Lead developer
last_updated: 2026-12-27
decisions: [DEC-0002, DEC-0024, DEC-0025, DEC-0033, DEC-0035, DEC-0039, DEC-0042, DEC-0044, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0058, DEC-0065, DEC-0075, DEC-0100, DEC-0102]
---

# Rendering

> **Changed (DEC-0035, DEC-0039):** gravity steering is gone. Since PH1.7 the leader flies by `thrust` commands through the **Steering** system, and the heading line replaced the gravity preview. The rest of the new PH1 (`send`, `select`, `split`, the follow model, **Avoidance**) is described here as it is built.

PixiJS v8 (pinned) with the WebGL renderer by default. Rendering reads simulation state and events and never changes them (TEC-02). The look is defined in [visual-direction.md](../design/visual-direction.md).

## Pipeline

| Order | Pass | Resolution | Notes |
|---|---|---|---|
| 1 | The sky (PH3.2) | Nebulae: a cache at CSS px, a few strips a frame; the rest full | Volumetric nebulae drawn into a cache bigger than the screen; stars, star clouds and texture laid over it in one full-screen pass |
| 2 | Depth stars | Full | Pooled sprites at three depths behind the world, and the clusters at the nebulae's hearts |
| 3 | World: rocks as silhouettes with rim light | Full | Geometry cached per chunk; rim from light map |
| 4 | Gloom | Half | Noise shader mesh per cloud, violet edge, slight warp |
| 5 | Light map | Quarter | Every spark, hearth, beacon, outpost drawn as a soft light into a render texture, then multiplied over the world |
| 6 | Trails | Full | Ribbon mesh from a per-spark ring buffer of recent positions |
| 7 | Sparks | Full | One batched mesh or particle container, additive blending, size and brightness from light |
| 8 | Bloom | Half or lower | Bright pass, blur, add back |
| 9 | DOM overlay | — | Journal, map labels, settings (HTML/CSS, only when open) |

## Rules

| ID | Rule |
|---|---|
| REN-01 | Antialiasing off and an opaque background, following PixiJS advice for slower mobiles; masks and filters are treated as expensive ([PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips)). |
| REN-02 | Device pixel ratio capped at 2. |
| REN-03 | Draw calls stay under 50 ([performance-budget.md](performance-budget.md)). |
| REN-04 | Every pass has a cheaper fallback, and each quality tier says which version runs (VIS-R02). |
| REN-05 | Danger (Gloom, preview tint) is readable at the lowest tier (VIS-R01). |
| REN-06 | Shaders live in `render/shaders/` as GLSL files with a short header comment naming the VIS rule they implement. |
| REN-07 | Style palettes live in `render/styles/` and are pure data, so the PH3 style test and later palette variants (EP-009, accessibility palettes) are just new entries. |
| REN-08 | The canvas fills the screen and follows its size and device pixel ratio; the stage is laid out in CSS pixels, so world and UI sizes don't depend on the phone's pixel density. |
| REN-09 | Code that is loaded later (a lazily loaded screen, the debug tools) must be imported **before** the renderer is created if it draws a kind of PixiJS object nothing else uses yet (`Text`, `Graphics`, `Mesh`...). PixiJS 8 registers how to draw each kind when its module is imported, and a renderer only knows the kinds registered when it was made; otherwise the first frame throws (DEC-0025). |

## Display

`render/display.ts` owns the PixiJS renderer and the root stage (DEC-0024). The canvas sits in a fixed, full-screen `#game` element (under the notch too) with `touch-action: none`. A `ResizeObserver` on that element catches rotation, window resizes and mobile toolbars; a device-pixel-ratio media query catches zoom and screen changes. On either, the renderer is resized and the frame is redrawn at once so the screen never flashes black. The sizing rules are a pure function (`render/display-size.ts`) with unit tests.

There is no PixiJS ticker. The game's own loop (`app/loop.ts`) calls `display.render()` every frame (PH0.3, TEC-10). With `?debug`, the tuning panel's **Display check** switch shows a developer test pattern (`debug/display-check.ts`) with the size, resolution and renderer in use; it is off by default since PH1.1.

## Play screen (PH1)

Plain shapes until the style tests (STD-D07), drawn as approved in UI-001 rev 4 and UI-003 rev 2 by `render/play-scene.ts` (DEC-0039). Layers, back to front: the sky (PH3.2, below) or, with it off, the star field at half the camera's speed, the heading line, the sparks (your leader's warm glow and white core, amber above the safe speed), then the speed ring over a dark band (DEC-0058's gold mark for where you're headed went with DEC-0065), the push arrow, the thread under the finger and the push rings. Everything is placed in screen pixels from world positions, so zoom changes spacing but not line widths, and far-off world coordinates never reach the GPU. Sparks keep a minimum size when zoomed out (UI-003). Apart from the sky's one pass, nothing fills the whole screen each frame, because phones are limited by how many pixels they fill: the star tile (shown with the sky off) is one tile of small sprites repeated to cover the screen and moved as a whole. Sparks are read through one adapter (`render/flock-view.ts`), which keeps their positions from before the last step so each frame draws them between steps; in slow motion a step only comes every few frames. The camera (`render/camera.ts`) sits on the leader as drawn, so it stays exactly mid-screen, with a zoom from pinch; the heading line is shifted by the same in-between amount so its dots don't shimmer. The approved mockups' slow-motion dim (UI-002) is gone, since UI-003 has none.

**Planets (PH1.10, DEC-0044):** between the stars and the heading line, the planets in view, from the `getRocks` query over the camera's view widened by the halo's reach: a faint lilac halo sprite out to 2.6 radii (WLD-43, fainter with less pull and fading out towards the map zoom), the body as a sprite of a dark disc lit in one of three hues from the upper left, the warm start planet with a soft additive glow, and a thin outline in the planet's hue stroked each frame so it keeps its width on screen (stronger towards the map). Sprites are pooled and reused frame to frame. Each follower has an amber rush sprite (not in the `orbits` look, whose sparks warm their own colour, DEC-0075), brighter the further past the safe speed it goes, and an amber flash sprite for 0.6 s after a hit past `impact.soft`; the hit also leaves a ring where it happened, amber, or larger and red past `impact.hard` (from `Contact` events, read after each step). The heading line ends in a cross where the leader would hit, coloured by the speed into the surface.

**The `orbits` look (DEC-0055, DEC-0056),** as in UI-004 rev 8, its sparks 1.25× bigger since rev 9 (DEC-0058): each follower is drawn along its velocity, longer the faster it moves against the flock (up to 3.2× its size); its depth sets its size (0.6 to 1.2 ×) and light (0.3 to 0.85); its glow dims with crowding, 1 / (1 + 1.3 × density × size²), so the core never blows out, and brightens with its patch's density over the flock's mean (× 0.45 to 1.45). Sparks get a little smaller with more of them (× (1000 / count)^0.2). **Drawn sharp (UI-009 rev 4, DEC-0075):** each follower is a white dot sprite (`sparkDotTexture`, its outer 60% fading) tinted gold, turning warm white as it nears and crowds, 0.3 of its size across (at least 0.9 px, nearer ones up to 1.3× bigger) at 60% opacity, stretched half as much as above; under it a short glow (`softGlowTexture`, 0.9 of its size, 0.32 × the light above) in the same tint. Past the safe speed the tint warms towards amber, 60% at full rush, so followers in this look have no amber rush sprite. Send's selection glow fades with the count past 100. These are the look's shape, constants in `play-scene.ts` until the style tests (PH3).

**Light waves (PH1.11, FLK-32, FLK-63, FLK-64, DEC-0047),** as in UI-001 rev 4: each follower's sprite turns to its `heading`. Its wave brightness is its turn rate (full at 4 rad/s) in the murmuration and its bend (× `stream.bendBrightness`) in the stream, mixed by its stream factor, scaled by `murmur.waves` and, with reduced motion, to 40%; it eases in and out over a few frames. A bright spark stretches along its heading (up to 2.4× long and 0.6× wide) and shows a cool glow sprite on top. Its glow dims with its stream factor and with the neighbours packed round it (`density`, eased), so a packed stream or heap never blows out to white. The arrays come from `getSparkArrays`; the renderer computes no flocking.

## Render passes (PH3.1, PH3.2)

Built by `render/effects/`, each a switch under `fx.*` on the tuning panel (0 off, 1 on). The sky (PH3.2, DEC-0102, mockup UI-015 rev 7) is **on**; the light map, trails and bloom (PH3.1, DEC-0100) are **off** until a style says otherwise, so the game keeps the approved crisp look (DEC-0075) while each can be tried on the phone with its cost on the overlay. `effects.ts` gives the play scene four layers to place between its own (behind everything, over the planets, under the sparks, over the sparks), tells it whether the sky is on (its star tile then hides), and takes three calls a frame: `begin`, then `light` and `spark` while the scene draws, then `end`, which draws the small textures. Nothing reads or changes the simulation (TEC-02). The passes are WebGL only (DEC-0002) and stay off on another renderer. Colours come from the style `fx.style` picks (`render/styles/`, REN-07): **Aurora** (the default), **Violet** or **Plain**.

| Pass | Switch | How it is drawn | Cheaper settings (REN-04) | How it scales (DEC-0079) |
|---|---|---|---|---|
| Sky (VIS-04) | `fx.sky` (on) | Measured in sky units of `fx.skyScale` (900) world px, sitting `fx.skyBack` (3) back: screen px per unit is `skyScale × zoom / (1 + zoom × skyBack)`, so it moves and zooms less than the world and holds still. **Nebulae** (`nebula.ts`, `nebula.frag`): great ones in cells 6 units across and small ones (bubbles, knots) in cells of 2.2, by hash, `fx.skyCover` deciding how many; each is raymarched in `fx.skySteps` (32) samples through 3D noise, lit from its heart, shading itself, absorbing light by its dust; overlapping ones blend their distances, not their hearts. Drawn into a cache a quarter of the screen bigger than it each way at 1 texel per CSS px (÷ `fx.skyRes`), `fx.skyStrips` (2) strips a frame, each strip given only the nebulae near it; a new cache starts when the view will soon near the edge or the zoom changes by a fifth, and fades in over 0.4 s; all at once only on load, a settings change or a jump out of it. Its alpha is how visible stars are behind. **The sky** (`sky.ts`, `sky.frag`): one mesh over the screen behind everything, from the cache, a 256² noise tile (star clouds, dark lanes, deep blue areas, mottling) and a 1024² tile of random stars (few bright, coloured by temperature), each sampled at its own size and angle, mipmapped. **Depth stars** (`star-layer.ts`): three fields of pooled sprites behind the world, hashed from cells in levels by zoom, the brightest with halos and spikes, and each nebula's heart cluster. Dials: `fx.skyBright`, `skyNebulae`, `skyGlow`, `skyColour`, `skyDust`, `skyHaze`, `skyTexture`, `skyTint`, `starBright`, `fineStars`, `starClouds` (the owner's Adjust group, at their values) and the rest | Fewer `fx.skySteps`, a bigger `fx.skyRes`, fewer strips; off shows the star tile | One full-screen pass, a few strips and a few dozen sprites a frame, fixed by the screen. Nebulae and stars are found by place. Positions reach the GPU relative to the cache or the screen; every 2D noise layer's start, every octave of the gas noise's start and every texture sample's start are worked out in doubles (`sky-place.ts`) and wrapped where the noise (289 cells) or texture repeats, so a redraw a hundred million units out matches as well as at home |
| Light map (VIS-03) | `fx.lightMap` | Soft white glows, tinted by the style, drawn additively into a texture `fx.lightRes` (4) times smaller, cleared each frame to the ambient level (`fx.ambient` times the style's ambient tint) and multiplied over space and the planets (under the lines, motes and sparks). Lights: each spark (reaching `fx.lightReach` world px, `fx.lightSpark` strong, times its light), your spark (2.5 × the reach), the start planet, the hearth and the lit zone | Bigger divisor (8 for low tiers) | At most `fx.lightMax` spark lights: past it every second, third... spark on screen gives one, that much stronger |
| Trails (VIS-07) | `fx.trails` | Each spark's last `fx.trailPoints` places over `fx.trailSeconds`, kept in world px (doubles) in a ring buffer; for sparks on screen a strip of quads is built in screen px (`trail-geometry.ts`), narrowing and fading to its tail, as one mesh in one draw call (`trail.vert`, `trail.frag`), tinted by the style. A jump of over 600 px between places cuts it; a spark at rest leaves none | Fewer points, shorter, fewer trails | Places are a fixed amount per spark; at most `fx.trailMax` ribbons a frame, every second, third... spark past that |
| Bloom (VIS-02) | `fx.bloom` | The sparks layer drawn again into a texture `fx.bloomRes` (4) times smaller (the layer is the bright pass: only light is in it), blurred by `fx.bloomPasses` Kawase passes there (`blur.frag`: four bilinear taps on the diagonals, reaching further each pass), added back over the scene at `fx.bloomStrength`, tinted by the style | Fewer passes, bigger divisor, off | Fixed by the screen |

Drawing the sparks layer on its own for bloom makes it a PixiJS render group, and a render group's children don't take its blend mode, so every sprite in it sets its own additive blend (the look is the same). Bloom with three passes adds 5 draw calls and the light map 2; the sky adds 2 (its mesh and the depth stars) and 1 or 2 more while its cache is redrawn; with every pass on, a thousand sparks draw in under 20 (PERF-04, under 50). Desktop numbers don't count (performance-budget.md): each pass's cost on the test phone is read from the overlay with the pass on.

## Quality tiers

The game measures frame time over the first seconds of play and keeps watching. It drops a tier when the frame budget is exceeded for a sustained period and may climb back after a long stable stretch (with hysteresis so it doesn't flicker).

| Tier | Target | Sky | Light map | Bloom | Trails | Sparks |
|---|---|---|---|---|---|---|
| T3 High | 60 fps | 32 samples, full res | Quarter res | Half res, 2 blur passes | Full length | All active |
| T2 Medium | 60 fps | 24 samples, full res | Quarter res | Quarter res, 1 pass | Shorter | All active |
| T1 Low | 60 fps or 30 fps | 16 samples, half res | Eighth res | Off (sprites carry a baked glow) | Short | All active |
| T0 Minimum | 30 fps | Off (the star tile) | Eighth res | Off | Off | All active, simpler sprite |

The player can override the tier in Settings. The tier choice is stored per device, not in the world save.

## Measuring

The debug overlay shows frame time, sim time, render time, spark count, draw calls and current tier ([STD-07](../process/development-standards.md)). Mobile bloom must be measured carefully: even optimized approaches can take several milliseconds of a 16 ms frame ([Arm on mobile post-processing](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/post-processing-effects-for-mobile-at-gdc18)).

The overlay is on with `?debug` (top left), with the tuning panel behind **Tune** (top right). It updates twice a second with the average and peak (▲) of that half second; numbers over budget turn red. Draw calls are counted by wrapping the WebGL draw functions, so they read `n/a` on the WebGPU or Canvas renderers. It shows the spark count since PH1.8 (DEC-0042); the tier arrives in PH3.3 (DEC-0025).

## Future

A WebGPU path for capable devices ([EP-039](../roadmap/backlog.md)), once PixiJS's WebGPU backend is proven on our target phones. WebGL stays the default until then.
