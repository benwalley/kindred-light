---
id: DEC-0122
title: PH4.4 builds home as an optional sim system; the hearth and the lit zone go, and a new game starts with 10 sparks near your first planet
status: Accepted
date: 2026-12-29
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/architecture.md, docs/technical/rendering.md, docs/design/tuning-reference.md, docs/design/flock-and-light.md, docs/design/world.md, docs/design/controls.md, docs/design/outposts.md, docs/roadmap/phases.md, src/sim/home, src/sim/state.ts, src/sim/healing, src/sim/groups, src/sim/integrate, src/render/home-layer.ts, src/render/planet-card.ts, src/render/effects/smoke-wave.ts]
---

# DEC-0122: PH4.4 builds home as an optional sim system; the hearth and the lit zone go, and a new game starts with 10 sparks near your first planet

## Context

The owner approved mockup UI-019 rev 7 on 2026-12-29: the planet card (DEC-0119, DEC-0121), settling your first planet with one spark, Glow and Bud, its tight ring of sparks, and the light spreading as smoke (Wisps, a gold edge and a blue trail, DEC-0120), which also replaces PH4.3's thin Wave on beacons. PH4.4 replaces the test field's start planet, hearth and lit zone. This record covers the technical choices made in building it.

## Options considered

| Question | Options | Chosen |
|---|---|---|
| Where sparks on a planet live | A new array per planet; a new `group` value | **A new `group` value, `HELD` (253)**, beside `LONE` and `GONE`: every system already skips `GONE`, so skipping both is one check (`outOfPlay`) |
| Where new sparks come from | Grow the spark arrays; spare room made at the start | **Spare room:** `createSim` makes `SPARK_ROOM` (256) more slots than sparks, all `HELD`, so a bud never reallocates; a bud takes the slot of a spark that went out first |
| Who owns home | Groups; Outposts (later); a new system | **A new optional system, Home**, between Input apply and Groups, so a `takeOff` reaches Groups and Integrate in the same step |
| Healing near home | Keep the lit zone; heal in home's light once settled | **Home's light**, the same reach the renderer lifts the dark in; nothing heals there until home is settled |
| The wave's numbers | Keep them under `beacons.*`; share them | **One `wave.*` namespace** for beacons and home |

## Decision

1. **Home** (`sim/home/`, optional, MOD-07) owns a new saved field `home` (its phase: empty, settling or home; the settling progress; when it was settled; the time to the next bud; its ring; the sparks flying down; the buds) and `sparkCount`. It takes two commands that replace OUT-01's `leave` and `recall`:
   - `putOn {rockId, group, count}`: up to `count` sparks of the group, the nearest first, never its leader (for yours never you; since DEC-0133 its leader goes too), as many as home has room for (`home.holds`), fly down and join the ring after their distance at `home.landSpeed` (within `home.landMin` to `home.landMax`), `PutOn` then `Landed`.
   - `takeOff {rockId, count, into, x, y}`: the newest of the ring come off (`TakeOff`, with the angle they were at), filled to full light (a `LightDelta` request). Groups puts them in group `into` if it is in use (0 is yours), or else a new group going to `x`, `y`; Integrate places them just above the surface, moving outward at `home.takeOffSpeed`.
   - With `home.need` (1) on the ring, home settles over `home.settleTime` (`HomeSettled`), then buds a spark every `home.every` seconds, the first after `home.firstBud`, up to `home.holds` (`Budded`, then `Landed` after `home.budTime`).
2. **`HELD`** sparks (on a planet, flying down, budding, or spare room) are skipped by every system, as `GONE` ones are; Groups writes `HELD` on `PutOn` and `Budded` and takes it off on `TakeOff`.
3. **Healing:** the `places` model is now `rate(heal, {home, beacon})`: `heal.homeRate` (was `zoneRate`, 2 light a second) in home's light (`field.startPlanetRadius` + `sight.homeLight`) once settled, plus `heal.beaconRate` in a lit beacon's, up to `heal.cap`. The lit zone and the hearth are gone (`heal.zoneRadius`, `heal.hearthRate`, `heal.hearthReach`, `field.hearthX`, `field.hearthY`, `field.hearthRadius`); the hearth's ID and look stay reserved.
4. **Sight** no longer marks home at the start; the renderer lifts the dark in home's light once it is settled, growing with the wave (WLD-15).
5. **The wave** (render only): a smoke shader (`smoke.frag`, Wisps) drawn for a lit beacon and for home, with the zoom out tied to the light's reach; its numbers are `wave.*` (`zoomOut`, `time`, `burst`, `fade`, `trail`, `hold`, `back`), replacing `beacons.zoomOut`, `outTime`, `holdTime`, `backTime`, `waveTime` and `waveDelay`.
6. **A new game** starts with 10 sparks (`flock.count`, was 1,000) and the start planet at (−430, 425), about 550 px from its surface.
7. **The planet card** is app and render code (`render/planet-card.ts`): in Lead a single tap on home while your spark is within `home.orbitReach` of it, once the double-tap window has passed; in Send a tap on it from anywhere. It sends `putOn` and `takeOff`.

## Consequences

- One writer per field holds (MOD-02): `home` and `sparkCount` are Home's, `group` stays Groups', positions Integrate's, light Light's.
- **Scale (DEC-0079):** Home's lists never hold more than `home.holds`; a `putOn` looks at each spark once, and a bud looks for a spark that went out, each only when it happens. The renderer draws at most `home.holds` ring sparks.
- **Save (PH4.5):** `home` is new world state and must be saved; spare room is made again on load.
- Tests that need a planet near the flock now pin the start planet near it (`nearStart` in `tests/support/space.ts`).
- P1 to P5 are unchanged; the look and the controls are UI-019 rev 7's, as approved.

## Follow-up

- [x] Docs updated: simulation, modularity, architecture, tuning-reference, flock-and-light, world, controls, outposts, phases, ui-mockups
- [x] Changelog line added
- [x] Code and tests: `sim/home/`, `tests/unit/ph4-4-home.test.ts`, the healing tests and contract
- [x] Save `home` in PH4.5 (DEC-0123)
