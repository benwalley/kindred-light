---
title: Starting numbers (tuning reference)
status: living
owner: Lead developer
last_updated: 2026-12-31
decisions: [DEC-0016, DEC-0017, DEC-0022, DEC-0025, DEC-0032, DEC-0033, DEC-0035, DEC-0038, DEC-0039, DEC-0040, DEC-0042, DEC-0043, DEC-0044, DEC-0046, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0057, DEC-0058, DEC-0061, DEC-0065, DEC-0068, DEC-0071, DEC-0072, DEC-0073, DEC-0076, DEC-0078, DEC-0080, DEC-0082, DEC-0083, DEC-0084, DEC-0085, DEC-0086, DEC-0089, DEC-0090, DEC-0094, DEC-0095, DEC-0098, DEC-0104, DEC-0105, DEC-0107, DEC-0111, DEC-0113, DEC-0115, DEC-0116, DEC-0117, DEC-0118, DEC-0122, DEC-0126, DEC-0129, DEC-0130, DEC-0131, DEC-0132, DEC-0150, DEC-0151, DEC-0153, DEC-0154]
---

# Starting numbers

Every gameplay number lives in `src/config/tuning.ts` and on the hidden debug tuning panel ([STD-02](../process/development-standards.md)). This page lists the **starting values** from the design. The tuning file exists since PH0.3 (DEC-0025) and each key is added by the step that first uses it; for keys already there, the file is the source of truth; when values change there, update the "Current" column here at each phase gate (or generate this table from the tuning file, see [EP-041](../roadmap/backlog.md)).

Units: px are CSS pixels at the reference zoom; s is simulation seconds.

## Controls

> **Changed (DEC-0035, DEC-0039):** the gravity controls' values (gravity, grab, preview, the follow camera) were removed from `tuning.ts` when PH1.7 built Lead; they are listed below for history. New values come from mockup UI-003 rev 2.

| Key | Meaning | Start | Current | Source |
|---|---|---|---|---|
| `lead.topSpeed` | The leader's top speed in Lead | about 420 px/s | 420 | DEC-0038, UI-003 rev 2 |
| `lead.kick` | Speed a full-length swipe adds at once, then nothing more (CTL-14) | about 83 full swipes to top speed | 5.1 px/s (DEC-0113; was 2.1, about 200 swipes; before that thrust that stayed on: `lead.thrust` 25 px/s², `lead.maxThrust` 125 px/s², DEC-0065) | DEC-0080, DEC-0113 |
| `lead.brake` | How hard holding a finger still slows the leader in Lead (CTL-21) | the heavy rocket | 60 px/s² (from 60 px/s to a stop in 1 s) | DEC-0082, UI-010 |
| `lead.acceleration` | The leader's engine in Send: the hardest it slows and stops (CTL-13, CTL-15) | a heavy rocket | 60 px/s² (top speed to a stop in 7 s) | DEC-0046, DEC-0065 |
| `input.swipeDeadZone`, `input.swipeFullLength`, `input.swipeFullSnap`, `input.swipeMinStrength` | The swipe-length curve, now for kicks (CTL-02, CTL-14) | 16 px, 150 px, 0.9, 0.08 | 16, 150, 0.9, 0.08 | Fall prototype, DEC-0038 |
| `input.brakeHold` | In Lead, a finger held still this long brakes (CTL-21) | a moment | 0.25 s | DEC-0082, UI-010 |
| `lead.drag` | Friction while coasting: none, there is no friction in space | 0 (UI-003: 0.12) | 0 | DEC-0040 |
| `lead.orbitReach`, `lead.orbitAltitude`, `lead.orbitResponse`, `lead.orbitThrust`, `lead.orbitCatch` | A slow leader near a planet is held in orbit instead of resting on it (CTL-20): caught within the reach of the surface when slower than catch × the orbit's speed, it orbits at the altitude, its velocity turning at the response, with at most the thrust | 48 px, 24 px, 2 per s, 120 px/s², 1.3 | 48, 24, 2, 120, 1.3 (about 45 px/s round the start planet) | DEC-0061 |
| `lead.orbitRelease` | After a swipe, a planet's orbit lets the leader go for this long (CTL-20) | a couple of seconds | 2 s | DEC-0080 |
| `lead.headingHorizon` | How far ahead the heading line looks | 1.6 s | 1.6 | UI-003, DEC-0039 |
| `time.slowFactor` | Time scale while a finger is down in Lead (CTL-19) | 1: time never slows (was about 0.3, DEC-0038) | 1 | DEC-0046 |
| `time.slowEase` | How fast time eases into and out of slow motion (reduced motion snaps) | 14 per s (Fall: 16) | 14 | UI-002, DEC-0033 |
| `flock.maxSpeed` | No spark goes faster; above `lead.topSpeed` so followers can catch up | about 500 px/s (UI-003: top × 1.15 + 20) | 500 | DEC-0039 |
| `send.safeSpeed` | Speed of a sent group; below it avoidance always succeeds (FLK-83). The speed ring's tick in Lead | about 75 px/s | 75 | UI-003 |
| `avoid.lookAhead` | How far ahead a spark can look (FLK-82); see [Planets and avoidance](#planets-and-avoidance-ph110) | about 110 px | 110 | UI-003 |
| `avoid.agility` | How fast a spark can turn away (FLK-82); also the follow model's and the sent leader's steering limit | about 240 px/s² | 240 | UI-003 |
| `input.doubleTapWindow`, `input.doubleTapReach` | A second tap within this time and this distance is a double tap; a single tap in Send waits this long (CTL-13) | about 250 ms, 34 px | 250, 34 | DEC-0035, UI-003, DEC-0043 |
| `send.response`, `send.arriveGain` | How fast the sent leader's velocity turns to the wanted one; slowing on arrival, per px still to go (FLK-81) | 4 per s, 1.4 per s | 4, 1.4 | UI-003, DEC-0043 |
| `send.arriveRadius` | The leader has arrived this close: the destination marker goes | 6 px | 6 | UI-003, DEC-0043 |
| `send.leaderMargin` | In Send the leader's speed is held under the safe speed × this; above it, it slows at `lead.acceleration` and no faster (`send.brake`, 240 px/s² on top of its agility, was removed, DEC-0046) | 1.08 | 1.08 | UI-003, DEC-0043, DEC-0046 |
| `send.followMargin` | In Send a follower wants no more than the safe speed × this (CTL-15) | 1.05 | 1.05 | UI-003, DEC-0043 |
| `camera.ease`, `camera.lockTime` | How fast the camera glides back to the leader (on switching to Lead, or the edge arrow); after a switch to Lead it locks on within this | 6 per s, 0.67 s | 6, 0.67 | UI-003, DEC-0043 |
| `camera.zoomMin`, `camera.zoomMax` | Farthest and closest zoom (CTL-17) | about 0.22 and 2.2 | 0.22, 4.4 (closest doubled, DEC-0080) | UI-003, DEC-0080 |
| `map.on` | The map: pinch out past `camera.zoomMin` (PH4.6) | 1 | 1 | DEC-0126 |
| `map.zoomMin` | How far the map zooms out | 0.007× | 0.007× | UI-020 |
| `map.from`, `map.full` | The map starts to take over; all map | 0.16×, 0.06× | 0.16×, 0.06× | UI-020 |
| `map.marks`, `map.markLight` | How big and bright the marks and words are | 1×, 0.9 | 1×, 0.9 | INF-07, UI-020 |
| `map.lift` | The faint blue lift of the ground you have seen | 0.05 | 0.05 | UI-020 |
| `map.together` | Sparks waiting this close on screen share a mark | 36 px | 36 px | UI-020 |
| `map.fly`, `map.backZoom`, `map.showZoom` | Flights: how long; Back to you's zoom; Show's zoom | 1.6 s, 1.1×, 0.6× | 1.6 s, 1.1×, 0.6× | UI-020 |
| `camera.zoomStart` | Zoom when play starts (CTL-17): close in, on your one spark | the closest zoom | 4.4 | DEC-0080 |
| `camera.flingFriction`, `camera.flingMin`, `camera.flingMax`, `camera.flingStop`, `camera.flingWindow` | A pan in Send lifted while moving slides on (CTL-22): how fast it slows; the slowest lift that slides; the fastest start; when it ends; how long before lifting the finger's speed is read | 3 per s, 150 px/s, 5,000 px/s, 20 px/s, 0.08 s | 3, 150, 5000, 20, 0.08 | DEC-0117 |
| `rock.pull` | Planet pull, as in UI-001 rev 4 (WLD-40); see [Planets and avoidance](#planets-and-avoidance-ph110) | 0.45 | 0.45 | UI-003 |

Old controls, removed from `tuning.ts` by DEC-0039:

| Key | Meaning | Last value | Source |
|---|---|---|---|
| `gravity.full` | Gravity at full swipe strength | 180 px/s² (Fall: 850; UI-001: 240) | DEC-0032, UI-002 rev 2 |
| `flock.maxSpeed` (old meaning) | Top speed per spark | 160 px/s (Fall: 750; UI-001: 210); now the limit for every spark, above | DEC-0032, UI-002 rev 2 |
| `grab.reachQuick`, `grab.reachHeld`, `grab.growTime` | Grab reach (FLK-41, CTL-10); never built | 35 px, 260 px, 1 s | UI-001 rev 3 |
| `grab.pullRate` | How fast a held spark's own pull turned to a new swipe (FLK-43) | 6 per s | UI-002, DEC-0033 |
| `preview.horizon` | How far ahead the gravity preview looked | 2.6 s | UI-002, DEC-0033 |
| `camera.lookAhead`, `camera.follow` | The follow camera's look-ahead and catch-up | 0.35 s, 2.2 per s | UI-001, DEC-0033 |
| `time.slowFactor` (old value) | Slow motion while a finger was down | 0.08 (Fall: 0.18) | DEC-0032 |

## Following (PH1.8)

Starting values for the follow model (FLK-80), from the approved mockup UI-003 rev 2 (`prototypes/send-lead-mockup.html`, `step()`), built in PH1.8 (DEC-0042). Each follower steers toward its own place in a slowly turning swarm just behind the leader, plus most of the leader's velocity, and turns no faster than its agility. The stream along the leader's trail in the same code is PH1.11 (FLK-60).

| Key | Meaning | Start | Current |
|---|---|---|---|
| `follow.behind` | The swarm's centre sits this far behind the leader, as seconds of its velocity | 0.18 s | 0.18 s |
| `follow.radius`, `follow.radiusPerSpark` | Swarm radius: `radius` + `radiusPerSpark` × √(followers + 1); each spark keeps a place at a random share of it (share = random^0.7) | 16 px, 5.2 px | 16 px, 5.2 px |
| `follow.spin` | How fast the places turn round the swarm's centre | 0.25 rad/s | 0.25 rad/s |
| `follow.gain` | Wanted velocity per px from its place | 2.2 per s | 2.2 per s |
| `follow.matchLeader` | Share of the leader's velocity added to the wanted velocity | 0.9 | 0.9 |
| `follow.response` | How fast velocity turns to the wanted velocity | 5 per s | 5 per s |
| `follow.speedOverTop`, `follow.speedExtra` | Wanted speed limit in Lead: the leader's top speed × `speedOverTop` + `speedExtra` (`flock.maxSpeed` is the hard cap, 500) | 1.15, 20 px/s (about 500 px/s) | 1.15, 20 px/s |
| `avoid.agility` | Also caps the follower's steering acceleration (Controls, above) | 240 px/s² | 240 px/s² |
| `flock.separationRadius`, `flock.separation` | Crowd model: push apart when closer than the radius, falling to 0 at it (UI-001's values are in the Flock table). Until PH1.11 the radius was also the spatial hash's cell size (now `flock.cellSize`) | 9 px, 150 px/s² | 9 px, 150 px/s² |
| `flock.shimmer` | Crowd model: a little seeded wobble per spark so the swarm never looks frozen | 26 px/s² | 26 px/s² |
| `flock.shimmerRateX`, `flock.shimmerRateY`, `flock.shimmerSpread` | The shimmer's pace sideways and up-down, and how much each spark's pace differs | 1.7, 1.3 rad/s, 0.4 | 1.7, 1.3 rad/s, 0.4 |
| `flock.maxRelativeSpeed` | Flocking can't push a spark faster than this against its group's mean (FLK-21); ×4 at full stream from PH1.11 | 150 px/s | 150 px/s |
| `flock.surfaceFadeTime` | Flocking fades out below this time to contact (FLK-22); surfaces from PH1.10 | 0.15 s | 0.15 s |
| `flock.count` | Sparks in the PH1 test, the leader included; read when a world is made | 100 (UI-003 used 90) | 100 |
| `flock.startRadius`, `flock.startX` | A new world scatters the followers over a disc this wide, centred this far from the leader along x (seeded) | 60 px, -30 px | 60 px, -30 px |

## Planets and avoidance (PH1.10)

Built in PH1.10 (DEC-0044) from the approved mockup UI-003 rev 2 (`prototypes/send-lead-mockup.html`: `pull()`, `avoid()`, `collide()`, `tilePlanets()`), plus three numbers the mockup didn't need, marked *new*, that make every send arrive.

| Key | Meaning | Start | Current |
|---|---|---|---|
| `avoid.model` *new* | How sparks get round planets: 0 `lookAhead` (look ahead, turn away, brake; UI-003), 1 `flow` (bend along, speed kept; UI-008) (FLK-82, DEC-0071) | — | 1 |
| `avoid.flowBand`, `avoid.flowTime` *new* | Flow: a spark starts bending round a planet `flowBand` plus `flowTime` of its speed beyond the clearance; low hugs the planet, high parts wide (DEC-0071, chosen in UI-008) | about 35 px | 35 px, 0.35 s |
| `avoid.flowResponse` *new* | Flow: how fast a spark turns its velocity to the bent one, per second, up to its agility | — | 6 |
| `avoid.spread` *new* | Flow: flock places on a planet spread over this band beyond the planet gap, instead of stacked on the rim (DEC-0071) | — | 40 px |
| `avoid.lookAhead`, `avoid.lookTime`, `avoid.lookMin` | Look ahead (model 0): a spark looks `lookTime` of its speed ahead plus `lookMin`, up to `lookAhead` (FLK-82) | 110 px, 1.1 s, 18 px | 110 px, 1.1 s, 18 px |
| `avoid.clearance` | It steers to pass a planet at least this far from its surface; it passes almost exactly this far out (DEC-0057) | 9 px | 24 px |
| `avoid.brake` | Look ahead (model 0): share of the turn away that is braking, against the sideways part; flow never brakes | 0.35 | 0.35 |
| `avoid.urgency` | Look ahead (model 0): how fast the turn grows to full agility as the planet nears | 1.6 | 1.6 |
| `avoid.minSpeed` | Slower than this a spark is milling and doesn't look | 6 px/s | 6 px/s |
| `rock.pull`, `rock.pullScale`, `rock.pullRadius`, `rock.pullSizeExponent`, `rock.pullRange` | Pull = pull × pullScale × (r / pullRadius)^exponent × (r / d)², fading linearly from the surface to 0 at pullRange radii (WLD-40). UI-003 uses exponent 1, UI-001 rev 4 had 0.5 | 0.45, 180 px/s², 60 px, 1, 4 radii | 0.45, 180 px/s², 60 px, 1, 4 radii |
| `rock.contactMargin` | A spark touches a planet this far outside its surface (its own size) | 2 px | 2 px |
| `rock.bounce`, `rock.contactKeep` | A touch sends back this share of the speed into the surface, then the spark keeps this share of its velocity | 0.35, 0.7 | 0.35, 0.7 |
| `impact.soft`, `impact.hard` | A hit past `soft` shows amber and knocks the spark loose, past `hard` red and costs light (flash, ring, the heading line's cross; PH2.2, DEC-0089) | about 140, 280 px/s | 140, 280 px/s |
| `field.layout` | Planets (MOD-03): 0 the PH1 test field (tiles), 1 the rings (PH4.2, DEC-0111) | 1 | 1 (PH4.2) |
| `field.screen`, `field.band`, `field.homeClear` | The world's scale (px per screen: ring edges are in screens, content/rings); the band rings mix over (GEN-03); nothing but the start planet this close to home (DEC-0110) | 1,300 px, 1.5 screens, 1.5 screens | 1,300 px, 1.5, 1.5 (UI-016 rev 2) |
| `field.spacing`, `field.outerSpacing`, `field.planetChance`, `field.cellInset` | Planets about this far apart: one planet cell this wide each (ring 3 on × outerSpacing), holding a planet by the chance, this share in from each side | 3.6 screens, 1.15, 0.85, 0.15 | 3.6 screens (Very far), 1.15, 0.85, 0.15 |
| `field.ring1MinRadius` … `field.ring3RadiusRange` | Grows: each ring's planets are its smallest plus up to its range (small ones commoner) | 16 + 40, 24 + 72, 44 + 96 px | the same (UI-016 Grows) |
| `field.groupChance`, `field.groupPairChance`, `field.companionSize`, `field.companionSizeRange`, `field.companionGap`, `field.companionGapRange` | Groups: chance a planet has companions, of one rather than two; their size (× its radius) and gap (surface to surface) | 0.12, 0.6, 0.45 + 0.5, 120 + 300 px | 0.12 (Rare), 0.6, 0.45 + 0.5, 120 + 300 px |
| `field.outerGap` | Across a band, an outer ring's planet gives way to an inner ring's within this | 300 px | 300 px |
| `field.rockFieldChance`, `field.rockFieldRadius`, `field.rockFieldRadiusRange`, `field.rockFieldMinRocks`, `field.rockFieldRocksRange`, `field.rockFieldClear` | Rock fields: chance per rock cell (spacing wide), radius, rocks in it, how far from any planet | 0.22, 180 + 320 px, 12 + 26, 220 px | 0.22 (Some), 180 + 320 px, 12 + 26, 220 px |
| `field.rockMinRadius`, `field.rockRadiusRange`, `field.rockGrowRing2`, `field.rockGrowRing3`, `field.rockGap` | Rocks: smallest plus up to range (× 1.3 in ring 2, × 1.6 from ring 3), kept this far apart | 4 + 11 px, 1.3, 1.6, 16 px | the same (UI-016 rev 2) |
| `field.tileSize`, `field.firstChance`, `field.secondChance` | The PH1 test field: a planet per 520 px tile by the first chance, a second by the second | 520 px, 0.75, 0.35 | 520 px, 0.75, 0.35 |
| `field.minRadius`, `field.radiusRange`, `field.gap` | Planet size: min plus up to range (small ones commoner); planets in a tile keep this gap | 20 px, 84 px, 40 px | 20 px, 84 px, 40 px |
| `field.clearStart` | No tile planet within this (plus its radius) of the start | 300 px | 300 px |
| `field.startPlanetX`, `field.startPlanetY`, `field.startPlanetRadius`, `field.startPlanetGap` | The warm planet near the start (where home goes in PH4.4); 0 radius leaves it out | -150, 150, 52 px, 60 px | -150, 150, 52 px, 60 px |
| `send.passMargin` *new* | A sent leader aims to pass a planet in its way this far from its surface; keep it above `avoid.clearance` or sends can stall (DEC-0057) | 24 px | 40 px |
| `send.planetClearance` *new* | A tap on or near a planet sends the group this far clear of its surface | 80 px | 80 px |
| `follow.planetGap` *new* | A follower's place on or near a planet moves this far clear of it (DEC-0057) | 24 px | 36 px |

## Flock

Starting values below come from the approved flock mockup [UI-001 rev 3 and rev 4](ui-mockups.md#registry) (DEC-0016, DEC-0017).

| Key | Meaning | Start | Current |
|---|---|---|---|
| `flock.model` | The look: 0 `crowd`, 1 `blend`, 2 `orbits` (`orbit` steering with `drift` flocking; `murmurationOnly` and `leadStream` not built) | `blend` | 2, `orbits` (DEC-0056) |
| `flock.count` | Sparks in the PH1 test, the leader included (PERF-03) | 100 | 1,000, up to 4,000 (DEC-0056) |
| `flock.cellSize` | The spatial hash's cell width | — | 16 px (PH1.11) |
| `grab.spreadRate`, `grab.spreadDistance`, `grab.spreadKeep` | The pull spreading through touching sparks (FLK-42); removed with the grab (DEC-0035), never built | 1.2 per s, 24 px, 0.97 | — |
| `group.linkDistance` | Neighbors closer than this are in the same group (FLK-44) | 30 px, +28 px at full stream | — |
| `group.cohesion` | Pull toward the group's center (FLK-44) | 0.45 per s², fades 70% while streaming | — |
| `group.leftBehindGap` | Distance beyond the main group's edge that counts as left behind (FLK-45) | 110 px | — |
| `group.regatherPull` | Pull drawing small nearby stragglers back (FLK-45) | 90 px/s² | — |
| `flock.maxRelativeSpeed` | Cap on speed relative to group mean (FLK-21) | about 150 px/s, ×4 at full stream | 150 px/s (PH1.8) |
| `flock.surfaceFadeTime` | Time-to-contact below which flocking fades out (FLK-22) | about 0.15 s | 0.15 s (PH1.8) |
| `murmur.k`, `murmur.searchRings` | Topological neighbors (FLK-30), and how many rings of cells the search may look through | 7 (test 5–8) | 7, 4 rings (PH1.11; was `flock.murmuration.k`) |
| `murmur.turnInertia` | Heading inertia (FLK-31) | 0.55 (mockup scale) | 0.55 |
| `murmur.alignment` | How hard neighbours' headings turn a spark (FLK-31); doubled while flowing | — | 34 per s² |
| `murmur.waveDamping` | How fast light waves fade (FLK-32) | 5 per s | 5 per s |
| `murmur.waves` | Light waves' brightness and stretch, full at a turn of 4 rad/s (FLK-32; was `waveBrightness`) | full at 4 rad/s | 1 (40% with reduced motion) |
| `murmur.noise` | Heading noise (FLK-33) | 0.45 (mockup scale) | 0.45 |
| `murmur.wobble` | The wobble's size (FLK-33) | — | 18 px/s |
| `murmur.selfSpeed` | Murmuration's own motion inside the group (FLK-30 to FLK-34) | about 70 px/s | 70 px/s |
| `murmur.cohesion`, `murmur.groupPull` | Pull towards the neighbours' centre and towards the followers' centre | 0.45 per s² group pull | 1.2, 0.45 per s |
| `murmur.separationRadius`, `murmur.separation` | Push apart when closer; the radius is 60% narrower at full stream | radius 15 px, 6 px at full stream | 15 px, 900 px/s |
| `murmur.response` | How fast a spark's velocity against the followers' mean turns to what the murmuration wants | — | 3 per s |
| `murmur.millSwirl`, `murmur.millInward` | While milling: swirl round the centre (× the own speed) and pull in (FLK-34) | — | 1.3, 0.25 per s |
| `murmur.stateBlendTime` | Mill / swarm / flowing blend time (FLK-34) | about 1 s | 1 s |
| `murmur.maxAccel` | The murmuration's push never exceeds this, so avoidance wins (FLK-83) | — | 120 px/s² |
| `murmur.swipeKick`, `murmur.swipeReach` | A push kicks the turn rate of followers this near the leader, by up to this (FLK-32) | — | 7 rad/s, 60 px |
| `murmur.disturbKick`, `murmur.disturbReach` | A hit past `impact.soft` kicks the turn rate of followers this near it (FLK-36) | — | 9 rad/s, 45 px |
| `murmur.densityRadius` | Neighbours this close count towards the glow's dimming (FLK-64) | — | 7 px |
| `flock.densityTarget` | Glow coverage of flock area (FLK-35) | 0.30–0.40 | — (checked by eye) |
| `stream.formTime` | Seconds of straight travel to a full stream (FLK-60) | 4 s | 4 s |
| `stream.breakTime` | Seconds to fall back to murmuration when turning (FLK-60) | 0.8 s | 0.8 s |
| `stream.straightTurnRate` | Smoothed turn rate below which travel counts as straight (FLK-60) | 0.45 rad/s | 0.45 rad/s |
| `stream.minSpeed` | Share of top speed needed to stream (FLK-60) | 0.3 | 0.3 |
| `stream.smoothing`, `stream.turnSmoothing` | How fast the smoothed velocity and the bend rate follow (FLK-60) | — | 2.5, 3 per s |
| `stream.lead`, `stream.spacing` | A streaming follower's point on the leader's trail: this many seconds back, plus this per rank (FLK-61; replaces `stream.squeeze` and `stream.follow`) | gap about 5.5 px | 0.12 s, 0.012 s |
| `stream.width`, `stream.widthLoose` | Side-to-side offset by the spark's `lateral` number, plus more while forming (FLK-61) | ±3.5 px | 4 px, +8 px |
| `stream.separation`, `stream.matchVelocity` | In the stream: keeping apart, and matching the neighbours' velocity (FLK-61) | — | 500 px/s, 4 per s |
| `stream.relativeSpeedScale` | FLK-21's cap at full stream, × | 4 | 4 |
| `stream.disturbed` | Stream factor kept after a disturbance (FLK-65; was `stream.disturbKeep`) | 0.4 | 0.4 |
| `stream.bendBrightness` | Light per rad/s of bend in the stream (FLK-63) | — | 0.6 |
| Glow dimming | Per close neighbour and at full stream (FLK-64); fixed in `play-scene.ts` for now (was `render.densityDim`) | 0.3 | 0.3, 0.3 |
| `rock.pull` | Pull at the surface of a 60 px rock, as a share of 180 px/s² (the old `gravity.full`, WLD-40). UI-003: pull = `rock.pull` × 180 × (r / 60) × (r / d)², fading linearly to zero at 4 radii | 0.45 (UI-001 rev 4, UI-003) | 0.45 (PH1.10) |
| `rock.pullSizeExponent` | How pull grows with rock radius (surface pull × (r / 60)^n) | 0.5 (UI-001 rev 4) | 1, as UI-003 (PH1.10) |
| `rock.pullRange` | Pull fades to zero at this many radii (WLD-40); UI-001 rev 4 faded from 3, UI-003 from the surface | 3–4 radii | 4, from the surface (PH1.10) |
| `settlement.resettleTime` | Play time near an empty rock before new residents arrive (SOC-57) | TBD in PH6 | — |
| `stray.*` | Stray travel rate outside the active radius and choice weights per species (FLK-70 to FLK-74) | TBD in PH5–PH7 | — |
| `sim.hz` | Fixed simulation rate | 120 | 120 (fixed) |
| `sim.maxStepsPerFrame` | Cap on catch-up steps (TEC-11) | 4 (keeps real time down to 30 fps, so a slow frame can't snowball; DEC-0025, DEC-0076) | 4 |
| `flock.count` | Sparks in the PH1 test | 100 | 100 (PH1.8) |
| `flock.maxActiveLaunch` | Active simulated sparks at launch | 300 | — |
| `flock.maxActiveStretch` | Stretch goal | 1,000 | — |

## The orbits look (PH1.11, DEC-0054 to DEC-0056)

Starting values from the approved mockup [UI-004 rev 8](ui-mockups.md#registry). All are on the debug tuning panel.

| Key | Meaning | Current |
|---|---|---|
| `orbit.radius`, `orbit.radiusPerSpark` | Flock radius: this plus this × √(followers + 1) | 26 px, 1.5 px |
| `orbit.groupsPerRoot` | Orbit groups: this × √followers, at least 14 | 1.6 |
| `orbit.pace` | How fast orbits, slides and drift move (the plume clock) | 1 × |
| `orbit.spin`, `orbit.tilt` | An outermost orbit's turn (inner ones faster by 1/√size); the most an orbit plane tilts | 0.2 rad/s, 1.15 rad |
| `orbit.restSize` | Orbit size at rest, × radius | 1.05 |
| `orbit.pull`, `orbit.response` | Wanted speed per px from the orbit point; how fast a spark turns to it (lower is heavier) | 1.5 per s, 2.4 per s |
| `orbit.formSpeed`, `orbit.formRate`, `orbit.speedEase` | The plume forms fully above this speed, at this rate; its length follows speed at this rate | 100 px/s, 1.1 per s, 0.9 per s |
| `orbit.tail`, `orbit.tailSpeed` | Longest plume, × radius; 63% of it at this speed | 3.6, 230 px/s |
| `orbit.gap`, `orbit.gapPerSpeed` | Where the point starts behind you | 10 px + 0.025 s × speed |
| `orbit.front`, `orbit.frontPerSpeed`, `orbit.frontSoft`, `orbit.pushBack` | The no-pass line behind you, how orbit points ease before it, and the push back past it | 6 px + 0.025 s × speed, 12 px, 2 per s |
| `orbit.flare`, `orbit.plumeFront`, `orbit.plumeBack`, `orbit.stretch` | How wide the plume opens; orbit size at the point and added to the back, × radius; stretch along the path | 1, 0.1, 0.5, 0.25 |
| `orbit.slide`, `orbit.slideRate` | Groups slide up to the point and back by this share of the length, at least this fast | 0.24, 0.12 rad/s |
| `orbit.swayFront`, `orbit.swayBack`, `orbit.swayRate` | Side-to-side wander at the point and added to the back, × radius | 0.06, 0.6, 0.1 rad/s |
| `orbit.pathStep`, `orbit.planetGap` | Spacing of the recorded path; orbit points move this far clear of planets (DEC-0057) | 2 px, 24 px |
| `drift.turbulence`, `drift.scale`, `drift.pace` | Slow turbulence: strength × radius per s, longest wave × radius, pace on the plume clock | 0.32, 2.4, 0.5 |
| `drift.calm` | Turbulence falls by this at the plume's point | 0.4 |
| `drift.clump`, `drift.response` | Share of the way to the patch's mean velocity; how fast drift changes a spark | 0.22, 2.4 per s |
| `drift.maxAccel` | Drift's push never exceeds this, so avoidance wins (FLK-83) | 120 px/s² |

## Groups (PH1.12, DEC-0068, DEC-0072, DEC-0073)

All are on the debug tuning panel.

| Key | Meaning | Current |
|---|---|---|
| `group.gatherReach` | A group sent to join another (or merging) becomes part of it this far beyond its edge (FLK-86); groups no longer merge where one stops (DEC-0072) | 60 px |
| `group.leaveDistance` | A spark this far from its group's leader is left behind: it leaves the group, slows to a stop and waits (FLK-14, DEC-0078) | 1,500 px |
| `group.waitBrake` | How hard a left-behind spark slows to a stop; it rejoins a group whose edge comes within `group.gatherReach` of it (FLK-11, DEC-0078) | 150 px/s² |
| `group.scatterWait` | A spark knocked loose by a hit drifts on its own momentum this long, then flies back to its group (FLK-12, DEC-0090; was 2 s of waiting, DEC-0089) | 1 s |
| `group.goSpread`, `group.waitSpread` | A sent leader goes at the safe speed while its sparks' rms spread is under the first, × its radius, and waits for them at the second | 1, 1.6 |
| `send.holdSend` | How long a press lasts before it is a hold that sends (UI-007) | 0.15 s |
| `send.holdChoose` | How long a hold lasts before the who-goes popup opens (UI-007) | 1.2 s |
| `send.stopTapGap` | Two taps on a moving group within this stop it (UI-007) | 0.35 s |
| `group.splitGap` | Gap between a split's two groups: the new one goes this far beyond both their edges (UI-007) | 50 px |

## Light and impacts

| Key | Meaning | Start | Current |
|---|---|---|---|
| `light.limit` | The most light a spark holds, the same for every spark (DEC-0085; `LIGHT_MAX` until DEC-0132); Light crystals raise it by their share (PRG-09) | 100 | 100 (DEC-0132) |
| `light.keep` | Feeding a beacon, a spark keeps this share of its limit and never gives below it (LGT-15) | 0.2 | 0.2 (DEC-0132) |
| `light.shrinkTo` | A spark with no light is drawn this share of its size (LGT-09, UI-011 Shrink, DEC-0083) | 0.4 | 0.4 (PH2.1) |
| `light.dimTo` | A spark with no light is drawn this share of its brightness (UI-011: 0.6 + 0.4 × its Lowest, 20%) | 0.68 | 0.68 (PH2.1) |
| `light.showEase` | How fast a spark is redrawn at its new light, per second (LGT-06) | 5 | 5 (PH2.1) |
| `impact.soft` | Soft limit (scatter above) | about 140 px/s (a third of top speed, DEC-0038; was 55, 70, and 250 before DEC-0016) | 140 (PH2.2) |
| `impact.hard` | Hard limit (lose light above; a hard hit scatters too) | about 280 px/s (two thirds of top speed, DEC-0038; was 105, 140, and 500 before DEC-0016) | 280 (PH2.2) |
| `impact.lossPerOverspeed` | Light lost per px/s over hard limit (LGT-03): a head-on hit at about 365 px/s puts out a full spark | 1.2, as in UI-003 | 1.2 (PH2.2, DEC-0089) |
| `impact.model` | The impact rules (MOD-03): 0 `bands` | 0 | 0 (PH2.2) |
| `scatter.glowTime` | Scattered spark glows before dimming | 60 s | — |
| `scatter.regatherRadius` | Flock pull-back distance | 60 px | — |
| `heal.*` | Rates per source and cap (PH2.4, LGT-10, UI-013, DEC-0094): `homeRate` (in home's light once settled, PH4.4, DEC-0122; was `zoneRate`, the lit zone's), `cap`; `model` (0 `places`); `beaconRate` (in a lit beacon's light, PH4.3, WLD-11). The lit zone and the hearth went with PH4.4. Outposts and Menders come later | 2 light/s, 15 light/s | `beaconRate` 2 light/s (PH4.3, DEC-0118) |
| `motes.tileSize` | Loose light is placed tile by tile from the seed, each tile this wide (DEC-0098) | 1,000 px | 1,000 (PH2.5) |
| `motes.driftChance`, `motes.driftSize`, `motes.driftRadius` | Chance a tile holds a drift, motes in it, how wide it spreads (LGT-13, UI-014) | 0.45, 20, 140 px | 0.45, 20, 140 (PH2.5) |
| `motes.loneChance` | Chance of each of 8 lone motes in a tile | 0.3 | 0.3 (PH2.5) |
| `motes.clearStart`, `motes.rockGap` | No motes this close to the start planet, or to a planet's surface | 900 px, 40 px | 900, 40 (PH2.5) |
| `motes.wander`, `motes.wanderPace` | How wide a circle each mote drifts round its place, and how fast at most | 28 px, 0.4 | 28, 0.4 (PH2.5) |
| `motes.reach` | A spark this close to a mote gathers it (LGT-13) | 16 px | 48 (DEC-0130) |
| `motes.worth` | Light one mote spreads over your sparks, the emptiest first (one spark's full light at the starting limit, LGT-13) | 100 | 100 (PH2.5, DEC-0097, DEC-0132) |
| `species.<id>.toughness` | Multiplier on limits | Medium 1.0, High, Very high, Low, Very low TBD | — |

## World

| Key | Meaning | Start | Current |
|---|---|---|---|
| `rings[n].from/to` | Ring distances in screens | 0–3, 3–8, 8–15, 15–25, 25–40, 40–60, 60+ | — |
| `chunk.size` | Chunk edge length | TBD in PH4 | — |
| `world.activeRadius` | Chunks simulated around the flock | TBD in PH4 | — |
| `beacons.spacing`, `beacons.clear` | One beacon in each square this many screens wide, none in home's; at least this far from any planet or rock (WLD-10; not live) | 3 screens, 240 px | 3, 240 (PH4.3, DEC-0115, DEC-0118) |
| `beacons.cost`, `beacons.firstFill` | Light that lights a beacon for good; the first beacon, nearest home, starts this full (WLD-10) | 3,000, 0.5 | 3,000, 0.5 (PH4.3, UI-017) |
| `beacons.rate`, `beacons.reach`, `beacons.stopSpeed` | Feeding: light a second from the stopped group's sparks, in all (LGT-15, DEC-0132); how close a group's leader must be (DEC-0131); slower than this counts as stopped (WLD-10, UI-017 Stop) | 500 light/s, 260 px, 30 px/s | 500, 260, 30 (PH4.3, UI-017) |
| `beacons.radius` | A lit beacon lights everything this far round it, for good (WLD-11) | 2,600 px | 2,600 (PH4.3, UI-017 rev 2) |
| `wave.zoomOut`, `wave.hold`, `wave.back` | The moment, for a lit beacon and for home settled (WLD-13, DEC-0120): the camera zooms out with the light as it spreads, holds, then eases back. Replaces `beacons.zoomOut`, `outTime`, `holdTime`, `backTime` | on, 0.5 s, 1.8 s | The owner's (UI-019 rev 7, DEC-0122) |
| `wave.time`, `wave.burst`, `wave.fade`, `wave.trail` | The smoke wave (Wisps): how long the light takes to spread, how fast it bursts out (gentler at first with more), how long the smoke fades over before it ends with the light, how long the blue trail is. Replaces `beacons.waveTime`, `waveDelay` | 2 s, 1.9, 1.5 s, 100% | The owner's (UI-019 rev 7, DEC-0122) |
| `home.*` | Home (PH4.4, OUT-02, DEC-0119, DEC-0122): `need` (sparks to settle the first planet), `settleTime`, `holds` (its limit), `every`, `firstBud`, `budTime` (budding), `landSpeed`, `landMin`, `landMax` (flying down), `ringGap`, `ringTurn` (its ring), `takeOffSpeed`, `orbitReach` (where a tap in Lead opens its card), `joinReach` (groups it offers to join), `newGap` (how far out a new group goes) | 1, 2.5 s, 20, 10 s, 3 s, 2.6 s, 320 px/s, 1.1 s, 14 s, 4 px, 0.32 rad/s, 40 px/s, 75 px, 260 px, 170 px | UI-019 rev 7 |
| `crystals.spacing`, `clear`, `rocksMin`, `rocksMax`, `spread`, `size`, `sizeGrow`, `holdChance` | Glowing rocks (PH4.7, DEC-0127, DEC-0129): one group in each square this many screens wide, none in home's; this far clear of planets; rocks in a group; how far they lie from its middle; a ring 1 rock's size and how much bigger each ring out; how often a rock holds a crystal (not live: they move the rocks) | — | 2.6, 140 px, 3–6, 110 px, 15 px, +18%, 45% (UI-021 rev 2) |
| `crystals.perRock`, `mineTime`, `reach`, `leadReach`, `waitTime` | Mining: sparks to a rock before another opens; seconds 10 sparks take on one rock; how near a group's leader must be to start; how near the leader of the group you fly must be to tap rocks in Lead (and for that group to start; DEC-0131); how long a group sent to mine may take to arrive | — | 10, 15 s, 170 px, 320 px, 90 s |
| `crystals.landSpeed`, `landMax`, `peckReach`, `peckTime`, `takeOffSpeed` | How it looks: miners fly in at this speed, at most this long; dart in from this far out, once this often; leave their rock at this speed | — | 240 px/s, 2.5 s, 26 px, 1.3 s, 60 px/s |
| `crystals.first`, `farther`, `holdsFirst`, `budsFirst` | What a ring 1 crystal gives (Speed, Toughness, Sight, Light: a share more; Holds more: sparks; Makes faster: a share faster), and how many times more each ring out, with no ceiling (PRG-09) | — | 5%, 1.8, 4 sparks, 10% |
| `gloom.homeClear`, `chance1`, `chance2`, `chance3`, `farFrom`, `farChance`, `chanceMax` | Which planets start Gloom-held, from the seed (GLM-30, DEC-0150): none this close to home; each ring's share; past this far out, this much more a screen, up to this much (not live: they move the Gloom) | — | 2 screens; 15%, 35%, 50%; 15 screens, +1%, 75% |
| `gloom.shades1`, `shades2`, `shades3`, `light1`, `light2`, `light3`, `farGrow` | How strong (GLM-30): a full Gloom planet's shades per 100 px of its radius in each ring (±15%, at most 64), each shade's light (a spark holds 100), and how much more of both a screen past `farFrom` (not live) | — | 14, 16, 20; 30, 45, 60; +5% |
| `gloom.heldChance`, `held` | The Held (GLM-39): the share of Gloom planets that keep them, and about how many per 100 px of radius (at most 32; not live) | — | 30%, 10 |
| `gloom.refill` | A Gloom planet below its limit makes a shade this often, while the game is open (GLM-30) | — | 30 s |
| `gloom.fullCover`, `thinnest` | Its smoke (GLM-11): full from this many shades; with one shade left, this much of it | — | 24, 0.6 |
| `gloom.debugReach` | The debug tools look this far for a Gloom planet | — | 40 screens |
| `gloom.drain`, `worth` | The fight (LGT-33, DEC-0151): light a shade drains from its spark a second; a spark drains a shade this times as fast (LGT-31) | — | 1.5, 1 |
| `gloom.reach`, `breakAt`, `gang`, `duel` | A shade locks onto a spark within this; the lock breaks past this; at most this many spare sparks drain one shade; in a duel a shade stands about this far off (DEC-0140) | — | 48 px, 80 px, 2, 32 px |
| `gloom.shadeSpeed`, `shadeSpring`, `shadeDamp` | How shades fly: never faster than this, below a sent group's 75 so you can pull back (DEC-0136); how hard they turn and how they settle | — | 65 px/s, 5, 4.2 |
| `gloom.swarmEvery`, `swarmReach`, `swarmChance`, `stayGrow`, `swarmChanceMax`, `stayNear` | Swarms (GLM-35): how often each group may draw one; from a Gloom planet this near; the chance, plus this a minute the group has stayed within `stayNear` of one place, up to this | — | 10 s, 3 screens, 10%, +15%/min, 60%, 400 px |
| `gloom.swarmShare`, `swarmMin`, `swarmMax`, `swarmCap`, `swarmEach` | How big: this share of the planet's shades, from this to this many; at most this many swarms out, this many after one group | — | 40%, 3, 12, 4, 2 |
| `gloom.giveUp`, `leash` | A swarm goes home after this long without a fight, or once its group is this far from its planet | — | 20 s, 5 screens |
| `gloom.alert`, `post` | Attacking (GLM-10, GLM-44, DEC-0153): a Gloom planet's defenders stay out while attackers are this near its surface or heading there (and in Lead its card opens this near); attackers stand this far off its surface, plus `duel` | — | 300 px, 24 px |
| `gloom.heldDim`, `heldBrighten` | The Held (GLM-41): how bright they are under the Gloom and until you choose; left or given light, how much brighter a minute, up to full | — | 15%, 2%/min |
| `gloom.giveReach`, `giveKeep`, `giveWorth` | Giving the Held light (GLM-42): your sparks this near its surface give, each keeping this much; it takes this much light for each Held to go from dark to full | — | 200 px, 15, 80 |
| `gloom.raidReach`, `raidChance`, `raidShare`, `raidMax`, `raidCap` | Raids on your planets (GLM-37, DEC-0154): a Gloom planet this near a planet you hold may raid it, by this chance every `swarmEvery`; it takes this share of its shades (at least `swarmMin`), at most this many; at most this many raids out at once | — | 6 screens, 3%, 0.5, 16, 2 |
| `gloom.raidSpeed`, `raidSlow`, `raidAccel` | How a raid comes (GLM-37, UI-026): this fast until it is in the planet's light (`sight.homeLight`), then from this slowly, this much faster each second, up to `shadeSpeed` | — | 40 px/s, 25 px/s, 4 px/s² |
| `gloom.takeTime` | A raid at a planet with no spark of yours within `alert` of it and none on it takes it after this long (GLM-37) | — | 4 s |
| `gloom.spreadChance`, `spreadReach` | The Gloom spreads (GLM-31): near each of your planets and groups, by this chance every `swarmEvery`, the nearest Gloom planet raids the empty planet nearest it within this | — | 2%, 4 screens |
| `sight.reach`, `sight.spread` | You see this far round each group's middle, plus this many times its sparks' spread (WLD-16; upgradable later, PRG-09) | 1,250 px, 1.5 | 625, 1.5 (PH4.3, DEC-0116) |
| `sight.homeLight` | Your planet lights this far past its surface (WLD-15) | 1,500 px | 1,500 (PH4.3, UI-017) |
| `sight.markEvery` | How often where your groups can see is added to where you have been (WLD-17) | 0.1 s | 0.1 (PH4.3, DEC-0118) |
| `sight.dark`, `sight.edge` | How bright never-seen space is (0 black; 1 turns the dark off); how wide and ragged the cloud edge is (WLD-14, WLD-15) | 0, 1 | 0, 1 (PH4.3, DEC-0116) |

## Social

| Key | Meaning | Start | Current |
|---|---|---|---|
| `trust.min/max` | Range per settlement | −100 / +100 | — |
| `trust.restThreshold` | Rest at hearth allowed above | 30 | — |
| `trust.joinThreshold` | People join above | 60 | — |
| `trust.rivalThreshold` | Kin reputation below this → rival | −50 | — |
| `trust.wordBands` | Grateful / Friendly / Wary / Afraid / Rival cut-offs | TBD in PH6 | — |
| `balance.kindOvertakesGreedyAt` | Target crossover | about 1 hour | — |

## Progression

| Key | Meaning | Start | Current |
|---|---|---|---|
| `veterans.max` | Veterans at a time | 12 | — |
| `veterans.historyLines` | Moments remembered | 3 | — |
| `veterans.bonus` | Toughness/brightness bonus | small, TBD in PH7 | — |

## Information and UI

| Key | Meaning | Start | Current |
|---|---|---|---|
| `ui.journalGlyphOpacity` | Resting opacity | 0.4 | — |
| `ui.minTapTarget` | Minimum touch target | 44 px | — |

## Technical

| Key | Meaning | Start | Current |
|---|---|---|---|
| `render.maxDpr` | Device pixel ratio cap | 2 | — |
| `save.intervalSeconds` | Autosave period | 5 s | — |
| `quality.force` | Quality tier held: −1 automatic, 0 to 3 T0 to T3 (PH3.3, DEC-0104; automatic approved, DEC-0105) | 3 until the owner approved the lower tiers | −1 |
| `quality.fps` | The frame rate every tier aims for, on any screen: a frame is slow past `quality.slowOver` (1.4) of these, and never under `quality.slowMin` (24 ms) | 60 | 60 |
| `quality.lowPowerFps` | A screen capped at this (Low Power Mode) is judged at its own rate instead | 30 | 30 |
| `quality.window` | Frame times judged in windows this long | 2 s | 2 s |
| `quality.climbAfter` | Good play before trying the tier above (doubling after a failed try, to `quality.waitMax` 10 min) | 30 s | 30 s |
| `quality.retryHours` | A phone that settled at T0 tries T1 this long after | 48 h | 48 h |

The rest of `quality.*` (what is slow, when to drop, each tier's caps) is in `tuning.ts` and [rendering.md](../technical/rendering.md#quality-tiers).
