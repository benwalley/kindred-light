---
id: DEC-0110
title: Settle a planet, mine glowing rocks, then talk or take; few planets, far apart
status: Accepted
date: 2026-12-28
deciders: [Project owner]
supersedes: []
affects: [docs/vision.md, docs/design/world.md, docs/design/species-and-trust.md, docs/design/gloom.md, docs/design/outposts.md, docs/design/progression.md, docs/design/flock-and-light.md, docs/design/ui-mockups.md, docs/glossary.md, docs/open-questions.md, docs/roadmap/phases.md]
---

# DEC-0110: Settle a planet, mine glowing rocks, then talk or take; few planets, far apart

## Context

On 2026-12-28, after trying mockup UI-016 rev 1 (the rings) and picking Grows, Rings and Blend, the owner gave "some general changes": the game's opening and its main loop, and how many planets there are. They answered two rounds of questions on the details the same day.

## The owner's notes

> First I want the user to find an empty planet to inhabit. That'll be the only thing close to them. It'll slowly create more sparks while you're inhabiting it. Then you explore more and find motes and glowing rocks that we swarm and "mine" for light or strength or speed, etc. You'll come across little swarms of Gloom who will attack you, and if you stay on your planet too long they'll attack your planet.
>
> Take some number of your swarm and you'll eventually find another planet occupied by sparks or being attacked by Gloom. You can attack. First you have to attack the Gloom, then you can either attack or talk with the sparks. If you destroy the population it takes your colour of light. If you talk with them they might let you come into the planet. If they do you can charge with their light and they start trusting you. You can give them light as a gift if you want. When they've let you on the planet it's twice as easy to destroy them.
>
> In general I don't want very many planets. They should be very spread out. Occasionally there can be a couple of them in a group.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| "Notes" in the notes | Motes; notes to read; both | **Motes** (the loose light we have) |
| When your planet makes sparks | Only while you're there; whenever you hold it (DEC-0064); while some of your sparks stay | **Whenever you hold it**, as DEC-0064 |
| The rings (DEC-0107) with this loop | Keep them; species rings only; no rings | **Keep them**: a species, then a monster; farther out bigger Gloom swarms and richer glowing rocks |
| What mining gives | An upgrade and the rock is used up; an upgrade and the rock stays; only the miners get stronger | **A lasting upgrade to your swarm, and the rock is used up** |
| How many sparks you start with | About 10; just you; about 30; keep 1,000 | **A handful, about 10** |
| Where the risk of rushing comes from, with few planets (P1) | Gloom swarms; rock fields too; no risk in flying | **Rock fields too**: fields of small rocks between the planets punish rushing |
| Destroying a population | Some join you, bound; only the planet; the planet and their light | **Some join you, Bound** (DEC-0020), and the planet becomes yours |
| The Gloom attacking your planet while you're away (game open) | It can be taken; it loses sparks only; home is safe | **It can be taken**, with a warning first |

## Decision

1. **The opening.** A new game starts with you and about 10 sparks near **one empty planet**, the only thing close by. You settle it: it becomes **home**, in your colour, and makes new sparks whenever you hold it, while the game is open, up to its limit (DEC-0064, OUT-02). Home is found, not given (amends WLD-20).
2. **Exploring.** Out in space you find loose light motes (as built, PH2.5) and **glowing rocks**. Your swarm "mines" a glowing rock by swarming it; mining one gives your whole swarm a **lasting upgrade** (more light, strength, speed and the like), and the rock is **used up**. Rocks farther out are richer. This answers part of OQ-26; the kinds of upgrade, how mining looks and the numbers are OQ-40.
3. **The Gloom on the move.** Small Gloom swarms roam and attack your swarm. The longer you stay at your planet, the more they come for it, and a planet you hold can be **taken** while you are away (while the game is open, never while it is closed, NO-06), always with a warning first (OUT-11). This answers part of OQ-32.
4. **Meeting a planet of sparks.** Taking part of your swarm out, you find planets where other sparks live, some under attack by the Gloom. You first beat any Gloom there (GLM-33), then choose:
   - **Attack:** destroying the population makes the planet **yours, in your colour of light**, and some of them join you as **Bound** sparks (DEC-0020, SOC-51). It stays the largest kin loss (SOC-54).
   - **Talk:** they may **let you land**. Once landed, you **charge** your sparks with their light and they **start to trust you**; you can **give them light** as a gift. How talking works and what decides whether they let you in is OQ-41. This amends SOC-50 and SOC-53 (you could land only once they had joined you or were gone).
   - **Betrayal is easier:** once they have let you land, destroying them is **twice as easy**.
5. **Few planets, far apart.** Planets are few and very spread out, now and then two or three in a group. **Fields of small rocks** lie between them, so rushing stays risky (P1 keeps its wording). Rings still differ by their planets (UI-016: sizes growing outward, Rings colours, Blend edges), at this much lower density. Rock fields are not a ring's encounter (DEC-0107); how they look and behave is in mockup UI-016 rev 2.
6. **Kept:** the rings (DEC-0107), loose motes (DEC-0109), planets making sparks everywhere up to a limit (DEC-0064), joining at high trust (SOC-20), Lead and Send.

## Consequences

- **PH4 changes:** world generation (PH4.2) makes sparse planets in rare small groups, rock fields and glowing rocks' places; PH4.4 becomes finding and settling your first planet, with home making sparks (brought forward from PH7); glowing rocks and mining get their own step, with a mockup first. PH5 (the Gloom) adds roaming swarms and planets that can be taken; PH6 (species) adds talking, landing, charging and the betrayal rule. Each is re-planned before its phase starts.
- **Pillars:** P1 unchanged in wording; its risk now comes from rock fields and Gloom swarms more than from planets. P2: a small flock you grow; Bound sparks as before. P3 strengthened: taking is quick (a planet and Bound sparks at once, easier still after they trusted you), talking is slow and grows. P4: one world, rings kept. P5 unchanged.
- **NO-06 / STD-D03:** the Gloom acts only while the game is open; a taken planet always gives a warning first.
- **Save:** none yet (saves come in PH4.5). **Code:** the PH1 test field (dense planets, the start planet, the hearth, the lit zone) is replaced in PH4.2 and PH4.4, as planned. The starting spark count (`flock.count`, 1,000 for feel tests, DEC-0056) becomes about 10 when home is built (PH4.4); the feel-test value stays on the tuning panel.

## Follow-up

- [x] Docs updated: vision, world, species-and-trust, gloom, outposts, progression, flock-and-light, ui-mockups, glossary, phases
- [x] Open questions: OQ-26 and OQ-32 partly answered; OQ-40 (glowing rocks) and OQ-41 (talking) added
- [x] Changelog line added
- [ ] Mockup UI-016 rev 2: few planets far apart, rare groups, rock fields
- [ ] Re-plan PH5 and PH6 with these rules before they start
