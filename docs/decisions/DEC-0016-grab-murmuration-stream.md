---
id: DEC-0016
title: Slow flock, pulled where you touch, streams when travelling straight
status: Superseded by DEC-0035
date: 2026-12-06
deciders: [Project owner]
supersedes: [DEC-0013]
affects: [docs/design/flock-and-light.md, docs/design/controls.md, docs/design/tuning-reference.md, docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/testing-strategy.md, docs/research/flocking.md, docs/roadmap/phases.md, docs/design/ui-mockups.md, AGENTS.md]
---

# DEC-0016: Slow flock, pulled where you touch, streams when travelling straight

> **Superseded by [DEC-0035](DEC-0035-send-and-lead.md):** the grab (pulled from where you touch) is gone; Send and Lead replace gravity steering. The slow murmuration and the stream carry forward.

## Context

Mockup UI-001 rev 1 showed two flocking looks (Crowd and Murmuration) at the Fall prototype's speeds. The owner reviewed it and changed direction in four steps:

1. "Much, much slower", and bunched up "almost a stream" that follows a path and isn't easy to control (built as rev 2: a lead-from-the-front stream).
2. Not necessarily a dense stream: keep the murmuration, but let it form a dense stream over time when moving straight; "a mix of just setting gravity and going in a stream".
3. Where the drag starts on the group is where the sparks are pulled from; some can be left behind; the force is not applied to every spark.
4. Different groups can be pulled in different directions; a quick touch then drag grabs a small area, a longer hold before dragging grabs a larger area.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Uniform gravity on every spark (original plan, DEC-0013) | Simplest; the preview is exact for the whole flock | Not what the owner wants; little room for skill in *which* part you move |
| Lead-from-the-front stream (rev 2) | Strong stream look; clear skill (wide turns) | Loses the murmuration the owner likes; feels like steering a snake |
| **Grab + murmuration + stream forming (rev 3)** | Matches all four requests; depth from where you touch and how long you hold, still one gesture (P1) | Flock can split, so the camera, map and scatter rules must handle groups; the preview covers only the held sparks |

## Decision

- Speeds drop to about 28% of the Fall prototype's (gravity about 240 px/s², top speed about 210 px/s). Impact limits keep their proportions to top speed (about 70 and 140 px/s).
- A swipe grabs sparks near where the finger first touched; holding still before dragging grows the grab. The pull spreads through touching sparks; each spark keeps its last pull. Parts of the flock can be torn away and left behind, and separate groups can be sent different ways (FLK-40 to FLK-46).
- The flock moves as a murmuration (FLK-30 to FLK-36) and draws itself out into a dense stream after a few seconds of straight travel (FLK-60 to FLK-65).
- Guarantees move from "the whole flock" to "each group": momentum-neutral, bounded internal motion and surface fade per group; the preview shows the held sparks (FLK-20 to FLK-22, FLK-50 to FLK-53).
- The owner approved mockup UI-001 rev 3 on 2026-12-06; its values are the starting numbers. Uniform gravity, Crowd, murmuration-only and the lead stream stay available as alternatives behind the same interfaces.

## Consequences

- P1 holds (still one gesture), but its depth now includes where you touch and how long you hold. P2 holds (no hero; the main group is just the biggest).
- Controls: hold-before-drag now means "grab more", which overlaps the give/take hold on a resting rock. Proposed rule CTL-11, open as [OQ-16](../open-questions.md).
- New per-spark state: own gravity, held weight, stream factor, smoothed velocity, turn rate, group id. Save format gains per-spark gravity (flock save section, SAV-10).
- Camera follows the main group (FLK-03). Left-behind groups off screen may need an edge marker ([OQ-17](../open-questions.md)).
- Ring distances, rock spacing and the PH2 impact tuning were planned for the old speeds and need retuning in PH1 and PH4.
- The original "the preview shows where the flock's center will fall" becomes "where the held sparks will go"; playtests must confirm losses still feel fair (PRG-06).

## Follow-up

- [x] Owner approved mockup UI-001 rev 3 on 2026-12-06 ([ui-mockups.md](../design/ui-mockups.md)).
- [ ] Owner answers OQ-16 (hold conflict) before PH6 give/take work.
- [x] Approved numbers recorded as starting values in [tuning-reference.md](../design/tuning-reference.md).
- [x] Speeds lowered again to about 75% of these (gravity about 180 px/s², top speed about 160 px/s) by DEC-0032 (2026-12-06).
