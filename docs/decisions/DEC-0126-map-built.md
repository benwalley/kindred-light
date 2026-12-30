---
id: DEC-0126
title: PH4.6 builds the map as the world seen from far away, and the Journal shell with World and Settings
status: Accepted
date: 2026-12-29
deciders: [Lead developer]
supersedes: []
affects: [docs/design/controls.md, docs/design/information-and-journal.md, docs/design/tuning-reference.md, docs/technical/rendering.md, docs/technical/architecture.md, docs/technical/modularity.md, docs/roadmap/phases.md, src/render/map, src/render/map-card.ts, src/render/journal-ui.ts, src/app/journal.ts, src/app/map-cards.ts, src/render/effects/darkness.ts, src/sim/sight/explored.ts, src/app/quality/quality.ts]
---

# DEC-0126: PH4.6 builds the map as the world seen from far away, and the Journal shell with World and Settings

## Context

PH4.6 adds the map and the Journal shell with Settings, as approved in mockup UI-020 rev 2 with the owner's choices (DEC-0125): the map keeps the world's own look, marks carry a short word, the Journal is a sheet with tabs, the map is reached only by pinching out, and only built pages show. This record covers the choices made in building it. The look is the mockup's; what follows is how it works and the few rules the mockup left open.

## Options considered

| Question | Options | Chosen |
|---|---|---|
| What draws the map's ground | A separate map texture; the dark pass that play already draws | **The dark pass**: the map is the world from far away (CTL-17), so the same pass draws it. Far out its window of where you have been is copied coarser: each texel the average of 2^L × 2^L cells, from a cache of each chunk's averages rebuilt only when that chunk changes. The ground you have seen gets a faint blue lift on the map (`map.lift`) |
| How the cache knows a chunk changed | Rebuild every chunk in view when anything changes; a stamp per chunk | **A stamp per chunk** (`ExploredMap.stamp`, `getExploredStamp`): while you fly on the map only the chunk you are in is rebuilt |
| A drag on the map in Lead | Kicks your leader as a swipe; moves the camera | **Moves the camera**, as in Send and as the mockup did: on the map you look around. Pinching back in, or Back to you, returns the camera to your leader. Swipes work again as soon as the map is gone |
| Where Back to you flies | The zoom you last played at; a set zoom | **A set zoom** (`map.backZoom`, 1.1×): the last zoom before the map is always just short of it, which is no way to play |
| The marks' words | Drawn on the canvas; DOM | **DOM**, like the HUD's labels: crisp at any size in the game's font. A word that would cover another moves down under it |
| Planets on the map | Hidden; drawn as dots | **Dots** of at least 1.6 px, under the dark, so only the planets you have seen show (WLD-14). A tap on one opens a card |
| What makes the glyph glow (INF-04) | Nothing until PH6; the moments the World page gains a line | **A beacon lit, home settled**: until species and veterans bring their own news (PH6, PH7) |
| Graphics in Settings | Write `quality.force`; a separate choice | **A separate choice** kept on the device (`qualityChoice`): Auto, or a tier held. The debug panel's `quality.force` still wins while set |
| Motion in Settings | Follow the phone only; a choice | **As my phone, Less, Full**, kept on the device: Less is reduced motion everywhere it is honoured today |
| Start a new world from Settings | Forget the world, as the debug panel does; keep it | **Kept as a backup first** (the save's backup store keeps the last five), after a 2 s hold |

## Decision

1. **The map** (`src/render/map/`): `map-view.ts` (how far into the map a zoom is, the zoom range, sparks waiting gathered into marks) and `map-marks.ts` (the marks and their words, and what a tap finds). The pinch goes on past `camera.zoomMin` to `map.zoomMin` (0.007×); between `map.from` (0.16×) and `map.full` (0.06×) sparks, their rings and beacons fade into the marks. Marks: home, your groups (a dot in the group's colour, sized by its sparks; yours has your light in it and the word You), lit beacons, beacons started but not lit (the word says how full) and sparks waiting on their own. With `map.on` 0 the zoom stops at `camera.zoomMin` as before.
2. **The map card and Back to you** (`src/render/map-card.ts`, `src/app/map-cards.ts`): a card in words for the mark tapped, in one place like the planet card, with Show (flies there), Send here (in Send, with groups selected), Select (a group, in Send) or Back to you (your flock). Back to you also sits top right on the map, where the chip is in play.
3. **The Journal** (`src/render/journal-ui.ts`, `src/app/journal.ts`): the glyph top left at 40%; opening it pauses the sim (INF-05) and opens the sheet on the page last used. **World**: time played, sparks, groups, the farthest ring you have reached, home, beacons lit, beacons started (Show on map) and motes gathered; above them, only when it happens, one calm line saying part of the save couldn't be read and started fresh, in what it means ("the beacons are unlit again"), or that the whole save is kept and this is a new world (SAV-13, added after the owner's check). **Settings**: Graphics, Motion and Your world (when it was last saved, the home screen hint, Hold to start a new world).
4. **The sim** gains read-only queries for them: `getExploredStamp`, `getExploredFarthest` (asked only when the Journal opens; it looks at cells only in chunks that could be farthest), `getTally` and `getBeaconsStarted`. No state, no save format and no step changes.
5. Every number is under `map.*` on the tuning panel.

How it scales (DEC-0079): the map's marks cost the beacons in view (bounded by the farthest zoom), your groups and one pass over the sparks; the dark pass costs its window and the chunks that changed; the Journal costs nothing per frame. Nothing grows with the area explored or play time.

## Consequences

- The map is optional twice over: `map.on` 0 keeps play as it was, and the Journal can be left out without changing play.
- Lead's swipe does nothing on the map; a player who wants to steer pinches back in or taps Back to you.
- Later phases add pages to the Journal (Flock, Colonies, Species, Memory) and marks to the map (rivals, joiners waiting, veterans), each as their phase builds them.

## Follow-up

- [x] Owner checks the map and the Journal on the phone (confirmed 2026-12-29).
