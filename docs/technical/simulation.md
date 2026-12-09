---
title: Simulation
status: approved
owner: Lead developer
last_updated: 2026-12-09
decisions: [DEC-0003, DEC-0013, DEC-0014, DEC-0016, DEC-0017, DEC-0019, DEC-0020, DEC-0026, DEC-0033, DEC-0035]
---

# Simulation

> **Changed (DEC-0035):** the parts of this doc about gravity commands (`setGravity`, `float`), the grab, per-spark pull and the gravity preview describe the PH1.1 build. The new PH1 replaces them with Send and Lead commands (`thrust`, `send`, `select`, `split`) and **Steering** and **Avoidance** systems behind interfaces with contract tests. Those parts are rewritten as that code lands.

The simulation is pure TypeScript that turns `(state, commands) → (state, events)` at a fixed 120 Hz. It is the heart of the game and the part most worth protecting.

## Guarantees

| ID | Rule |
|---|---|
| SIM-01 | **Pure:** no imports of rendering, DOM, browser APIs, `Date`, `performance`, or `Math.random`. |
| SIM-02 | **Deterministic:** the same seed, save, tuning, content and command list always produce the same state, on the same build and JS engine. Checked by hashing state in tests ([testing-strategy.md](testing-strategy.md#determinism)). |
| SIM-03 | **World generation is stable across devices:** chunk generation uses integer hashing and integer or fixed-precision noise, never transcendental `Math` functions whose results may differ between engines. A save moved to another phone must regenerate the same world. |
| SIM-04 | **Fixed step:** `dt = 1/120 s`. Slow motion changes how many steps run per real second, never `dt`. |
| SIM-05 | **No per-frame allocation** in hot loops: typed arrays and object pools only ([STD-04](../process/development-standards.md)). |
| SIM-06 | **Only seeded randomness:** `rng.ts` provides named streams derived from the world seed (for example `rng.stream("gen", cx, cy)`, `rng.stream("names")`, `rng.stream("social")`), so adding a new random use in one system never shifts another system's results. |

## Spark data layout

Sparks are stored as a structure of arrays, sized to a capacity and reused.

| Array | Type | Meaning |
|---|---|---|
| `id` | `Uint32Array` | Stable ID for the spark's whole life (names, histories and saves refer to it) |
| `posX`, `posY` | `Float32Array` | Position |
| `velX`, `velY` | `Float32Array` | Velocity |
| `light` | `Float32Array` | 0 to 100 |
| `species` | `Uint8Array` | Index into the species registry |
| `state` | `Uint8Array` | inFlock, scattered, resting, captured, atOutpost, out |
| `flags` | `Uint16Array` | Veteran, favorite, keeper, newly joined, and so on |
| `timer` | `Float32Array` | State timer (for example scatter glow time) |
| `home` | `Uint32Array` | Rock ID for outpost or captured sparks |
| `heading` | `Float32Array` | Facing angle (murmuration model; FLK-31) |
| `turnRate` | `Float32Array` | Turning momentum; drives light waves (FLK-31, FLK-32) |
| `gravX`, `gravY` | `Float32Array` | This spark's own pull: the last gravity it received (FLK-43) |
| `held` | `Float32Array` | How strongly the latest swipe holds this spark, 0 to 1 (FLK-40, FLK-42) |
| `streamFactor` | `Float32Array` | 0 (murmuration) to 1 (stream) (FLK-60) |
| `smoothVelX`, `smoothVelY`, `travelTurn` | `Float32Array` | Smoothed velocity and how fast its direction turns; decide whether travel is straight (FLK-60) |
| `group` | `Uint16Array` | Group index for this step (FLK-44); rebuilt every step, never saved |

PH1.1 has `posX/Y`, `velX/Y` and `gravX/Y`, for one spark, plus `sparkCount`; the other arrays arrive with the steps that need them (DEC-0033).

Only sparks in the **active set** (the travelling flock, plus scattered sparks and outpost sparks within the active radius) are stepped. Outpost and captured sparks far away are stored compactly and not simulated (WLD-30).

Veteran data (name, color, history lines) lives in a separate small table keyed by spark ID, since there are at most 12.

## Step order

The step is a pipeline of systems defined in `sim/pipeline.ts`; each system has a contract ([modularity.md](modularity.md)). Default order:

1. **Input apply:** commands for this tick (gravity or float with a grab point and reach). Slow time is not a command: the loop runs fewer steps per real second and the sim never knows (SIM-04, DEC-0033).
2. **Spatial hash:** rebuild or update.
3. **Grab and groups:** the grab model sets `held` for a new command and spreads it through touching sparks; each spark's own pull moves toward the command's gravity as fast as it is held; groups are rebuilt (see below).
4. **Forces:** each spark's own pull, rock pull from nearby rocks (WLD-40), ring rules (deep wells, currents, still zones) and species traits.
5. **Flocking model:** internal forces from neighbors, including the stream (see below).
6. **Integrate:** velocity and position; clamp to max speed.
7. **Collisions:** contacts against rocks (circles and rounded boxes).
8. **Impact model:** bounce, scatter, or a light-loss request (LGT rules).
9. **Light:** apply light requests, healing, sparks going out.
10. **Gloom:** contact, capture, freeing, spread (low rate).
11. **Social:** give/attack from orbit, trust, kin, joining, resettling (low rate where possible).
12. **Outposts:** leave/recall, growth, pressure (low rate).
13. **Veterans:** promotion, history lines, memory sky.

Systems marked low rate run every N ticks and only for chunks in the active radius. Any optional system can be disabled (MOD-07). **Strays** (below) is an optional low-rate system that runs after Collisions.

## Movement and flocking models

How a swipe moves sparks and how sparks move around each other are strategies behind interfaces, so either can change without touching anything else (MOD-03). Design: [flock-and-light.md](../design/flock-and-light.md#following-and-avoiding). Research: [research/flocking.md](../research/flocking.md). Mockup: UI-001 rev 3 (`prototypes/flocking-mockup.html`).

```ts
interface GrabModel {
  readonly id: string;                       // "touch" | "uniform"
  // Writes how strongly each spark is held by a command at (x, y) with this reach.
  hold(view: FlockView, x: number, y: number, reach: number, held: Float32Array): void;
  // Passes held weight to touching sparks; never raises a spark above its strongest neighbor (FLK-42).
  spread(view: FlockView, held: Float32Array, ctx: StepContext): void;
}

interface FlockingModel {
  readonly id: string;                       // "blend" | "crowd" | "murmurationOnly"
  init(capacity: number, tuning: FlockTuning): void;
  // Adds internal forces into ax/ay for sparks in the flocking state only, and
  // updates heading, turnRate and streamFactor. Groups and their mean velocities
  // are in view.groups. Must keep FLK-20 to FLK-22 and FLK-52 per group.
  step(view: FlockView, ax: Float32Array, ay: Float32Array, ctx: StepContext): void;
}
```

| Model | Kind | Neighbors | Notes |
|---|---|---|---|
| `touch` | Grab | Spreads within `grab.spreadDistance` | Default. Hold falls off from the touch point (FLK-40) |
| `uniform` | Grab | — | Holds every spark fully: the original plan's one gravity for all |
| `blend` | Flocking | k nearest (about 7) | Default. Murmuration (FLK-30 to FLK-36) blended per spark with the stream (FLK-60 to FLK-65) by `streamFactor` |
| `crowd` | Flocking | All within a radius | Gentle boids forces; no light waves |
| `murmurationOnly` | Flocking | k nearest | `blend` with streaming switched off |
| `leadStream` | Movement (replaces grab) | Path | UI-001 rev 2: a lead with limited turning draws a path the others follow. Kept for comparison only |

**Groups (FLK-44):** the harness rebuilds groups every step with union-find over neighbor links shorter than `group.linkDistance` (longer while streaming), using the k-nearest results. It stores each group's size, center and mean velocity in `view.groups`. The largest group is the **main group**, which the camera follows through a query.

**Making it momentum-neutral (FLK-20):** after a model writes its accelerations, the harness (not the model) subtracts each group's fade-weighted mean, so each group's sum is exactly zero. The model can't break this guarantee even by mistake. **Bounding internal motion (FLK-21):** after integration, each spark's velocity relative to its group's mean is clamped to `flock.maxRelativeSpeed` (scaled up by `streamFactor`). **Fading near surfaces (FLK-22):** the harness scales each spark's flocking acceleration by a factor from the time to contact along its velocity. The regather pull on small nearby stragglers (FLK-45) is added after the mean is removed, since it moves sparks between groups.

**Finding k nearest neighbors:** search the spark's spatial-hash cell, then rings of cells outward until k candidates are found and the next ring can't hold anything closer. Keep a fixed-size insertion-sorted buffer of k entries per spark (no allocations). Expected cost about O(N·k). The world is unbounded, so the hash maps cell coordinates to a fixed table and checks each candidate's real cell.

**Visual output:** the model writes `heading`, `turnRate` and `streamFactor`; the renderer reads them through a query to orient, brighten and dim spark sprites (FLK-32, FLK-63, FLK-64). The renderer never computes flocking itself.

## Strays

Sparks on their own choose what to do (DEC-0019, FLK-70 to FLK-76). The **Strays** system owns their state and choices; the choice rule sits behind an interface so it can change without touching anything else.

```ts
interface StrayChoiceModel {
  readonly id: string;                       // "temperament" | ...
  // Picks what a stray does at the rock it reached: orbit, befriend, be attacked,
  // settle, attack the Gloom, or be picked off. Pure and seeded (rng.stream("strays")).
  choose(stray: StrayView, rock: RockView, world: WorldQuery, rng: Rng): StrayChoice;
}
```

- **Inside the active radius:** strays are ordinary sparks in the full simulation (own pull, rock pull, collisions), flagged `stray`.
- **Outside it:** they move as a few coarse points along a deterministic path (own pull plus rock pull, sampled at a low rate) until they reach a rock, then their choice resolves at a low rate. This is the one exception to WLD-30 (WLD-32), and it stops when the app closes (NO-06).
- **Outputs:** events (`StrayArrived`, `StrayBefriended`, `StrayAttacked`, `StraySettled`, `StrayFoughtGloom`, `StrayCaptured`) for the Journal and the map. Changes to trust, outposts and the Gloom go as requests to their owning systems (MOD-02).

## Spatial hash

- Uniform grid with cell size about the flocking neighbor radius.
- Built from flat arrays (cell start/count plus a sorted index array) so no allocations happen per step.
- Used for spark-spark neighbors and spark-rock broad phase. Rocks are also indexed per chunk.

## Collision shapes

Rocks are circles and rounded boxes only (WLD rule). New rock types change surface behavior (grip, bounce, break), not shape complexity, unless a decision says otherwise.

## Commands

```ts
type Command =
  | { t: "setGravity"; tick: number; angle: number; strength: number; x: number; y: number; reach: number }
  | { t: "float"; tick: number; x: number; y: number; reach: number }
  | { t: "give"; tick: number; rockId: number; amount: number }
  | { t: "attack"; tick: number; rockId: number }
  | { t: "leave" | "recall"; tick: number; rockId: number; count: number };
```

`angle` is in radians in screen convention (0 is right, π/2 is down) and `strength` is 0 to 1; Input apply turns them into gravity of `strength × gravity.full` (CTL-03). Commands wait in a queue in the app and apply at the very next step (CTL-05).

Commands are logged in debug builds so any session can be replayed exactly ([EP-037](../roadmap/backlog.md)).

## Preview

The dotted path (FLK-50, CTL-04) comes from `sim/preview.ts`, read through the `previewPath` query. It starts from the held sparks' weighted centre, with their mean velocity and own pull, and steps a private one-spark copy forward with the same movement functions the systems use (`sim/motion.ts`) at the same step length and in the same order, for `preview.horizon` seconds. It never touches the live state. With one spark the path is exactly the spark's future, which a unit test checks point by point; with a flock it is the centre's. Rock pull joins it in PH1.3 (WLD-42), and the hold weights in PH1.2b (DEC-0033).

## Events

Each step fills an event buffer (`{ type, tick, sparkId?, rockId?, value? }`, plus the index of the system that emitted it) that consumers drain after the step. Event types are an enum in `sim/events.ts`; adding one is cheap, renaming one is a breaking change for consumers. The numbers are never saved.

- **Between systems:** a system sees each event of a type it consumes exactly once, at its next turn after it was emitted. Events from earlier systems arrive in the same step; events from later systems arrive on the next step (for example the Gloom's `LightDelta` requests reach Light one step later). See [modularity.md](modularity.md#how-the-skeleton-implements-this) (DEC-0026).
- **Outside the sim:** `sim.createEventReader(types)` gives render, audio and histories a reader; read it after every step. The buffer keeps the last full step and the current one, so a reader that falls further behind counts what it missed.
- **Storage:** typed-array columns that grow by doubling and are compacted at the start of each step, so steady play allocates nothing (SIM-05).
