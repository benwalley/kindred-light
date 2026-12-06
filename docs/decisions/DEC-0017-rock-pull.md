---
id: DEC-0017
title: Rocks pull sparks
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/design/world.md, docs/design/flock-and-light.md, docs/design/tuning-reference.md, docs/technical/simulation.md, docs/roadmap/phases.md, docs/design/ui-mockups.md]
---

# DEC-0017: Rocks pull sparks

## Context

Mockup UI-001 rev 3 had rocks as plain obstacles. The owner said this was wrong: rocks should have their own slight attraction, so sparks can land on them or slingshot around them. Until now only ring 4 (The Wells) had gravity, as that ring's one new rule (WLD-01).

## Decision

Every rock pulls nearby sparks toward its center. The pull is stronger for bigger rocks, falls off with the square of distance, and fades to nothing at about four radii. It is slight: strong enough to bend a passing flock, catch a slow one into orbit or onto the surface, and throw a fast one around in a slingshot, never strong enough to trap a flock at full swipe strength. The pull is a world force like ring rules, applied to each spark's own motion (not a flocking force), and the slow-motion preview includes it. A faint halo shows each rock's field. Mockup UI-001 rev 4 shows it; the owner approved it on 2026-12-06, so its numbers are the starting values.

## Consequences

- Landing, orbiting and slingshots become part of everyday steering from ring 1; the preview must include the pull to stay honest (FLK-50).
- Ring 4 (The Wells) loses its new rule. Proposed replacement: **deep wells**, rocks or empty points whose pull is many times stronger, so the flock can be trapped in orbit and must slingshot out ([OQ-18](../open-questions.md)).
- Populated rocks hold the flock in orbit instead of letting it land (proposed in [DEC-0020](DEC-0020-orbit-diplomacy.md)); the pull is what makes that orbit.
- Cost: each spark checks nearby rocks every step; use the chunk's rock list or the spatial hash, not every rock.
