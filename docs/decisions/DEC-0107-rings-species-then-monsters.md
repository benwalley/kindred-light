---
id: DEC-0107
title: Rings take turns, a species then a monster; the old ring rules are dropped
status: Accepted
date: 2026-12-28
deciders: [Project owner]
supersedes: [DEC-0022]
affects: [docs/design/world.md, docs/design/species-and-trust.md, docs/design/flock-and-light.md, docs/design/outposts.md, docs/design/progression.md, docs/design/tuning-reference.md, docs/design/README.md, docs/technical/content-pipeline.md, docs/technical/world-generation.md, docs/technical/architecture.md, docs/technical/simulation.md, docs/technical/README.md, docs/glossary.md, docs/vision.md, docs/open-questions.md, docs/roadmap/phases.md]
---

# DEC-0107: Rings take turns, a species then a monster; the old ring rules are dropped

## Context

Since DEC-0037 each ring adds one new kind of encounter (a species, a monster or a hazard) instead of a physics rule, but the ring table in world.md was still the old plan for a hollow with a "down": ice rocks where landings slide, spring rocks, cracked rock, deep wells (DEC-0022), currents and still zones, with species whose traits were climbing and floating. OQ-29 had to be answered before PH4, because PH4 generates rings 1 to 3 and PH4.1 sets up the registries that hold them (DEC-0011).

The owner answered on 2026-12-28, at the start of PH4.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| Shape of the rings | Alternate (species rings and hazard rings take turns); a species every ring with hazards mixed in; hazards first, species from ring 4 | **Alternate** |
| Which old ring rules stay as hazards | Deep wells, currents, still zones, springy planets (ice and cracked rock dropped either way) | **None of them:** "I want the exploring and fighting to be the main goals" |
| With no hazards, what the in-between rings bring | A species then a monster; a species then a new kind of Gloom; a species every ring | **A species, then a monster** |

## Decision

1. **Rings take turns.** Odd rings (1, 3, 5) each bring a new **species** to meet and befriend; even rings (2, 4, 6) each bring a new kind of **monster** to fight. Each ring still brings exactly one new encounter (WLD-01). Ring 1 is home and the Glimmers. Rings 7 and beyond mix what came before, with rare new ones added in updates.
2. **Monsters are wild:** they have no trust and no kin, so fighting them never costs kindness (P3). This answers the first half of OQ-27; whether any species is hostile from the start stays open there.
3. **The old ring rules are all dropped:** ice rocks, spring rocks, cracked rock, deep wells (supersedes DEC-0022), currents and still zones. Exploring and fighting are the main goals. Planet pull stays as built (WLD-40 to WLD-43): it is part of flying, not a ring's rule.
4. **The Gloom is everywhere**, stronger farther from home (WLD-04, GLM rules), and is not a ring's encounter.
5. **In PH4 the rings differ by their planets** (sizes, spacing, colours); their encounters come when the systems for them exist: species in PH6, monsters once fighting exists (PH5 builds fights against the Gloom). Which species and monsters, and how monsters fight, are OQ-38 and OQ-39.

## Consequences

- World generation (PH4.2) needs only plain planets: no surface behaviours (grip, bounce, breaking), so the planet kinds registry is small (plain planets, the hearth, home) and the sim gains no new physics for rings.
- A ring's encounter is data: a ring names a species or a monster by ID (DEC-0011). Rings 3 to 6 are mostly data plus each monster's behaviour.
- **Ruled out:** deep wells, currents, still zones, springy, icy and cracked planets as ring content. Backlog ideas (EP-002 zero-g seas, EP-003 split gravity, EP-004 new rock types) stay ideas and would need the owner's say-so.
- The species list (Clingers, Puffs, Stones, Menders, Beacons-folk) kept traits written for the old world (climbing, floating, breaking cracked rock, holding steady in currents). Which species arrive in rings 3 and 5, and what each does in space, is re-planned before PH6 (OQ-38). No species is removed by this decision.
- **Pillars:** P1 unchanged (no new control). P3 strengthened: monsters give a reason to fight that isn't taking from people. P4: each region still adds one new kind of encounter.
- **Save:** none yet. **Code:** nothing built implements the old ring rules; `deepWell.pull` was never built.
- PH8's steps (rings 4 to 6 with wells, currents and still zones) are re-planned before PH8 starts. Ring 2's monster needs fighting, so it is placed when PH5 and later phases are re-planned.

## Follow-up

- [x] Docs updated: world, species-and-trust, flock-and-light, outposts, progression, tuning-reference, design README, content-pipeline, world-generation, architecture, simulation, technical README, glossary, vision, phases
- [x] Open questions: OQ-29 closed; OQ-27 partly answered; OQ-38 and OQ-39 added
- [x] Changelog line added
- [ ] Re-plan PH8 (rings 4 to 6) and place ring 2's monster when later phases are re-planned
