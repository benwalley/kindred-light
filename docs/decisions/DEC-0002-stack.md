---
id: DEC-0002
title: Technology stack
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/technical/architecture.md, docs/technical/rendering.md]
---

# DEC-0002: Technology stack

## Context

The game is a mobile web game that must draw hundreds to a thousand glowing sparks with custom shaders at 60 fps on a mid-range phone, and must stay maintainable for years.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| PixiJS v8 + TypeScript + Vite | Fast 2D batching, custom filters and meshes, WebGL and WebGPU backends, small and focused | Major versions can change APIs |
| Raw WebGL | Total control, smallest size | Much more code to own (batching, text, resize, filters) |
| A full game engine exported to web | Editor, tools | Large bundles, slower load, less control over the render pipeline on mobile |

## Decision

TypeScript (strict) and Vite; PixiJS v8 with the version pinned and the WebGL renderer by default; custom GLSL filters and meshes; Vitest for the simulation and Playwright for smoke tests in a phone-sized viewport; Web Audio API for sound (PH8).

## Consequences

- Fast iteration and type safety in the simulation.
- PixiJS upgrades happen only by decision (RISK-09).
- WebGPU stays an option (EP-039) without a rewrite.
- Bundle budget (PERF-06) has room for game code.

## Follow-up

- [x] Architecture doc reflects the stack.
- [ ] PH0 pins exact versions and records them in the changelog.
