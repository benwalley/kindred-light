---
title: Simulation
status: approved
owner: Lead developer
last_updated: 2026-12-11
decisions: [DEC-0003, DEC-0013, DEC-0014, DEC-0016, DEC-0017, DEC-0019, DEC-0020, DEC-0026, DEC-0033, DEC-0035, DEC-0039, DEC-0040, DEC-0042, DEC-0043, DEC-0044, DEC-0045, DEC-0046]
---

# Simulation

> **Changed (DEC-0035, DEC-0039):** gravity steering is gone. Since PH1.7 the leader flies by `thrust` commands through the **Steering** system, and the heading line replaced the gravity preview. The rest of the new PH1 (the follow model, `send` and `mode` (PH1.9), `select`, `split`, **Avoidance**, groups chosen by the player) is described here as it is built; the grab, per-spark pull and nearness groups below are marked removed.

The simulation is pure TypeScript that turns `(state, commands) → (state, events)` at a fixed 120 Hz. It is the heart of the game and the part most worth protecting.

## Guarantees

| ID | Rule |
|---|---|
| SIM-01 | **Pure:** no imports of rendering, DOM, browser APIs, `Date`, `performance`, or `Math.random`. |
| SIM-02 | **Deterministic:** the same seed, save, tuning, content and command list always produce the same state, on the same build and JS engine. Checked by hashing state in tests ([testing-strategy.md](testing-strategy.md#determinism)). Lengths use `len()` from `vec.ts` (`Math.sqrt`, exactly rounded everywhere), never `Math.hypot` (lint rule, DEC-0045). |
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
| `placeAngle`, `placeShare` | `Float32Array` | The spark's place in the swarm round its leader: an angle and a share of the swarm's radius (FLK-80); set when the spark is made |
| `lateral` | `Float32Array` | The spark's own number from -1 to 1: its shimmer's pace (later its lane in the stream); set when the spark is made |
| `steerX`, `steerY` | `Float32Array` | Steering acceleration for this step (Steering); rebuilt every step, never saved |
| `flockX`, `flockY` | `Float32Array` | Flocking acceleration for this step (Flocking); rebuilt every step, never saved |
| `avoidX`, `avoidY` | `Float32Array` | Turning away from planets ahead this step (Avoidance, FLK-82); rebuilt every step, never saved |
| `forceX`, `forceY` | `Float32Array` | Planet pull this step (Forces, WLD-40); rebuilt every step, never saved |
| `streamFactor` | `Float32Array` | 0 (murmuration) to 1 (stream) (FLK-60) |
| `smoothVelX`, `smoothVelY`, `travelTurn` | `Float32Array` | Smoothed velocity and how fast its direction turns; decide whether travel is straight (FLK-60) |
| `group` | `Uint16Array` | Group index for this step (FLK-44); rebuilt every step, never saved |

PH1.10 adds `avoidX/Y` (Avoidance) and `forceX/Y` (Forces), rebuilt every step and never saved, and `rocks`, the planets near the flock this step (DEC-0044). PH1.8 has `posX/Y`, `velX/Y`, `placeAngle`, `placeShare`, `lateral`, `steerX/Y` and `flockX/Y` for 100 sparks (`flock.count`), plus `seed`, `sparkCount`, `leader` (the index of the spark you fly, DEC-0036) and the spatial hash `grid` (DEC-0042); the other arrays arrive with the steps that need them. A new world puts the leader at rest at the origin and scatters the followers at rest over a disc (`flock.startRadius` 60 px, centred `flock.startX` -30 px from the leader) from the seeded `spawn` stream. The per-spark pull (`gravX/Y`) and `held` of the gravity controls were removed with them (DEC-0035).

Only sparks in the **active set** (the travelling flock, plus scattered sparks and outpost sparks within the active radius) are stepped. Outpost and captured sparks far away are stored compactly and not simulated (WLD-30).

Veteran data (name, color, history lines) lives in a separate small table keyed by spark ID, since there are at most 12.

## Step order

The step is a pipeline of systems defined in `sim/pipeline.ts`; each system has a contract ([modularity.md](modularity.md)). Default order:

1. **Input apply:** commands for this tick, in order. PH1.7: each `thrust` adds its strength along its direction to the step's pushes, which add up, and emits `Thrust` (CTL-14); it also puts the group's **order** back to `lead`. PH1.9 (DEC-0043): `send` sets the order to `goto` its point; `mode` sets it to `hold` (Send) or `lead`. PH1.10 (DEC-0044): a `send` point on or near a planet moves `send.planetClearance` clear of its surface. Slow time, camera and zoom are not commands: the loop runs fewer steps per real second and the sim never knows (SIM-04, CTL-08, DEC-0033).
2. **Field** (PH1.10, DEC-0044): gathers into `rocks` every planet any spark could feel this step, within its pull or a look-ahead of its surface (below). This is the planets' broad phase.
3. **Spatial hash:** sorts every spark into grid cells (`sim/spatial-grid.ts`, below).
4. **Avoidance** (PH1.10, FLK-82): each spark's turn away from planets ahead (`avoidX/Y`) by the swappable avoidance model, `lookAhead` (below); the leader turns only in Send.
5. **Steering:** how each spark wants to move, as an acceleration (`steerX/Y`). The leader adds the step's pushes (`lead.thrust` each) to its **burn**, saved state that Steering alone writes; its engine spends the burn at `lead.acceleration`, a heavy rocket, so a push's speed comes over time (`addBurn`, `leadSteer`; DEC-0046). The burn holds at most twice the top speed and is dropped in Send. It keeps its speed between them (`lead.drag` is 0: no friction in space, DEC-0040) and is held to `lead.topSpeed` (`leadSteer` in `sim/motion.ts`). Every other spark follows it by the swappable steering model, `follow` (FLK-80, PH1.8), aiming at where the leader will be after this step. **In Send** (PH1.9, DEC-0043) the leader steers by its order instead (`sendSteer`, from UI-003 rev 2): sent (`goto`), it wants to fly straight at the point at `send.safeSpeed`, slowing by `send.arriveGain` per px still to go, so it settles there; holding, it wants to stop. It turns towards that at `send.response`, never harder than `avoid.agility`, and its speed is held under the safe speed × `send.leaderMargin`: above it, it slows at `lead.acceleration`, exactly, and holding it stops no harder than that, so it never stops faster than it can speed up (DEC-0046; until then a further `send.brake` stopped it in about 0.7 s, as in the mockup). Its followers then want no more than the safe speed × `send.followMargin`, so they go where it goes and mill where it stops (FLK-81). `steerLeader` picks the rule by the order; the heading line runs it too. **Since PH1.10** (DEC-0044) avoidance takes its share of each spark's agility first: a follower's steering, and the sent leader's, is cut to what is left (`steeringBudget`), as in UI-003. A sent leader aims past the first planet in its way, along the tangent to a circle `send.passMargin` beyond its surface on the side the line already leans to (`routeAround` in `sim/rocks.ts`), so it never stalls behind one. A follower's place moves `follow.planetGap` clear of planets, and a follower with a planet between it and its place heads round it the same way.
6. **Forces:** world forces on each spark's own motion (`forceX/Y`). PH1.10: rock pull (WLD-40, below), on every spark, the leader included. Ring rules and species traits join later.
7. **Flocking:** internal forces from neighbors by the swappable flocking model (`crowd` in PH1.8, `blend` with the stream in PH1.11), then the guarantees FLK-20 to FLK-22 (see below). Since PH1.10 each spark's flocking fades by its time to contact with a planet.
8. **Integrate:** adds Steering's, Avoidance's, the Forces' and Flocking's accelerations to velocity, in that order, clamps to `flock.maxSpeed`, then moves. **Collisions are part of it** (DEC-0044), since Integrate owns velocity (MOD-02): a spark that reaches a planet's surface plus `rock.contactMargin` is put back on it; moving into it, it bounces back with `rock.bounce` (0.35) of that speed and keeps `rock.contactKeep` (0.7) of its velocity (UI-003), and a `Contact` event carries the spark, the planet and the speed into the surface. Rock types (ice slides, springs throw) will change the bounce when they arrive (PH4).
9. **Impact model:** scatter, or a light-loss request, from each `Contact` (LGT rules, PH2.2).
10. **Light:** apply light requests, healing, sparks going out.
11. **Gloom:** contact, capture, freeing, spread (low rate).
12. **Social:** give/attack from orbit, trust, kin, joining, resettling (low rate where possible).
13. **Outposts:** leave/recall, growth, pressure (low rate).
14. **Veterans:** promotion, history lines, memory sky.

Systems marked low rate run every N ticks and only for chunks in the active radius. Any optional system can be disabled (MOD-07). **Strays** (below) is an optional low-rate system that runs after Integrate.

## Planets (PH1.10)

Until world generation (PH4.2) the planets are a test field made from the world seed, tile by tile, by `RockField` in `sim/rocks.ts` (DEC-0044), as in UI-003 rev 2: each `field.tileSize` (520 px) tile has a planet with chance `field.firstChance` (0.75) and a second with `field.secondChance` (0.35), `field.minRadius` (20 px) plus up to `field.radiusRange` (84 px) wide, small ones commoner, centred in the middle 60% of the tile and at least `field.gap` apart. None comes within `field.clearStart` (300 px, plus its radius) of the start, and a warm start planet sits at (`field.startPlanetX`, `field.startPlanetY`), 52 px, where home goes in PH4.4. Each tile has its own `field` stream; every draw is made whether a planet is kept or not, and distances are compared squared, so every engine makes the same field (SIM-03). Nothing about planets is saved: the same seed and tuning give the same field. Code that needs planets gathers those near a box into a reused `RockList` (structure of arrays), so nothing allocates once it is big enough; the `getRocks` query does the same for the screen.

**Rock pull** (WLD-40, Forces): `rock.pull` (0.45) × `rock.pullScale` (180 px/s²) × (r / `rock.pullRadius` (60 px))^`rock.pullSizeExponent` (1) × (r / d)², fading linearly from the surface to nothing at `rock.pullRange` (4) radii; none inside the planet.

**Avoidance** (FLK-82, the `lookAhead` model, from UI-003): a spark slower than `avoid.minSpeed` doesn't look. Otherwise it looks `avoid.lookTime` (1.1 s) of its speed ahead plus `avoid.lookMin` (18 px), up to `avoid.lookAhead` (110 px). Of the planets in that corridor (its path widened to each planet's radius plus `avoid.clearance`, 9 px), it turns from the one whose surface is nearest along its path: to the side the planet is not on, more sideways the more squarely it is ahead, braking by `avoid.brake` (0.35) of the turn, growing with urgency by `avoid.urgency` up to the full agility. Below the safe speed it never fails (FLK-83): every send across seeded fields arrives and the leader never touches a planet; a big planet's pull can draw a spark crossing its face onto the surface at a crawl while it turns away, a brush, never a hit ([testing-strategy.md](testing-strategy.md#contract-tests)).

## Movement and flocking models

How sparks follow or go somewhere (the steering model) and how they move around each other (the flocking model) are strategies behind interfaces, so either can change without touching anything else (MOD-03). The leader's own flight in Lead is a plain rule (`leadSteer`, CTL-14). Models are registered by id (`STEERING_MODELS`, `FLOCKING_MODELS`) and each registered model runs through its contract suite; a choice on the tuning panel comes with the second model of a kind (PH1.11 for flocking, DEC-0042).

```ts
interface SteeringModel {
  readonly id: string;                       // "follow" (FLK-80); going to a point joins in PH1.9
  // Writes steerX/steerY for every spark but the leader, no harder than avoid.agility.
  // `leader` is where the leader will be after this step.
  step(view: SteeringView, leader: LeaderMotion, steerX: Float32Array, steerY: Float32Array, ctx: StepContext): void;
}
```

**The `follow` model (FLK-80, UI-003 rev 2):** the swarm's centre trails the leader by `follow.behind` (0.18 s) of its velocity, and its radius is `follow.radius` + `follow.radiusPerSpark` × √(followers + 1). Each spark's place turns round the centre at `follow.spin`, at its own `placeAngle` and `placeShare` of the radius. Its wanted velocity is `follow.gain` per px to its place plus `follow.matchLeader` of the leader's velocity, no faster than the leader's top speed × `follow.speedOverTop` + `follow.speedExtra`; it turns towards it at `follow.response` per second, no harder than `avoid.agility`. A follower left far behind by a sudden burst takes several seconds to catch up, as in the mockup. Design: [flock-and-light.md](../design/flock-and-light.md#following-and-avoiding). Research: [research/flocking.md](../research/flocking.md). Mockup: UI-001 rev 3 (`prototypes/flocking-mockup.html`).

The `GrabModel` interface (`touch` and `uniform` grabs) was removed with the grab (DEC-0035).

```ts
interface FlockingModel {
  readonly id: string;                       // "crowd" (PH1.8) | "blend" | "murmurationOnly"
  // Adds internal forces into ax/ay (zeroed) for the followers; the leader gets none.
  // From PH1.11 it also updates heading, turnRate and streamFactor, and groups (PH1.12)
  // come in the view. The Flocking system keeps FLK-20 to FLK-22 around it.
  step(view: FlockingView, ax: Float32Array, ay: Float32Array, ctx: StepContext): void;
}
```

The `crowd` model (PH1.8) is the mockup's: separation within `flock.separationRadius` (9 px) of up to `flock.separation` (150 px/s²), falling to nothing at the radius, plus a shimmer of `flock.shimmer` (26 px/s²) per spark, two slow waves whose phase comes from its place and whose pace from its `lateral` number.

| Model | Kind | Neighbors | Notes |
|---|---|---|---|
| `blend` | Flocking | k nearest (about 7) | Default. Murmuration (FLK-30 to FLK-36) blended per spark with the stream (FLK-60 to FLK-65) by `streamFactor` |
| `crowd` | Flocking | All within a radius | Gentle boids forces; no light waves |
| `murmurationOnly` | Flocking | k nearest | `blend` with streaming switched off |
| `leadStream` | Steering (follow) | Path | UI-001 rev 2: a lead with limited turning draws a path the others follow. Kept for comparison only |

**Groups (FLK-44, removed by DEC-0035; replaced in PH1.12 by groups the player draws, CTL-16):** the harness rebuilds groups every step with union-find over neighbor links shorter than `group.linkDistance` (longer while streaming), using the k-nearest results. It stores each group's size, center and mean velocity in `view.groups`. The largest group is the **main group**, which the camera follows through a query.

**The guarantees** are kept by the Flocking system around the model (`sim/flocking/guarantees.ts`), so a model can't break them even by mistake. Until groups arrive (PH1.12), the group is every spark but the leader. **Fading near surfaces (FLK-22):** each spark's flocking acceleration is scaled by its time to contact along its velocity over `flock.surfaceFadeTime` (0.15 s), down to nothing at contact; no surfaces until PH1.10. **Making it momentum-neutral (FLK-20):** then the group's fade-weighted mean is subtracted, so the group's sum is exactly zero. **Bounding internal motion (FLK-21):** if flocking would push a spark faster than `flock.maxRelativeSpeed` (150 px/s, scaled up by `streamFactor` from PH1.11) against the group's mean velocity, or push one already faster any faster, the whole group's flocking is scaled down for that step, just enough. Scaling the whole group keeps the sum exactly zero; a per-spark clamp broke FLK-20 when sparks were heaped tight. It bounds flocking's push, not velocity, which Integrate owns (MOD-02), so a follower can catch up faster than its group. In flight with full-strength turns it never bites (DEC-0042). The regather pull on small nearby stragglers (FLK-45) is added after the mean is removed, since it moves sparks between groups.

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

- **Inside the active radius:** strays are ordinary sparks in the full simulation (rock pull, collisions), flagged `stray`.
- **Outside it:** they move as a few coarse points along a deterministic path (their drift plus rock pull, sampled at a low rate) until they reach a rock, then their choice resolves at a low rate. This is the one exception to WLD-30 (WLD-32), and it stops when the app closes (NO-06).
- **Outputs:** events (`StrayArrived`, `StrayBefriended`, `StrayAttacked`, `StraySettled`, `StrayFoughtGloom`, `StrayCaptured`) for the Journal and the map. Changes to trust, outposts and the Gloom go as requests to their owning systems (MOD-02).

## Spatial hash

- Uniform grid with cells `flock.separationRadius` wide, the Crowd model's neighbor radius (`sim/spatial-grid.ts`, rebuilt every step by the **Spatial hash** system, DEC-0042).
- The world is unbounded, so each cell's coordinates hash into a fixed table of slots (a power of two at least twice the sparks). Sparks are sorted by slot with a counting sort into flat arrays (slot starts, a sorted index array, each spark's cell), so building allocates nothing once the arrays are big enough. Two cells can share a slot, so a search checks each candidate's real cell. Searching never changes the grid (checked by the MOD-02 contract test).
- Used for spark-spark neighbors. Planets have their own broad phase: the Field system keeps only those near the flock each step, a handful, so each spark checks that short list with a cheap box test (DEC-0044). Rocks will be indexed per chunk (PH4).

## Random streams

`sim/rng.ts` (PH1.8, SIM-06): `createRng(seed, name, a?, b?)` gives a stream from the world seed, a name and up to two whole numbers (a chunk's coordinates, for example). The name is hashed with FNV-1a and mixed with the rest by the murmur3 finaliser; the stream is mulberry32. Whole-number arithmetic only, so every engine gives the same numbers (SIM-03). Streams so far: `spawn` (where a new world's sparks start and their places) and `field` (PH1.10: one per tile of the planet field, from the tile's coordinates). `RngStream` is a stream that can be reset to another seed, name and coordinates without allocating. The world seed is `DEFAULT_SEED` (1) until worlds are generated (PH4.2).

## Collision shapes

Rocks are circles and rounded boxes only (WLD rule). New rock types change surface behavior (grip, bounce, break), not shape complexity, unless a decision says otherwise.

## Commands

```ts
type Command =
  | { t: "thrust"; tick: number; angle: number; strength: number }
  | { t: "send"; tick: number; x: number; y: number }
  | { t: "mode"; tick: number; mode: "lead" | "send" }
  | { t: "give"; tick: number; rockId: number; amount: number }
  | { t: "attack"; tick: number; rockId: number }
  | { t: "leave" | "recall"; tick: number; rockId: number; count: number };
```

`angle` is in radians in screen convention (0 is right, π/2 is down) and `strength` is 0 to 1 (CTL-14); Steering adds each push to the leader's burn as `strength × lead.thrust` of speed along `angle`, which its engine adds over time (DEC-0046). A push with no strength or no direction is ignored, and a push puts the group back in Lead. `send` sends the group to world point `x`, `y` (CTL-15); a point that is not a number is ignored. `mode` is the player switching (CTL-13): to Send the group holds where it is, to Lead it coasts on (DEC-0043). Commands wait in a queue in the app and apply at the very next step (CTL-05). `select` and `split` arrive with PH1.12.

Commands are logged in debug builds so any session can be replayed exactly ([EP-037](../roadmap/backlog.md)).

## Heading line

The heading line in Lead (UI-003, DEC-0038) comes from `sim/heading.ts`, read through the `headingPath` query. It copies the leader's position and velocity and steps the copy forward with the same functions the systems use (avoidance in Send, `steerLeader` with no push, rock pull, `moveSpark`, then touching planets), at the same step length, in the same order and with the same number rounding, for `lead.headingHorizon` seconds (1.6). It never touches the live state, and the path is exactly the leader's future, which unit tests check point by point (DEC-0039), past and onto planets too. Since PH1.10 (DEC-0044) it ends where the leader would first touch a planet, with `hit` set and the speed into the surface (`hitSpeed`), so the screen can show whether that hit would hurt (FLK-84). It replaced the gravity preview (FLK-50, removed by DEC-0035).

## Events

Each step fills an event buffer (`{ type, tick, sparkId?, rockId?, value? }`, plus the index of the system that emitted it) that consumers drain after the step. Event types are an enum in `sim/events.ts`; adding one is cheap, renaming one is a breaking change for consumers. The numbers are never saved.

- **Between systems:** a system sees each event of a type it consumes exactly once, at its next turn after it was emitted. Events from earlier systems arrive in the same step; events from later systems arrive on the next step (for example the Gloom's `LightDelta` requests reach Light one step later). See [modularity.md](modularity.md#how-the-skeleton-implements-this) (DEC-0026).
- **Outside the sim:** `sim.createEventReader(types)` gives render, audio and histories a reader; read it after every step. The buffer keeps the last full step and the current one, so a reader that falls further behind counts what it missed.
- **Storage:** typed-array columns that grow by doubling and are compacted at the start of each step, so steady play allocates nothing (SIM-05).
