---
title: The Gloom
status: approved
owner: Project owner
last_updated: 2026-12-31
decisions: [DEC-0019, DEC-0020, DEC-0034, DEC-0064, DEC-0091, DEC-0110, DEC-0127, DEC-0134, DEC-0135, DEC-0136, DEC-0137, DEC-0138, DEC-0139, DEC-0140, DEC-0141, DEC-0142, DEC-0143, DEC-0144, DEC-0145, DEC-0146, DEC-0147, DEC-0148, DEC-0149, DEC-0150, DEC-0151, DEC-0152, DEC-0153, DEC-0154]
---

# The Gloom

The Gloom is darkness that spreads. It is the game's one rival, a swarm of **shades** and the planets it holds, as in Auralux ([DEC-0064](../decisions/DEC-0064-planets-make-sparks.md), [DEC-0134](../decisions/DEC-0134-the-gloom-is-shades-and-planets.md)). It is pressure, not a villain with a face: it is always light pushing back dark.

## The Gloom's swarm

| ID | Rule |
|---|---|
| GLM-36 | **Always the enemy** (DEC-0134): the Gloom is never befriended, freed or won over, and never talks. You free planets from it, never the Gloom itself. |
| GLM-30 | **Gloom planets make shades**: each planet the Gloom holds makes shades up to a limit, as your planets make sparks (OUT-02). Some planets start Gloom-held, from the seed, and farther out there are more of them, holding more and stronger shades (DEC-0110). |
| GLM-31 | **It expands:** the Gloom sends shades to take empty planets and to attack your planets and your groups, and to take back planets of Held sparks you left free (GLM-41). |
| GLM-32 | **Swarms cancel out:** where sparks and shades meet they drain each other's light until one goes out, but not one for one: light, worth and numbers decide it ([LGT-30](flock-and-light.md#fighting-the-glooms-swarm), LGT-33, DEC-0136). |
| GLM-33 | **Freeing a Gloom planet** means wiping out every shade it holds. When the last is gone the planet is freed, with the freeing moment (GLM-12). |
| GLM-34 | **The only rival empire:** species never expand against you. You win them by kindness; attacking one stays a choice with its costs (SOC-54). |
| GLM-35 | **Small swarms roam** and attack your groups. The longer your groups stay at one planet, the more come for it. A planet you hold, home included, can be taken while you are away, while the game is open (GLM-37, DEC-0110). As built (PH5.3, DEC-0151): every 10 s each of your groups may draw a swarm from the nearest Gloom planet within 3 screens, a 10% chance plus 15% a minute it has stayed in one place, up to 60%; it brings 40% of the planet's shades (3 to 12), at most 4 swarms out and 2 after one group, and gives up after 20 s without a fight, or once its group is 5 screens from its planet, and goes home to rejoin the ring. Taking your planets came in PH5.5 (below). |
| GLM-37 | **Coming for your planet** (DEC-0134): you are warned when a swarm enters the light round a planet you hold (WLD-15): the Journal's glyph turns red and beats like a heart until you open it, and the Journal says what is happening, with Go there (DEC-0147, DEC-0148). It attacks slowly at first, then faster; the sparks on the planet and in orbit round it come out to meet it on their own (GLM-44). With no sparks left to defend it, the planet is taken: it becomes a Gloom planet and loses every crystal set in it (OUT-16). Leaving sparks on or near a planet to guard it is part of the strategy. |
| GLM-44 | **Defenders come out** (DEC-0137): whenever an attacking force comes near a planet, its defenders come out to meet it and fight rather than waiting to be attacked: a Gloom planet's shades against your sparks, your planet's sparks and guards against a swarm. They stay close to their planet while they fight, between it and the attackers, so the two sides stay apart and it is plain who is winning: bunched in a short line, two or three rows deep, on the side the attackers come from, not spread round the planet (DEC-0140). The two in a duel keep moving, pressing in and backing off. |
| GLM-38 | **Wherever you hold a planet**, while the game is open and never while it is closed (NO-06, DEC-0134): the Gloom acts near your groups and your planets, however far apart they are. Elsewhere it waits (see [how it scales](#how-it-scales)). |

**As built (PH5.5, [DEC-0154](../decisions/DEC-0154-raids-and-taken-planets.md)):** every 10 s (`gloom.swarmEvery`) each planet you hold with no raid on it may draw one, a 3% chance (`gloom.raidChance`), from the nearest Gloom planet within 6 screens (`gloom.raidReach`) holding at least 3 shades: half of them (`gloom.raidShare`), at most 16 (`gloom.raidMax`), at most two raids out at once (`gloom.raidCap`). It drifts toward the planet at 40 px/s (`gloom.raidSpeed`); once a shade is in the planet's light (its surface plus `sight.homeLight`, 1,500 px) you are warned (GLM-37: the Journal beats red), and it comes from 25 px/s, 4 px/s² faster each second, up to `gloom.shadeSpeed`: about 25 s across the light. Near the planet every spark on its ring comes off and out as a group of guards, standing off it on the raid's side (GLM-44); the planet makes no sparks meanwhile, and your groups near it fight too. With the raid beaten the guards still near fly back down. With no spark of yours within `gloom.alert` (300 px) of its surface and none on it for 4 s (`gloom.takeTime`), the planet is taken: a Gloom planet holding the raid's shades and refilling from play time by its size and ring, its crystals lost (OUT-16). Home can be taken too; a taken planet is attacked and freed like any other, then settled again. The Gloom spreads too (GLM-31): near each of your planets and groups, a 2% chance each check (`gloom.spreadChance`) that the nearest Gloom planet raids the empty planet nearest it within 4 screens (`gloom.spreadReach`), or a planet whose Held you left free or gave light, without a warning.

## Attacking and freeing a Gloom planet

| ID | Rule |
|---|---|
| GLM-10 | **Attack from the planet card** (DEC-0134): orbit a Gloom planet (fly there in Lead, or send a group in Send), tap it to open its planet card, and choose how many sparks attack, as you choose how many go onto your own planet (DEC-0119). The card says nothing about how strong the Gloom is (DEC-0146). Its shades come out to meet them (GLM-44). The rest stay in orbit and fight any shades that come out at them. Bright sparks last longer (LGT-33). It is always light pushing back dark (GLM-23). Where Held sparks live under the Gloom, you beat the Gloom first and then choose what to do with them (GLM-41, DEC-0110, DEC-0135). |
| GLM-43 | **Shades ring their planet** (DEC-0137) the way your sparks ring yours (OUT-02): one ring just above its surface, evenly spaced, slowly turning, each shade with a tiny drift of its own. How full the ring is shows how strong the planet is. |
| GLM-11 | A Gloom planet's **shadow** is dark smoke covering it (DEC-0136), wrapped round it like a shell, blackest at its edge (DEC-0142), nearly black over the planet and smoking off its edge (DEC-0143, approved in UI-025, DEC-0144), as thick as the shades it holds; it thins as they go. It shows how many by how much of the planet it covers and how thick it is, never as a number during play. You judge its strength by looking: its planet card says nothing about it (LGT-32, DEC-0146). |
| GLM-12 | When freed, the shadow shrinks and flees in a big, slowed-down burst of light. This is the game's signature moment and gets real effort ([progression.md](progression.md#the-big-moments)). |
| GLM-13 | **Freeing alone earns nothing** (DEC-0135): a freed planet gives no gift, trust or sparks just for being freed; what follows is your choice (GLM-41) and how its people react (GLM-42). (Was: a small light gift, a large trust gain and often one or two sparks.) |
| GLM-16 | **A freed planet with only shades is empty again** (DEC-0134): settle it from its planet card, like home (DEC-0119), if you want it. |
| GLM-14 | Removed (DEC-0134): there is no capture, so freeing a planet releases no sparks of yours. |

**As built (PH5.4, [DEC-0153](../decisions/DEC-0153-attacking-and-the-held.md)):** tap a Gloom planet (in Lead within `gloom.alert`, 300 px, of it; in Send from anywhere) for its card: whose sparks (in Send), how many with a slider and ¼ ½ ¾ All, and Attack with n, as UI-026 rev 3 shows. The n brightest go to stand just off its surface on the side they came from, the rest wait behind them; a group not there flies there first. The planet sends its whole ring out to meet them, in a line between it and the attackers (GLM-44). While yours fight there, the card offers Pull back for each group; with no attackers within `gloom.alert` or coming, the defenders go home and the ring fills again from what is left. With the ring and its defenders gone it is freed: "Freed" shows for now (the moment itself, GLM-12, is PH5.7), its smoke and shades are gone and it never fills again. With no Held it is empty, and its card puts sparks on it like home (GLM-16, DEC-0152).

## Gloom planets with Held sparks

DEC-0135. Some Gloom planets hold only shades; others also keep a people prisoner.

| ID | Rule |
|---|---|
| GLM-39 | **The Held:** some Gloom planets also hold **Held** sparks, a people the Gloom keeps dim on their own planet. Which planets, and how many Held, comes from the seed. |
| GLM-45 | **The Held ring it too** (DEC-0137), even closer to the planet than its shades, turning very slowly. |
| GLM-40 | **Only shades fight:** when you attack, the Held huddle dim and never fight, so you cannot harm them by accident. |
| GLM-41 | **Then you choose,** from the planet card, once its last shade is gone. **Take it:** destroy the Held; the planet becomes yours in your colour and some of them join you as Bound (DEC-0110, SOC-51, SOC-53), with every cost of attacking (SOC-54). **Leave them:** they stay a free, dim settlement that brightens slowly on its own; the Gloom can come back for it (GLM-31), and you can come back later. **Give them light** (GLM-42). |
| GLM-42 | **Giving the Held light:** they brighten by how much light you give. How they take it varies: they may trust you a little or a lot, or even attack you, and a planet that attacked you may still come to side with you in time. What decides it is [OQ-41](../open-questions.md#oq-41); their reaction is built with trust (PH6). |

**As built (PH5.4, DEC-0152, DEC-0153):** 1.6 s after a planet with Held is freed its card opens on them: "The Held, n sparks, dim · The Gloom is gone. What now?" with **Take it** (in the warning colour), **Leave them** (only until you choose) and **Give them light**. They stay dim (`gloom.heldDim`, 15% of full) until you choose. Left or given light, they brighten by `gloom.heldBrighten` (2% of full) a minute, up to full. Giving opens how much light (in tens, ¼ ½ ¾ All): your sparks within `gloom.giveReach` (200 px) give it, the fullest first, each keeping `gloom.giveKeep` (15); the Held brighten by what was given over their number × `gloom.giveWorth` (80), and warm motes fly down to them. Take it makes the planet yours at once, settled and gold, and a third of them (at least one) bud on its ring as plain sparks of yours; they become Bound when PH6.2 builds Bound sparks (DEC-0152). How they react to light, and what their kin remember, comes with trust (PH6).

## Strays and the Gloom

| ID | Rule |
|---|---|
| GLM-15 | Strays (DEC-0019, [FLK-74](flock-and-light.md#strays-sparks-on-their-own)) that meet shades fight them like any spark, dimming and perhaps going out (LGT-33). A stray that reaches a Gloom planet may attack it on its own; brave species and bright sparks do so more often. (Was: they attack or are captured, DEC-0134.) |

## Danger

| ID | Rule |
|---|---|
| GLM-20 | **Only shades take light** from sparks, by fighting them (LGT-33). This includes sparks left waiting on their own: nothing else takes their light (FLK-10, DEC-0091). (Was: sparks touching a Gloom cloud lose light slowly; there are no clouds, DEC-0134.) |
| GLM-21 | Removed (DEC-0134): a spark that goes out near the Gloom is lost like any other; nothing is captured. |
| GLM-22 | The Gloom is readable at a glance against the dark background at every quality tier (VIS-R01). |
| GLM-23 | **Light and dark, never weapons** (amended by DEC-0136, DEC-0139): while the two drain each other a beam of light runs from each, in its own colour, meeting white-hot in a bright knot that throws off glitter (a laser crossed with a wizards' duel); the knot is pushed toward the side that is losing, and the loser goes out in a tiny pop. (Was: electricity and a small puff of light, DEC-0136; before that, no fighting animation.) |

## Removed: Gloom clouds

DEC-0134. The Gloom is only its shades and the planets it holds.

| ID | Rule |
|---|---|
| GLM-01 | Removed: the Gloom grew where light is low. |
| GLM-02 | Removed: it drifted between rocks and latched onto weak settlements. It now takes planets with its shades (GLM-31). |
| GLM-03 | Removed: it could not grow inside a lit region. Lit regions no longer keep the Gloom out; your sparks do. |
| GLM-04 | Removed: attacking a settlement strengthened the Gloom nearby. |
| GLM-05 | Removed: it changed only near you. It now acts wherever you hold a planet (GLM-38). |
| GLM-06 | Removed: it pressed on and took small outposts far from light. It now comes for any planet you hold, with a warning (GLM-37). |

## Look

A shade looks like a spark, but dark: a purple core with blackness round it. Approved in UI-023 rev 2 (DEC-0138): a dim violet core in a blackness 2.5 times a spark's glow, no violet edge; in flight the core is small and fades softly to its edge, on a planet's ring it is a ring spark's size. Shades ring their planet as your sparks ring yours, the Held closer in and slower (GLM-43, GLM-45). A Gloom planet is wrapped in dark smoke, a shell blackest at its edge (DEC-0142): nearly black over the planet, its texture drawing slowly inward as if it sucks in the dark, and past its edge, the smoke of UI-024 streaming off it in strands, with a little violet where it folds (DEC-0143), in the spirit of the space behind (UI-015) and the wave of energy (UI-019) (DEC-0136). Mocked up first (VIS-06, PH5.1, UI-022), then piece by piece (DEC-0137): the shades (UI-023, approved, DEC-0138), the fight (UI-024: two beams meeting in a knot, tiny pops, DEC-0139; bunched defenders, moving duels, ribbons and a burst, DEC-0140; approved, DEC-0141), the smoke (UI-025: nearly black inside, draining inward, with little light, smoking off its edge; approved, DEC-0144); then attacking, the Held's choice and the warning (UI-026, approved, DEC-0149), see [visual-direction.md](visual-direction.md).

## How it scales

[DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md); the lead developer's plan, recorded in DEC-0134 and checked as PH5.2 to PH5.5 are built.

- Gloom planets live in the world's planet index. One far from everything of yours is a count of shades and when it last filled; it is brought up to date from play time when it is next needed, costing nothing per step.
- **As built (PH5.2, DEC-0150):** which planets the Gloom holds, how many shades each holds when full, how strong they are and the Held come from the seed, planet by planet; only a planet whose shades have changed is kept, as the shades it held and when, and its shades now are worked out when asked. Its smoke and rings are drawn from those counts. A step costs nothing for a planet nobody fights over, and the save grows only with the planets fought over.
- A swarm out of sight is one record (shade count, strength, position, target) moving straight at a low rate, and becomes individual shades only near the camera or your sparks. The number of swarms out at once has a cap.
- **As built (PH5.3, DEC-0151):** every shade out is an individual in a fixed room (256 shades, 8 swarms), and the swarm cap keeps them well inside it; so far swarms only hunt groups near their planet, so the one-record swarm out of sight waits until they act far from you (PH5.5). A step costs at most the room, each shade looking only at the sparks near it through the spatial hash.
- **As built (PH5.4, DEC-0153):** a planet attacked sends its ring out as one defending swarm in the same fixed room, outside the swarm cap; a freed planet is one more changed planet kept (freed, the choice about its Held, and how bright they were at a tick), so its Held brighten from play time at no cost per step.
- **As built (PH5.5, DEC-0154):** a raid is a swarm in the same fixed room, with its planet and its warning kept in the slot; a far one is a few individual shades, not one record, since the room already bounds the cost. A step looks, for each raid, at the sparks within `gloom.alert` of its planet through the spatial hash, and for each planet you hold at the swarm slots; the check every 10 s looks round each planet you hold and each group. A planet taken is one more changed planet kept.
- Only Gloom planets within a set reach of your planets or groups send swarms.
- So cost per step grows with the shades on screen and the swarm cap, never with the world's size, distances or play time.

## Tuning questions for PH5

Starting numbers (PH5.2, DEC-0150), on the tuning panel under `gloom`: about one ring 2 planet in three is Gloom-held with about 7 shades; in ring 3 about half, with about 13; past it most, with 17 to 25 and stronger shades. A Gloom planet makes a shade every 30 s up to its limit.

The fight and swarms (PH5.3, DEC-0151): a shade drains its spark 1.5 light a second and is drained back as fast (times worth), with up to 2 spare sparks helping; a group that stays put near a Gloom planet draws a swarm every minute or two. Set by feel on the phone.

- How fast the Gloom comes for an unguarded planet, against how fast a player can get back to it.
- How many shades a "large" Gloom planet holds, and how strong, so freeing it needs a full, healthy flock but not perfection.
- How long the freeing slow-down lasts before it stops feeling good.

## Future extensions

Gloom variants such as slow-moving storms and tendrils that reach for passing flocks ([EP-008](../roadmap/backlog.md)). Monsters, which come with the deeper rings, reuse the fight (OQ-39).
