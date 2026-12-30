---
title: Species, trust and the social web
status: approved
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0007, DEC-0019, DEC-0020, DEC-0021, DEC-0034, DEC-0064, DEC-0107, DEC-0110, DEC-0134, DEC-0135]
---

# Species, trust and the social web

> **To re-plan before PH6:** species now arrive in the odd rings, a new one in rings 1, 3 and 5, with monsters to fight in the even rings (DEC-0107). Which species come first, and what each trait does in space, is [OQ-38](../open-questions.md#oq-38): the traits below were written for the old world (climbing, floating, cracked rock, currents). The "Introduced" column is the earlier plan.

> **Open:** making friends and enemies is now the heart of the game (DEC-0034). Fighting, monsters and whether any species is hostile from the start are [OQ-23](../open-questions.md) and [OQ-27](../open-questions.md). Upgrades given by species that trust you are [OQ-26](../open-questions.md).

Every settlement remembers how you treated it, and every species shares news with its kin. Kindness builds slow, lasting benefits; attacking gives a fast gain and closes doors (**P3**). This web is the game's source of connection, so it must feel personal.

## Species

| Species | Trait in the flock | Toughness | What their trust unlocks | Introduced |
|---|---|---|---|---|
| Glimmers | Basic sparks | Medium | Steady light gifts near home | Ring 1, PH6 |
| Clingers | Stick to walls and ceilings, so the flock can climb | High | Hidden paths up cliffs | Ring 2, PH6 |
| Puffs | Slow the flock's fall, float longer | Low | Reaching floating islands | Ring 3, PH6 |
| Stones | Break cracked rock, hold steady in currents | Very high | Routes behind cracked walls | Ring 4, PH8 |
| Menders | Slowly heal nearby sparks | Low | Faster healing at their hearths | Ring 5, PH8 |
| Beacons-folk | Count double against the Gloom, light the way | Very low | They can plant new beacons for you | Ring 6, PH8 |

Names are working names ([OQ-01](../open-questions.md)). More species arrive in later rings and updates ([EP-005](../roadmap/backlog.md)). Each species is a data entry ([content-pipeline.md](../technical/content-pipeline.md)).

| ID | Rule |
|---|---|
| SOC-01 | Each species has exactly one movement trait and one trust unlock. A new species that needs more is a design smell. |
| SOC-02 | Joined sparks keep their species' trait and toughness. |
| SOC-03 | Species are recognizable at a glance in play by shape or motion, not only color (ACC rules). |

## Trust

Each settlement has a trust value from −100 to +100, and each species has a **kin reputation** built from all its settlements.

| ID | Rule |
|---|---|
| SOC-10 | Trust is never shown as a number during play. Rocks glow warmer and their people turn toward your flock when trust is high; they dim and hide when it is low. |
| SOC-11 | In the Journal, trust appears as a word with a warmth glyph: Grateful, Friendly, Wary, Afraid, Rival (thresholds are tuning values). |
| SOC-12 | Kin reputation is derived from the species' settlements you have met, weighted toward recent and large events. |
| SOC-13 | News spreads between kin: a big event at one settlement shifts the others of that species, more strongly when they are nearby. |
| SOC-14 | Trust only changes in response to your actions (and slow recovery from amends); it never drifts while the app is closed. |

### Actions and their effects

| Your action | Light for you | Trust effect | World effect |
|---|---|---|---|
| Free a settlement from the Gloom (fight it from orbit) | Small gift | Large gain; kin gain too | Region gets brighter |
| Give light from orbit | You spend light | Gain | Hearth brightens, Gloom nearby weakens |
| Orbit a friendly settlement | None | None | Your flock heals; needs trust above 30 |
| Attack from orbit | Bound sparks from the light left over, at once | Settlement destroyed; the largest kin loss; the species may become a rival at once | The rock goes dark, the Gloom grows nearby; the rock can be resettled later (SOC-57) |
| Make amends (give generously to a species you have hurt) | You spend light | Slow recovery | Their hearths brighten |

## Joining

| ID | Rule |
|---|---|
| SOC-20 | When a settlement's trust passes 60, the whole settlement joins you willingly: as many as your flock capacity allows join now, and the rest wait (SOC-22). The rock becomes your outpost, already lit, and you can land on it (DEC-0020). |
| SOC-21 | **Freeing alone earns nothing** (DEC-0135): a settlement freed from the Gloom (its Held, GLM-39) gives no thanks for that alone; given light, it may trust you a little or a lot, or attack you, and may side with you later (GLM-42). (Was: freed settlements often sent one or two right away as thanks.) |
| SOC-23 | A settlement that joined you is a planet you hold: it makes sparks for you like an outpost (OUT-02, DEC-0064). |
| SOC-24 | **Friendly settlements share:** a settlement that trusts you but hasn't joined shares some of the sparks it makes, more the more it trusts you. They wait in orbit around it until you take them ([OQ-34](../open-questions.md), DEC-0064). |
| SOC-22 | If the flock is at capacity, would-be joiners wait at their settlement and show as unfinished business on the map. |

## Strays at settlements

Sparks on their own make their own choices (DEC-0019, [FLK-70](flock-and-light.md#strays-sparks-on-their-own)).

| ID | Rule |
|---|---|
| SOC-25 | Strays that reach a settlement orbit it. Over time they may become friends with the residents, or be attacked, depending on the species' temperament and how that species feels about you (kin reputation). |
| SOC-26 | Strays who befriend a settlement stay there and become part of it; they are no longer yours. That settlement and its kin trust you more for it (DEC-0021). |

## Meeting a settlement from orbit

You can't just land on someone else's home (DEC-0020). Approaching a settlement draws your flock into orbit, and from orbit you choose how to treat them.

> **Changed (DEC-0110):** after beating any Gloom there, you **attack** or **talk**. Talking may get you **let in to land**: there you charge your sparks with their light, they start to trust you, and you can give them light. Destroying a population makes the planet yours, in your colour, with some of them joining you as Bound sparks. Once they have let you land, destroying them is twice as easy (SOC-58). How talking works is [OQ-41](../open-questions.md#oq-41). PH6 is re-planned with these rules.

| ID | Rule |
|---|---|
| SOC-50 | You can't land on a rock where lights that aren't yours live unless they let you in (talking, DEC-0110). Approaching it draws the flock into orbit (rock pull, WLD-44). |
| SOC-51 | From orbit, a hold that starts on the rock chooses: drag toward the rock to **give light** (they may willingly join you over time), or toward your flock to **attack** (attach, destroy the residents, and bind any light left over as **Bound** sparks of yours). |
| SOC-52 | If the Gloom holds their planet, you can attack it from the planet card and save them ([GLM-10](gloom.md#attacking-and-freeing-a-gloom-planet), DEC-0134). |
| SOC-53 | You touch down on a populated rock once its residents let you in (DEC-0110), have joined you, or are gone. A planet whose population you destroy becomes yours, in your colour (DEC-0110). |
| SOC-58 | **Betrayal is easier:** once a settlement has let you land, destroying it is twice as easy (DEC-0110). It still carries every cost of attacking (SOC-54). |
| SOC-54 | **Attack is taking.** To keep P3 ("taking pays now, costs later"), it carries the largest kin loss, and can make the species a rival at once. (It no longer strengthens the Gloom nearby: there are no Gloom clouds, DEC-0134, DEC-0135.) |
| SOC-55 | Orbiting a friendly settlement (trust above about 30) heals your flock. |
| SOC-56 | **Bound sparks** fly with your flock like any spark. Whether they differ from willing sparks is open ([OQ-22](../open-questions.md)). |
| SOC-57 | **Resettling:** any empty rock not held by you (destroyed settlements, and outposts you abandon) slowly draws wandering residents of a nearby species and becomes a settlement again. This happens only while you play nearby (WLD-30, NO-06). |

## Rivals

| ID | Rule |
|---|---|
| SOC-30 | A species whose kin reputation falls below −50 becomes a rival. |
| SOC-31 | Rivals push your flock away from their rocks, collect your scattered sparks before you can, and avoid you. |
| SOC-32 | Rivals can be won back with amends, but it takes far longer than losing them did. Turning a rival back into a friend is one of the big moments. |

## Why kindness wins over time

Attacking gives more sparks per minute in the short run. Kindness wins over hours because trusted species give steady gifts, share the sparks they make (SOC-24), heal you, join you, open routes, and keep the Gloom weak around you. Attacking darkens the world and strengthens the Gloom right where you play.

| ID | Rule |
|---|---|
| SOC-40 | **Balance target:** a fully kind player out-earns a fully greedy player after about one hour of play. Verified by scripted balance bots in PH6 and in CI afterward ([testing-strategy.md](../technical/testing-strategy.md#balance-bots)). |
| SOC-41 | The world enforces the lesson; there are no lectures, warnings or moral text. |

## Legal guardrail

Warner Bros. holds a patent on its Nemesis system. Our trust web is its own mechanism: species-level trust and kin gossip, with no copied hierarchy, promotion ladder or nemesis-style named enemies. Not legal advice; check before launch ([DEC-0007](../DECISIONS.md), [OQ-07](../open-questions.md)).

## Future extensions

Wordless species requests ([EP-010](../roadmap/backlog.md)), relations between species ([EP-011](../roadmap/backlog.md)), settlements that grow and change look ([EP-012](../roadmap/backlog.md)), visible kin gossip messengers ([EP-013](../roadmap/backlog.md)).
