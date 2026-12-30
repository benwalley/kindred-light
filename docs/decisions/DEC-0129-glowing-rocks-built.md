---
id: DEC-0129
title: PH4.7 builds glowing rocks as an optional Crystals system, with crystals' boosts in the tuning every system reads
status: Accepted
date: 2026-12-30
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/save-system.md, docs/technical/architecture.md, docs/design/tuning-reference.md, docs/design/progression.md, docs/design/information-and-journal.md, docs/design/controls.md, docs/design/ui-mockups.md, docs/roadmap/phases.md, src/sim/crystals, src/sim/pipeline.ts, src/sim/state.ts, src/save/schema.ts, src/render/rocks-layer.ts, src/render/rock-card.ts, src/render/crystal-look.ts, src/render/planet-card.ts, src/app/play.ts, src/app/journal.ts]
---

# DEC-0129: PH4.7 builds glowing rocks as an optional Crystals system, with crystals' boosts in the tuning every system reads

## Context

PH4.7 adds glowing rocks and crystals as the owner decided them (DEC-0127) and as mockup UI-021 rev 2 shows them (DEC-0128): a group of rocks is one target, groups of sparks share out about 10 to a rock and mine them all at once, each rock holds a crystal or nothing, crystals go into your stores and are set into home for good from its card. This record covers how it is built and the rules the decisions and the mockup left open.

## Options considered

| Question | Options | Chosen |
|---|---|---|
| Where the rocks are | Saved, placed as you explore; made from the seed like planets and beacons | **From the seed** (`RockSites`, `sim/crystals/sites.ts`): one candidate group in each square cell `crystals.spacing` (2.6) screens wide, in the cell's middle half, `crystals.clear` px clear of planets (10 tries, then none), never in home's cell. `crystals.rocksMin` to `rocksMax` rocks, sized for their ring (`sizeGrow` each ring out). What each holds is fixed by the seed: a surprise to you, the same in every replay (GEN-04). Only the rocks mined are saved |
| Who mines | Every spark of each group sent; all but each group's leader | **All but the leader** (yours: all but you). The group stays a group where it is, so it keeps seeing round the rocks (WLD-16), and its sparks come back to it |
| Sparks while mining | A new state the other systems learn; out of play, like home's | **`HELD`, as on home** (DEC-0122): Groups makes them `HELD` on `MineOn` and puts them back in their group on `MineOff` (or yours, if theirs is gone); Integrate sets them off beside their rock at `crystals.takeOffSpeed`. The renderer draws them pecking from the job's list. No other system changes |
| When a group starts | When sent; when its leader arrives | **When its leader is within `crystals.reach`** of the rocks' middle (your flock: `crystals.leadReach`, as far as a tap in Lead reaches, DEC-0128). A group sent elsewhere, or not there within `crystals.waitTime`, drops out |
| How the sparks share out | Evenly over every rock; about `perRock` each, rock by rock | **Rock by rock**: the nearest unopened rock opens while at least `crystals.perRock` sparks are still unplaced (or none is open), taking the nearest; the rest join the open rock with fewest. When a rock is mined out its sparks move to the rocks still open |
| How long a rock takes | A fixed time; work done | **Work done**: each spark on it adds 1 ÷ (`perRock` × `mineTime`) a second, so 10 sparks take `mineTime` (15 s), 20 half that |
| How crystals change play | Each system reads the boosts; one place applies them | **A boosted tuning** (`BoostedTuning`, `sim/crystals/boosts.ts`), handed to every system each step through the pipeline's `tuningFor` (and by `getTuning` to the renderer and the cards). The live tuning is never changed, so the panel's values stay the base ones. With no crystals set it is the live tuning itself |
| What each kind changes | — | **Speed**: `lead.topSpeed` and `lead.kick` (so the swipes to top speed stay the same, DEC-0113). **Toughness**: `send.safeSpeed`, `impact.soft` and `impact.hard`. **Sight**: `sight.reach`. **Light**: each hit takes less light (`impact.lossPerOverspeed` ÷ (1 + boost)), as if every spark held more; the Journal shows it as light a spark holds. **Holds more**: `home.holds`. **Makes faster**: `home.every` ÷ (1 + boost) |
| How much one gives | — | A ring 1 crystal gives `crystals.first` (5%) for the swarm's kinds, `holdsFirst` (4) sparks, or `budsFirst` (10%) faster budding; each ring out `farther` (1.8) times more, with no ceiling (DEC-0127). Crystals of a kind add up |
| Planet crystals | Count wherever set; only on their planet | **Only on their planet**: home, the one planet you hold until PH5. A taken planet losing its crystals is built with taking planets (PH5) |
| The save | Grow the `home` section; a section of its own | **A `crystals` section** (owner Crystals, version 1): the rocks mined (IDs), the jobs under way (groups waiting, each rock's progress, the miners), your stores and the crystals set. `SCHEMA_VERSION` goes to 2 so the new layout has a golden save; a schema 1 save loads as a world with no crystals yet. The boosts are worked out again on load |
| What makes the glyph glow (INF-04) | — | **A crystal found**, as it reaches the glyph, with a short notice ("Speed crystal · into your stores") |
| The rocks' card in Lead | Your flock only; every group | **Every group**: your flock (already there, not sent) and any other, which is sent to the rocks. In Send every group picked is sent, yours too |

## Decision

1. **Crystals** (`src/sim/crystals/`), optional, after Home and before Groups: owns the saved field `crystals`; takes `mine` (a group of rocks and the groups to send), `setCrystal` (a crystal from your stores into a planet: only home, once settled) and the debug `debugCrystal`; emits `MineOn`, `MineOff`, `RockMined` (the kind, or -1 for nothing) and `CrystalSet`. At most 8 jobs at once.
2. **The pipeline** gains `tuningFor`, the tuning the systems see this step; the sim passes the boosted tuning.
3. **Queries**: `getCrystals`, `getTuning` (boosted), `getRockSites` (rocks in a box, never what they hold), `getRockSiteAt` (a tap), `getRockSite`, `getRocksMined`.
4. **Drawing** (`src/render/rocks-layer.ts`), as UI-021 rev 2: Geodes under the dark like planets; miners pecking in their group's colour, spread evenly round their rock, chips knocked off; Rise as a rock is mined, the crystal's name in its colour or "Nothing", the crystal flying to the glyph; crystals set in home turning inside its ring. The HUD's speeds, the dark's sight and the hits' colours read the boosted tuning.
5. **The cards** (`src/render/rock-card.ts`, the planet card's crystal row) and the Journal's **Stores** page (INF-08), as the mockup.
6. **Debug**: Jump to glowing rocks, Give a crystal, `klDebug.rocks()` and `klDebug.crystals()`. Every number is under `crystals.*` on the tuning panel.

How it scales (DEC-0079): finding rocks costs the cells in view (a 64-group cache); a step costs the jobs (8 at most) and their miners (no more than your sparks); a group arriving costs one pass over the sparks, once. The rocks mined grow only as you mine them. Nothing grows with the area explored or play time.

## Consequences

- Swarm crystals change every value the systems read from the boosted tuning, so a later system that should feel a crystal reads `ctx.tuning` as it already does; the tuning panel keeps showing base values and the Journal's Stores page shows both.
- With Crystals switched off (MOD-07) there are no rocks, the card and the Stores page never show, and its save section is kept untouched (SAV-12).
- Rocks look like geodes until the planets and rocks are drawn properly (EP-047).

## Follow-up

- [x] Owner checks glowing rocks, mining and setting a crystal on the phone (confirmed 2026-12-30).
