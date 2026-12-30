---
id: DEC-0132
title: Light lives in the sparks; no pool, a limit Light crystals raise, and beacons fed from the sparks
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/design/world.md, docs/design/progression.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/glossary.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/technical/modularity.md, docs/technical/rendering.md, docs/technical/testing-strategy.md, src/sim, src/save, src/render, src/debug, src/config/tuning.ts]
---

# DEC-0132: Light lives in the sparks; no pool, a limit Light crystals raise, and beacons fed from the sparks

**Status:** Accepted. The owner decided this on 2026-12-30: "rather than the lead spark getting the extra light, every spark should get more and more up to a limit (which can be raised over time). Then they can give their light to a beacon but they have to keep 20% of their light so they don't go out accidentally." The owner answered the follow-up questions the same day.

## Context

Since PH2.5 (DEC-0097, DEC-0098) the light you gather from loose motes went into one shared **pool**, not into any spark. It showed as the Halo round your spark (later, round the leader of the group you fly), flowed into hurt sparks on its own (Auto, LGT-15), and since PH4.3 it fed beacons while you stopped beside one (DEC-0115). Every spark held up to 100 (DEC-0085).

The owner wants the light in the sparks themselves: they grow brighter as you gather, up to a limit that rises over the game, and they pay for beacons out of their own light, never so far that they go out.

## Options considered

Where a gathered mote's light goes:

| Option | Pros | Cons |
|---|---|---|
| **Spread over every spark, the emptiest first** (the owner) | Every spark grows together; hurt sparks are healed first | A drift gathered far away fills sparks you can't see |
| Into the spark that gathered it | Local and easy to read | Sparks at the edge of the stream get it all |
| Into the group that gathered it | Rewards the group you fly through motes | Groups left behind never grow |

Which 20% a spark keeps when it feeds a beacon:

| Option | Pros | Cons |
|---|---|---|
| **20% of its limit** (the owner) | A clear floor: no spark is left nearly out by feeding | A spark already under 20% gives nothing |
| 20% of what it has | Even a weak spark gives something | Leaves weak sparks weaker still |

## Decision

1. **No pool.** Light lives only in the sparks. The pool goes, and with it the Halo (LGT-14), Auto spending (LGT-15), the spend model and the tuning panel's Fill the pool.
2. **Gathered light spreads over every spark.** A gathered mote's light (`motes.worth`, 100) goes at once into every spark you have in play, the emptiest first: the lowest are raised to the next lowest, and so on, like water filling a basin, up to each spark's limit. Light left over when every spark is full is lost. Hurt sparks are healed first, so gathering heals as Auto did.
3. **The limit.** Every spark holds up to `light.limit` (100, today's full; DEC-0085's "100 for now"). **Light crystals raise it:** each Light crystal set raises every spark's limit by its share (a ring 1 crystal 5%, more farther out, PRG-09). A Light crystal no longer softens hits: DEC-0127 said it made hits take less light "as if every spark held more", and now the sparks really hold more. When the limit rises, sparks keep the light they have and have room to fill; new sparks start full at the limit, and healing fills up to it.
4. **Beacons are fed from the sparks.** When a group's leader stops beside an unlit beacon (WLD-10), that group's sparks pour their light in, `beacons.rate` a second in all, the fullest giving most. Each spark keeps `light.keep` (20%) of its limit and never gives below it, so feeding never puts a spark out; one already at or under it gives nothing. When the group has nothing left above that, feeding stops and the beacon keeps what it got (WLD-12).
5. **The look stays.** A spark's size and brightness show how full it is of its own limit (LGT-09). No mockup (the owner chose this).

## Consequences

- DEC-0085 is amended: 100 is where the limit starts. DEC-0097's Halo and Auto and DEC-0098's pool and spend model go. DEC-0115's feeding from the pool is now feeding from the sparks. DEC-0127's Light crystal now raises the limit.
- **The sim** (technical, decided here): `state.pool` goes. Light consumes `MoteTaken` and spreads the light it carries: it gathers the light of every spark in play below the limit, sorts it, and finds the level that uses the mote's light up. That costs the spark count times its logarithm, only in a step where a mote is gathered, and never grows with the world (DEC-0079). For a `BeaconFeed` it takes the ask from the feeding leader's group, each spark giving its share of what it holds above the keep, and emits `BeaconFed` with what went (a pass over the sparks, only while feeding). Beacons no longer reads `pool`: it asks while a leader is stopped beside a beacon, and Light gives what the group can. The debug `debugPool` command goes. `light.limit` and `light.keep` are new tuning; `motes.spend`, `motes.autoRate` and `motes.fullLook` go. The crystals' boosts raise `light.limit` instead of lowering `impact.lossPerOverspeed`.
- **The save** (schema 4): `flock.pool` goes. A schema 1 to 3 save migrates: its pool is spread over its sparks like a gathered mote (up to 100), and the rest is lost.
- **Balance to watch:** a beacon costs `beacons.cost` (3,000) and the first starts half full, while 10 full sparks can give 800. Lighting one now takes several trips, or a bigger flock. The numbers are unchanged for the owner to tune on the phone.
- **Performance:** spreading a mote sorts the sparks' light once in a step with a gathered mote; feeding passes over the sparks once a step while it lasts. Neither grows with the world or play time.

## Follow-up

- [x] Docs updated: flock-and-light, world, progression, tuning-reference, ui-mockups, glossary, simulation, save-system, modularity, rendering, testing-strategy.
- [x] Changelog line added.
- [x] Code and tests changed: `src/sim` (Light, Beacons, Healing, Home, crystals' boosts, state), `src/save` (schema 4), `src/render`, `src/debug`, `src/config/tuning.ts`.
