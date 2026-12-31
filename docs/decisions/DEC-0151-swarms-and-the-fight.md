---
id: DEC-0151
title: PH5.3 builds the fight and roaming swarms as individual shades in fixed room, in the Gloom system run before Light, with gloom section version 2 (schema 6)
status: Accepted
date: 2026-12-30
deciders: [Lead developer]
supersedes: []
affects: [src/sim/gloom, src/sim/state.ts, src/sim/pipeline.ts, src/sim/events.ts, src/sim/commands.ts, src/save/schema.ts, src/render/fight-layer.ts, src/render/play-scene.ts, src/config/tuning.ts, docs/design/gloom.md, docs/design/flock-and-light.md, docs/technical/modularity.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/design/tuning-reference.md]
---

# DEC-0151: Swarms and the fight

## Context

PH5.3 is the fight: sparks and shades meet and drain each other's light, not one for one (LGT-30 to LGT-33, GLM-32); small roaming swarms attack your groups, more the longer a group stays in one place (GLM-35); which side is stronger is readable before you commit (LGT-32), by looking, never by a number (DEC-0146, NO-09). The look is approved: the shades (UI-023 rev 2, DEC-0138) and the fight (UI-024 rev 4, DEC-0141): ribbon beams, each in a duel keeps moving (DEC-0140), bursts. The world is huge and played for months (DEC-0079); gloom.md's plan says a swarm out of sight is one record that becomes shades only near the camera or your sparks, with a cap on swarms out.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A: every shade out an individual in fixed room (`SHADE_ROOM` 256, `SWARM_ROOM` 8), the number out capped | One set of rules near and far; the fight is the same thing the player sees; cost has a fixed ceiling | A swarm out of sight still costs its shades (at most the room) |
| B: gloom.md's plan, a swarm out of sight one record, shades only near the camera or your sparks | Cheaper for many swarms far off | Two models to keep in step; in PH5.3 every swarm is hunting a group near you, so it would almost always be shades anyway |
| C: fights worked out as numbers (light against light) with shades drawn for show | Cheap and simple | Not what the player sees: beams would not match who drains whom, and moving out of reach (LGT-33) would have no meaning |

## Decision

Option A, in the Gloom system:

- **Swarms** (`sim/gloom/swarms.ts`, GLM-35): every `gloom.swarmEvery` (10) s each group in play may draw a swarm, by `gloom.swarmChance` (10%) plus `gloom.stayGrow` (15%) a minute it has stayed within `gloom.stayNear` (400 px) of where it stopped, up to `gloom.swarmChanceMax` (60%), rolled from the seed by tick and group. The nearest Gloom planet within `gloom.swarmReach` (3) screens with at least `gloom.swarmMin` (3) shades sends `gloom.swarmShare` (40%) of them, at most `gloom.swarmMax` (12), from its ring on the side facing the group; the planet holds that many fewer and refills from play time. At most `gloom.swarmCap` (4) out, `gloom.swarmEach` (2) after one group. A swarm whose group is gone hunts another near its planet; one that hasn't fought for `gloom.giveUp` (20) s, or whose group is past `gloom.leash` (5) screens from its planet, goes home and its shades rejoin the ring.
- **The fight** (`sim/gloom/fight.ts`): a shade near its group picks a spark within 3 × `gloom.reach`, the one fewest others are on or heading for first, then the nearest, so shades share the sparks out one to a spark before doubling up; within `gloom.reach` (48 px) it locks on. The lock breaks past `gloom.breakAt` (80 px), so moving away ends a fight (LGT-33). Each shade drains its spark `gloom.drain` (1.5) light a second; each spark with shades on it drains one back, `drain` × `gloom.worth` (1); spare sparks in reach drain a shade too, at most `gloom.gang` (2) on one, shared out a round at a time: outnumbering wins sooner. Spark losses are asked of Light (`LightDelta`, MOD-02), which puts them out; shades go out here (`ShadeOut`). In a duel a shade stands about `gloom.duel` (32 px) off, pressing in, backing off and circling (DEC-0140), never faster than `gloom.shadeSpeed` (65 px/s), below a sent group's 75, so a group can always pull back (DEC-0136).
- **Gloom before Light** in the step, so a spark's loss is applied in the same step: a world saved between steps then carries on exactly (SIM-02); after Light, the request crossed the step boundary and a save dropped it.
- **Duels** (each shade and its spark, each spare spark and the shade it drains) are rebuilt every step for the beams, not saved.
- **Save:** gloom section version 2 adds the shades out (with the spark each is locked onto and heading for), the swarms and how long each group has stayed. Schema 6; an older save loads with none out.
- **Render** (`render/fight-layer.ts`): flying shades, ribbon beams, glitter and bursts from UI-023 rev 2 and UI-024 rev 4, under and over the sparks, culled to the screen, at most 96 beams.
- **Debug:** the tuning panel's Send a swarm sends one at the group you fly from the nearest Gloom planet.

Simplifications, for now: shades pass over planets (they are darkness, not bodies); shades going home don't fight; your sparks keep flocking as before and the shades come to them (defenders coming out to meet attackers, GLM-44, comes with attacking in PH5.4).

## Consequences

- A step costs the shade and swarm slots, each shade out looking at the sparks in nearby cells of the spatial hash, and while a fight is on, one look per spark at a mask of the cells near a fight (spare sparks find their shade through a small bin of the shades fighting): a fixed ceiling, never more with the world, the distances or play time. Separation between shades of a swarm is at most the room squared, about 30,000 checks, and only when the room is full. Measured on a desktop, every shade in a fight: at the default cap (48 shades) a step costs about 0.05 ms more than without, at 600 sparks and at 4,000; with the room full (256, only at the tuning panel's maximum) 0.4 to 0.6 ms more.
- With every number on the panel, the fight is tuned by feel on the phone.
- A swarm out of sight costs as much as one in sight; if swarms ever hunt far from the player (taking planets while you are away, PH5.5), option B's single record may come back for those.
- Pillars: the Gloom is always the enemy (GLM-36); its strength is seen in how many shades come and how they shrink and fade, never a number (NO-09, DEC-0146).

## Follow-up

- [x] Docs updated: gloom.md, flock-and-light.md, simulation.md, modularity.md, save-system.md, tuning-reference.md, phases.md
- [x] Changelog line added
- [x] Tests: `tests/unit/ph5-3-fight.test.ts`, `tests/e2e/ph5-3-fight.spec.ts`, golden save `tests/saves/v6.json`
