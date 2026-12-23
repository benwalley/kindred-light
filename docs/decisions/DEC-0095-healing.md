---
id: DEC-0095
title: Healing in a lit zone and at a hearth (PH2.4 build)
status: Accepted
date: 2026-12-23
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/simulation.md, docs/technical/modularity.md, docs/design/flock-and-light.md, docs/design/world.md, docs/design/tuning-reference.md, docs/roadmap/phases.md, src/sim/healing, src/sim/light, src/sim/pipeline.ts, src/sim/rocks.ts, src/config/tuning.ts, src/render/play-scene.ts, src/render/textures.ts]
---

# DEC-0095: Healing in a lit zone and at a hearth (PH2.4 build)

## Context

PH2.4 adds one lit zone and one hearth that heal the flock (LGT-10). The owner chose how they show and how fast they heal in mockup UI-013 (DEC-0094): Wash, Glow and Glimmer; 2 light a second in the zone, 10 at the hearth, at most 15 together. Light alone writes `light` (MOD-02, DEC-0086), healing is a swappable rule (MOD-03) and an optional system (MOD-07), and nothing per step may grow with the world (DEC-0079). There are no beacons, settlements or chunks yet (PH4, PH6), so the zone and the hearth stand in for them in the test field.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **A Healing system that asks Light by `LightDelta`, one slice of the sparks a step** | Light stays the one writer; Healing can be switched off, and nothing heals; reuses the hits' path; 4 requests a second per healing spark | Light rises in small steps every 0.25 s (hidden by the drawn light's easing) |
| A request for every healing spark every step | Smooth light in the sim | 120 requests a second per spark: the event buffer fills with healing |
| A `heal` rate per spark written by Healing and applied by Light each step | No events | With Healing off, Light would read a field nobody writes (MOD-07 fails), unless it is saved, which would put a derived number in the save |
| Healing inside Light, by `heal.model` | Simplest | Healing could not be switched off on its own (MOD-07) |

## Decision

- A new optional **Healing** system runs between Impact and Light. Each step it takes the sparks whose index matches the tick in steps of `HEAL_EVERY` (0.25 s), so every spark has a turn every 0.25 s. For a spark in play and short of full light it asks the healing model (`heal.model`, `places`) for its rate where it is and emits a `LightDelta` for that rate × 0.25 s, never past full.
- The **`places`** model: `heal.zoneRate` inside the lit zone, a circle of `heal.zoneRadius` (700 px) round the warm start planet (`litZone`); `heal.hearthRate` within `heal.hearthReach` (160 px) of the hearth's surface (`hearthReach`); the two added up, to at most `heal.cap` (LGT-10). Its contract: never negative, never above the cap, nothing far from every place, places add up, a wider place never heals slower.
- The **hearth** is a fixed planet in the test field, like the start planet: `field.hearthX`, `field.hearthY`, `field.hearthRadius` (1,000 px, −900 px, 60 px), look `HEARTH_LOOK`, with tile planets kept `field.startPlanetGap` clear of it.
- The **renderer** draws the Wash where `litZone` says, the Glow on the hearth's look, and Glimmer on any spark whose drawn light is still rising to the sim's. It needs no healing state from the sim.

## Consequences

- Healing works on every spark by place: your spark, followers, sent groups and sparks waiting on their own.
- Switching Healing off leaves the game as before PH2.4 (a knockout test runs it).
- Cost: each step looks at a thirtieth of the sparks, each against two fixed places. When the world has many lit places (beacons, home, outposts, PH4 and PH7), the model looks them up through a spatial index by place instead (DEC-0079).
- The debug **Heal all** also makes sparks glimmer, since they are rising: that is right, they are healing.
- Nothing is saved: the zone and the hearth come from tuning, and the light they give is already saved in `light`.
- No wisps from the hearth: the owner turned them down for now (UI-013 revs 2 and 3, DEC-0096).

## Follow-up

- [x] Docs updated: simulation, modularity, flock-and-light (LGT-10, LGT-12), world (WLD-11), tuning-reference, phases (PH2.4)
- [x] Changelog line added
- [x] Tests: tests/contracts/heal-model.contract.ts, tests/unit/ph2-4-healing.test.ts
