---
title: Technical architecture
status: approved
owner: Lead developer
last_updated: 2026-12-30
decisions: [DEC-0001, DEC-0002, DEC-0003, DEC-0004, DEC-0011, DEC-0014, DEC-0016, DEC-0020, DEC-0023, DEC-0025, DEC-0026, DEC-0033, DEC-0035, DEC-0039, DEC-0043, DEC-0044, DEC-0046, DEC-0069, DEC-0071, DEC-0076, DEC-0079, DEC-0080, DEC-0082, DEC-0104, DEC-0107, DEC-0108, DEC-0122, DEC-0123, DEC-0126, DEC-0129, DEC-0134, DEC-0150]
---

# Technical architecture

> **Changed (DEC-0035, DEC-0039):** gravity steering is gone. Since PH1.7 the leader flies by `thrust` commands through the **Steering** system, and the heading line replaced the gravity preview. The rest of the new PH1 (`send`, `select`, `split`, the follow model, **Avoidance**) is described here as it is built.

Kindred Light is a TypeScript web app built with Vite, rendered with PixiJS v8, with a pure, deterministic simulation kept completely separate from rendering. It installs to the home screen as a PWA and saves locally.

## Stack

| Area | Choice | Why |
|---|---|---|
| Language and build | TypeScript (strict) and Vite | Fast builds, type safety for the simulation |
| Rendering | PixiJS v8, version pinned, WebGL renderer by default | Fast 2D batching, custom shaders and filters, WebGL and WebGPU backends ([PixiJS v8 launch](https://pixijs.com/blog/pixi-v8-launches)); auto-detect now defaults to WebGL ([PixiJS releases](https://github.com/pixijs/pixijs/releases)) |
| Shaders | Custom PixiJS filters and meshes in GLSL | Nebula, bloom, light map, Gloom |
| Simulation | Plain TypeScript over typed arrays, fixed 120 Hz step | Deterministic, testable, fast |
| Neighbor and collision lookup | Spatial hash grid | Avoids checking every pair, which is what makes thousands of agents feasible ([boids with spatial hashing](https://ij8-roadmap.pages.dev/sources/boids-spatial-hash.md)) |
| Saving | IndexedDB (through a tiny wrapper), versioned schema with migrations | One persistent world, safe upgrades |
| Install and offline | PWA manifest and service worker | Full screen from the home screen, works offline |
| Audio (PH8) | Web Audio API | Soft procedural chimes, low cost |
| Tests | Vitest for the simulation, Playwright smoke tests in a phone-sized viewport | Catch physics and save regressions |
| Lint and format | ESLint and Prettier | Consistent code across years and contributors |

Dependencies are kept few on purpose. Adding a runtime dependency needs a line in [DECISIONS.md](../DECISIONS.md) with its gzipped size.

## Layers and boundaries

```mermaid
flowchart TB
  subgraph Browser
    Input[input/ gestures] -->|Commands| App
    App[app/ boot + loop] -->|step with commands| Sim
    Sim[sim/ pure simulation] -->|state, read-only| Render[render/ PixiJS]
    Sim -->|events| Render
    Sim -->|events| Audio[platform/audio]
    Sim -->|snapshot| Save[save/ IndexedDB]
    Save -->|load| Sim
    UI[ui/ DOM Journal, map, settings] -->|reads| Sim
    UI -->|Commands| App
    Content[content/ data registries] --> Sim
    Content --> Render
    Config[config/tuning.ts] --> Sim
    Config --> Render
  end
```

| ID | Rule |
|---|---|
| TEC-01 | `sim/` imports nothing from `render/`, `ui/`, `input/`, `platform/` or any browser/DOM API. Enforced by ESLint import and global rules, and by type-checking `src/sim` alone with no DOM or Node types (`tsconfig.sim.json`) ([STD-01](../process/development-standards.md), DEC-0023). |
| TEC-02 | `render/` and `ui/` read simulation state and events; they never mutate it. All changes go through commands. |
| TEC-03 | Input is turned into **commands** before reaching the simulation. The sim's only inputs are: the save it was loaded from, the tuning config, the content registries, and the ordered list of commands with their tick numbers. |
| TEC-04 | The simulation reports what happened through an **event buffer** per step (impact, scatter, spark out, freed, trust changed, joined, beacon lit, veteran promoted, and so on). Render effects, audio, veteran histories and the Journal timeline consume events; none of them poll for changes. |
| TEC-05 | `content/` holds data (rings, planet kinds, species, monsters, name parts) with types and validation; adding content never means adding branches in sim code (DEC-0011). |
| TEC-06 | Platform-specific code (audio, haptics, storage persistence, wake lock, install prompt) lives in `platform/` behind small interfaces so it can be stubbed in tests and swapped for native wrappers later ([EP-032](../roadmap/backlog.md)). |
| TEC-07 | Behavior is split into systems with written contracts, single writers per field, swappable strategies with contract tests, and switch-off-able optional systems. Full rules: [modularity.md](modularity.md) (DEC-0014). |

## Folder layout

The original plan's layout, with three additions marked `+` (DEC-0011).

```text
src/
  main.ts            boot, quality detection, loop
  app/             + loop orchestration, command queue, scene state (play / map / journal / home)
    quality/       + quality tiers (PH3.3): the controller, the QualityGovernor models, the tier memory (DEC-0104)
  config/tuning.ts   every gameplay number in one place
  content/         + data registries: rings, planet kinds and strings (PH4.1), later species, monsters, name parts; validated, pure like sim/ (DEC-0108)
  sim/               pure simulation, no rendering imports
    flock.ts         sparks as typed arrays: pos, vel, light, species, flags
    physics.ts       gravity, collisions, impacts, scatter
    world/           chunk generation, rings, rocks, beacons, gloom
    social/          settlements, trust, kin, rivals, joining
    veterans.ts      names, histories, memory sky
    events.ts      + per-step event buffer
    commands.ts    + command types
    rng.ts           seeded random, the only randomness allowed in sim
    pipeline.ts    + system order, validated at startup (MOD-08)
    system.ts      + system contract and step context types (MOD-01)
    state.ts       + sim state and its field catalogue (saved or per step)
    invariants.ts  + debug invariants (MOD-09)
    flocking/      + GrabModel and FlockingModel interfaces; touch/uniform grabs; blend, crowd, murmurationOnly and leadStream models; groups
    queries/       + read-only views for render and UI (MOD-06)
    rocks.ts       + planets: the PH1 test field from the seed, pull, touching, routing round them (DEC-0044)
    field/ avoidance/ forces/ + the Field, Avoidance (flow and lookAhead models) and Forces systems (PH1.10)
    crystals/      + glowing rocks: where they are from the seed, the Crystals system, and the boosted tuning (PH4.7, DEC-0129)
    gloom/         + Gloom planets: which, how strong and the Held from the seed; shades from play time; the Gloom system (PH5.2, DEC-0150)
  render/            reads sim state, never changes it
    shaders/         nebula, bloom, lightmap, gloom, trails (GLSL)
    styles/          the four style-test palettes
    camera.ts
    effects/       + the render passes (sky, nebula cache and its plan, light map, trails, bloom)
    quality/       + what each quality tier draws: caps on the fx values (PH3.3)
    rocks-layer.ts + glowing rocks, their miners and the crystals found; rock-card.ts, crystal-look.ts (PH4.7, DEC-0129)
    gloom-layer.ts + Gloom planets: the smoke (shroud.frag, UI-025), the shades' and Held's rings (PH5.2, DEC-0150)
  input/             swipe, tap, hold, grab, give/attack gesture
  platform/        + audio, haptics, storage persistence, PWA install, visibility, device preferences (SAV-06)
  save/            + IndexedDB, schema and section versions, migrations, the saver (PH4.5, DEC-0123)
  ui/                home screen (minimal DOM); the map and the Journal are built as render/map/, render/map-card.ts, render/journal-ui.ts and app/journal.ts (PH4.6, DEC-0126)
  debug/           + performance overlay, tuning panel (excluded from release bundle where possible)
tests/
  unit/              sim rules, named by rule ID
  contracts/         shared suites per swappable interface (MOD-04)
  knockout/          run with each optional system disabled (MOD-07)
  determinism/       seed and replay hashes
  saves/             golden save files per schema version + migration tests
  balance/           kind vs greedy bots
  e2e/               Playwright, phone viewport
```

## Frame loop

1. Read input and turn it into one command (thrust, send, select, split, give, attack, putOn, takeOff).
2. Run fixed 120 Hz simulation steps for the elapsed time (capped, so a slow frame never explodes the physics). While the finger is down, sim time advances at the slow-motion factor.
3. Render the latest state: background, world, light map, sparks, bloom, UI. Optionally interpolate positions between the last two steps for smoothness.
4. Every 5 seconds, and when the app is hidden (`visibilitychange` / `pagehide`), save changed chunks and flock state.

| ID | Rule |
|---|---|
| TEC-10 | The loop is driven by `requestAnimationFrame`. When the page is hidden, the simulation does not run (NO-06). |
| TEC-11 | The step cap per frame is a tuning value. If it is hit, sim time is dropped, never queued. |
| TEC-12 | The Journal and pause states stop the simulation completely (INF-05). The screen keeps drawing. |

The loop lives in `app/loop.ts` and the step arithmetic in `app/fixed-step.ts`, a pure clock with unit tests (DEC-0025). The loop owns no game state: boot (`main.ts`) gives it a `step` and a `render` function. It reads `tuning.sim.maxStepsPerFrame` (starts at 4, DEC-0076; was 6) and `tuning.time.slowFactor` live every frame; `sim.hz` is fixed when the loop is created (SIM-04). When the page comes back from hidden, elapsed time is forgotten rather than caught up (NO-06). Each step calls `sim.step()` (`createSim` in `sim/index.ts`); if a debug check halts the simulation, the loop stops and `<html data-sim>` changes from `running` to `halted` (DEC-0026).

## Input

| Gesture state | Becomes |
|---|---|
| Finger down (Lead) | The loop eases into slow time at `time.slowFactor`, now 1: time never slows (CTL-19, DEC-0046; not a command: it never changes what a step does, SIM-04) |
| Swipe released beyond dead zone (Lead) | `thrust(angle, strength)`, and slow time ends |
| Tap (Lead) | Nothing; the second of a double tap switches mode (DEC-0080; it was `cut`, DEC-0069) |
| Finger held still (Lead) | After `input.brakeHold`: `brake(on)`; lifting or moving past the dead zone: `brake(off)`, and a moved finger carries on as a swipe (CTL-21, DEC-0082) |
| Double tap | `mode(lead or send)` at once; the screen switches too (CTL-13, DEC-0043) |
| Tap (Send) | After the double-tap window: `send(x, y)` to the world point under it, or the camera glides to the leader if it is on the edge arrow (CTL-15). |
| Drag (Send) | Moves the camera; view state only. A touch that has left the dead zone stays a drag (CTL-02) |
| Hold on a rock + drag | Orbiting a settlement: `give(rockId, amount)` / `attack(rockId)`. On your planet, from its card (CTL-23, DEC-0122): `putOn(rockId, group, count)` / `takeOff(rockId, count, into, x, y)` |
| Pinch / Journal | View state only (zoom about the leader in Lead, about the fingers in Send, CTL-17) or the sim pauses; no sim command |

Input uses Pointer Events with `touch-action: none` on the canvas. As built in PH1.7 (DEC-0039): `input/gesture.ts` follows the first finger as a swipe or tap; a second finger cancels the swipe and starts a pinch, and no swipe starts again until every finger has lifted; the mouse wheel zooms too, for testing on a computer. `input/swipe.ts` reads a swipe (dead zone, strength), `input/taps.ts` sorts taps into double and single taps on the page clock (PH1.9), and `app/play.ts` turns them into slow time, the camera, zoom and commands, which wait in `app/command-queue.ts` for the next step. A cancelled touch commits nothing.

## Scene states

`boot → home → play ⇄ map ⇄ journal`, with `play` as the default after boot. Home is a place in the world (the first rock) and also a view of the memory sky; switching never reloads the world.

## Threading

The simulation runs on the main thread at launch. Because it uses typed arrays and takes only commands as input, it can move to a Web Worker later without redesign ([EP-040](../roadmap/backlog.md)).

## Built for a huge world

One save is played for months across a huge open world ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md)). Every layer follows WS-01 to WS-08: per-frame and per-step work never grows with the world, things are found by place, far and off-screen things run at cheaper simulation levels ([simulation.md](simulation.md)), saves grow only with what the player made, and coordinates stay exact far from the start. The renderer is to draw only what is near the camera; today it still draws every spark, which is cheap at thousands but not at the numbers months of play can reach.

## Where the details live

- Simulation internals: [simulation.md](simulation.md)
- World generation and chunks: [world-generation.md](world-generation.md)
- Rendering and quality tiers: [rendering.md](rendering.md)
- Saving: [save-system.md](save-system.md)
- Systems, contracts and safe change: [modularity.md](modularity.md)
- Budgets: [performance-budget.md](performance-budget.md)
