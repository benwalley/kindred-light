---
id: DEC-0071
title: Sparks flow round planets without slowing
status: Accepted
date: 2026-12-15
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/architecture.md, src/config/tuning.ts, src/sim/rocks.ts, src/sim/avoidance, src/sim/steering/orbit.ts, src/sim/steering/follow.ts, src/sim/field/system.ts, src/sim/heading.ts]
---

# DEC-0071: Sparks flow round planets without slowing

## Context

On 2026-12-15 the owner said:

> I don't like how sparks get stuck around planets when going around. I want it to be kind of like water going around a rock or people going around a pillar. It doesn't slow them, they just move so they don't hit it.

Measured in the real sim (400 sparks), flying past a planet was mostly fine: sparks near it kept about 85% of the leader's speed. The problem was the flock **circling** a planet, which happens whenever the leader drifts near one with its pushes spent (CTL-20, DEC-0061): about 300 of the 400 sparks crowded the planet's rim, about 100 of them nearly stopped, with 2,422 touches in 8 s. Sent past a planet, the same pile-up showed as an arc of sparks plastered on the rim.

Two rules together caused it:

1. **Places stacked on the rim.** At rest each spark steers to a point on a small orbit round the leader (DEC-0056). With the leader 24 px above a planet, about half those points fall inside it, and `clearOfRocks` moved each one to the same circle just outside the surface, so hundreds of sparks aimed at one line hugging the planet.
2. **Avoidance that brakes.** The `lookAhead` model (UI-003) turns a spark away from the planet ahead and brakes by `avoid.brake` (0.35) of the turn, so sparks pressed against the rim by their steering slowed down and ground along it.

Mockup **UI-008** (<https://claude.ai/artifact/6Rvz9ycdTFbdntGPbE8tRr>, built from `prototypes/flow-round-planets/`) ran the game's real sim with the rule swapped and an autopilot flying the same course for each: past a planet, round one, past one, and a Send past one. Held-up sparks glowed orange. The owner approved **Flow**, with it starting to bend about 35 px beyond the clearance.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Flow** (chosen): the part of a spark's velocity going into a planet bends along it, speed kept; flock places on a planet are spread over a band round it | Exactly "it doesn't slow them, they just move"; the flock swirls round a planet it circles and leaves cleanly; no touches flying past at 120 to 400 px/s | A new model and five tuning keys; the stream can divide round both sides of a planet |
| **Part** (people round a pillar): look ahead, pick the side the path leans to early, drift across, speed kept | Early, readable parting | Held up more sparks than Flow in the mockup (62 against 0 while circling); dropped. How early Flow bends (`avoid.flowBand`) covers "wide and early" instead |
| Keep `lookAhead` with `avoid.brake` 0 | Smallest change | Measured: no fix for the circling case, where the stacked places, not the braking, do most of the harm |

## Decision

A new avoidance model, **`flow`**, is the default (`avoid.model` 1; 0 keeps `lookAhead` for comparison). Near a planet, the part of a spark's velocity going into it is taken away, smoothly more the closer it is, from `avoid.flowBand` (35 px) plus `avoid.flowTime` (0.35 s) of its speed beyond the clearance down to the clearance, where all of it goes; what is left is scaled back up to the speed it had, so the spark slides along the planet. Inside the clearance it also leans outwards. The spark turns towards that at `avoid.flowResponse` (6 per s), never harder than its agility; the closer the planet and the more squarely it heads in, the more of its agility the turn takes (all of it heading in at the clearance), so its steering or a planet's pull can't press it in. It never brakes. A spark coming dead on picks a side by where it is, so a stream divides. Narrow gaps work as before (DEC-0057, `roomAround`).

With `flow` on, steering matches it:

- **Places on planets spread out.** In the `orbit` and `follow` models, a place within the planet gap (`orbit.planetGap`, `follow.planetGap`) plus `avoid.spread` (40 px) of a planet's surface, or inside it, moves out into that band, deeper places nearer its inner edge (`spreadOffRocks`), instead of all onto one circle (`clearOfRocks`). The flock bulges round the planet.
- **Where a spark wants to go bends the same way** (`flowRound` on its wanted velocity), so steering never fights avoidance into the planet. Routing round a planet between a spark and its place (`routeAround`) stays.

## Consequences

- **Measured, 400 sparks:** circling a planet, 23 touches in 8 s (was 2,422) and about 8 sparks held up (was about 100); flying 15 px past a planet at 120, 250 and 400 px/s, no touches (the old model had 63 at 400 px/s) and no spark left behind; a Send past a planet, no touches.
- **FLK-83 holds:** the avoidance contract suite runs both models. Below the safe speed `flow` never hits a planet; at top speed head-on it still fails (it starts bending at most about 180 px out, far too late to turn at 420 px/s), so rushing stays risky (P1).
- **Wider reach:** at top speed `flow` bends from further out than `lookAhead` looks, so the Field system and the heading line pad their planet search by `avoidReach` (the larger of the two).
- **Send stragglers are unchanged:** in Send, followers may go only `send.followMargin` (1.05) × the safe speed, so sparks left behind catch up slowly with either model. That is a separate question.
- **Nothing saved changes**; the tuning panel gains `avoid.model`, `avoid.flowBand`, `avoid.flowTime`, `avoid.flowResponse` and `avoid.spread`. `avoid.brake`, `avoid.urgency` and the look-ahead keys now apply to model 0 only.
