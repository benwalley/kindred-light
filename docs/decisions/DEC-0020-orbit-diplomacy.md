---
id: DEC-0020
title: Meeting a settlement from orbit
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/design/species-and-trust.md, docs/design/gloom.md, docs/design/controls.md, docs/design/outposts.md, docs/design/flock-and-light.md, docs/roadmap/phases.md]
---

# DEC-0020: Meeting a settlement from orbit

> **Accepted** by the owner on 2026-12-06, with the fixes in the table below and the answers to OQ-20 and OQ-21.

## Context

Give/take was a hold-and-drag while resting on a settlement's rock. The owner wants meeting a settlement to be more meaningful: you shouldn't be able to just land on someone else's home.

## Decision

- **No landing on populated rocks.** Approaching a rock where lights that aren't yours live draws the flock into **orbit** around it (rock pull, DEC-0017, plus the residents keeping you off the surface).
- **From orbit you choose** (a hold that starts on the rock, DEC-0018):
  - **Give light:** they may willingly join you over time.
  - **Attack:** attach, destroy the residents, and bind any light left over as **Bound** sparks of yours.
- **Gloom on them:** if the Gloom is latched onto them, you can fight the Gloom from orbit and save them.
- **Touching down:** only possible once the residents are gone (destroyed) or have joined you willingly.

## Consequences and conflicts to resolve

| Today | Conflict | Proposed fix |
|---|---|---|
| Take light from a hearth: a large burst now, trust loss | Replaced by attack, which is far harsher | Attack keeps P3's "pays now, costs later": big kin and rival loss, the Gloom grows nearby |
| Rest at a friendly hearth to heal | You can't land | Orbiting a friendly settlement heals you |
| GLM-10: land light on a Gloom rock to free it | You can't land on a populated Gloom rock | Fight the Gloom from orbit; landing still frees unpopulated Gloom rocks |
| SOC-20: a few people join when trust passes 60 | "Join willingly" may mean the whole settlement | Answered (OQ-21): everyone joins (up to flock capacity, the rest wait) and the rock becomes your outpost |
| Settlement count | Destroying or absorbing settlements removes them from the world | Answered (OQ-21): any empty rock not held by you is resettled over time, only while you play |

- Bound sparks are called **Bound** (OQ-20). Whether they behave differently from willing sparks is [OQ-22](../open-questions.md).
- Strays at populated rocks (DEC-0019) use the same orbit.
- Needs its own mockup before PH6 (orbit, give, attack and Gloom-fight feedback).

## Follow-up

- [x] Owner accepted this on 2026-12-06.
- [x] Rewrote species-and-trust.md, gloom.md, controls.md and outposts.md; closed OQ-20 and OQ-21.
- [ ] Orbit mockup before PH6.2 ([ui-mockups.md](../design/ui-mockups.md#planned-mockups)).
