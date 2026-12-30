---
title: Changelog
status: living
owner: Lead developer
last_updated: 2026-12-30
---

# Changelog

All notable changes to the game and its docs. Newest first. Builds use semantic versioning (`0.<phase>.<patch>` until 1.0; see [process/workflow.md](process/workflow.md#versioning)).

Sections per entry: **Added**, **Changed**, **Fixed**, **Tuning**, **Save format**, **Performance**, **Docs**. Reference IDs (`PH1.2`, `LGT-03`, `DEC-0012`).

## Unreleased

### Changed

- **The leader goes with the rest** (DEC-0133): putting sparks on a planet and mining glowing rocks now take a group's leader too, and the nearest spark left takes over. A group that all goes mining keeps its name and colour and is there again when they come back; while every spark of the group you fly is away, you are in Send.
- **Light lives in the sparks** (DEC-0132): gathered loose light goes straight into your sparks, the emptiest first, so hurt sparks heal and then every spark grows brighter together, up to a limit (100 to start). Light crystals now raise that limit, so every spark really holds more (they no longer soften hits). Stop a group beside a beacon and its sparks pour their own light in, each keeping a fifth of its limit so feeding never puts one out. The shared pool and its Halo are gone, and so is the tuning panel's Fill the pool. A beacon now takes a few trips or a bigger flock to light: `beacons.cost` is unchanged for now.
- **No spark is you** (DEC-0131, supersedes DEC-0084): every group, the first included, is led by one of its own sparks, and any spark can go out; when a leader goes out the nearest of its group takes over at once. In Send a double tap flies the selected group (the biggest if several, or the one flown last); the group you flew before holds where it is. A hold on any group calls the selected groups to join it. Merge goes to the biggest group. If the group you fly is lost, play switches to Send; if every spark goes out before home is settled, a new world begins. The gold glow on your spark is gone: the leader looks like any spark, and gold is now a colour any group can take. The first group is named Vega.

### Save format

- **Schema 4** (DEC-0132): the `flock` section goes to version 3: `pool` goes, and an older save's pool is spread over its sparks (up to 100). Golden save `tests/saves/v4.json`.
- **Schema 3** (DEC-0131): the `flock` section goes to version 2: `leader` and `order` go, `led` (the group you fly) comes in, and the first group's kind, leader and point carry what they held. Older saves migrate; a first group named Your flock takes a star name. Golden save `tests/saves/v3.json`.

### Tuning

- **Light** (DEC-0132): new `light.limit` (100) and `light.keep` (0.2); `motes.spend`, `motes.autoRate` and `motes.fullLook` removed.

### Docs

- **The leader goes with the rest** (DEC-0133): simulation and modularity updated; DEC-0131 and DEC-0122 amended.
- **Light lives in the sparks** (DEC-0132): flock-and-light (LGT-13 to LGT-15), world (WLD-10), progression (PRG-09), tuning-reference, ui-mockups, glossary, simulation, save-system, modularity and testing-strategy updated; DEC-0098, DEC-0115 and DEC-0127 amended.
- **No spark is you** (DEC-0131): vision (P2), AGENTS, controls, flock-and-light, glossary, tuning-reference, open-questions (OQ-35 closed), phases (PH5.3), simulation, modularity, save-system, rendering and testing-strategy updated; DEC-0084 superseded, DEC-0036 amended.

### Added

- **Glowing rocks and crystals** (PH4.7, PRG-09, DEC-0127 to DEC-0129, mockup UI-021 rev 2): groups of glowing rocks lie out in the rings, one about every 2.6 screens. Tap a group (in Lead when you are near it, in Send from anywhere), pick who goes, and your sparks share out about 10 to a rock and peck at them all at once; each rock opens to show a crystal or nothing. Crystals fly to the Journal glyph and go into your stores; tap Home and set one into it for good from the card's new crystal row. Speed, Toughness, Sight and Light help your whole swarm; Holds more and Makes faster help Home. Farther rings give more. The Journal's new Stores page shows your crystals and what your swarm has from them. Numbers are `crystals.*`; the tuning panel has Jump to glowing rocks and Give a crystal.
- **The map and the Journal** (PH4.6, DEC-0126, mockup UI-020 rev 2): pinch out past play's farthest zoom and the world becomes a map of everywhere you have been, with marks and words for home, your groups, lit beacons, beacons started and sparks waiting; tap one for its card (Show, Send here, Select, Back to you). On the map a drag moves the camera in Lead too, and Back to you flies home to your leader. The Journal glyph in the top left pauses the game and opens World (time played, sparks, groups, farthest ring, places with Show on map) and Settings (Graphics, Motion, Your world, Hold to start a new world, the old one kept as a backup).
- **The world is saved** (PH4.5, P4, DEC-0123): your world is kept on this device as you play, every few seconds and whenever you leave the page, and carries on where you left it when you come back. Each preview build keeps its own. The tuning panel's New world starts again.
- **Your first planet** (PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0121, DEC-0122, mockup UI-019 rev 7): a new game starts with you and 10 sparks about 550 px from one empty planet. Orbit it in Lead and tap it, or tap it in Send from anywhere, to open its card at the bottom of the screen: put sparks on (one settles it), or take its sparks off into a new group or a group nearby. A gold ring closes, it glows as home, its light spreads as a wave of smoke, gold at the edge with a blue trail, and lifts the dark for good; it heals your flock in its light and buds a new spark every 10 s up to 20, which wait in a tight ring round it. Numbers are `home.*` on the tuning panel.
- **Beacons and the dark** (PH4.3, WLD-10 to WLD-17, DEC-0114 to DEC-0116, DEC-0118, mockup UI-017 rev 3): space you have never seen is black, however far you zoom out; round your groups (about 625 px), your planet and lit beacons it is bright, and everywhere you have been stays as bright, for good, with a slowly drifting cloud edge. Beacons stand in the dark, one about every 3 screens (the first, nearest home, half full): stop beside one and your pool of gathered light pours in, filling its ring; at 3,000 light it lights for good, flares, the camera eases out to show its light grow across 2,600 px, and eases back. Its light heals your flock. Numbers are under `beacons.*`, `sight.*` and `heal.beaconRate`; the tuning panel has Fill the pool and Jump to a beacon.
- **A flung camera slides in Send** (CTL-22, DEC-0117): lift a pan while your finger is still moving and the camera slides on that way, slowing to a stop; touch to catch it. A finger that paused before lifting stops dead, as before. The numbers are `camera.fling*` on the tuning panel.
- **The rings** (PH4.2, DEC-0111, DEC-0112): the world is now generated from the seed as mockup UI-016 rev 2 showed: rings 1 to 3 round home, planets small and warm near home, sea blue in ring 2, big and violet from ring 3, about 3.6 screens apart, now and then two or three together, with fields of small grey rocks between; nothing but the start planet and hearth within 1.5 screens of home. Every number is in `tuning.field` and on the debug panel; `field.layout` 0 brings back the PH1 test field.
- **Content registries** (PH4.1, DEC-0108, DEC-0011): `src/content/` holds the rings 1 to 7 (where each starts and ends, a species then a monster in turn) and the planet kinds (planet, hearth, home) as checked data with stable IDs, a strings table for their names, and the saved ID table that PH4.5's saves will use so reordering content never breaks a save. A test checks the data on every commit, and a system can only list content fields that exist. Nothing on screen changes; world generation (PH4.2) is the first to read it.

### Changed

- **The Journal says when part of the save started fresh** (PH4.6, SAV-13, DEC-0123, DEC-0126): if part of the saved world can't be read, the World page says so in one calm line, in what it means ("the beacons are unlit again"); if none of it can, it says the old world is kept safe and this is a new one.
- **The light's wave is smoke** (PH4.3, WLD-13, DEC-0120, DEC-0122): a lit beacon's light now spreads as a wave of smoke with a gold edge and a blue trail, ending exactly as the light does, and the camera zooms out with it rather than first. A filling beacon shows a spark of light inside that grows until it fills it (DEC-0121).
- **The hearth and the lit zone are gone** (DEC-0122): your settled home heals in its light instead.

### Save format

- **Schema 2: crystals** (PH4.7, DEC-0129): a new `crystals` section (version 1) holds the rocks mined, mining under way, your stores and the crystals set; a schema 1 save loads with none; golden save `tests/saves/v2.json`.
- **The first save format** (PH4.5, DEC-0123): IndexedDB, schema 1, sections `world`, `flock`, `motes`, `beacons`, `explored` and `home`, each version 1; golden save `tests/saves/v1.json`.
- **Home** (PH4.4, DEC-0122): the world now holds `home` (settled or not, its ring, sparks landing and buds), and the spark arrays keep 256 spare slots for buds. Nothing is saved yet (PH4.5).
- **Beacons and where you have been** (PH4.3, DEC-0118): the world now holds `beaconFill`, `beaconsLit` and `explored`. Nothing is saved yet (PH4.5).

### Tuning

- **Motes are gathered from further away** (LGT-13, DEC-0130): `motes.reach` 16 → 48 px; a spark now draws in motes from three times as far.
- `crystals.*` (PH4.7, DEC-0129): `spacing` 2.6 screens, `clear` 140 px, `rocksMin`–`rocksMax` 3–6, `spread` 110 px, `size` 15 px, `sizeGrow` 18%, `holdChance` 45%, `perRock` 10, `mineTime` 15 s, `reach` 170 px, `leadReach` 320 px, `waitTime` 90 s, `landSpeed` 240 px/s, `landMax` 2.5 s, `peckReach` 26 px, `peckTime` 1.3 s, `takeOffSpeed` 60 px/s, `first` 5%, `farther` 1.8, `holdsFirst` 4, `budsFirst` 10%.
- `map.*` (PH4.6, DEC-0126): `on`, `zoomMin` 0.007×, `from` 0.16×, `full` 0.06×, `marks`, `markLight`, `lift`, `together`, `fly`, `backZoom`, `showZoom`. `camera.zoomMin` (0.22×) is now play's farthest zoom; the map goes past it.
- **The wave and home** (PH4.4, DEC-0120, DEC-0122): new `wave.*` (zoom out with the light, 2 s spread, burst 1.9, fades over 1.5 s, trail 100%, holds 0.5 s, back over 1.8 s) for beacons and home, replacing `beacons.zoomOut`, `outTime`, `holdTime`, `backTime`, `waveTime` and `waveDelay`; new `home.*`; `heal.zoneRate` is now `heal.homeRate`; `heal.zoneRadius`, `heal.hearthRate`, `heal.hearthReach` and `field.hearth*` are gone; `flock.count` 1,000 → 10; the start planet moves to (−430, 425).
- **A full swipe adds 5.1 px/s** (CTL-14, DEC-0113): `lead.kick` 2.1 → 5.1, so about 83 full swipes take you from rest to top speed, not about 200.

### Docs

- **PH4.7 confirmed** (DEC-0129): the owner checked glowing rocks on the phone; phases updated, with the PH4 exit checklist's generation test across seeds (`tests/unit/ph4-exit-generation.test.ts`).
- **Mote reach** (DEC-0130): flock-and-light and tuning-reference updated.
- **PH4.7 built** (DEC-0129): simulation, modularity, save-system, architecture, tuning-reference, progression, information-and-journal, controls (the taps on glowing rocks, DEC-0128), ui-mockups and phases updated.
- **Glowing rocks' look chosen** (DEC-0128, mockup UI-021 rev 2): Geodes for now, Peck, Rise, the crystal row; drawn planets and rocks added to the backlog (EP-047).
- **Mockup UI-021 rev 1, glowing rocks and crystals** (PH4.7, DEC-0127): rock looks, mining, the moment a rock opens, the planet card's crystals and the Journal's Stores page; ui-mockups and phases updated.
- **Glowing rocks, crystals and stores decided** (DEC-0127, closes OQ-40 but for the look and numbers): progression, outposts, gloom, controls, information-and-journal, world, glossary, open-questions and phases updated.
- **PH4.6 confirmed** (DEC-0126): the owner confirmed the map and the Journal on the phone (2026-12-29).
- **PH4.6 built** (DEC-0126): controls (CTL-17's range and the drag on the map), information-and-journal, tuning-reference, rendering, architecture, modularity, phases and ui-mockups.
- **The map and the Journal's look** (DEC-0125): from UI-020 the owner chose the World look, marks with words, the Journal as a sheet with tabs, pinch only, and only built pages shown; information-and-journal gains the World page; mockup rev 2 makes these the defaults.
- **Mockup UI-020 rev 1** (PH4.6): the map (pinch out to see everywhere you have been, marks for what is still to do, cards in words) and the Journal shell with Settings and a World page; three map looks and three mark styles to choose from. Waiting for the owner.
- **PH4.5 confirmed; PH4 stays open for PH4.6 and PH4.7** (DEC-0124): the owner confirmed the save on the phone and checked on the iPhone that the world stays; Android is unchecked.
- **Save system as built** (DEC-0123): save-system's sections and stores, loading and writing; browser eviction findings; architecture, modularity and phases updated.
- **PH4.3 and PH4.4 confirmed** (DEC-0122): the owner confirmed beacons and the dark with the smoke wave, and your first planet, on the phone (2026-12-29).
- **Home built** (DEC-0122): simulation, modularity, architecture, rendering, tuning-reference, flock-and-light, world, controls, outposts, phases and ui-mockups updated for the Home system, `HELD` sparks, `putOn` and `takeOff`, healing in home's light and the wave; UI-019 rev 7 approved.
- **The planet card** (DEC-0119, CTL-23, partly answers OQ-34): in Lead, tap the planet you are orbiting to choose how many sparks go onto it or come off; taken off they make a group or join one orbiting there. One spark settles your first planet: a gold ring closes round it and it glows as home (Glow), and new sparks bud on it (Bud) and wait in one tight ring just above its surface, which passing groups no longer take in. P1 and STD-D01: Lead stays gestures only, save this tap (amends DEC-0067). OUT-01, OUT-02 and WLD-20 updated.
- **A wave of energy** (DEC-0120, WLD-13): when a beacon lights or a planet is settled, the light spreads as a glowing, spell-like wave in one strong colour; chosen in UI-019 rev 2, then PH4.3's beacons change to it.
- Mockup **UI-019** rev 3 (DEC-0120): the wave of energy as smoke, with no line or ring, coloured only at its outer edge, gold and blue mixed; Smoke Billow, Wisps, Veil. Changes to the card, orbiting, the ring of sparks and settling are to come.
- Mockup **UI-019** rev 4 (DEC-0120): the wave as Wisps, gone before the light stops; the camera zooms out as the light spreads rather than first; its edge Gold, Blue or Both.
- Mockup **UI-019** rev 5 (DEC-0121): the wave gold at the edge with a full blue trail, gentler at first and quicker to finish, fading sooner, the view back sooner; the planet card in one place, showing how many sparks it takes, and opening from a tap in Send too; the planet's sparks smaller and moving almost as one; no ring on its edge; a spark of light grows inside a filling beacon.
- Mockup **UI-019** rev 6 (DEC-0120): the smoke ends at the very moment the light reaches its edge.
- Mockup **UI-019** rev 7 (DEC-0120): the owner's wave numbers as defaults: Burst 1.9, Spreads in 2 s, Fades over 1.5 s, Holds out 0.5 s, Trail 100%.
- Mockup **UI-019** rev 2 (DEC-0119, DEC-0120): the planet card (orbit the planet in Lead and tap it: Put on, Take off, Join or New group), one spark settles it with a gold ring, its sparks in one tight ring, Glow and Bud, and the wave of energy on home and lit beacons: Wave Shimmer, Crackle, Swirl; Colour Blue, Green, Purple, Gold. Awaiting the owner.
- Mockup **UI-019**, your first planet (PH4.4, WLD-20, OUT-02, DEC-0110): the real game as built through PH4.3, starting with you and 9 sparks near one empty planet, with no hearth or lit zone; Start Beside, Near, Far; Settle Stop, Orbit, Land; Home Glow, Rim, Lights; New Rise, Bud, Flare; how often home makes sparks, how many it holds, sparks that stay when you settle, and a Show me autopilot. Awaiting the owner.
- **Darker, closer light** (DEC-0116): you light about half as far round your groups (625 px), places you have been stay as bright as where you are, and nothing shows in the dark, beacons included, until your light reaches it. Mockup UI-017 rev 3.
- **Beacons and the dark** (PH4.3, DEC-0114, DEC-0115): space you have never been near is black however far you zoom out; where you have been stays dim; round your groups and your planet it is bright, with a cloud edge. Beacons, dead lights out in the dark, light a round area for good once you stop beside them and pour your pool in, with a wave and a zoom out. Mockup **UI-017** rev 2 approved with the Ring look and Stop to feed (rev 1: Dark None, Dim, Dark; Beacon Ember, Ring, Crystal; Feed Near, Stop, Card; Moment Wave, Fade). New rules WLD-14 to WLD-17; new question OQ-42.
- **The kick's new number** (DEC-0113): controls, the tuning reference and AGENTS.md say a full swipe adds 5.1 px/s, about 83 to top speed. PH4.2 is done (the owner closed it).
- **The opening and the loop** (DEC-0110): start with about 10 sparks near one empty planet you settle as home; mine glowing rocks for lasting upgrades; roaming Gloom swarms that come for your planet and can take it (with a warning); at a planet of sparks, beat the Gloom, then talk (they may let you land, charge and trust you) or take it (it becomes yours, some join you Bound), and betrayal after landing is twice as easy; few planets, very far apart, with rock fields between. New questions: glowing rocks (OQ-40), talking (OQ-41).
- Mockup **UI-016**, the rings (PH4.2, DEC-0107): the real game with its planets swapped; Planets Even, Grows, Clusters; Colour Same, Rings, Deepen; Edge Blend, Sharp; scale, a Tour and a plain map. Rev 2 (DEC-0110): Grows, Rings and Blend kept; starts with 10 sparks by one empty planet; Spread Apart, Far, Very far; Rocks None, Some, Many; Groups None, Rare, Some. **Approved** with Very far, Some, Rare (DEC-0111).
- **Gathered loose motes are gone for good** (DEC-0109, closes OQ-36): fresh light is always farther out, as PH2.5 built it.
- **The ring plan for PH4 and after** (DEC-0107, closes OQ-29): rings take turns, a species to befriend in rings 1, 3 and 5 and a wild monster to fight in rings 2, 4 and 6; monsters have no trust and no kin. Ice, spring and cracked rocks, deep wells (DEC-0022), currents and still zones are dropped: exploring and fighting are the main goals. In PH4 rings differ by their planets; rock types become planet kinds. New questions: which species (OQ-38) and which monsters (OQ-39). PH8 is to re-plan. DEC-0011 (content as validated data) is confirmed by the owner.

## 0.3.0 (2026-12-28): PH3 Visual style tests

### Added

- **Quality tiers** (PH3.3, VIS-R02, DEC-0104): four tiers that cap the look's costs (T3 the approved look; T2 fewer sky samples; T1 a half-size nebula, no bloom; T0 no sky, the star field instead), picked from measured frame time on any screen (60 fps on 60 to 144 Hz screens; Low Power Mode's 30 isn't slow, even switched on mid-play), dropping a tier at a time while slow, keeping the best at the bottom, climbing back after good play, never flickering, and remembered on the phone (nothing stored for T3). A tier change redraws the sky a few strips a frame and fades it, never in one frame. **Automatic** (`quality.force` −1, DEC-0105), as the owner approved after trying each tier on the phone; followers keep their short glow at T0. With `?debug`, `quality.force` 0 to 3 holds a tier, −1 lets the game pick, the overlay shows the tier, `klDebug.quality()` what it is doing, and the panel's **Forget tier** clears what this phone remembered. `npm run screenshot -- "?debug" test-results/screenshots fx` shoots T2 to T0.
- **The space behind the flock** (PH3.2, VIS-04, DEC-0102, mockup UI-015 rev 7): nebulae of billowing gas lit gold round clusters of hot blue-white stars, magenta further out and deep blue in shade, dark with dust inside; small bubbles and knots between them; a textured deep blue sky with golden star clouds cut by dark lanes and many tiny stars, few bright; and depth stars behind the world that no longer ride along with the flock or jump when you zoom. It sits far back and holds still. On by default in **Aurora**; with `?debug`, `fx.style` switches to Violet or Plain and every dial is under `fx.*` (search "sky" or "star"), at the values the owner set in the mockup. `fx.sky` 0 shows the old star field. `npm run screenshot -- "?debug" test-results/screenshots fx` shoots it in each style and zoom.
- **A search box on the tuning panel** (DEC-0101): type part of a value's name, note or rule ID and only the matching values show; Escape clears it.
- **The render passes, off until the style round** (PH3.1, DEC-0100): a nebula (VIS-04), two more parallax star layers, the light map with its darkness (VIS-03), spark trails (VIS-07) and bloom (VIS-02), each its own switch under `fx.*` on the tuning panel (with `?debug`), every number tunable there. All are off, so the game looks as it did; turn one on to see it and its cost on the overlay. Spark lights and trails are capped so the cost stays fixed with thousands of sparks (DEC-0079). `npm run screenshot -- "?debug" test-results/screenshots fx` shoots each pass on its own.

### Fixed

- The browser tests of controls and the loop run with the sky off, and the sky's own tests draw a cheaper nebula with more time (DEC-0103): CI draws WebGL in software, where the sky, on since PH3.2, tipped six tests past 30 s and held back the PH3.2 preview. The game is unchanged.
- CI runs the browser tests one at a time, the loop-pace tests catch up to 12 steps a frame, and the Lead tests open a world of 100 sparks (DEC-0099), so the tests that time frames (the loop's 120 steps a second, hold to brake, groups) no longer fail on CI's slow software WebGL, and pushes deploy a preview again.

### Changed

- PH3.1's nebula and star layer passes (`fx.nebula*`, `fx.stars*`) are replaced by the sky (DEC-0102); the light map, trails and bloom are unchanged and still off.

### Performance

- Quality tiers cost a histogram of frame times and a few comparisons every 2 s, allocation-free; a tier change never draws the nebula cache whole (DEC-0104, DEC-0079). Device preferences are written only when the game decides a tier.
- The sky costs one full-screen pass a frame plus a few strips of its nebula cache while it is redrawn, and a few dozen star sprites: fixed by the screen, never by the world or play time, and exact a hundred million units from home (DEC-0079, DEC-0102).

### Docs

- **PH3 done** (the owner confirmed it on the phone, 2026-12-28; DEC-0106): the style is Aurora as built, with bloom, trails and the light map off; OQ-06 closed; visual-direction.md, design README, playtesting.md, open-questions.md, phases.md (status board, PH3.4, a note for PH5), the DEC-0102 record. Version 0.3.0.
- **Automatic quality tiers approved** (PH3.3, DEC-0105): PH3.3 is done; rendering.md, tuning-reference.md, ui-mockups.md, phases.md, the DEC-0104 record's follow-up.
- **Quality tiers** (PH3.3, DEC-0104): a new decision record; rendering.md (the tiers, who picks, measuring), save-system.md (device preferences in localStorage), modularity.md (swappable rules outside the sim), testing-strategy.md (the QualityGovernor contract, faked phones, the strip test), architecture.md, performance-budget.md, tuning-reference.md, ui-mockups.md (tiers reviewed in the game), phases.md (PH3.3 built), backlog.md (EP-046, a steady 30 fps frame pace).
- PH3.2 (the space behind the flock) is done: the owner confirmed it; PH3.1 closes with it. phases.md.
- **The space behind the flock** (PH3.2, DEC-0102): UI-015 approved (rev 7) in ui-mockups.md; a new decision record; rendering.md (the sky pass, how it scales, tiers), visual-direction.md (VIS-04, the style round), phases.md (PH3.2), open-questions.md (OQ-06 partly answered).
- **Browser tests and the sky** (DEC-0103): testing-strategy.md.
- **Browser tests one at a time on CI** (DEC-0099): testing-strategy.md.
- **The render passes** (PH3.1, DEC-0100): rendering.md (a new section, how each pass scales), visual-direction.md, phases.md.

## 0.2.0 (2026-12-23): PH2 Light, impacts and healing

### Changed

- The numbers for how light shows (Shrink, the Glimmer while healing, the pool's Halo, the rush past the safe speed) are worked out in a new `src/render/light-look.ts`, pulled out of the play scene so they have unit tests (PH2 gate, LGT-06, LGT-09, LGT-12, LGT-14, FLK-84, LGT-07). Nothing changes on screen.

- **A spark knocked loose flies back** (DEC-0090, the owner): it keeps its momentum, drifts off course for a second, then returns to its group, instead of braking to a stop and waiting. Only one knocked more than 1,500 px from its leader is left behind. `group.scatterWait` is now how long it drifts (1 s).

### Added

- **Loose light** (PH2.5, LGT-13 to LGT-15, DEC-0097, DEC-0098, mockup UI-014): out in the dark, beyond about 900 px from the start, warm motes of light drift in drifts of about 20 and alone (Ember). Fly through them and each is drawn into the spark that passed, which flashes whiter (Absorb). Their light goes into a pool shared by the flock, shown as a faint warm halo round your spark that grows as it fills (Halo), and flows on its own into hurt sparks, 20 light a second each, until they are full (Auto). Gathered motes stay gone, for now (OQ-36).
- A new optional **Motes** system places motes from the seed and keeps those gathered, with a `MoteTaken` event; Light keeps the pool and spends it by a swappable spend model (`motes.spend`: `auto`, `none`), with its contract tests and `motes.*` on the tuning panel. `npm run screenshot` adds a loose light view.
- **Healing** (PH2.4, LGT-10, DEC-0094, DEC-0095, mockup UI-013): a lit zone round the warm planet by the start, a soft warm pool of light, heals every spark in it slowly (2 light a second); a hearth, a planet about 1,500 px away lit warm from within, heals sparks orbiting it fast (10 a second); together at most 15. A healing spark grows back and glimmers until it is full.
- A new optional **Healing** system with a swappable model (`heal.model`, `places`), its contract tests, and `heal.*` and `field.hearth*` on the tuning panel. Light applies its requests.
- **A spark found again glints** (PH2.3, FLK-11, DEC-0093, mockup UI-012): when your flock, or any group, passes a spark that was left waiting and takes it back, a quick pale gold ring spreads from it and fades. A waiting spark looks like any other while it waits, and keeps its light (DEC-0091). With `?debug`, the tuning panel's new **Leave some behind** leaves the 8 sparks nearest you waiting: rest and they are taken back after a second, or fly off and come back for them. Groups emits a new `Gathered` event; `npm run screenshot` also captures it (`portrait-found.png`).
- **Hits matter** (PH2.2, LGT-01 to LGT-04, LGT-06, DEC-0089). A spark hitting a planet faster than 140 px/s into it is knocked loose: it leaves its group, slows to a stop and waits, and its group can gather it again after 2 seconds if it comes by. Faster than 280 px/s it also loses light, more the harder it hit; a spark with no light left **goes out**, swelling amber and fading where it was (as in mockup UI-003), and is gone. Your own spark is never knocked loose and never goes out. The tuning panel's **Hit near you** can now put sparks out too.
- A new optional **Impact** system with a swappable model (`impact.model`, `bands`), its contract tests, and `impact.lossPerOverspeed` and `group.scatterWait` on the tuning panel. Light applies hits' `LightDelta` requests and emits `SparkOut`; Groups takes sparks that went out out of play. `window.klDebug.light()` also counts sparks lit and out; the performance overlay counts only sparks still lit.

- **Every spark has light** (PH2.1, LGT-08, LGT-09, DEC-0083 to DEC-0086), drawn as chosen in mockup UI-011 (Shrink): a spark with less light is smaller and a little dimmer, and its glow fades, so a nearly spent spark is a small bare dot while a full one glows. Your spark shows its light the same way and never goes out. Nothing in play changes light yet (impacts come in PH2.2): with `?debug`, the tuning panel's new **Try** buttons, **Hit near you** and **Heal all**, take light from a patch round you and fill everyone again.
- A new **Light** system owns each spark's saved `light`, with a debug-only `debugLight` command, a MOD-09 light range invariant, `light.*` on the tuning panel (`youMin`, `shrinkTo`, `dimTo`, `showEase`) and `window.klDebug.light()`. `npm run screenshot` also captures a hit (`portrait-light-hit.png`).

### Fixed

- The Lead swipe and brake browser tests start with a 1 s `input.brakeHold` (a new `presetTuning` test helper), so a slow CI runner pausing over 0.25 s between pressing and the first move no longer counts as a held finger. They had failed or been flaky on CI since 2026-12-19; the game is unchanged.
- A swipe in Lead no longer brakes for a moment when a frame runs long (over a quarter of a second): holding a finger still brakes only once it was still at the frame before (DEC-0087). This kept CI's smoke tests failing on slower runners.

### Performance

- PH2 gate check (PERF-01, DEC-0079): 300 sparks take about 0.2 ms per sim step on a desktop (about 0.4 ms of the 4 ms frame budget at 120 Hz). Spread wide over 20 sim minutes (four groups of 50 sent 40,000 px apart, 8 sparks left waiting, you flying out one way, the pool filling) the step stays at 0.19 to 0.21 ms, with no growth over time or distance.

### Save format

- The sim gains `pool` (the light gathered) and `motesTaken` (the IDs of the motes gathered), DEC-0098. Nothing is saved to disk yet.

- Sparks gain `loose` (seconds a knocked-loose spark drifts on its momentum before flying back, DEC-0090), and `group` gains a value for sparks that went out (`GONE`), DEC-0089. Nothing is saved to disk yet.

- Sparks gain `light` (0 to 100, full to start). Nothing is saved to disk yet (saves come with PH4.5), so there is nothing to migrate.

### Docs

- **PH2 done** (the owner confirmed it on the phone, 2026-12-23): phases.md (status board). Version 0.2.0.
- **PH2 at gate** (all five steps done): phases.md (status board, gate report). Every LGT and FLK rule built so far now has a unit test that names it: new tests for FLK-10 (a waiting spark keeps its light) and FLK-53, the light-look tests, and rule IDs added to the tests that already covered FLK-06, FLK-11, FLK-14, FLK-84, FLK-86 and LGT-11. Feel and look rules with no number to test (FLK-02, FLK-05, FLK-07, FLK-35, FLK-51, FLK-63, LGT-05) are checked on the phone.
- PH2.5 (loose light motes and the light pool) is done: the owner confirmed it. phases.md.
- **Loose light built** (DEC-0098): simulation.md (step 12, Motes; Light's pool; state; the `motes` stream), modularity.md (contract table), testing-strategy.md (`SpendModel`), save-system.md, flock-and-light.md (Collected light), world.md (Loose light), tuning-reference.md (`motes.*`), phases.md (PH2.5).
- **UI-014 approved: Ember, Absorb, Halo, Auto** (DEC-0097): flock-and-light.md (Collected light, LGT-13 to LGT-15; closes its open item on showing the pool), ui-mockups.md, phases.md (PH2.5, PH4.3), open-questions.md (new OQ-36, whether motes come back; OQ-37, two kinds of mote).
- Mockup **UI-014**, loose light motes and the collected-light pool (PH2.5): Motes Seed, Ember, Star; Gather Absorb, To you, Pop; Pool None, Halo, Orbit, Corner; Spend Not yet, Button, Auto; on the real sim. ui-mockups.md, phases.md.
- PH2.4 (healing in a lit zone and at a hearth) is done: the owner confirmed it. phases.md.
- **No wisps from the hearth, for now** (DEC-0096, the owner): UI-013 approved at rev 1. flock-and-light.md (LGT-12), ui-mockups.md, phases.md.
- **Healing built** (DEC-0095): simulation.md (step 11, Healing), modularity.md (contract table), flock-and-light.md (LGT-10, LGT-12), world.md (WLD-11), tuning-reference.md, phases.md (PH2.4).
- **UI-013 rev 1 approved: Wash, Glow and Glimmer, healing 2, 10 and at most 15 light a second** (DEC-0094). Mockup **UI-013 revs 2 and 3** add Wisps: faint wisps of light, like smoke, from the hearth to the sparks it heals. ui-mockups.md, phases.md.
- Mockup **UI-013**, healing in a lit zone and at a hearth (PH2.4, LGT-10): Zone Wash, Edge, Dust, None; Hearth Glow, Corona, Flame; Healing Grow, Glimmer, Motes; healing-rate sliders, on the real sim. ui-mockups.md, phases.md.
- PH2.3 (scattering and gathering: waiting sparks keep their light and glint when found) is done: the owner confirmed it. phases.md.
- **UI-012 approved: Same, with Glint when found** (DEC-0093): flock-and-light.md (FLK-10, FLK-11), ui-mockups.md, phases.md (PH2.3), simulation.md, modularity.md.
- Mockup **UI-012**, how a spark left waiting shows (PH2.3, FLK-10): Same, Ring, Beacon, Cool, on the real sim. ui-mockups.md, phases.md.
- **A spark left waiting keeps its light** (DEC-0091, the owner): FLK-10 no longer dims scattered and left-behind sparks over time; only the Gloom can take their light. **Strays move to PH5.3** (DEC-0092, the owner), with leaderless groups (FLK-85). flock-and-light.md (FLK-10, FLK-70, FLK-85), gloom.md (GLM-20), phases.md (PH2.3, PH5.3).
- PH2.2 (impacts and sparks going out) is done: the owner confirmed it. phases.md.
- **A spark's light shows as Shrink** (DEC-0083; UI-011 approved): flock-and-light.md (LGT-09), tuning-reference.md, ui-mockups.md, phases.md.
- **Your own spark never goes out; low on light it is weak** (DEC-0084, full record; closes OQ-30 and opens OQ-35, what weak does, to decide before PH2.2): flock-and-light.md (LGT-04, LGT-08), open-questions.md, tuning-reference.md, phases.md.
- **Every spark holds up to 100 light, for now** (DEC-0085; closes OQ-25): flock-and-light.md, simulation.md, tuning-reference.md.
- **For now, being weak only makes your spark dimmer** (DEC-0088; OQ-35 stays open for what it does in play): flock-and-light.md (LGT-08), open-questions.md, phases.md. PH2.1 is done.
- **The Light system** (DEC-0086): simulation.md (step 11, spark data), modularity.md (contract table).
- Mockup **UI-011** (how a spark's light shows, PH2.1): `prototypes/spark-light-mockup.html`, <https://claude.ai/artifact/XxX3Mq3SYk74LEKHneehvU>; the owner chose Shrink. PH2 is in progress.

## 0.1.0 (2026-12-15): PH1 Flock travel

### Added

- **Hold a finger still to brake** (PH1.15, CTL-21, DEC-0082), as chosen in mockup UI-010. In Lead, hold a finger still anywhere for a moment and your spark slows to a stop; lift to coast at whatever speed is left, or move the finger and it becomes a swipe. A cool toast at the top says "Braking · lift to coast" ("Stopped" once still), and two cool chevrons pulse just ahead of you. Switching to Send ends it.
- A new `brake` command and saved `braking` state (Input apply's).


- **Groups you manage** (PH1.12, CTL-16, FLK-86, DEC-0072, DEC-0073), as approved in UI-007 rev 5 with rev 6's 1.2 s. In Send, tap a group or its marker to select it; tap more to add them, tap one again to take it off, tap space to deselect. **Hold on space to send** them: from 0.15 s a toast at the top says who goes ("Send Vega and your flock") with dashed lines to your finger; let go and they go there together. Hold on to 1.2 s and a popup opens to choose who goes. Hold on your spark to call them back. **Double tap a moving group** to stop it. Floating buttons at the bottom right, only while something is selected: **Split** (a card with a slider and ¼, ½, ¾; the sparks that would go glow in the new group's colour and a dashed ring shows where it will go, a clear place beside the old one), **Merge** (they fly to the biggest, or to you, and become one, "Merged Vega and Lyra") and **Info** (name you can edit, how many, what it is doing, its colour). Each group has a marker in its colour with its count; off screen, a tiny arrow at the edge. New groups are named after stars. Groups never merge on their own any more, except one called back to you. This replaces the how-many card (UI-006).
- New commands `split`, `merge`, `stop`, `name` and `colour`; `getGroupName`, `chooseSplit`, `getNextGroupColour` and `getGroupRadius` queries. Debug builds: `window.klDebug` offers `panels()` instead of `cardOpen()`, and `selected()` lists every selected group; `npm run screenshot` captures the split card, a hold's toast, the chooser and the info popup.

- **Choose how many to send, and groups of your own** (PH1.12, CTL-16, FLK-86, DEC-0066 to DEC-0068), as approved in UI-006 rev 2. In Send, tap your flock to open the how-many card: the count, a slider and None, ¼, ½, ¾, All; it starts at half and remembers what you set. The sparks that would go glow and the rest dim. Tap space to send them off as a group of their own while you stay; with the card shut a tap moves everyone, you included, as before. A sent group is led by one of its sparks, waits for the rest to gather, then travels at the safe speed round planets, showing its count and, on the way, a dashed gold line to its ring. Tap it to select it and open its card, then tap space to send it on, all of it or part, or tap you to call it back. Groups merge where one stops beside another, never as they pass. Up to 32 groups.
- A new **Groups** system (it owns which group each spark is in), `send` with a group and a count, a `join` command, `getGroups` and `chooseSent` queries. Debug builds: `group.*` on the tuning panel; `window.klDebug` offers `groups()`, `selected()`, `cardOpen()` and `toScreen()`; `npm run screenshot` also captures the card and a sent group.

- **Your leader orbits a planet instead of getting stuck on it** (PH1.11, CTL-20, DEC-0061). Drift slowly into a planet and your leader swings into an orbit just above it, and the flock circles with it; swipe away to leave. Fly in fast and it still hits, then lifts off into orbit. Debug builds: five `lead.orbit*` numbers on the tuning panel.

- **The flock orbits you, and flies as a plume** (PH1.11, DEC-0054 to DEC-0056), as approved in UI-004 rev 8. A thousand sparks by default (up to 4,000 on the tuning panel). At rest small groups circle you on slow, tilted orbits, crossing over each other, nearer sparks bigger and brighter. Flying, they keep orbiting in a plume with its point just behind you and a ragged back that bends along your path; its tail grows with speed but stays short, and no spark passes you while you fly steadily. Groups slide up towards the point and back, slow turbulence moves patches together, and denser patches glow brighter. In Send the selection glow no longer blows out with many sparks.
- Debug builds: **Flocking model** 2 `orbits` (the default; 0 crowd and 1 blend stay), and every orbit and drift number. `npm run bench` also times 4,000 sparks.

- **The flock moves like a murmuration and streams behind you** (PH1.11, FLK-30 to FLK-36, FLK-60 to FLK-65, DEC-0047), as approved in UI-001 rev 4 and UI-003 rev 2. Each spark turns with its nearest neighbours, so turns ripple through the flock as waves of light: a turning spark brightens, stretches along its heading and glows cool. Each swipe starts a wave that runs back from you. At rest the flock is a loose, living swarm; stopped in Send it swirls round where it stopped; flying, it flows. Fly fast and straight for a few seconds and the flock draws out into a narrow river along the path you took, lit where it bends; turn sharply or slow down and it loosens back into a murmuration. A hard hit shakes the sparks round it and frays the stream there for a moment. Packed sparks and the stream dim their glow so they never blow out to white.
- Debug builds: **Flocking model** on the tuning panel (`flock.model`: 0 crowd, 1 blend) and every murmuration and stream number. `npm run screenshot` also captures the stream forming and bending.

- **Planets** (PH1.10, WLD-40 to WLD-43, FLK-82 to FLK-84, DEC-0044), as approved in UI-003 rev 2. A field of dark planets in three faint hues, made from the world's seed, the same every time, with a warm planet near the start. Each pulls on every spark a little, more for bigger planets, shown by a faint halo. Your flock looks ahead and steers round planets on its own; below the safe speed it never hits one, above it the faster you go the more sparks fail to turn in time. A hit faster than 140 px/s flashes amber with a ring where it hit, red past 280. Rushing shows on every spark, which warms to amber past the safe speed. The heading line bends with planets' pull and ends in a cross where you would hit one: pale for a gentle touch, amber or red if it would hurt. Sent groups go round planets in the way, and a tap on a planet sends the group beside it.
- New systems Field, Avoidance and Forces; Integrate bounces sparks off planets and emits `Contact`; a `getRocks` query; an avoidance contract suite whose core check is FLK-83 (DEC-0044). `npm run screenshot` also captures the planet field zoomed out.

- **Send** (PH1.9, CTL-13, CTL-15, CTL-18, FLK-81, DEC-0043), as approved in UI-003 rev 2. Double tap anywhere to switch between Lead and Send: a ripple where you tapped, a brief **Lead** or **Send** label, a mode chip at the top right (`Lead · 120 px/s · safe`, or `rushing` in warm amber; `Send · you + 99`) and cool corner marks while in Send. Switching to Send brings the flock to a stop where it is; in Send the camera is yours: drag to look around, pinch to zoom about your fingers, and time never slows. Tap a point to send the flock there at the safe speed (75 px/s): a cool ring where you tapped, then a dashed gold line to a pulsing gold ring until it arrives. It slows as it arrives and mills there. The flock glows cool while it is the one you would send, with a cool ring round you. Off screen, a gold arrow at the edge points to you; tap it and the camera glides back. Double tap again for Lead: the camera glides back to you and you coast on as you were going. A single tap waits out the double-tap window before it sends, so switching never sends anyone.
- `window.klDebug` offers `mode()` and `order()` in debug builds; `npm run screenshot` also captures Send.

- **A hundred sparks follow you** (PH1.8, FLK-80, DEC-0042), as in UI-003 rev 2. At rest they settle round your leader in a slowly turning swarm; flying, they gather behind you and keep up, to your top speed. They keep a little apart and shimmer, so the swarm never looks frozen. Where they start is set by the world's seed, the same every time.
- Flocking keeps its guarantees around any model (FLK-20 to FLK-22): it never moves the group as a whole, never pushes a spark faster than 150 px/s against its group, and fades near surfaces (from PH1.10). New contract suites check every steering and flocking model, and every system now proves it writes only the state it owns (MOD-02).
- Debug builds: the overlay shows the spark count. `npm run bench` times a sim step at 300 and 1,000 sparks (0.06 and 0.22 ms on a desktop); CI compares it with the commit before.

- **Lead** on one spark, you (PH1.7, CTL-14, CTL-17, CTL-19, DEC-0039), as approved in UI-003 rev 2 (DEC-0038). Your leader glows in the middle of the screen while space moves around it. Swipe anywhere and lift: the leader gets a push along the swipe, stronger for a longer swipe (full at 150 px); pushes add up, so along your travel you go faster, across it you turn, against it you slow down, up to a top speed of about 420 px/s, and between swipes you coast. While your finger is down, time eases to about 30%; a gold thread under the finger shows the swipe's strength with a tick at full length, and a gold arrow from the leader shows the push, with a dashed line along the heading it would give. Each push leaves a gold ring where it happened. Faint dots ahead show where you will coast in the next 1.6 s, and a speed ring round the leader fills with speed, amber past the safe speed (75 px/s), where the leader warms to amber too. Pinch to zoom in and out (the mouse wheel zooms on a computer); the camera stays on you.
- The heading line is the simulation's own movement code run on a copy, so it shows exactly where the leader coasts (tested point by point).
- A **Steering** system and a `Thrust` event; `getLeader` and `headingPath` queries (DEC-0039).

- The Fall controls at the game's speeds (PH1.1, CTL-01 to CTL-05, DEC-0033), on one spark until the flock arrives in PH1.2. Touch anywhere: time eases to 8% and the world dims; drag: a gold thread shows the swipe's strength, with a tick at full (150 px), and dots preview where the spark will go; lift: the swipe's direction becomes its gravity, at its strength. Lift without dragging past 16 px: it floats and keeps its momentum, with a dashed pulse, and the dots show hollow while a lift would float. A chevron on the spark shows its current pull while aiming, and the last preview fades out after lifting. The camera follows a little ahead, over a slow star field. Drawn as approved in UI-002 rev 2.
- The preview is the simulation's own movement code run on a copy, so it shows exactly where the spark goes (tested point by point, FLK-50).
- First simulation systems (DEC-0033): Input apply, Grab and Integrate, with the spark arrays, invariants for spark values, and the `previewPath`, `getFlockSummary` and `getSparkArrays` queries.

### Changed
- **Swipes give a small kick** (PH1.14, CTL-14, DEC-0080). A swipe in Lead now adds a little speed at once, about 2.1 px/s for a full swipe, and then you coast; you no longer keep speeding up. About 200 full swipes take you from rest to top speed (420 px/s); a swipe back takes speed off. A single tap in Lead does nothing again (it turned the engine off, DEC-0069). After a swipe a planet's orbit lets you go for 2 s before it can catch you again.
- **Play starts zoomed in** (PH1.14, CTL-17, DEC-0080): you can zoom in twice as close as before (4.4×, was 2.2×), and play starts there. Pinch out as before.
- Debug builds apply saved tuning panel edits when the game boots, so an edit to the start zoom or the spark count takes effect on reload.


- **Sparks left far behind stop and wait** (FLK-14, DEC-0078). A spark that falls more than 1,500 px behind its group's leader, for example knocked off course by a planet at speed, leaves the group, slows to a stop and waits where it stopped, instead of chasing you across the whole flight. Your group's count drops by it. Come back by and it rejoins the first group that passes within reach (FLK-11).
- **Sparks are drawn sharp** (DEC-0075), as approved in UI-009 rev 4. Each spark in your flock is now a small, clear dot with a short, faint glow instead of a soft blob, so you can see every spark and a crowd no longer melts into haze. Nearer and denser sparks still glow whiter. Flying past the safe speed, sparks turn amber themselves instead of gaining an amber glow, so a fast flock no longer blows out into one bright smear. Your own spark is unchanged.

- **Group markers show in Lead too** (DEC-0074): you can see where your groups are while you fly, and off-screen groups point from the edge. Selection still shows only in Send.

- **Sparks flow round planets like water round a rock, without slowing** (FLK-82, DEC-0071), as approved in UI-008. Near a planet a spark's heading bends along it and it keeps its speed; it never brakes. A flock circling a planet with you swirls round it instead of piling up on its rim (in a test, 23 touches in 8 s instead of 2,422), and flying close past one at any speed no spark touches it or is left behind. Rushing head-on at top speed still crashes (FLK-83). A new avoidance model, `flow`, is the default; the old one stays as `avoid.model` 0. Steering spreads flock places that fall on a planet round it and bends where sparks want to go the same way.

- **Tap to stop speeding up** (CTL-14, DEC-0069). In Lead a tap turns your engine off: the thrust drops to zero and you coast on at the speed you had. Swipe to put thrust on again. Until now a tap in Lead did nothing.
- **Swipes set your thrust, and it stays on** (CTL-14, DEC-0065), as shown in mockup UI-005. Each swipe adds a little thrust in its direction (25 px/s² for a full swipe), and you keep speeding up that way until top speed. Swipe again to speed up faster, across to turn, back to take thrust off and, past zero, to slow down; two equal and opposite swipes leave you coasting. The speed ring shows only your speed: the gold "where you're headed" mark, the chip's `→` and the dashed new-heading line while swiping are gone. The heading line curves with your thrust. Debug builds: `lead.thrust` is now thrust (px/s²) and `lead.maxThrust` is new; `lead.acceleration` now only sets how hard the leader slows in Send.
- **The speed ring shows where you're headed** (CTL-14, DEC-0058), as approved in UI-004 rev 9: a gold arc and dot at the speed your pushes will take you to once the engine has spent them; slowing, the part you will lose dims; while you swipe, a hollow gold dot shows where this swipe would take you. The chip reads `Lead · 160 → 246 px/s`. Sparks are a little bigger (1.25×).
- **Lead in real time, with a heavy rocket** (DEC-0046). Time no longer slows while your finger is down. A push's speed now comes over time: the leader's engine adds it at about 60 px/s², so a full push takes about 2.3 s and top speed from rest about 7 s. Pushes still add up, and the heading line and the push arrow's dashed line show where the speed still to come will take you. Switching to Send, the leader slows to a stop no faster than it can speed up, about 7 s from top speed (was 0.7 s), and a send while going fast slows it the same way.

- Switching mode is now a simulation command (`mode`), so a logged command list replays a session that switches (CTL-08, DEC-0043).
- A touch that has left the dead zone stays a swipe or drag even if it comes back to where it started; before, lifting there counted as a tap (CTL-02, DEC-0043).
- Debug builds: the mode chip sits below the performance overlay.
- The gravity controls are gone (DEC-0035, DEC-0039): no more pulling the flock by gravity, floating with a tap, dotted gravity preview, pull chevron or slow-motion dim. Their systems and queries went with them (Grab, the per-spark pull, `previewPath`, `getFlockSummary`). A tap does nothing until Send arrives (PH1.9).
- Debug builds: `window.klDebug` now offers `leader()` and `zoom()` instead of `flock()`. `npm run screenshot` also captures Lead in flight and mid-swipe.
- Slow motion now eases in and out (`time.slowEase`) instead of switching, as in the Fall prototype; with reduced motion it still switches at once (STD-12). It is no longer a simulation command (DEC-0033).
- Debug builds: the display check is off by default, with a **Display check** switch on the tuning panel; `window.klDebug` gives tests a read-only look at the flock.
- The e2e check that the loop runs 120 steps a second now times steps against the page's own clock (`window.klDebug.tick()`), so it stays accurate when frames are slow, as with software WebGL in CI (PH1.1, SIM-04).

### Fixed

- **Flying far no longer slows the game to a crawl** (DEC-0077). Sparks knocked off course by planets fall behind, and every spark was checking every planet between them and you, so a few minutes of flying fast in one direction brought even a desktop down to a few frames a second. Each spark now checks only the planets near itself, however far the flock has spread.
- **The game no longer slows to a crawl the longer you play** (DEC-0076). As your groups spread apart, every spark was checking the planets in the whole space between them, several times a step, so the frame rate fell towards 1 fps. Each group now looks only at the planets near itself, so the cost stays the same however far apart your groups are. Catch-up is also capped lower, so one slow moment can't snowball.

- CI's double-tap smoke test stamps each tap with its own time, as a phone does, so slow CI frames can't split it (DEC-0063).
- CI's smoke tests run at a pixel ratio of 1, so CI's software WebGL keeps up and previews deploy again (DEC-0063).
- A double tap still switches mode when a slow frame comes between the two taps: taps are timed by when the finger lifted (CTL-13, DEC-0062).
- CI no longer fails when a long sim test runs past 5 s on a slow runner: tests get 30 s (DEC-0060).
- CI's smoke tests fail no more since the flock grew to a thousand sparks, so previews deploy again: the loop and Send tests use `?debug&sparks=100` (DEC-0059).
- Switching to Send at speed: the leader now slows all the way to a stop (it could stay stuck at about 81 px/s), and its followers keep up with it while it slows instead of falling more than 1,000 px behind (DEC-0046, DEC-0047).

### Performance

- Planets per patch of sparks (DEC-0077): flying straight at top speed for four minutes, a sim step stays at 0.55 to 0.74 ms (1,000 sparks, desktop), where per group it reached 35 ms after 40 s over 837 planets. No spark checks more than 11 planets, with sparks spread over 64 km. Each tile's planets are now made once and remembered. A new test guards it.
- Planets per group (DEC-0076): with a group 8,000 px away diagonally, a sim step took 5.5 ms over 290 planets; now 0.37 ms over 6, the same as with the groups side by side (1,000 sparks, desktop). A new test guards it. Measured alongside: the Sharp look (DEC-0075) costs no more than the old look; at 1,000 sparks a frame is about 1 ms of main-thread work on a desktop and the GPU is nearly idle.

- The murmuration about doubles a sim step: 0.20 ms at 300 sparks and 0.77 ms at 1,000 on a desktop (was 0.09 and 0.37), most of it each spark finding its 7 nearest neighbours, within the 4 ms phone budget (PH1.11, DEC-0045, DEC-0047). Each heading's cos and sin is worked out once a step, not once per neighbour, about 10% off. The benchmark job goes red on this commit, as an expected cost.
- Lengths in the sim use `Math.sqrt` instead of `Math.hypot`, which was about 11× slower and differs between engines; a lint rule keeps it out (DEC-0045). A step at 1,000 sparks goes from 0.44 to 0.40 ms on a desktop.
- Planets about double a sim step's cost: 0.10 ms at 300 sparks and 0.40 ms at 1,000 on a desktop (was 0.06 and 0.22), within the 4 ms phone budget (PH1.10). The benchmark job went red on that commit, as an expected cost (DEC-0045).
- The play screen fills no full-screen layer each frame: the star field is small sprites and the slow-motion dim fades the stars instead of covering the screen. The first PH1.1 build drew both full screen and ran under 10 fps on CI's software renderer (PH1.1, PERF-02).

### Tuning
- New `lead.brake` (60 px/s²) and `input.brakeHold` (0.25 s) (DEC-0082).

- New `lead.kick` (2.1 px/s), `lead.orbitRelease` (2 s) and `camera.zoomStart` (4.4) (DEC-0080). `camera.zoomMax` 2.2 → 4.4. Removed `lead.thrust` and `lead.maxThrust`; a tuning panel edit saved on the device for them is ignored.


- New `group.leaveDistance` (1,500 px) and `group.waitBrake` (150 px/s²) (DEC-0078): how far behind a spark is left behind, and how hard it slows to a stop.
- `sim.maxStepsPerFrame` 6 → 4 (DEC-0076): real time is kept down to 30 fps; below that the game slows briefly instead of running ever more steps.

- `send.holdSend` (0.15 s), `send.holdChoose` (1.2 s), `send.stopTapGap` (0.35 s) and `group.splitGap` (50 px), all on the tuning panel (DEC-0072, DEC-0073). `group.cardStart` is gone with the how-many card; `group.gatherReach` now applies only to a group called back or merging.

- `avoid.model` (1 flow, 0 look ahead), `avoid.flowBand` (35 px), `avoid.flowTime` (0.35 s), `avoid.flowResponse` (6 per s) and `avoid.spread` (40 px), all on the tuning panel (DEC-0071). `avoid.brake`, `avoid.urgency` and the look-ahead keys now apply to model 0 only.

- A full swipe pushes 100 px/s (`lead.thrust`, was 140; DEC-0058), so about five full pushes reach the top speed.
- Sparks give planets a wider berth (FLK-82, DEC-0057): `avoid.clearance` 24 px (was 9), `orbit.planetGap` 24 px (was 10), `follow.planetGap` 36 px (was 24), `send.passMargin` 40 px (was 24). Between two planets too close for that, sparks go down the middle of the gap.
- The murmuration and stream (PH1.11, DEC-0047), from UI-001 rev 4 and UI-003 rev 2: `flock.model` 1 (blend), `flock.cellSize` 16 px; `murmur.*` (k 7, alignment 34, turn inertia 0.55, wave damping 5, noise 0.45, own speed 70 px/s, cohesion 1.2, separation 15 px and 900, group pull 0.45, wobble 18, response 3, mill swirl 1.3 and inward 0.25, shape blend 1 s, max push 120 px/s², push kick 7 within 60 px, hit kick 9 within 45 px, waves 1, density radius 7 px); `stream.*` (form 4 s, break 0.8 s, straight below 0.45 rad/s, above 0.3 of top speed, smoothing 2.5 and 3, lead 0.12 s, spacing 0.012 s, width 4 px plus 8 while forming, relative speed ×4, velocity match 4, separation 500, disturbed 0.4, bend brightness 0.6). The planned `flock.murmuration.*` keys became `murmur.*`.
- DEC-0046: new `lead.acceleration` 60 px/s²; `time.slowFactor` 1 (was 0.3); `send.brake` removed. Debug builds: a tuning panel edit saved on the device for `time.slowFactor` still wins until reset.
- Planets and avoidance (PH1.10, DEC-0044), from UI-003 rev 2: `avoid.lookAhead` 110 px, `avoid.lookTime` 1.1 s, `avoid.lookMin` 18 px, `avoid.clearance` 9 px, `avoid.brake` 0.35, `avoid.urgency` 1.6, `avoid.minSpeed` 6 px/s; `rock.pull` 0.45, `rock.pullScale` 180 px/s², `rock.pullRadius` 60 px, `rock.pullSizeExponent` 1, `rock.pullRange` 4 radii, `rock.contactMargin` 2 px, `rock.bounce` 0.35, `rock.contactKeep` 0.7; the field's `field.*` (tile 520 px, chances 0.75 and 0.35, radius 20 plus up to 84 px, gaps, the start planet at (-150, 150), 52 px); `impact.soft` 140 and `impact.hard` 280 px/s for the hit flashes and the heading line's cross. New beyond the mockup: `send.passMargin` 24 px, `send.planetClearance` 80 px, `follow.planetGap` 24 px.
- Send (PH1.9, DEC-0043), from UI-003 rev 2: new keys `send.response` 4 per s, `send.arriveGain` 1.4 per s, `send.arriveRadius` 6 px, `send.leaderMargin` 1.08, `send.brake` 240 px/s², `send.followMargin` 1.05, `input.doubleTapWindow` 250 ms, `input.doubleTapReach` 34 px, `camera.ease` 6 per s, `camera.lockTime` 0.67 s.
- Following (PH1.8, DEC-0042), from UI-003 rev 2 (tuning-reference.md#following-ph18): `follow.behind` 0.18 s, `follow.radius` 16 px, `follow.radiusPerSpark` 5.2 px, `follow.spin` 0.25 rad/s, `follow.gain` 2.2 per s, `follow.matchLeader` 0.9, `follow.response` 5 per s, `follow.speedOverTop` 1.15, `follow.speedExtra` 20 px/s, `avoid.agility` 240 px/s², `flock.count` 100, `flock.startRadius` 60 px, `flock.startX` -30 px, `flock.separationRadius` 9 px, `flock.separation` 150 px/s², `flock.shimmer` 26 px/s² (`shimmerRateX` 1.7, `shimmerRateY` 1.3 rad/s, `shimmerSpread` 0.4), `flock.maxRelativeSpeed` 150 px/s, `flock.surfaceFadeTime` 0.15 s.
- No friction in space: the leader no longer slows while coasting (`lead.drag` 0, was 0.12 per s; CTL-14, DEC-0040). Swipe against your travel to slow down.
- Lead (PH1.7, DEC-0038, DEC-0039): new keys `lead.thrust` 140 px/s, `lead.topSpeed` 420 px/s, `lead.drag` 0.12 per s, `lead.headingHorizon` 1.6 s, `send.safeSpeed` 75 px/s, `camera.zoomMin` 0.22 and `camera.zoomMax` 2.2. Slow motion while a finger is down is now about 30% (`time.slowFactor` 0.3, CTL-19). `flock.maxSpeed` is now the limit for every spark, 500 px/s (was the top speed, 160). Removed: `gravity.full`, `grab.pullRate`, `preview.horizon`, `camera.lookAhead`, `camera.follow`. Debug builds: a tuning panel edit saved on the device for a removed key is ignored; one for `time.slowFactor` or `flock.maxSpeed` still wins until reset.
- New keys (STD-02, DEC-0033): `gravity.full` 180 px/s², `flock.maxSpeed` 160 px/s, `grab.pullRate` 6 per s, `input.swipeDeadZone` 16 px, `input.swipeFullLength` 150 px, `input.swipeFullSnap` 0.9, `input.swipeMinStrength` 0.08, `time.slowEase` 14 per s, `preview.horizon` 2.6 s, `camera.lookAhead` 0.35 s, `camera.follow` 2.2 per s.
- Slow motion while a finger is down is now 8% of real time, was 18% (`time.slowFactor` 0.08, CTL-04, DEC-0032). Debug builds: a tuning panel edit saved on the device still wins until reset.

### Save format
- The leader's `burn` (thrust left on) is replaced by `orbitFree`, the seconds an orbit still lets it go (DEC-0080). Nothing is saved to disk yet.


- The groups table gains each group's **name**, **colour** and the group it is **joining** (`into`), and a count for numbered names (DEC-0072, DEC-0073). Nothing is saved to disk yet (saves come with PH4.5), so there is nothing to migrate.

### Docs

- **PH1 done** (the owner confirmed it on the phone, 2026-12-15): phases.md (status board, PH1.14, PH1.15), DECISIONS.md (DEC-0080, DEC-0082 confirmed), ui-mockups.md (UI-010). Version 0.1.0.
- **Hold to brake** (DEC-0082): controls.md (CTL-21, the Lead gestures), architecture.md (input), simulation.md, modularity.md, tuning-reference.md, ui-mockups.md (UI-010 approved: Hold), phases.md (PH1.15 built), AGENTS.md.
- Mockup **UI-010** (how to stop in Lead, PH1.15) is published; the owner chose Hold: `prototypes/stop-control-mockup.html`, <https://claude.ai/artifact/6YRorNoMbBM6hUjw2cg6sg>.
- **Swipes give a small kick, play starts close in** (DEC-0080, full record; supersedes DEC-0065 and DEC-0069): controls.md (CTL-08, CTL-14, CTL-17, CTL-20), tuning-reference.md, simulation.md, modularity.md, architecture.md, open-questions.md (OQ-26), AGENTS.md.
- **PH1.13 skipped** (DEC-0081): phases.md adds PH1.14 (kicks and zoom) and PH1.15 (a way to stop, mockup first); the PH1 exit checklist's determinism test is waived until saves or replays.


- **Built for a months-long game in a huge open world** (DEC-0079, full record): rules WS-01 to WS-08 in the record; AGENTS.md, performance-budget.md (PERF-11), simulation.md (simulation levels, the `Float32` limit), architecture.md, world.md (WLD-34), development-standards.md (definition of done 10), feature-spec template (World scale).
- **Sparks left far behind stop and wait** (DEC-0078): flock-and-light.md (FLK-14, FLK-70), simulation.md, tuning-reference.md.
- **Planets gathered per patch of sparks** (DEC-0077): simulation.md, modularity.md, performance-budget.md.
- **Planets gathered per group** (DEC-0076): simulation.md, modularity.md, performance-budget.md, tuning-reference.md, architecture.md.

- **How a spark looks** (UI-009, DEC-0075): approved rev 4, Sharp with Opacity 60% and Edge 60%; rendering.md, flock-and-light.md. The sparks were too blurred and blend together; five looks on the real flock (Now, Sharp, Stars, Discs, Aura). The owner liked Sharp best and Aura some: rev 2 keeps those two with sliders mixing five colours (Gold, Rose, Violet, Mint, Sky), rev 3 adds Ringed, a dot inside a ring in a darker or lighter shade of its colour, and rev 4 adds Opacity, Edge and Solid to make sparks more sharply defined. ui-mockups.md.

- **Group markers in Lead too** (DEC-0074): controls.md.

- **Groups you manage are built** (DEC-0073, PH1.12): commands, the Groups system and the view as built, in simulation.md, controls.md (As built), tuning-reference.md, phases.md and the DEC-0072 record.

- **Groups you manage, sent by a hold** (DEC-0072, PH1.12): UI-007 rev 5 approved. Select by taps, send by a hold, choose who goes with a longer hold, double tap a moving group to stop it, floating Split, Merge and Info, markers and names; supersedes DEC-0066. controls.md (CTL-13, CTL-16), flock-and-light.md (FLK-86), tuning-reference.md, glossary.md, ui-mockups.md, phases.md, AGENTS.md.
- **Sparks flow round planets without slowing** (DEC-0071, FLK-82): like water round a rock, instead of bunching against a planet's rim when the flock circles or passes it; measured in the real sim and shown in mockup UI-008 for approval. ui-mockups.md.
- **Groups you manage** (DEC-0070, PH1.12): Split and Info on a tap, a marker on each group, editable names, several groups at once to send or Merge; mockup UI-007 for approval. ui-mockups.md, phases.md.
- **A tap in Lead turns the engine off** (DEC-0069): a new `cut` command; controls.md (CTL-14), simulation.md, architecture.md.
- The owner confirmed that groups merge only where one stops, not as they pass (DEC-0068).
- **How groups are built** (DEC-0068): a Groups system, `send` with a group and count, `join`, sent leaders that wait for their sparks, merging only where a group stops: simulation.md, modularity.md, controls.md, flock-and-light.md (FLK-86), tuning-reference.md (Groups), testing-strategy.md, phases PH1.12 built.
- **Send may have small cards** (DEC-0067, with a full record): the owner chose the Card from UI-006 (rev 2 approved): tap a group to choose how many go; without the card a tap sends everyone. P1 (vision.md) and STD-D01 (development-standards.md) now allow small cards in Send, Lead stays gestures only; controls.md (CTL-01, the Send table), PH1.12, OQ-34.
- **In Send you choose how many go** (DEC-0066), replacing drawing a loop to split a group: PH1.12, controls.md. Mockup **UI-006** for approval (`prototypes/send-amount-mockup.html`): Bar, Card, Drag or Pour, with one or three kinds of spark.
- PH1.11 done: the owner confirmed the orbiting flock and thrust that stays on, on the phone; UI-005 approved.
- **Swipes set the engine's thrust, which stays on** (DEC-0065, with a full record; mockup UI-005): controls.md (CTL-14), tuning-reference.md, ui-mockups.md, simulation.md, rendering.md, open-questions.md (OQ-26), AGENTS.md.
- **Planets make sparks, and the Gloom is a rival swarm** (DEC-0064, with a full record), inspired by Auralux: planets you hold make sparks up to a limit and level up when fed; friendly settlements share theirs; the Gloom expands with its own swarm of dark motes; swarms cancel out by each spark's worth (light, species, age, upgrades); you grow from a few sparks to thousands; Lead and Send don't change. vision.md (where the idea came from, NO-05 clarified), outposts.md (OUT-02, OUT-10, OUT-14, OUT-15), gloom.md (GLM-30 to GLM-34), flock-and-light.md (LGT-30 to LGT-32), species-and-trust.md (SOC-23, SOC-24), world.md (WLD-33), progression.md (PRG-01, PRG-02, PRG-08), glossary.md, PH5 and PH7 marked for re-planning. OQ-23, OQ-24 and OQ-26 partly answered; OQ-32 to OQ-34 added.
- `?debug&sparks=N` for tests (DEC-0059, testing-strategy.md).
- Mockup UI-004 rev 9 approved without its tails (DEC-0058); controls.md, rendering.md, tuning-reference.md and PH1.11 updated. Rev 9 for approval: the speed ring shows where your swipes take you, smaller pushes, bigger sparks, and short tinted tails on the sparks (`prototypes/flock-study-mockup.html`).
- Sparks avoid planets by a larger margin (DEC-0057): FLK-82 (flock-and-light.md), simulation.md, tuning-reference.md, the avoidance contract's new checks (testing-strategy.md).
- Thousands of sparks (4,000) and sparks may cross (DEC-0048): PERF-03 and new rule FLK-07. Mockup **UI-004** (`prototypes/following-mockup.html`): rev 1, Currents, and rev 2, Chains, turned down (DEC-0049, DEC-0050); revs 3 to 5, Following, turned down with the `trail` model (DEC-0051 to DEC-0053); rev 6 was a study of four ways to follow (Swarm, Orbits, Wake, School, `prototypes/flock-study-mockup.html`); the owner chose Orbits (DEC-0054); rev 8, an orbiting plume with its point just behind you and denser patches brighter (DEC-0055), was approved; research notes in research/flocking.md.
- PH1.11 built (DEC-0047): FLK-34, FLK-36 and FLK-61 as built (flock-and-light.md); the blend model, the stream along the leader's trail, new spark state and the `murmur` random stream (simulation.md); the Flocking and Steering contracts (modularity.md); light waves (rendering.md); the tuning reference's murmuration and stream keys; the new tests and benchmark numbers (testing-strategy.md).
- Lead in real time with a heavy rocket (DEC-0046): CTL-13, CTL-14 and CTL-19 (controls.md), the burn in simulation.md and modularity.md, tuning-reference.md, OQ-26 and OQ-28, accessibility.md, AGENTS.md.
- PH1.10 done: the owner confirmed planets and avoidance on the phone.
- How to treat a benchmark that goes red because a step added new work, and `len()` for lengths in the sim (testing-strategy.md, simulation.md SIM-02, DEC-0045).
- PH1.10 built (DEC-0044): Field, Avoidance and Forces in the step order and contract table, collisions in Integrate, the planet field and rock pull (simulation.md, modularity.md, world.md, flock-and-light.md), the heading line's hit, the planets layer (rendering.md), the avoidance contract suite (testing-strategy.md), the tuning reference's new Planets and avoidance section.
- PH1.9 done: the owner confirmed Send on the phone.
- PH1.8 done: the owner confirmed the following flock on the phone. PH1.9 built (DEC-0043): switching mode becomes a command, amending CTL-08; CTL-02 keeps a drag a drag; the group's order (simulation.md, architecture.md input table, the contract table in modularity.md); FLK-81 as built; Send's tuning (tuning-reference.md); "Order" in the glossary.
- PH1.7 done: the owner confirmed Lead on the phone. PH1.8 built (DEC-0042): step order, spark data, steering and flocking models, spatial hash and random streams (simulation.md), the contract table (modularity.md), contract suites and the benchmark (testing-strategy.md, performance-budget.md), current following values (tuning-reference.md).
- Portrait only on phones (DEC-0041, closes OQ-10); a "turn your phone" hint for landscape is planned for PH9.2, mockup first.
- UI-003 approved; rev 2 makes the swipe's length set the push and raises the top speed to about 420 px/s (DEC-0038, closes OQ-28). P2 confirmed: "The flock is the character, and you fly with it" (DEC-0036 accepted).
- Mockup UI-003 (Send and Lead) for approval: `prototypes/send-lead-mockup.html` (PH1.6, DEC-0035).
- The owner answered the scope's control questions. **Send and Lead replace gravity steering** (DEC-0035): P1 becomes "Easy to lead, risky to rush"; controls, flock-and-light (new FLK-80 to FLK-86 for following and avoiding; the grab FLK-40 to FLK-46 removed), information-and-journal (pinch is zoom, cards on long press), onboarding, glossary, tuning-reference and AGENTS.md rewritten; PH1 becomes "Flock travel" with new steps PH1.6 to PH1.13. **The leader is a spark, at first you** (DEC-0036, proposed until the owner confirms the new P2). **Space with planets, one new encounter per ring** (DEC-0037). DEC-0016 and DEC-0032 superseded. Open questions OQ-23 to OQ-31 added. Technical docs carry a banner until the new code lands.
- Scope proposal DEC-0034: travel and meeting become the focus instead of gravity steering (Send and Lead controls, zoom, avoidance, a Gloom species, fighting, per-spark light capacity, upgrades), with questions for the owner. PH1 is paused after PH1.1 until they are answered.
- Recorded the PH1.1 choices (DEC-0033); updated the contract table (modularity.md), commands, step order and a new Preview section (simulation.md), the Input section (architecture.md), a Play screen section (rendering.md), the tuning reference's PH1.1 keys and current values, controls.md, and PH1.1 and PH1.4 in phases.md.
- UI-002 approved with the recommended options (Thread, Dots, Dim world, pull chevrons while aiming), with a slower flock (top speed about 160 px/s, gravity about 180 px/s², impact limits about 55 and 105 px/s) and slow motion about 8% (DEC-0032). UI-002 rev 2 shows them, with a speed slider. Updated controls, tuning reference, flock and light, glossary, mockup registry, PH1.0 and AGENTS.md.
- PH1 started. Mockup UI-002 (swipe, slow motion and preview, PH1.0) is published and awaiting the owner's approval: `prototypes/swipe-preview-mockup.html`, <https://claude.ai/artifact/Kt16pFAHiA1ZiR1ATQutDE>. Added to the mockup registry; the danger tint stays a separate mockup before PH2.2.
- The official test device is the iPhone 17 (DEC-0031, closes OQ-05); added RISK-10 (the test phone is faster than the target phone). The owner confirmed the PH0 gate: PH0 is done.

## 0.0.1 (2026-12-06): PH0 Setup

### Added

- Docs check (PH0.6): `npm run docs:check`, part of `npm run check` and CI, fails on a doc without its header, a decision log out of order or with an unknown status, a supersede that points nowhere, a decision record out of step with its log line or the records index, a `DEC-nnnn` or `OQ-nn` that doesn't exist (in docs, code or tests), a relative link to a missing file or heading, or a changelog without an Unreleased section (DEC-0030). No visible change.

- CI and preview builds (PH0.5): every push is type checked, linted, format checked, tested (unit, contract, knockout and Playwright smoke tests) and built, and the bundle is checked against the 500 KB budget (PERF-06, `npm run size`; 174 KB now). If it passes, the build is published to GitHub Pages: `/kindred-light/` lists the builds, `/main/` is main, `/b/<branch>/` each branch (DEC-0028). Tuning panel edits are now kept per build, so one preview's edits never change another's.
- Simulation skeleton (PH0.4): the game loop now steps a real simulation pipeline. Systems declare contracts (what they read, own, consume and emit), the step order is checked whenever it is built or a system is switched off (MOD-08), events pass between systems through a typed-array buffer, render and UI read through queries (MOD-06), and debug invariants run after every system in the dev server and with `?debug` (MOD-09). Shared contract suites (MOD-04) and knockout runs (MOD-07) are in place and wait for the first systems (DEC-0026). No visible change: the pipeline has no systems yet.
- Game loop (PH0.3): the screen now redraws every frame, and the simulation runs at a fixed 120 steps a second underneath it, with at most 6 catch-up steps per frame; slow time (CTL-04) and pause (TEC-12) are supported, and nothing runs while the app is in the background (TEC-10, TEC-11, DEC-0025). No visible change for players: the simulation is still empty.
- `src/config/tuning.ts` (STD-02): every gameplay number with its range, unit and rule ID. Starts with `sim.hz`, `sim.maxStepsPerFrame` and `time.slowFactor`.
- Developer tools with `?debug` (STD-07): a performance overlay (fps, frame, sim and render time with peaks, steps per frame, draw calls, tick, time scale, dropped time; over-budget numbers in red), and a **Tune** panel generated from the tuning file, with Slow time and Pause switches. Panel edits apply live and are kept on the device. The display check's dot now circles once every 4 sim seconds. The tools download only with `?debug`.
- `npm run screenshot` also captures the tuning panel open.
- Full-screen canvas (PH0.2): PixiJS 8.23.0, WebGL, follows rotation, window resizes and mobile toolbars, draws at the device pixel ratio capped at 2 (REN-02, REN-08). Add `?debug` to the URL for a developer test pattern showing the size and resolution in use. No visible change for players: the screen is still black (DEC-0024).
- `npm run screenshot`: builds the game and saves phone-sized portrait and landscape screenshots, so dev sessions can check what the screen looks like (PH0.2).
- Project setup (PH0.1): Vite, TypeScript (strict), ESLint, Prettier, Vitest and Playwright, with `npm run check` running type check, lint, format check, unit tests and build. The sim import-boundary rule (STD-01, TEC-01, SIM-01, STD-03) is enforced by ESLint and by a DOM-free type check of `src/sim`, and a test proves the lint rules fire. A Playwright smoke test boots the built app in a phone viewport. No visible change yet: the page is black (DEC-0023).

### Docs

- Confirmed the docs workflow for commits straight to `main` (PH0.6, DEC-0030): added "Landing a step on main" to workflow.md (what the machine checks, what each step's hand-over gives the owner) and the one-time GitHub Pages setting; added step 7 "Check it" to the docs README's change steps; noted the check in STD-10 and AGENTS.md; gave the decision records index its header; moved a note out of DEC-0017's status cell; marked PH0.6 done. The first preview deploys are live, so PH0.5 is done and PH0 is at its gate.

- Work is now committed straight to `main`, without feature branches or PRs by default; CI checks every push and the owner reviews each step on the `main` preview (DEC-0029). Updated workflow.md, STD-11 and STD-16, PH0.6 and OQ-15.
- Recorded the CI and preview layout for PH0.5 (DEC-0028); added the preview URLs to workflow.md and the README, SAV-09 (the world save is scoped by build path) to save-system.md, and when the sim benchmark joins CI to testing-strategy.md.
- Hosting for preview and release builds is GitHub Pages (DEC-0027, closes OQ-08); updated PH0.5 and the workflow's CI steps.
- Recorded the system skeleton choices for PH0.4 (DEC-0026), including how events reach systems that run earlier in the step; added "How the skeleton implements this" to modularity.md; updated the Events section of simulation.md, the folder layout and loop notes in architecture.md, and the contract and knockout sections of testing-strategy.md; marked PH0.4 done.
- Recorded the loop and tuning choices for PH0.3 (DEC-0025); added REN-09 (load PixiJS object types before creating the renderer); loop notes in architecture.md; overlay notes in rendering.md and performance-budget.md; filled in `sim.maxStepsPerFrame` and the "Current" values in tuning-reference.md; marked PH0.3 done.
- Recorded the canvas choices for PH0.2 (DEC-0024); added REN-08 and a Display section to rendering.md; marked PH0.2 done.
- Recorded the tooling choices for PH0.1 (DEC-0023); marked PH0.1 done and PH0 in progress; noted the second sim boundary check in TEC-01; added development commands to the README.

- Accepted meeting settlements from orbit (DEC-0020): no landing on populated rocks; give or attack from orbit; attacking destroys the residents and makes **Bound** sparks from the light left over; fight the Gloom from orbit; orbiting a friendly settlement heals; a joining settlement brings everyone and its rock becomes your outpost; any empty rock can be resettled. Strays are found only by going to look, befrienders stay and raise trust, settlers make a small outpost (DEC-0021). Ring 4 gets deep wells (DEC-0022). Rewrote species-and-trust, gloom, controls, outposts and related docs ("take" is now "attack"); closed OQ-17 to OQ-21; added OQ-22.
- Added the command to start each development session to the README.
- Added rock pull: every rock gently draws sparks in, so they can land, orbit or slingshot; the preview includes it (WLD-40 to WLD-44, DEC-0017). The owner approved mockup UI-001 rev 4. Ring 4's rule is reopened (OQ-18).
- Accepted: a hold that starts on a rock is give/take, a hold that starts on sparks is a grab (CTL-11, DEC-0018; closes OQ-16).
- Added strays: sparks on their own fly until they land or orbit, then choose for themselves to befriend or be attacked at settlements, settle empty rocks, or fight the Gloom or be picked off (FLK-70 to FLK-76, SOC-25, SOC-26, GLM-15, OUT-07, WLD-32, Strays system and `StrayChoiceModel`; DEC-0019).
- Proposed: meeting settlements from orbit, with give or attack and fighting the Gloom from orbit; no landing on populated rocks (SOC-50 to SOC-55, CTL-12, DEC-0020). Added OQ-17 (reworded) and OQ-18 to OQ-21.
- Changed the flock (DEC-0016, supersedes DEC-0013): much slower; a swipe pulls the sparks near where it starts, holding first grabs more, the pull spreads through touching sparks and each spark keeps its pull, so groups can go different ways and parts can be left behind; the flock is a murmuration that forms a stream on straight travel. Rewrote FLK rules (FLK-01 to FLK-06, FLK-30 to FLK-36, FLK-40 to FLK-46, FLK-50 to FLK-53, FLK-60 to FLK-65), controls (CTL-04, CTL-08, CTL-10, proposed CTL-11), tuning numbers, simulation models (`GrabModel`, groups), contract tests and PH1 steps. Added OQ-16 and OQ-17. The owner approved mockup UI-001 rev 3, and its values are the starting numbers.
- Added flocking research ([research/flocking.md](research/flocking.md)) and a proposed murmuration flocking model beside the baseline, with guarantees that keep control predictable (FLK-20 to FLK-36, DEC-0013, proposed).
- Added [technical/modularity.md](technical/modularity.md): system contracts, single writers, swappable models with contract tests, knockout tests, per-system save sections and a safe change path (DEC-0014).
- Added the mockup-before-build rule and mockup registry ([design/ui-mockups.md](design/ui-mockups.md), STD-17, DEC-0015); marked mockup steps in the phases; added PH0.4 (system skeleton) and PH1.0/PH1.2b (flock look mockup, murmuration model).
- Created the documentation set from the design document "Flock: game design and development plan" (2026-12-06): vision and pillars, one design doc per system, technical architecture, development standards, workflow, playtesting, roadmap with milestones and phases, long-term backlog, decision log, open questions, glossary and sources. (DEC-0010)
- Recorded initial decisions DEC-0001 to DEC-0012; DEC-0009 to DEC-0012 are proposed and await the owner.
- Added `AGENTS.md` and `CLAUDE.md` so AI-assisted sessions follow the project rules.
