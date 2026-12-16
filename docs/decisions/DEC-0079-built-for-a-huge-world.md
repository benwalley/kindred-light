---
id: DEC-0079
title: Built for a months-long game in a huge open world
status: Accepted
date: 2026-12-15
deciders: [Project owner]
supersedes: []
affects: [AGENTS.md, docs/technical/performance-budget.md, docs/technical/simulation.md, docs/technical/architecture.md, docs/design/world.md, docs/process/development-standards.md, docs/templates/feature-spec.md, src/sim]
---

# DEC-0079: Built for a months-long game in a huge open world

## Context

Twice on 2026-12-15 the game slowed to a crawl as the flock spread out: first as groups were sent far apart (DEC-0076), then as sparks knocked off course fell behind on a long flight (DEC-0077). Both times something per spark grew with the area the flock covered. Short tests in one place missed it.

The owner then said, in their words: "the same game could be played for months, so there could be sparks across a huge area, so every decision should be architected considering this huge open world and the performance that is necessary to keep it running smoothly even if things outside the screen need to simulate differently."

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Fix scale problems as they show up | No up-front work | Each one is found by the owner as a slowdown in play, after it ships; fixes come late and touch many systems |
| **Make world scale a rule every decision must meet** | Problems are designed out; each system says how it behaves far away and after months | A little more thought and testing per feature |

## Decision

**Every design and technical decision assumes one save is played for months, across a huge open world, with sparks, groups, planets and outposts spread over all of it.** The game must stay smooth however big the explored area, however far apart things are and however long the save has been played. Things far from you, or off screen, may be simulated differently from things you see, as long as you never notice the difference.

The rules (WS = world scale):

| ID | Rule |
|---|---|
| WS-01 | **Nothing on the per-frame or per-step path grows with the world.** A step's cost depends only on what is near you and your groups (bounded), plus a fixed budget for everything else. It never grows with the area explored, the distance between things, the number of far things, or play time. |
| WS-02 | **Find things by place, through a spatial index** (cells, tiles or chunks). Never scan everything, and never build one box round things that may be far apart (DEC-0076, DEC-0077). |
| WS-03 | **Simulation levels by distance.** Near you and on screen: the full simulation at `sim.hz`. Off screen or farther away: cheaper rules, a lower rate, or both. Far away: frozen and stored compactly, or moved on along a cheap low-rate path (WLD-30 to WLD-33). Each system says which levels it has. |
| WS-04 | **Seamless and fair across levels.** What you find when you come back must be believable and consistent with what the cheap path did, with no pop, jump or burst of work as things change level. It stays deterministic (SIM-02): the same seed and commands give the same world. |
| WS-05 | **Data grows with what the player has made, not with the area flown.** Far things are stored compactly; saves stay small and quick to write (PERF-09) after months. Anything made from the seed is remade, never saved. |
| WS-06 | **Big coordinates work.** Positions, IDs and keys must stay exact far from the start: a straight hour of flying at top speed covers about 1.5 million px, and months of play can go much farther. |
| WS-07 | **Measured spread out and long.** Performance checks include a long session with the flock spread wide (fly fast in one direction for minutes, crashing into planets; send groups far apart; leave sparks waiting behind), not only short runs in one place. Tests guard each scale rule a system relies on. |
| WS-08 | **Every new system or feature says how it scales:** what it costs far away and off screen, what it stores after months, and which simulation levels it has (the feature-spec template's "World scale" section). |

## Consequences

- Each feature spec and design review answers WS-08 before code is written.
- Systems that act far from you (strays, planets making sparks, the Gloom, outposts) are built with their cheap path from the start, not added later.
- The definition of done gains a world-scale check; the performance budget gains PERF-11.
- Pillars: no pillar changes. This serves P4 (one endless world that remembers you) and the long-haul player in [vision.md](../vision.md).
- Saves: none now. WS-05 shapes the save format in PH4.5.
- Known limits today, to fix before they matter (WS-06):
  - Spark positions are `Float32Array`: at 1 million px from the start a position is only exact to 1/16 px, at 4 million px to 1/4 px, so motion turns jerky far out. Fix in PH4.2 with chunk-relative positions or rebasing the origin.
  - A planet's ID packs its tile into 14 bits per axis, so IDs repeat every 16,384 tiles (about 8.5 million px). Fix in PH4.2 when chunks bring their own IDs.

## Follow-up

- [x] Docs updated: AGENTS.md, performance-budget.md (PERF-11), simulation.md (simulation levels), architecture.md, world.md (WLD-34), development-standards.md (definition of done), feature-spec template
- [x] Changelog line added
- [ ] PH4.2: positions exact far from the start, and planet IDs that never repeat (WS-06)
- [ ] `npm run bench` adds a spread-out world (sparks waiting along a long flight, groups far apart) beside its compact flock (WS-07)
- [ ] Each system's contract states its simulation levels once a second level exists (WS-03)
- [ ] The renderer skips sparks far off screen (it draws every spark today)
