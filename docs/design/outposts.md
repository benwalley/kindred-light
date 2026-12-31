---
title: Outposts
status: approved
owner: Project owner
last_updated: 2026-12-31
decisions: [DEC-0019, DEC-0020, DEC-0021, DEC-0064, DEC-0107, DEC-0110, DEC-0119, DEC-0121, DEC-0122, DEC-0127, DEC-0152, DEC-0153, DEC-0154]
---

# Outposts: settling the world

You don't just carry the flock through the world, you settle it. Leave part of your flock on an empty rock and it becomes an outpost that lights, heals and holds that place for you. Every spark you leave makes the world stronger and your traveling flock smaller, so where to settle is a real choice.

> **Changed:** outposts, home and settlements that joined you are now **planets you hold**, and they make new sparks up to a limit, like the planets in Auralux. You level them up by feeding them sparks, and the Gloom's swarm attacks them ([DEC-0064](../decisions/DEC-0064-planets-make-sparks.md)). Settling by a hold and drag (OUT-01) predates Send and Lead (DEC-0035); how you send sparks into a planet is [OQ-34](../open-questions.md).

## How it works

| ID | Rule |
|---|---|
| OUT-01 | **Settling** (changed by DEC-0119): orbit an empty planet, tap it and put sparks onto it with its planet card (CTL-23; the `putOn` and `takeOff` commands, DEC-0122); one spark settles your first planet, a gold ring closes round it and it glows as home (WLD-20). Was:  hold on an empty rock the flock rests on and drag toward the rock. The drag length sets how many sparks stay. Drag toward the flock on your own outpost to call sparks back. |
| OUT-02 | **Making sparks:** an outpost makes new sparks while the game is open, wherever you are, up to its limit: how many it can hold (DEC-0064). It makes them faster at a higher level and when it holds more light. New sparks wait round it in one ring just above its surface, nearly touching it, small and moving almost as one (DEC-0121), until you take them off with its planet card (CTL-23, DEC-0119); a group passing by doesn't take them. Was: it grew only while you played in its region. |
| OUT-03 | **What an outpost does:** lights a small area for good, heals your flock when you rest there, and counts as a lit place to return to. |
| OUT-04 | **Light lines:** two outposts close enough together form a faint line of light between them. Lines are safe corridors with a gentle current, so your settled network becomes your fast way around. |
| OUT-05 | **The right home for each species:** outposts thrive when the species fits the planet. A mismatched outpost survives but barely grows. What fits each species is re-thought with the species for space ([OQ-38](../open-questions.md#oq-38)); cliffs, floating islands and cracked walls belonged to the old world (DEC-0107). |
| OUT-14 | **Feeding:** send your own sparks into a planet you hold (an outpost or home) to level it up. Each level raises its limit and how fast it makes sparks (DEC-0064). The fed sparks become part of the planet. |
| OUT-16 | **Crystals** (DEC-0127, PRG-09): from a planet's card you set crystals from your stores into a planet you hold, for good. Swarm crystals help the whole swarm wherever they are set; planet crystals (holds more sparks, makes sparks faster, defence) help only that planet. If the planet is taken, every crystal in it is lost, swarm crystals too, so where you set the best ones matters. |
| OUT-15 | **The limit:** a full planet makes nothing until sparks leave it, so leaving the game open past that earns nothing (NO-05). The limit grows with its level. |
| OUT-06 | **Keepers:** you can leave a veteran in charge of an outpost. It grows faster and remembers what happened there. |

**As built (PH5.4, [DEC-0152](../DECISIONS.md), [DEC-0153](../decisions/DEC-0153-attacking-and-the-held.md)):** any planet nobody holds (not a rock-field rock, not the Gloom's or its Held's) is settled the same way as home, from the same planet card: "An empty planet · Put sparks on it to make it yours", then "Settling…", then "Your planet". Each holds `home.holds` (20) × its radius over the start planet's, at least one, and buds and lets sparks off as home does; once settled it turns gold. A planet left empty before it is settled is let go. A freed Gloom planet with no Held is empty again (GLM-16), and Take it makes a Held planet yours at once (GLM-41). Levels, light, guards and crystals stay with home for now.

**As built (PH5.5, [DEC-0154](../decisions/DEC-0154-raids-and-taken-planets.md)):** the Gloom raids any planet you hold, home included (OUT-10, GLM-37): when the raid reaches it, the sparks on its ring come off as a group of guards to meet it, and it makes none while the raid lasts; beaten, the guards still near go back on. With nothing left to defend it the planet is the Gloom's and every crystal set in it is lost (OUT-16). Home taken is empty and the Gloom's until you free it, then yours to settle again.

## Strays who settle

| ID | Rule |
|---|---|
| OUT-07 | Strays (DEC-0019, [FLK-73](flock-and-light.md#strays-sparks-on-their-own)) that reach an empty rock may choose to settle there. It becomes a small outpost of yours with no keeper: it lights a small area and grows slowly, and being small and alone it is easy for the Gloom to take (OUT-10) (DEC-0021). |
| OUT-08 | A settlement that joins you willingly becomes your outpost, already lit (SOC-20). |
| OUT-09 | An outpost you abandon (all sparks called back) is an empty rock again and can be resettled by other species over time (SOC-57). |

## Stakes

| ID | Rule |
|---|---|
| OUT-10 | The Gloom's swarm attacks your outposts, home included, and the longer you stay at one the more it comes (DEC-0064, DEC-0110, GLM-35; [GLM-31](gloom.md#the-glooms-swarm)): a weak or isolated outpost can be taken. It attacks them far from you too, while the game is open (DEC-0110); how much warning, and how far it acts, is [OQ-32](../open-questions.md). |
| OUT-11 | You always get a warning first, then can return to defend it or call its sparks home. The warning is the Journal turning red and beating (GLM-37, DEC-0147, DEC-0148); it was a flicker on the map. |
| OUT-12 | Neighbors notice: settlements near your outposts slowly warm to you if you have been kind, and grow wary if you have been attacking. |
| OUT-13 | Outposts never grow, decay or fall while the app is closed (NO-06). Pressure only builds while you play nearby (unless OQ-32 decides otherwise). |

## Why it matters

Outposts turn the map into something you built. Over weeks, your lit network, its keepers and the settlements around it become your story, and it fits the game's theme: what you leave behind pays off later (**P3**, **P4**).

## Questions for PH7 playtests

- How far apart can two outposts be and still form a line?
- What is the minimum sparks for an outpost, and does a one-spark outpost feel meaningful or exploitable?
- Can the player "call sparks back" from a distance (via the map), or only on site? Default: only on site, to keep it a place you return to.

## Future extensions

Outpost specializations ([EP-021](../roadmap/backlog.md)), light-line travel improvements ([EP-020](../roadmap/backlog.md)), spark lineage from outpost-born sparks ([EP-017](../roadmap/backlog.md)).
