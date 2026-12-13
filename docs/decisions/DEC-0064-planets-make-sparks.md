---
id: DEC-0064
title: Planets make sparks, and the Gloom is a rival swarm
status: Accepted
date: 2026-12-13
deciders: [Project owner]
supersedes: []
affects: [docs/vision.md, docs/design/outposts.md, docs/design/gloom.md, docs/design/flock-and-light.md, docs/design/species-and-trust.md, docs/design/world.md, docs/design/progression.md, docs/glossary.md, docs/open-questions.md, docs/roadmap/phases.md]
---

# DEC-0064: Planets make sparks, and the Gloom is a rival swarm

## Context

On 2026-12-13 the owner said the game that gave them the idea for Kindred Light is **Auralux**, a minimalist real-time strategy game. Planets you hold make glowing units, you send units to take other planets, you feed units into your own planets to upgrade them, rival colours expand across the map, and swarms wipe each other out where they meet. Kindred Light has a larger scope: one world you keep playing for months instead of quick matches. The owner then answered two rounds of questions about which of Auralux's ideas to take.

Some of the design already matched: thousands of sparks (DEC-0048), sparks orbiting (DEC-0054, DEC-0061), Send (DEC-0035) and light pushing back dark (GLM-10). Several things did not: where sparks come from, how fights work (OQ-23), upgrades (OQ-26), the Gloom's form (OQ-24) and how much one spark matters (P2).

Auralux's mechanics are a genre to build on. Its name, look, music and levels are not copied: Kindred Light keeps its own look (UI-001, UI-004), names and sound.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| Which Auralux mechanics? | Planets make sparks; swarms cancel out; feed to upgrade; rivals that expand | **All four.** Swarms cancel out, but sparks have different levels, so it is not one for one. |
| Who do you fight for planets? | The Gloom; the Gloom and some species; anyone at a cost | **The Gloom.** Species are still won over by kindness (P3 unchanged). |
| How much does one spark matter? | Two tiers; every spark matters; sparks are a resource | **In the owner's words:** you start with a few sparks and, as you travel, grow to hundreds or thousands. A few that have survived a long time, or are powerful for other reasons, have extra power and you know them. Every spark still has a name and a story. |
| Where does Lead fit? | Both plus sending from planets; Send leads; keep as is | **Keep as is.** Lead and Send don't change, and no new control is added. |
| What makes a spark stronger in a fight? | Its light; veterans and age; its species; upgrades | **All four.** |
| Making sparks over time rewards time spent (NO-05). How to keep it fair? | A limit per planet, only near you; a limit, everywhere; no limit (change NO-05) | **A limit per planet, everywhere** while the game is open. |
| Which planets make sparks? | Home and outposts; also friendly settlements | **Also friendly settlements.** |
| The Gloom's form? | Its own swarm; a spreading shadow | **Its own swarm.** |

## Decision

1. **Planets make sparks.** Planets you hold (home, outposts, and settlements that joined you) make new sparks while the game is open, wherever you are, up to a limit for each planet: how many it can hold. New sparks wait in orbit around their planet until you take them. Settlements that trust you but haven't joined share some of the sparks they make, more the more they trust you. Nothing is made while the app is closed (NO-06).
2. **Feed to upgrade.** Send your own sparks into a planet you hold to level it up. A higher level raises its limit and how fast it makes sparks. This answers part of OQ-26: feeding planets is one way upgrades are earned.
3. **The Gloom is the rival that expands.** It holds planets, and its planets make **dark motes** *(working name)*. It sends them to take more planets and to attack your planets and your flock. This answers part of OQ-24. Species are not rival empires: you win them with kindness, and attacking a settlement from orbit stays a choice with its costs (SOC-51, SOC-54).
4. **Swarms cancel out, but not one for one.** Where your sparks meet dark motes they wipe each other out. How much a spark is worth in that trade depends on its **light**, its **species**, its **age and veteran status**, and its **upgrades**. This answers part of OQ-23.
5. **How much one spark matters.** You start with a few sparks and grow to hundreds or thousands as you travel. A few, the ones that survived a long time or are powerful for other reasons, have real extra power, and you come to know them. Every spark has a name and a short story.
6. **Controls don't change.** Lead and Send stay as they are (DEC-0035). Sparks waiting at a planet join a group that passes them (FLK-86), or can be picked as a group (CTL-16). How you send sparks *into* a planet, to claim, feed or attack it, rather than beside it, is OQ-34. Its mockup comes before it is built.
7. **NO-05 is clarified, not dropped.** A planet filling up to its limit is allowed: the limit comes from choices (which planets you hold, free and feed), so leaving the game open past that earns nothing. Production with no limit stays refused.

## Consequences

- The game gets an economy and a front line. Holding, feeding and defending planets is now a loop between the trip (minutes) and the web (hours).
- The Gloom changes from creeping pressure into an opponent with its own swarm. Freeing a Gloom planet means sending enough light at it, and the freeing moment (GLM-12) stays the signature moment.
- **WLD-30 gets a second exception** (after strays, WLD-32): planets you hold, and friendly settlements, fill toward their limits while the game is open, even far from you. That needs a cheap, low-rate path in the simulation, like strays. Whether the Gloom also acts far from you is OQ-32.
- **P1:** no new buttons; the open gesture question (OQ-34) must be answered with the existing tap, swipe and double tap. **P2:** veterans now count for more in fights, so a loss stings in play. With thousands of sparks, each one's story is stored compactly (template and arguments), and only veterans' stories show in play. **P3:** the enemy is the Gloom, and kindness still pays (friendly settlements now share sparks too). **P4, P5:** unchanged.
- **The starting flock is small.** The 1,000-spark default (DEC-0056) stays as the PH1 feel-test setting on the tuning panel; the real starting count is set with world generation and home (PH4).
- **Save:** none yet. Planet levels, limits, waiting sparks and each spark's story are new save sections when they are built.
- **Code:** nothing built implements the old behaviour, so nothing changes now.

## Follow-up

- [x] Docs updated: vision, outposts, gloom, flock-and-light, species-and-trust, world, progression, glossary, phases
- [x] Open questions: OQ-23, OQ-24 and OQ-26 partly answered; OQ-32 to OQ-34 added
- [x] Changelog line added
- [ ] Mockups before building: the dark-mote swarm and fights, feeding a planet and its level, sparks waiting at a planet
- [ ] Re-plan PH5 (the Gloom's swarm) and PH7 (planets making sparks, feeding) step by step before those phases start
