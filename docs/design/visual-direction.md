---
title: Visual direction
status: approved
owner: Project owner
last_updated: 2026-12-29
decisions: [DEC-0075, DEC-0100, DEC-0102, DEC-0106, DEC-0114, DEC-0115, DEC-0116]
---

# Visual direction

The game should look like living light drifting through deep space: soft glowing sparks, slow nebula color, and true darkness that your light pushes back (**P5**). The look comes from a few cheap shader passes, not from detailed art. Implementation lives in [rendering.md](../technical/rendering.md).

## The look

| ID | Element | Description |
|---|---|---|
| VIS-01 | **Light is the hero** | Sparks are soft round glows drawn with additive blending, so where many overlap they bloom brighter. Overlapping additive points build up glow naturally; a WebGL oscilloscope project uses this for 4,096 points at 60 fps on integrated GPUs ([phosphor pipeline](https://hubertlim.github.io/posts/phosphor-rendering-pipeline/)). |
| VIS-02 | **Bloom** | Spreads the brightest light into a halo: extract bright areas, blur them at half resolution, add them back ([LearnOpenGL on bloom](https://learnopengl.com/advanced-lighting/bloom)). |
| VIS-03 | **Darkness is real** | A low-resolution light map (every spark, hearth and beacon drawn as a soft light) multiplies over the world. Unlit areas are near black, so your flock literally carves the world out of the dark. Since DEC-0114 the darkness follows where you have been: space you have never been near is black, where you have been stays lit (DEC-0116), round your groups, your planets and lit beacons it is bright, with a cloud edge (WLD-14, WLD-15, mockup UI-017 rev 2, DEC-0115). |
| VIS-04 | **Space behind everything** | Far back, so it moves and zooms less than the world, and holds still: volumetric nebulae, each gas round a hollow blown by a cluster of hot blue-white stars, lit gold where it faces them, magenta further out, deep blue in shade and dark with dust inside, with small bubbles and knots between; a faint texture over all the sky, deep blue areas and a fine mottling over empty space, golden star clouds cut by dark lanes, many tiny stars with few bright; and three fields of depth stars behind the world that never ride along or jump when you zoom. As approved in mockup UI-015 rev 7 (DEC-0102). |
| VIS-05 | **Rocks are silhouettes** | With a rim of light where your flock's glow touches them, so the world reads as shapes against space. |
| VIS-06 | **The Gloom is anti-light** | Inky, slowly writhing noise with a faint violet edge and a slight warp of whatever is behind it. It must stay readable against the dark background. |
| VIS-07 | **Trails** | Sparks leave short fading ribbons. Veterans' trails carry their personal color; favorites' trails glow. |
| VIS-08 | **UI is almost nothing** | No health bars, no counters during play. Thin, softly glowing type appears only at home and on the map. One faint button in a corner opens the Journal, which holds all the detail and the settings. |

## Rules for the look

| ID | Rule |
|---|---|
| VIS-R01 | Danger must be readable at a glance, even at the lowest quality setting. |
| VIS-R02 | Every effect has a cheaper fallback, and the game picks a quality tier automatically from measured frame time. |
| VIS-R03 | Big moments (freeing a rock, lighting a beacon) get the strongest light, a short slow-down and a swell of sound. Time never slows in play (DEC-0046), so a camera move stands in for the slow-down: lighting a beacon zooms out to show its light (WLD-13, DEC-0115). |
| VIS-R04 | Motion is calm by default; it respects the system's reduced-motion setting by cutting camera shake and screen flashes. |
| VIS-R05 | No visual polish before the feel is right: PH1 and PH2 use plain shapes on purpose (STD-D07). |
| VIS-R06 | Meaning is never carried by color alone: species also differ by shape or motion, danger also by motion or texture (ACC rules). |

## UI style tests (PH3)

> **Changed (DEC-0102):** the style round became mockup UI-015, and the owner approved its rev 7 as the space behind the flock (VIS-04), with three palettes, **Aurora** (the default), Violet and Plain, in place of the four styles below. **Chosen (DEC-0106):** the owner picked Aurora as built, with bloom, trails and the light map off and the sparks crisp, closing OQ-06; Violet and Plain stay behind `?debug`. The Gloom's look (VIS-06) gets its own mockup when PH5 builds the Gloom. The four styles and the scoring below are the original plan.

Once the flock moves well and light matters in play, build four switchable styles on the same scene and compare them on a real phone. The passes they use (nebula, star layers, light map, trails, bloom) are built in PH3.1, each its own switch and all off until then (DEC-0100), because the approved sparks are crisp, not soft (DEC-0075, UI-009): each style says which passes it turns on and how strongly.

| Style | Palette and mood | What to watch |
|---|---|---|
| Nebula | Deep indigo space, teal and rose nebula, white-gold sparks | Beauty at rest; is the nebula too busy? |
| Ember | Near-black, warm amber sparks, smoke-like Gloom | Readability of the Gloom against black |
| Aurora | Dark blue-green, flowing cyan and green ribbons | Do ribbons distract from the flock? |
| Abyss | Deep-sea bioluminescence, blue-violet glows, slow particles | Sense of depth and scale |

Score each from 1 to 5 on: beauty at rest, flock readability, danger readability, frame time on the test phone, and "want to keep playing". Pick one, or combine the best parts. Use the scoring sheet in [playtesting.md](../process/playtesting.md#style-test-scoring). The pick is recorded as a decision and closes [OQ-06](../open-questions.md).

## Future extensions

Per-ring palette variety ([EP-009](../roadmap/backlog.md)), photo mode ([EP-014](../roadmap/backlog.md)), WebGPU path for richer effects on capable devices ([EP-039](../roadmap/backlog.md)).
