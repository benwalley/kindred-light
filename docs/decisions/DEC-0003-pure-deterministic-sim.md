---
id: DEC-0003
title: Pure, deterministic simulation separated from rendering
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/technical/architecture.md, docs/technical/simulation.md, docs/technical/testing-strategy.md, src/sim]
---

# DEC-0003: Pure, deterministic simulation separated from rendering

## Context

Kindred Light's fun comes from emergent physics and social systems that need heavy tuning, and from one world that must survive years of updates. Losses must feel fair, so physics must be predictable. These all depend on the simulation being reproducible and testable.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Pure sim with fixed step, commands in, events out | Unit-testable rules, determinism tests, replays, balance bots, preview path uses the same code, easy move to a worker | Needs discipline at the boundary |
| Physics library plus render-driven game objects | Faster first prototype | Hard to test, non-deterministic, render and logic tangled |

## Decision

The simulation is plain TypeScript over typed arrays, stepped at a fixed 120 Hz, using only seeded randomness. It takes commands and returns state plus events. Rendering, UI, audio and saving read from it and never write to it.

## Consequences

- Rules are tested by ID (STD-08), determinism is tested by hash, balance is tested by bots.
- The slow-motion preview path is honest because it runs the real sim on a copy.
- Replays (EP-037) and a worker move (EP-040) need no redesign.
- Contributors must keep browser APIs out of `sim/`; an ESLint rule enforces it.
- World generation avoids engine-dependent math so a save regenerates the same world on any device (SIM-03).
