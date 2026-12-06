---
id: DEC-0019
title: Sparks on their own make their own choices
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/design/species-and-trust.md, docs/design/gloom.md, docs/design/outposts.md, docs/design/world.md, docs/technical/simulation.md, docs/open-questions.md]
---

# DEC-0019: Sparks on their own make their own choices

## Context

With the grab (DEC-0016), parts of the flock can be left behind and fly off screen. OQ-17 asked how the player finds them. The owner answered with a bigger idea: those sparks keep going until they find a place to land, and what happens there is decided by the sparks themselves.

## Decision

A spark that is no longer part of a group you are steering is a **stray**. Strays keep their pull and fly (with rock pull, DEC-0017) until they land or are drawn into orbit. Where they arrive decides their story, and what they do there is their own choice, from their species, character and light:

| They arrive at | What may happen |
|---|---|
| A populated rock | They orbit. Over time they may become friends with the residents, or be attacked, depending on who lives there. |
| An empty rock | They may settle there and start living there. |
| A Gloom rock | They may attack the Gloom, or orbit and be slowly picked off by it. |

The player never commands strays. They can go and find them, and the choices happen whether or not they are watching, but only while the game is running (NO-06).

## Consequences

- P2 grows: sparks are characters with their own will, not just bodies.
- Losing sparks becomes a story rather than a silent loss, which supports fair loss (PRG-06) as long as the player can learn what happened ([OQ-17](../open-questions.md)).
- Strays can travel far beyond the active radius (WLD-30). Proposed: outside it they move along a cheap, deterministic path at a low rate and resolve their arrival by rule; inside it they are fully simulated.
- Needs a stray-choice model behind an interface, with contract tests, as an optional system (MOD-07).
- Overlaps with outposts (settling an empty rock) and trust (befriending residents): open details are in OQ-19.
