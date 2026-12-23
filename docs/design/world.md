---
title: The world
status: approved
owner: Project owner
last_updated: 2026-12-23
decisions: [DEC-0011, DEC-0017, DEC-0019, DEC-0020, DEC-0022, DEC-0035, DEC-0037, DEC-0044, DEC-0061, DEC-0064, DEC-0079, DEC-0094, DEC-0098]
---

# The world

The world is an endless 2D universe of planets and other bodies in space, with no "down", generated in chunks from one seed around your home (**P4**, DEC-0037). The farther from home, the stranger the encounters: each ring adds one new kind of encounter (a species, a monster or a hazard), so learning never stops.

> **Changed:** this was a dark hollow of floating rock where each ring added a new physics rule to steer through. With travel and meeting as the focus (DEC-0034), rings now add encounters instead (DEC-0037). New text says **planet**; "rock" below means the same thing until this doc is rewritten. The ring table below is the old plan, kept until the rings are re-planned before PH4 ([OQ-29](../open-questions.md)).

## Rings outward from home

| Ring | Distance from home (screens) | New rule introduced | New species to meet | First built in |
|---|---|---|---|---|
| 1. Hearthfield | 0 to 3 | Stone grips, gentle gravity, plenty of light | Glimmers (the basic sparks) | PH4 |
| 2. Frostdrift | 3 to 8 | Ice rocks: no grip, landings slide | Clingers (sticky) | PH4 |
| 3. Bloomreach | 8 to 15 | Spring rocks throw the flock | Puffs (floaty) | PH4 |
| 4. The Wells | 15 to 25 | Deep wells: rocks or empty points whose pull is strong enough to trap the flock in orbit until it slingshots out (DEC-0022). Every rock pulls a little everywhere (DEC-0017). | Stones (heavy) | PH8 |
| 5. Streamways | 25 to 40 | Currents: rivers of gravity that carry the flock | Menders (healers) | PH8 |
| 6. Stillness | 40 to 60 | Still zones: your swipe does nothing, so momentum is everything | Beacons-folk (bright) | PH8 |
| 7 and beyond | 60+ | Mixes of earlier rules, plus rare new ones (zero-g seas, split gravity) added in updates | Rare species | Post-1.0 ([EP-001](../roadmap/backlog.md)) |

Names are working names ([OQ-01](../open-questions.md)). Distances are starting guesses for tuning.

| ID | Rule |
|---|---|
| WLD-01 | Each ring introduces exactly one new kind of encounter: a species, a monster or a hazard (DEC-0037). |
| WLD-02 | Rings blend at their edges and each chunk picks from its ring's palette, so no two areas look alike. |
| WLD-03 | The same seed always generates the same world ([GEN rules](../technical/world-generation.md)). |
| WLD-04 | Difficulty rises with distance from home, never with time played. Near home is always gentle. |
| WLD-05 | Each new ring must teach its rule without any text (gate for PH8). The first encounter is a safe, obvious example of the rule. |
| WLD-06 | Rings, rock types and species are data, not code branches, so new ones can be added in updates without touching the core ([content-pipeline.md](../technical/content-pipeline.md), DEC-0011). |

## What sits in the world

| Thing | Description |
|---|---|
| **Rocks** | Stone, ice, spring, cracked (heavy sparks break it), and deep wells. Every rock pulls sparks gently ([rock pull](#rock-pull)). Plain shapes (circles and rounded boxes) keep collisions cheap. |
| **Settlements** | Rocks with a hearth and a species living on them. Each has a hearth light level and a trust level toward you. You meet them from orbit; you can't land on them. See [species-and-trust.md](species-and-trust.md). |
| **Gloom rocks** | Settlements the Gloom has latched onto. They show how much shadow covers them. See [gloom.md](gloom.md). |
| **Beacons** | Dead lights. Feed one enough light and it lights its whole region for good: the Gloom can't grow there, your flock heals there, and hidden things appear. |
| **Loose light** | Drifting motes that the flock collects by passing through them (LGT-13). As built (PH2.5, DEC-0098): out in the dark, beyond about 900 px of the start, in drifts of about 20 and alone, never close to a planet; placed from the seed, and once gathered gone, for now ([OQ-36](../open-questions.md#oq-36)). |
| **Home** | Your first rock. It grows as species settle there, and makes sparks like any planet you hold (DEC-0064). |
| **Outposts** | Rocks where you left part of your flock. They make sparks up to a limit and level up when fed (DEC-0064). See [outposts.md](outposts.md). |

### Rock types

| Type | Behavior | Ring |
|---|---|---|
| Stone | Grips: sparks settle quickly. | 1+ |
| Ice | No grip: landings slide. | 2+ |
| Spring | Throws the flock away along its normal. | 3+ |
| Cracked | Breaks when enough heavy (Stone) sparks hit it hard enough, opening routes. | 4+ |
| Deep well | A rock or empty point with a far stronger pull than ordinary rocks; can trap the flock in orbit (DEC-0022). | 4+ |

## Rock pull

Every rock draws sparks in a little, so a flock can land on it, be caught in orbit around it, or slingshot past it (DEC-0017). Since DEC-0037 this is mainly a hazard: it bends a fast flock toward a planet, which is where crashes at speed come from (FLK-83). Avoidance (FLK-82) works against it. Shown in mockup [UI-001 rev 4](ui-mockups.md#registry).

| ID | Rule |
|---|---|
| WLD-40 | Every rock pulls each nearby spark toward its center. The pull is stronger for bigger rocks, falls off with the square of distance, and fades to nothing at about four radii. |
| WLD-41 | The pull is slight: it bends a passing flock, catches a slow one into orbit or onto the surface, and throws a fast one around in a slingshot. It never holds a flock against a full-strength swipe (except deep wells, DEC-0022). |
| WLD-42 | Rock pull is a world force on each spark's own motion, not a flocking force, and the slow-motion preview includes it (FLK-50). |
| WLD-43 | Each rock's field is readable: a faint halo around the rock shows roughly how far its pull reaches. |

**As built in PH1.10** (DEC-0044), from UI-003 rev 2: pull = `rock.pull` (0.45) × 180 px/s² × (r / 60 px) × (r / d)², fading linearly from the surface to nothing at 4 radii; none inside the rock. The largest PH1 planet (104 px) pulls 140 px/s² at its surface, less than a spark's agility, so it never holds a flock against a full push (WLD-41). The halo reaches 2.6 radii and is fainter the weaker the pull. The heading line includes the pull (WLD-42, where the slow-motion preview was). In Lead the leader never rests on a planet: a slow leader near one is held in orbit by its engine (CTL-20, DEC-0061). Until world generation (PH4.2), the planets are a test field made tile by tile from the world seed, with a warm planet near the start where home goes in PH4.4.
| WLD-44 | Populated rocks hold visitors in orbit instead of letting them land ([SOC-50](species-and-trust.md#meeting-a-settlement-from-orbit), DEC-0020). |

## Beacons

| ID | Rule |
|---|---|
| WLD-10 | Each region has one beacon. Feeding it enough collected light lights the region permanently. |
| WLD-11 | A lit region: the Gloom cannot grow there, your flock heals slowly there, and hidden things appear (paths, settlements, loose light). Until beacons (PH4.3), one lit zone round the warm start planet heals (PH2.4, LGT-10, DEC-0094), shown as a soft warm pool of light (UI-013). |
| WLD-12 | A half-fed beacon keeps its progress forever and shows as unfinished business on the map. |
| WLD-13 | Lighting a beacon is a big moment: strongest light, a short slow-down, a swell of sound ([progression.md](progression.md#the-big-moments)). |

## Home

| ID | Rule |
|---|---|
| WLD-20 | Home is the first lit rock and the origin of the world seed. |
| WLD-21 | Home grows as species settle there, increasing healing speed and how many sparks the flock can hold (flock capacity). |
| WLD-22 | The memory sky above home shows lost veterans as named stars ([progression.md](progression.md)). |

## Time and change

| ID | Rule |
|---|---|
| WLD-30 | The world only changes while you play, and only near you (an active radius of chunks around the flock). |
| WLD-31 | Nothing decays while you are away (NO-06). Closing the app freezes the world exactly. |
| WLD-32 | Exception: sparks on their own (strays, FLK-70) keep travelling and choosing while you play, even beyond the active radius, on a cheap low-rate path ([simulation.md](../technical/simulation.md#strays)). They stop when the app closes. |
| WLD-33 | Exception: planets you hold and friendly settlements make sparks while you play, even beyond the active radius, up to each planet's limit, on a cheap low-rate path (OUT-02, SOC-24, DEC-0064). They stop when the app closes (NO-06). Whether the Gloom also acts far from you is [OQ-32](../open-questions.md). |
| WLD-34 | **Built for months:** one world is played for months, and your sparks, groups and outposts can be spread across a huge area of it. It must stay smooth however far you have gone and however long you have played; things far from you, or off screen, may be simulated more cheaply, as long as you never notice ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md)). |

## Future extensions

Ring 7+ mixes and rare rules ([EP-001](../roadmap/backlog.md)), zero-g seas ([EP-002](../roadmap/backlog.md)), split gravity ([EP-003](../roadmap/backlog.md)), new rock types ([EP-004](../roadmap/backlog.md)), hand-authored landmarks inside the generated world ([EP-006](../roadmap/backlog.md)), wordless lore ([EP-007](../roadmap/backlog.md)).
