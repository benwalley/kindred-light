---
title: The world
status: approved
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0011, DEC-0017, DEC-0019, DEC-0020, DEC-0022, DEC-0035, DEC-0037, DEC-0044, DEC-0061, DEC-0064, DEC-0079, DEC-0094, DEC-0098, DEC-0107, DEC-0109, DEC-0110, DEC-0111, DEC-0114, DEC-0115, DEC-0116, DEC-0118, DEC-0119, DEC-0120, DEC-0121, DEC-0122, DEC-0127, DEC-0132, DEC-0134]
---

# The world

The world is an endless 2D universe of planets and other bodies in space, with no "down", generated in chunks from one seed around your home (**P4**, DEC-0037). The farther from home, the stranger the encounters: each ring adds one new kind of encounter, taking turns between a species to befriend and a monster to fight, so learning never stops (DEC-0107).

> **Changed:** this was a dark hollow of floating rock where each ring added a new physics rule to steer through. With travel and meeting as the focus (DEC-0034), rings add encounters instead (DEC-0037), and they take turns: a species, then a monster (DEC-0107). The old ring rules (ice, spring and cracked rocks, deep wells, currents, still zones) are dropped: exploring and fighting are the main goals. New text says **planet**; "rock" below means the same thing.

## Rings outward from home

| Ring | Distance from home (screens) | New encounter | Kind | Encounter first built in |
|---|---|---|---|---|
| 1. Hearthfield | 0 to 3 | Home, and the Glimmers (the basic sparks) | Species | PH6 |
| 2 | 3 to 8 | Monster A | Monster | Once fighting exists (PH5 or after, [OQ-39](../open-questions.md#oq-39)) |
| 3 | 8 to 15 | Species B | Species | PH6 ([OQ-38](../open-questions.md#oq-38)) |
| 4 | 15 to 25 | Monster B | Monster | PH8 (to re-plan) |
| 5 | 25 to 40 | Species C | Species | PH8 (to re-plan) |
| 6 | 40 to 60 | Monster C | Monster | PH8 (to re-plan) |
| 7 and beyond | 60+ | Mixes of earlier encounters, plus rare new ones added in updates | Both | Post-1.0 ([EP-001](../roadmap/backlog.md)) |

Ring names other than Hearthfield wait for their encounters ([OQ-01](../open-questions.md)). Distances are starting guesses for tuning. Until its encounter is built, a ring differs from its neighbours only by its planets (sizes, spacing, colours), which PH4.2 generates for rings 1 to 3. The Gloom is everywhere, stronger farther from home (WLD-04), and is not a ring's encounter. Monsters are wild: they have no trust and no kin, so fighting them never costs kindness (P3, DEC-0107).

| ID | Rule |
|---|---|
| WLD-01 | Each ring introduces exactly one new kind of encounter (DEC-0037): odd rings a species, even rings a monster (DEC-0107). |
| WLD-02 | Rings blend at their edges and each chunk picks from its ring's palette, so no two areas look alike. |
| WLD-03 | The same seed always generates the same world ([GEN rules](../technical/world-generation.md)). |
| WLD-04 | Difficulty rises with distance from home, never with time played. Near home is always gentle. |
| WLD-05 | Each new ring must teach its encounter without any text (gate for PH8). The first meeting is a safe, obvious example of it. |
| WLD-06 | Rings, planet kinds, species and monsters are data, not code branches, so new ones can be added in updates without touching the core ([content-pipeline.md](../technical/content-pipeline.md), DEC-0011). |

## What sits in the world

| Thing | Description |
|---|---|
| **Planets** | Few and very far apart, about 3.6 screens, now and then two or three in a group (about one planet in eight) (DEC-0110, DEC-0111); rings differ in their sizes, growing outward, and colours: ring 1 warm, ring 2 sea blue, ring 3 violet, blending over a band (UI-016). Every planet pulls sparks gently ([rock pull](#rock-pull)). Plain shapes (circles and rounded boxes) keep collisions cheap. |
| **Rock fields** | Fields of small rocks between the planets, so rushing stays risky with so few planets (P1, DEC-0110). About one on every few trips between planets: a patch of 12 to 38 small dull grey rocks, a little bigger farther out (UI-016 rev 2, DEC-0111). |
| **Glowing rocks** | Groups of rocks your swarm mines all at once, about 10 sparks to a rock; each rock is used up and holds a crystal or nothing, a surprise until mined; farther out the crystals are richer (DEC-0110, DEC-0127, PRG-09). Placed from the seed, like beacons; how many to a group and how often a rock holds a crystal are set in the PH4.7 mockup. |
| **Settlements** | Rocks with a hearth and a species living on them. Each has a hearth light level and a trust level toward you. You meet them from orbit; after beating any Gloom there you attack or talk, and talking may earn a landing (DEC-0110). See [species-and-trust.md](species-and-trust.md). |
| **Gloom planets** | Planets the Gloom holds, more and stronger farther out. They make shades, and their shadow shows how many they hold. See [gloom.md](gloom.md). |
| **Beacons** | Dead lights out in the dark, about one every 3 screens. Stop a group beside one and its sparks pour their light in, each keeping a fifth of its limit, and it lights a round area for good: the Gloom can't grow there and your flock heals there (WLD-10 to WLD-13, DEC-0115). |
| **Loose light** | Drifting motes that the flock collects by passing through them (LGT-13). As built (PH2.5, DEC-0098): out in the dark, beyond about 900 px of the start, in drifts of about 20 and alone, never close to a planet; placed from the seed, and once gathered gone for good (DEC-0109): fresh loose light is always farther out. |
| **Home** | Your first rock. It grows as species settle there, and makes sparks like any planet you hold (DEC-0064). |
| **Outposts** | Rocks where you left part of your flock. They make sparks up to a limit and level up when fed (DEC-0064). See [outposts.md](outposts.md). |

### Planet kinds

Rings no longer change how a planet's surface behaves (DEC-0107), so there are few kinds, each a data entry ([content-pipeline.md](../technical/content-pipeline.md)):

| Kind | What it is |
|---|---|
| Planet | A plain planet: size, pull and colour from its ring. |
| Home | Your first planet (WLD-20, PH4.4). |

Ice, spring and cracked rocks and deep wells (DEC-0022) were dropped by DEC-0107.

## Rock pull

Every rock draws sparks in a little, so a flock can land on it, be caught in orbit around it, or slingshot past it (DEC-0017). Since DEC-0037 this is mainly a hazard: it bends a fast flock toward a planet, which is where crashes at speed come from (FLK-83). Avoidance (FLK-82) works against it. Shown in mockup [UI-001 rev 4](ui-mockups.md#registry).

| ID | Rule |
|---|---|
| WLD-40 | Every rock pulls each nearby spark toward its center. The pull is stronger for bigger rocks, falls off with the square of distance, and fades to nothing at about four radii. |
| WLD-41 | The pull is slight: it bends a passing flock, catches a slow one into orbit or onto the surface, and throws a fast one around in a slingshot. It never holds a flock against a full-strength swipe. |
| WLD-42 | Rock pull is a world force on each spark's own motion, not a flocking force, and the slow-motion preview includes it (FLK-50). |
| WLD-43 | Each rock's field is readable: a faint halo around the rock shows roughly how far its pull reaches. |

**As built in PH1.10** (DEC-0044), from UI-003 rev 2: pull = `rock.pull` (0.45) × 180 px/s² × (r / 60 px) × (r / d)², fading linearly from the surface to nothing at 4 radii; none inside the rock. The largest PH1 planet (104 px) pulls 140 px/s² at its surface, less than a spark's agility, so it never holds a flock against a full push (WLD-41). The halo reaches 2.6 radii and is fainter the weaker the pull. The heading line includes the pull (WLD-42, where the slow-motion preview was). In Lead the leader never rests on a planet: a slow leader near one is held in orbit by its engine (CTL-20, DEC-0061). Until world generation (PH4.2), the planets are a test field made tile by tile from the world seed, with a warm planet near the start where home goes in PH4.4.
| WLD-44 | Populated rocks hold visitors in orbit instead of letting them land ([SOC-50](species-and-trust.md#meeting-a-settlement-from-orbit), DEC-0020). |

## Beacons

| ID | Rule |
|---|---|
| WLD-10 | Each region has one beacon: placed from the seed about one every 3 screens, clear of planets and rocks, none in home's own area; the first, nearest home, starts half full (DEC-0115). Like everything else, a beacon shows only once your light has reached it (WLD-14, DEC-0116). **Feeding:** stop beside it, within its reach (about 260 px), and that group's sparks pour their light into it (about 500 light a second in all) while they stay, each keeping 20% of its limit so none goes out (LGT-15, DEC-0132; until then the collected-light pool fed it); passing by takes nothing. About 3,000 light lights it for good. |
| WLD-11 | A lit beacon lights a roundish area about 2,600 px round it, with the darkness's cloud edge, as bright as round your groups (WLD-15): your flock heals slowly there (it no longer keeps the Gloom out; your sparks do, DEC-0134). Home's light heals the same way once it is settled (PH4.4, DEC-0122); the lit zone round the start planet (PH2.4) and the test field's hearth are gone. |
| WLD-12 | A half-fed beacon keeps its progress forever: its ring of 12 segments shows how full it is (mockup UI-017, Ring), and a spark of light inside it grows brighter as it fills until it fills the middle as it lights (DEC-0121, UI-019 rev 5), and it shows as unfinished business on the map. |
| WLD-13 | Lighting a beacon is a big moment: it flares, the camera eases out to show its whole light, the light grows out from it as a wave of energy in one strong colour (DEC-0120; was a thin bright ring at its front, the Wave; its look is chosen in UI-019 rev 2), and the camera eases back; settling a planet has the same wave; a swell of sound comes with audio ([progression.md](progression.md#the-big-moments)). Time never slows (DEC-0046): the zoom out stands in for a slow-down (DEC-0115). |

## Darkness and sight

Mockup UI-017 rev 2 (DEC-0114, DEC-0115).

| ID | Rule |
|---|---|
| WLD-14 | **The unknown is dark** (DEC-0114). Space you have never been near is completely dark: you can't see what is there (the sky, planets, rocks, motes), however far you zoom out. Nothing else shows there, beacons included; seeing indicators in the dark may come as an upgrade ([OQ-40](../open-questions.md#oq-40), DEC-0116). Your sparks, lines and marks always show. |
| WLD-15 | **Where you have been stays lit, for good, as bright as where you are** (DEC-0116); so it is round your groups, your planets and lit beacons. The edge of light is a cloud: ragged and slowly drifting (DEC-0115). Whether you will one day see only where you are now is open ([OQ-42](../open-questions.md#oq-42)). |
| WLD-16 | **Sight:** it is bright a set distance round each of your groups, about 625 px (DEC-0116), and sending a group out explores too. Sight can be upgraded (PRG-09). |
| WLD-17 | The map of where you have been grows only with the area flown, kept coarse and in chunks only where you have been, so a save stays small after months (WS-05, DEC-0079). |

## Home

| ID | Rule |
|---|---|
| WLD-20 | Home is found, not given: a new game starts with you and about 10 sparks near one empty planet, the only thing close by; you settle it by orbiting it and sending one spark onto it with its planet card (CTL-23, DEC-0119): a gold ring closes round it, it glows, and it is home, in your colour, and the origin of the world seed. It makes sparks whenever you hold it, up to its limit (DEC-0110, DEC-0064). |
| WLD-21 | Home grows as species settle there, increasing healing speed and how many sparks the flock can hold (flock capacity). |
| WLD-22 | The memory sky above home shows lost veterans as named stars ([progression.md](progression.md)). |

## Time and change

| ID | Rule |
|---|---|
| WLD-30 | The world only changes while you play, and only near you (an active radius of chunks around the flock). |
| WLD-31 | Nothing decays while you are away (NO-06). Closing the app freezes the world exactly. |
| WLD-32 | Exception: sparks on their own (strays, FLK-70) keep travelling and choosing while you play, even beyond the active radius, on a cheap low-rate path ([simulation.md](../technical/simulation.md#strays)). They stop when the app closes. |
| WLD-35 | **The Gloom on the move:** small Gloom swarms roam and attack your swarm; the longer you stay at your planet the more they come for it, and a planet you hold can be taken while you're away, with a warning first, while the game is open (DEC-0110, [GLM-35](gloom.md#the-glooms-swarm)). |
| WLD-33 | Exception: planets you hold and friendly settlements make sparks while you play, even beyond the active radius, up to each planet's limit, on a cheap low-rate path (OUT-02, SOC-24, DEC-0064). They stop when the app closes (NO-06). Whether the Gloom also acts far from you is [OQ-32](../open-questions.md). |
| WLD-34 | **Built for months:** one world is played for months, and your sparks, groups and outposts can be spread across a huge area of it. It must stay smooth however far you have gone and however long you have played; things far from you, or off screen, may be simulated more cheaply, as long as you never notice ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md)). |

## Future extensions

Ring 7+ mixes and rare encounters ([EP-001](../roadmap/backlog.md)); ideas the owner hasn't taken up: zero-g seas ([EP-002](../roadmap/backlog.md)), split gravity ([EP-003](../roadmap/backlog.md)), new rock types ([EP-004](../roadmap/backlog.md)), hand-authored landmarks inside the generated world ([EP-006](../roadmap/backlog.md)), wordless lore ([EP-007](../roadmap/backlog.md)).
