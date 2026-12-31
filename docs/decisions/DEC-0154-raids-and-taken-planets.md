---
id: DEC-0154
title: PH5.5 builds raids on your planets and the Gloom taking planets in the Gloom system, guards in Home, with schema 8
status: Accepted
date: 2026-12-31
deciders: [Lead developer]
supersedes: []
affects: [src/sim/gloom, src/sim/home, src/sim/groups/system.ts, src/sim/crystals/system.ts, src/sim/state.ts, src/sim/events.ts, src/sim/commands.ts, src/sim/queries/index.ts, src/save/schema.ts, src/app/journal.ts, src/render/journal-ui.ts, src/app/play.ts, src/debug/debug-tools.ts, src/config/tuning.ts, docs/design/gloom.md, docs/design/outposts.md, docs/design/information-and-journal.md, docs/technical/modularity.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/design/tuning-reference.md]
---

# DEC-0154: Raids on your planets, guards, and planets the Gloom takes

## Context

PH5.5 is the Gloom coming for your planets (GLM-37, DEC-0134): a warning when a swarm enters the light round a planet you hold, an attack that starts slowly and speeds up, the sparks on and near it defending, and with none left the planet taken, losing its crystals (OUT-16); and the Gloom taking empty planets (GLM-31). It happens wherever you hold a planet, while the game is open (GLM-38, NO-06). The warning is approved: the Journal's glyph turns red and beats until opened, then stays red until the attack is over, and the World page says what is happening with Go there (DEC-0147, DEC-0148, UI-026 rev 3). Defenders come out to meet attackers (GLM-44). Systems stay independent (modularity.md) and nothing may grow with the world (DEC-0079). Home and every planet you hold follow the same rules (DEC-0152).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A: a raid is a new kind of swarm in the Gloom system, which also decides when a planet is taken; Home takes the planet's ring sparks off as a group of guards and puts them back after; Crystals drops the crystals of a planet taken | One writer per piece of state (MOD-02); guards are ordinary sparks, so steering, flocking, the fight and Light all work on them unchanged | Guards appear as a group in Send while they are out |
| B: the planet's ring fights from where it is, without the sparks coming off | Nothing new in Groups | Ring sparks are out of play (`HELD`) and have no place in the sim: the fight would need a second kind of spark; GLM-44 asks for them to come out in a line |
| C: a separate Raid system | Raids explicit | A second system writing `gloom` (shades, planets); more coupling |

## Decision

Option A:

- **Raids** (Gloom, `raids.ts`, `SwarmKind.raid`): every `gloom.swarmEvery` (10 s) each planet you hold with no raid on it may draw one, a chance of `gloom.raidChance` (3%) from the nearest Gloom planet within `gloom.raidReach` (6 screens) with at least `gloom.swarmMin` shades: `gloom.raidShare` (half) of them, at most `gloom.raidMax` (16); at most `gloom.raidCap` (2) out at once. A swarm slot remembers its planet (`to`, `toX`, `toY`, `toR`), when it entered the light (`warnedAt`), whether it is near (`near`) and how long its planet has been undefended (`took`).
- **Coming in** (`fight.ts`): a raid's shades go no faster than `gloom.raidSpeed` (40 px/s) until one is within the planet's light (its surface plus `sight.homeLight`), then from `gloom.raidSlow` (25 px/s), `gloom.raidAccel` (4 px/s²) faster each second up to `gloom.shadeSpeed`, as UI-026 played it. At a planet of yours that moment is the warning (`RaidWarned`). Near the planet (within `gloom.alert`) they pick the sparks defending it as hunters pick their group's; with none, they settle onto its ring on their side. They lock onto any spark in reach on the way.
- **Guards** (Home, GLM-44): with a raid near a planet you hold (its `near`, read a step late) and none of its guards out, every spark on its ring comes off, filled as any taken off (DEC-0132), into a list `guards`, and Home emits `Guarding` (how many, and the way to the raid). Groups makes them a new group, with the next star name and colour, going to stand `gloom.post` + `gloom.duel` off the planet on the raid's side. A planet under a raid buds nothing. With the raid gone, guards still in play within `gloom.alert` fly back down (`PutOn`). A planet still settling keeps its sparks on it.
- **Taken** (GLM-31, GLM-37): with the raid near and no spark of yours in play within `gloom.alert` of the surface, and none on the planet, landing or budding, for `gloom.takeTime` (4 s), the planet is the Gloom's: its record gets `taken`, it holds the raid's shades and refills from play time like any Gloom planet, by its size and ring (`takenSite`: no jitter, no Held). `PlanetTaken`: Home lets it go (home is empty again, another planet is dropped), and Crystals drops every crystal set in it (OUT-16). A taken planet is attacked and freed like any other; freed, it is nobody's and can be settled again, home too.
- **Spreading** (GLM-31): at the same check, near each of your planets and groups, with a chance of `gloom.spreadChance` (2%), the nearest Gloom planet within `raidReach` raids the empty planet nearest it within `gloom.spreadReach` (4 screens): nobody's, or a planet whose Held you left free or gave light (never home unless it is yours, never a rock-field rock). It gives no warning.
- **Over**: a raid with no shades left is over (`RaidOver` 0 if it warned you); one whose planet can no longer be taken goes home. `RaidOver` 1 goes with `PlanetTaken` for a planet of yours.
- **The Journal** (DEC-0147, DEC-0148, UI-026 rev 3): the glyph is red while any raid that warned you goes on (`countRaidsWarned`), beating until the Journal is opened after the latest warning. The World page starts with Now: "Shades are in Home's light" or "The Gloom is attacking Home" with Go there, how many are on it and guarding it, and a line on what to do; after, under Lately, "Home held against the Gloom" or "The Gloom took Home" with Show, and the glyph glows gold. A taken home's card is the attack card, titled "Home, taken"; Places says "Home, taken".
- **Save**: schema 8: `home` 3 adds each planet's `guards`; `gloom` 4 adds each planet's `taken` and the raid fields of the swarms. Older saves load with nothing taken and no raid out.
- **Debug**: the tuning panel's Raid a planet sends a raid of `gloom.raidMax` at the planet you hold nearest you.

## Consequences

- A step costs the swarm and shade slots (fixed room), each raid's look at the sparks within `gloom.alert` of its planet through the spatial hash, and for each planet you hold a look at the 8 swarm slots. The check every 10 s looks round each planet you hold and each group. Holding grows with what the player settles, not with the world explored (as DEC-0153). A raid far from you is a few individual shades in the fixed room, not one record as gloom.md first planned: the room keeps the cost bounded, so the simpler form was kept.
- Guards are a group in Send while out: the player can send them elsewhere, and then they are not put back.
- The Gloom only acts while the game runs (NO-06): raids are rolled per step from the seed and saved as they are.
- Taken planets are kept in `gloom.planets` for good while the Gloom holds them, so the save grows with the planets fought over, as before.

## Follow-up

- [x] Docs updated: gloom.md, outposts.md, information-and-journal.md, simulation.md, modularity.md, save-system.md, tuning-reference.md, phases.md
- [x] Changelog line added
- [x] Tests: `tests/unit/ph5-5-raids.test.ts`, `tests/e2e/ph5-5-raids.spec.ts`, golden save `tests/saves/v8.json`
