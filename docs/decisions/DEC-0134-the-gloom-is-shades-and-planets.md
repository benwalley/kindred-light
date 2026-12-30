---
id: DEC-0134
title: The Gloom is shades and the planets it holds; fights dim sparks; PH5 re-planned
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: []
affects: [docs/design/gloom.md, docs/design/flock-and-light.md, docs/design/species-and-trust.md, docs/design/progression.md, docs/design/world.md, docs/design/onboarding.md, docs/design/information-and-journal.md, docs/design/README.md, docs/glossary.md, docs/open-questions.md, docs/roadmap/phases.md, docs/roadmap/README.md, docs/roadmap/backlog.md, docs/process/playtesting.md, docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/architecture.md, docs/technical/world-generation.md]
---

# DEC-0134: The Gloom is shades and the planets it holds; fights dim sparks; PH5 re-planned

## Context

PH5 (the Gloom) could not start until it was re-planned around the Gloom as a rival swarm (DEC-0064, DEC-0110), and OQ-24, OQ-32, OQ-33 and OQ-34 were decided. OQ-37 (the dark motes' name) was also due before PH5. On 2026-12-30, when the owner closed PH4 and said to start PH5, they answered three rounds of questions.

Since then, any spark can go out (DEC-0131), and light lives in each spark up to a limit (DEC-0132). So a fight can be a trade of a spark's own light.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| Can the Gloom be won over (OQ-24)? | Never; beaten shades leave light; some later | **Never: it is always the enemy** |
| A spark that goes out near the Gloom (GLM-21) | Captured and freed later; captured and turned; lost like any other | **Lost like any other**: no capture |
| Warning before the Gloom takes your planet (OQ-32) | Time to get there; a fixed few minutes; a long siege | **In the owner's words:** "There will be a warning when they get into the light around a planet, and start attacking slowly and then faster. If I don't leave units close to defend, they might take the planet. That's part of the strategy." |
| What a fight does to a spark (OQ-33) | It dims; the stronger side wins; one for one by worth | **It dims** |
| How you attack a Gloom planet (OQ-34) | Being near is attacking; choose on the planet card; both | **Choose on the planet card** |
| The Gloom's units' name (OQ-37) | Shades; Murk; keep "dark motes"; Wisps | **Shades** |
| The old Gloom clouds (GLM-01 to GLM-05, GLM-20) | A shadow round Gloom planets only; drop them; keep roaming clouds too | **Drop the clouds** |
| Ring 2's monster (OQ-39) | Later, PH5 is the Gloom; in PH5; the Gloom is ring 2's monster | **Later**: PH5 is the Gloom |
| PH5's steps | The proposed seven; freeing moment earlier; strays out of PH5 | **The proposed seven** |
| A freed empty Gloom planet | Empty, yours to settle; yours at once | **Empty, yours to settle** |

## Decision

1. **Always the enemy** (closes OQ-24). The Gloom is never befriended, freed or won over, and never talks. You free planets from it, never the Gloom itself.
2. **Shades** (closes OQ-37). The Gloom's units are **shades**. "Motes" means only loose light (LGT-13).
3. **No clouds.** The Gloom is only its shades and the planets it holds. GLM-01 to GLM-06 are removed: it does not grow where light is low or drift over rocks; it spreads by its shades taking planets. A Gloom planet's **shadow** is the shades it holds, so it shrinks as they go (GLM-11). Only shades take light from sparks (GLM-20).
4. **No capture.** A spark that goes out near the Gloom is lost like any other. GLM-14, GLM-21 and PRG-05 (rescue as redemption) are removed, and the Captured state goes.
5. *(Amended by DEC-0136: a fight takes time and drains both ways; the loser goes out in a puff of light.)* **A fight dims** (closes OQ-33's rule). When a spark meets a shade, the shade is gone and the spark loses light equal to the shade's strength divided by the spark's **worth**. Worth comes from species, age and veteran status, and upgrades such as the Toughness crystal; it is 1 until those are built (PH6, PH7). A spark with more light lasts through more shades. It goes out only when its light runs out (LGT-04). Shades farther out are stronger. The numbers are tuning values, set by feel in PH5.3.
6. **Attacking a Gloom planet** (closes OQ-34). Orbit it (fly there in Lead, or send a group in Send) and tap it to open its planet card. Choose how many sparks attack, as you choose how many go onto your own planet (DEC-0119). They dive in and fight its shades. The rest stay in orbit and fight any shades that come out at them. When its last shade is gone the planet is freed, with the freeing moment (GLM-12).
7. **A freed empty planet is empty again.** You can settle it from its planet card, like home (DEC-0119). A Gloom planet where people still live is beaten first and then talked to or taken (DEC-0110, PH6).
8. **The Gloom comes for your planets** (closes OQ-32). Swarms set out from Gloom planets for planets you hold, more often the longer your groups stay at one planet (GLM-35). You are warned when a swarm enters the light round a planet you hold. It attacks slowly at first, then faster. Sparks on the planet and in orbit round it fight back on their own. With no sparks left to defend it, the planet is taken: it becomes a Gloom planet and loses every crystal set in it (OUT-16). Leaving sparks on or near a planet to guard it is part of the strategy. This happens wherever you hold a planet, while the game is open, never while it is closed (NO-06).
9. **Monsters come later** (part of OQ-39). PH5 builds only the Gloom: everywhere, with more and stronger Gloom farther out. Ring 2's monster and the others come with the deeper rings (PH8), reusing PH5's fight.
10. **PH5 re-planned** in seven steps, two of them mockups first; see [phases.md](../roadmap/phases.md#ph5-the-gloom). The gate stays: freeing a large Gloom planet is the best moment in the game so far.

## How it scales (DEC-0079)

Lead developer's plan, checked in PH5.2 to PH5.5:

- Gloom planets live in the world's planet index. One far from everything of yours is a count of shades and when it last filled. It is brought up to date from play time when it is next needed, so it costs nothing per step.
- A swarm out of sight is one record: shade count, strength, position and target, moving straight at a low rate. It becomes individual shades only near the camera or your sparks. The number of swarms out at once has a cap, so cost per step grows with shades on screen and that cap, never with the world's size, distances or play time.
- Only Gloom planets within a set reach of your planets or groups send swarms.

## Consequences

- **Pillars:** P1, no new control: attacking uses the planet card (DEC-0067, DEC-0119). P2: losses are real (no capture), so veterans and light matter in a fight. P3: the Gloom is the only enemy, and kindness still wins species. P4: one world, where the Gloom is a front line you push back and hold. P5: unchanged. **NO-06:** the Gloom acts only while the game is open.
- **Removed:** Gloom clouds, capture and "rescue as redemption" (PRG-05). The unfinished-business marker for "a Gloom rock you passed" becomes "a Gloom planet you passed".
- **Words:** "Gloom rock" becomes **Gloom planet**; "dark motes" becomes **shades**; "Captured" leaves the glossary. The open question about naming Bound sparks (OQ-20) no longer clashes with "Captured".
- **Save:** Gloom planets, their shades, swarms on the way and the warning state are new save sections when PH5.2 and PH5.5 build them. Older saves get Gloom planets from the seed.
- **Code:** nothing built implements the Gloom yet (only the `RingEncounter` 'monster' label), so nothing changes now.

## Follow-up

- [x] Docs updated: gloom, flock-and-light, species-and-trust (SOC-52), progression, world, onboarding, information-and-journal, design README, glossary, phases, roadmap README, backlog, playtesting, simulation, modularity, architecture, world-generation
- [x] Open questions closed: OQ-24, OQ-32, OQ-33 (the rule; numbers by feel in PH5.3), OQ-34, OQ-37; OQ-39 partly answered
- [x] Changelog line added
- [ ] Mockup UI-022, the Gloom's look and the fight (PH5.1), approved before building
- [ ] Mockup for the freeing moment (PH5.7)
