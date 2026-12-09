---
title: Starting numbers (tuning reference)
status: living
owner: Lead developer
last_updated: 2026-12-09
decisions: [DEC-0016, DEC-0017, DEC-0022, DEC-0025, DEC-0032, DEC-0033, DEC-0035, DEC-0038]
---

# Starting numbers

Every gameplay number lives in `src/config/tuning.ts` and on the hidden debug tuning panel ([STD-02](../process/development-standards.md)). This page lists the **starting values** from the design. The tuning file exists since PH0.3 (DEC-0025) and each key is added by the step that first uses it; for keys already there, the file is the source of truth; when values change there, update the "Current" column here at each phase gate (or generate this table from the tuning file, see [EP-041](../roadmap/backlog.md)).

Units: px are CSS pixels at the reference zoom; s is simulation seconds.

## Controls

> **Changed (DEC-0035):** gravity, grab, swipe-length, slow-motion and preview values below belong to the removed gravity controls. They stay in `tuning.ts` until the new PH1 replaces that code, then they are removed. New values come from mockup UI-003.

| Key | Meaning | Start | Current | Source |
|---|---|---|---|---|
| `lead.topSpeed` | The leader's top speed in Lead; followers may catch up a little faster | about 420 px/s | — | DEC-0038, UI-003 rev 2 |
| `lead.thrust` | Push from a full-length swipe (CTL-14) | about 140 px/s | — | DEC-0038, UI-003 rev 2 |
| `input.swipeDeadZone`, `input.swipeFullLength`, `input.swipeFullSnap`, `input.swipeMinStrength` | The swipe-length curve, now for thrust (CTL-02, CTL-14) | 16 px, 150 px, 0.9, 0.08 | 16, 150, 0.9, 0.08 | Fall prototype, DEC-0038 |
| `lead.drag` | How fast the leader slows while coasting | about 0.12 per s | — | UI-003 |
| `time.slowFactor` | Time scale while a finger is down in Lead (CTL-19) | about 0.3 | 0.08 (old) | DEC-0038 |
| `send.safeSpeed` | Speed of a sent group; below it avoidance always succeeds (FLK-83) | about 75 px/s | — | UI-003 |
| `avoid.lookAhead` | How far ahead a spark can look (FLK-82) | about 110 px | — | UI-003 |
| `avoid.agility` | How fast a spark can turn away (FLK-82) | about 240 px/s² | — | UI-003 |
| `input.doubleTapWindow` | Second tap within this counts as a double tap (CTL-13) | about 250 ms | — | DEC-0035 |
| `camera.zoomMin`, `camera.zoomMax` | Farthest and closest zoom (CTL-17) | about 0.22 and 2.2 | — | UI-003 |
| `rock.pull` | Planet pull, as in UI-001 rev 4 (WLD-40) | 0.45 | — | UI-003 |

Old controls:

| Key | Meaning | Start | Current | Source |
|---|---|---|---|---|
| `gravity.full` | Gravity at full swipe strength | about 180 px/s² (Fall: 850; UI-001: 240) | 180 | DEC-0032, UI-002 rev 2 |
| `flock.maxSpeed` | Top speed per spark | about 160 px/s (Fall: 750; UI-001: 210) | 160 | DEC-0032, UI-002 rev 2 |
| `grab.reachQuick` | Grab reach for a quick touch-and-drag (FLK-41) | 35 px | — | UI-001 rev 3 |
| `grab.reachHeld` | Grab reach after a full hold (FLK-41) | 260 px | — | UI-001 rev 3 |
| `grab.growTime` | Real-time hold to reach `grab.reachHeld` (CTL-10) | 1 s | — | UI-001 rev 3 |
| `input.swipeDeadZone` | Shorter than this is a tap | 16 px | 16 | Fall prototype |
| `input.swipeFullLength` | Swipe length for full strength | 150 px | 150 | Design |
| `input.swipeFullSnap` | Strength above this counts as full | 0.9 | 0.9 | Fall prototype, DEC-0033 |
| `input.swipeMinStrength` | Weakest pull a swipe past the dead zone gives | 0.08 | 0.08 | Fall prototype, DEC-0033 |
| `time.slowFactor` | Time scale while finger is down | 0.08 (Fall: 0.18) | 0.08 | DEC-0032 |
| `time.slowEase` | How fast time eases into and out of slow motion (reduced motion snaps) | 14 per s (Fall: 16) | 14 | UI-002, DEC-0033 |
| `preview.horizon` | How far ahead the dotted path looks | 2.6 s | 2.6 | UI-002, DEC-0033 |
| `camera.lookAhead` | The camera aims this far ahead of the flock | 0.35 s | 0.35 | UI-001, DEC-0033 |
| `camera.follow` | How quickly the camera catches up | 2.2 per s | 2.2 | UI-001, DEC-0033 |

## Flock

Starting values below come from the approved flock mockup [UI-001 rev 3 and rev 4](ui-mockups.md#registry) (DEC-0016, DEC-0017).

| Key | Meaning | Start | Current |
|---|---|---|---|
| `flock.model` | Active flocking model (alternatives: `crowd`, `murmurationOnly`, `leadStream`) | `blend` | — |
| `grab.spreadRate` | How fast a pull passes to touching sparks (FLK-42) | 1.2 per s | — |
| `grab.spreadDistance` | Sparks closer than this pass the pull on (FLK-42) | 24 px | — |
| `grab.spreadKeep` | Share of the pull kept at each hand-off (FLK-42) | 0.97 | — |
| `grab.pullRate` | How fast a held spark's gravity turns to the new pull | 6 per s × held weight | 6 (PH1.1 holds every spark fully) |
| `group.linkDistance` | Neighbors closer than this are in the same group (FLK-44) | 30 px, +28 px at full stream | — |
| `group.cohesion` | Pull toward the group's center (FLK-44) | 0.45 per s², fades 70% while streaming | — |
| `group.leftBehindGap` | Distance beyond the main group's edge that counts as left behind (FLK-45) | 110 px | — |
| `group.regatherPull` | Pull drawing small nearby stragglers back (FLK-45) | 90 px/s² | — |
| `flock.maxRelativeSpeed` | Cap on speed relative to group mean (FLK-21) | about 150 px/s, ×4 at full stream | — |
| `flock.surfaceFadeTime` | Time-to-contact below which flocking fades out (FLK-22) | about 0.15 s | — |
| `flock.murmuration.k` | Topological neighbors (FLK-30) | 7 (test 5–8) | — |
| `flock.murmuration.turnInertia` | Heading inertia (FLK-31) | 0.55 (mockup scale) | — |
| `flock.murmuration.waveDamping` | How fast light waves fade (FLK-32) | 5 per s | — |
| `flock.murmuration.waveBrightness` | Brightness and stretch per unit turn rate (FLK-32) | full at 4 rad/s | — |
| `flock.murmuration.noise` | Heading noise (FLK-33) | 0.45 (mockup scale) | — |
| `flock.murmuration.selfSpeed` | Murmuration's own motion inside the group (FLK-30 to FLK-34) | about 70 px/s | — |
| `flock.murmuration.stateBlendTime` | Mill / swarm / flowing blend time (FLK-34) | about 1 s | — |
| `flock.densityTarget` | Glow coverage of flock area (FLK-35) | 0.30–0.40 | — |
| `stream.formTime` | Seconds of straight travel to a full stream (FLK-60) | 4 s | — |
| `stream.breakTime` | Seconds to fall back to murmuration when turning (FLK-60) | 0.8 s | — |
| `stream.straightTurnRate` | Smoothed turn rate below which travel counts as straight (FLK-60) | 0.45 rad/s | — |
| `stream.minSpeed` | Share of top speed needed to stream (FLK-60) | 0.3 | — |
| `stream.squeeze` | Pull toward the line of travel (FLK-61) | 14 per s² | — |
| `stream.follow` | Pull toward the place behind the spark ahead (FLK-61) | 14 per s², gap about 5.5 px | — |
| `stream.width` | Side-to-side offset when following (FLK-61) | ±3.5 px | — |
| `stream.disturbKeep` | Stream factor kept after a disturbance (FLK-65) | 0.4 | — |
| `render.densityDim` | Glow dimming per close neighbor (FLK-64) | 0.3 | — |
| `flock.separation` | Push apart when overlapping | radius 15 px, 6 px at full stream | — |
| `rock.pull` | Pull at the surface of a 60 px rock, as a share of `gravity.full` (WLD-40) | 0.45 (UI-001 rev 4) | — |
| `rock.pullSizeExponent` | How pull grows with rock radius (surface pull × (r / 60)^n) | 0.5 | — |
| `rock.pullRange` | Pull fades from 3 to 4 radii and is zero beyond (WLD-40) | 3–4 radii | — |
| `deepWell.pull` | Deep well pull as a multiple of `rock.pull` (DEC-0022) | TBD in PH8 (several times) | — |
| `settlement.resettleTime` | Play time near an empty rock before new residents arrive (SOC-57) | TBD in PH6 | — |
| `stray.*` | Stray travel rate outside the active radius and choice weights per species (FLK-70 to FLK-74) | TBD in PH5–PH7 | — |
| `sim.hz` | Fixed simulation rate | 120 | 120 (fixed) |
| `sim.maxStepsPerFrame` | Cap on catch-up steps (TEC-11) | 6 (keeps real time down to 20 fps; DEC-0025) | 6 |
| `flock.countPH1` | Sparks in the PH1 test | 100 | — |
| `flock.maxActiveLaunch` | Active simulated sparks at launch | 300 | — |
| `flock.maxActiveStretch` | Stretch goal | 1,000 | — |

## Light and impacts

| Key | Meaning | Start | Current |
|---|---|---|---|
| `light.max` | Light per spark | 100 | — |
| `impact.soft` | Soft limit (scatter above) | about 55 px/s (a third of top speed; was 70, and 250 before DEC-0016) | — |
| `impact.hard` | Hard limit (lose light above) | about 105 px/s (two thirds of top speed; was 140, and 500 before DEC-0016) | — |
| `impact.lossPerOverspeed` | Light lost per px/s over hard limit | TBD in PH2 | — |
| `scatter.glowTime` | Scattered spark glows before dimming | 60 s | — |
| `scatter.regatherRadius` | Flock pull-back distance | 60 px | — |
| `heal.*` | Rates per source (lit region, hearth, home, outpost, Mender) and cap | TBD in PH2 | — |
| `species.<id>.toughness` | Multiplier on limits | Medium 1.0, High, Very high, Low, Very low TBD | — |

## World

| Key | Meaning | Start | Current |
|---|---|---|---|
| `rings[n].from/to` | Ring distances in screens | 0–3, 3–8, 8–15, 15–25, 25–40, 40–60, 60+ | — |
| `chunk.size` | Chunk edge length | TBD in PH4 | — |
| `world.activeRadius` | Chunks simulated around the flock | TBD in PH4 | — |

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
