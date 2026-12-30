---
id: DEC-0098
title: Loose light motes and the light pool (PH2.5 build)
status: Accepted
date: 2026-12-23
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/save-system.md, docs/design/flock-and-light.md, docs/design/world.md, docs/design/tuning-reference.md, docs/roadmap/phases.md, src/sim/motes, src/sim/light, src/sim/state.ts, src/sim/events.ts, src/sim/pipeline.ts, src/sim/queries, src/config/tuning.ts, src/render/play-scene.ts, src/app/play.ts]
---

# DEC-0098: Loose light motes and the light pool (PH2.5 build)

> **Amended by [DEC-0132](DEC-0132-light-lives-in-sparks.md) (2026-12-30):** the pool and the spend model are gone. A gathered mote's light spreads over every spark, the emptiest first, up to each spark's limit.

## Context

PH2.5 adds loose light motes that the flock gathers by flying through them, and the shared pool their light goes into (LGT-13). The owner chose how they look and how the pool is spent in mockup UI-014 (DEC-0097): Ember, Absorb, Halo and Auto. Light alone writes `light` (MOD-02, DEC-0086); a new system must be optional (MOD-07), with its rules swappable (MOD-03); and a save can last months over a huge area, so nothing per step may grow with the area explored or play time (DEC-0079). There is no world generation or chunk store yet (PH4.2, PH4.5), so motes are placed in the test field, as planets are.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Motes placed per tile from the seed; only the IDs gathered are kept** | Nothing to save but what changed; any part of a huge world has its motes without having been visited; the same seed and tuning always give the same motes | The set of IDs gathered grows by one per mote gathered (small: a few bytes each) |
| A saved list of every mote, made as the flock explores | Easy to add or move motes later | The save and the work per step grow with the area explored (DEC-0079 fails) |
| Motes as sparks of a special kind in the spark arrays | Reuses the spatial hash | Every spark system would have to skip them; thousands of motes would cost as much as sparks |

For the pool:

| Option | Pros | Cons |
|---|---|---|
| **Light owns the pool; Motes asks by `MoteTaken`** | Light stays the one writer of light and the pool; with Motes off the pool is just never filled | One more event type |
| Motes owns the pool | Simple | Spending writes `light` and the pool together, so Light would write a field Motes owns (MOD-02 fails) |

## Decision

- A new optional **Motes** system runs between Healing and Light. Motes are placed tile by tile (`motes.tileSize`, 1,000 px) by `MoteField` from the `motes` stream for that tile: a drift of `motes.driftSize` (20) motes with chance `motes.driftChance` (0.45), thicker in its middle over `motes.driftRadius` (140 px), and up to 8 lone motes each with chance `motes.loneChance` (0.3). None lies within `motes.clearStart` (900 px) of the warm start planet or within `motes.rockGap` (40 px, plus its wander) of a planet's surface. Every draw is made whether a mote is kept or not, and distances are compared squared (SIM-03). Each mote wanders slowly round its place, on a circle up to `motes.wander` (28 px) wide at up to `motes.wanderPace`, worked out from the time, so its place needs no state.
- Each mote has an ID from its tile and its number in the tile. Motes keeps the IDs gathered in **`motesTaken`**, an open-addressed hash set, saved. Each step it finds every tile within `motes.reach` + `motes.wander` of a spark in play, each once, and for each mote there not yet gathered it looks in the spatial hash for a spark within `motes.reach` (16 px). The first spark it finds gathers it: the ID joins `motesTaken`, and a **`MoteTaken`** event (32) carries the spark, the mote's ID and `motes.worth` (100). Any spark in play gathers, in any group or none. Gathered motes stay gone, for now ([OQ-36](../open-questions.md#oq-36)).
- **Light** owns the saved **`pool`** and adds each `MoteTaken`'s worth to it. While the pool holds light, every 0.25 s (`SPEND_EVERY`) it takes one slice of the sparks and asks the **spend model** (`motes.spend`) how much each gets: `auto` (0) gives a hurt spark `motes.autoRate` (20) light a second, past LGT-10's healing cap (LGT-15); `none` (1) gives nothing, so the pool only fills. A spark never gets more than it is missing or than the pool holds. Its contract: never negative, never more than missing or the pool, nothing from an empty pool or to a full spark.
- The **renderer** draws the motes the `getMotes` query gives for the screen (Ember), streaks a gathered mote into its spark and flashes the spark whiter (Absorb, from `MoteTaken`), and draws a faint warm halo round your spark from `getLightPool`, fullest at `motes.fullLook` (Halo).

## Consequences

- How it scales (DEC-0079): one pass over the sparks to find their tiles, then only the motes in those few tiles, each checked against the hash cells round it; spending is a slice of the sparks a step. Tiles are cached (1,024) as planets are. Nothing per step grows with the area explored, the distance between groups or play time. `motesTaken` grows by one ID per mote gathered, and a lookup costs the same however big it is. About 0.8 ms a step with 1,000 sparks on a desktop.
- Switching Motes off leaves the game as before PH2.5: no motes are gathered and the pool stays empty (a knockout test runs it). Light still spends whatever the pool holds.
- When chunks arrive (PH4.2, PH4.5), motes may be placed by the chunk generator instead, and the IDs gathered can move into each chunk's delta, so the set is kept per chunk rather than as one set. Saves are not built yet (PH4.5), so nothing needs migrating now.
- Motes count as gathered whoever passes, a sent group or a spark waiting on its own, which reads as the flock's light.

## Follow-up

- [x] Docs updated: simulation, modularity, save-system, flock-and-light (LGT-13 to LGT-15), world (Loose light), tuning-reference, phases (PH2.5)
- [x] Changelog line added
- [x] Tests: tests/contracts/spend-model.contract.ts, tests/unit/ph2-5-motes.test.ts
