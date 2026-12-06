---
id: DEC-0013
title: Murmuration-style flocking model
status: Superseded by DEC-0016
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/technical/simulation.md, docs/research/flocking.md, docs/design/tuning-reference.md, docs/roadmap/phases.md]
---

# DEC-0013: Murmuration-style flocking model

> **Superseded by [DEC-0016](DEC-0016-grab-murmuration-stream.md).** The murmuration rules (FLK-30 to FLK-36) became part of the default flock; uniform gravity was replaced by a pull that starts where the swipe touches.

## Context

The original plan used weak boids forces so the flock reads as a physical crowd (old FLK-02). The owner asked whether real bird flocking physics could make the flock look better. Research on starling murmurations ([research/flocking.md](../research/flocking.md)) points to a few rules that create the famous look: about seven nearest neighbors, turning inertia so turns travel as waves, and orientation waves that read as ripples.

The risk is control: a lively flock could make the swipe feel vague and losses feel random, which would break P1 and the fair-loss rule (PRG-06).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Keep Crowd only | Simplest, most predictable | Less striking; misses a chance to make P5 shine |
| Murmuration only | Most striking | Untested feel; no fallback |
| **Both behind one interface, with shared guarantees; pick at PH1** | Owner chooses by feel on a phone; either can be swapped later without touching other systems | A little more PH1 work |

## Decision (proposed)

Build both models behind the `FlockingModel` interface. Every model must be momentum-neutral, cap internal motion relative to the flock, fade near surfaces, and be deterministic and allocation-free (FLK-20 to FLK-24); the harness enforces the first three. The Murmuration model adds topological neighbors, heading inertia, light waves, shimmer, state-driven shape and travelling disturbances (FLK-30 to FLK-36). The owner approves the look in mockup UI-001, then picks a model (or blend) at the PH1 gate.

## Consequences

- The flock can look like a murmuration while the group's path stays exactly what the swipe says.
- Light waves give a new, cheap way to show turning and danger (FLK-36).
- PH1 grows by one step (PH1.2b).
- Performance needs measuring at 300 and 1,000 sparks with k-nearest search.

## Follow-up

- [x] Owner reviewed mockup UI-001 rev 1 and asked for a slower flock, a stream, and then a blend with a grab (DEC-0016).
- [x] Closed by DEC-0016.
