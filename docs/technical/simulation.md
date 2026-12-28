---
title: Simulation
status: approved
owner: Lead developer
last_updated: 2026-12-28
decisions: [DEC-0003, DEC-0013, DEC-0014, DEC-0016, DEC-0017, DEC-0019, DEC-0020, DEC-0026, DEC-0033, DEC-0035, DEC-0039, DEC-0040, DEC-0042, DEC-0043, DEC-0044, DEC-0045, DEC-0046, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0057, DEC-0065, DEC-0066, DEC-0068, DEC-0069, DEC-0071, DEC-0073, DEC-0076, DEC-0077, DEC-0078, DEC-0079, DEC-0080, DEC-0082, DEC-0086, DEC-0089, DEC-0090, DEC-0093, DEC-0095, DEC-0098, DEC-0107, DEC-0112]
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
| `light` | `Float32Array` | 0 to 100, every spark full at the start (`LIGHT_MAX`, DEC-0085); owned by Light (PH2.1, DEC-0086) |
| `species` | `Uint8Array` | Index into the species registry |
| `state` | `Uint8Array` | inFlock, scattered, resting, captured, atOutpost, out |
| `flags` | `Uint16Array` | Veteran, favorite, keeper, newly joined, and so on |
| `timer` | `Float32Array` | State timer (for example scatter glow time) |
| `home` | `Uint32Array` | Rock ID for outpost or captured sparks |
| `heading` | `Float32Array` | Facing angle (murmuration model; FLK-31); written by the flocking model |
| `turnRate` | `Float32Array` | Turning momentum; drives light waves (FLK-31, FLK-32) |
| `placeAngle`, `placeShare` | `Float32Array` | The spark's place in the swarm round its leader: an angle and a share of the swarm's radius (FLK-80); set when the spark is made |
| `lateral` | `Float32Array` | The spark's own number from -1 to 1: its shimmer's pace (later its lane in the stream); set when the spark is made |
| `steerX`, `steerY` | `Float32Array` | Steering acceleration for this step (Steering); rebuilt every step, never saved |
| `flockX`, `flockY` | `Float32Array` | Flocking acceleration for this step (Flocking); rebuilt every step, never saved |
| `avoidX`, `avoidY` | `Float32Array` | Turning away from planets ahead this step (Avoidance, FLK-82); rebuilt every step, never saved |
| `forceX`, `forceY` | `Float32Array` | Planet pull this step (Forces, WLD-40); rebuilt every step, never saved |
| `streamFactor` | `Float32Array` | 0 (murmuration) to 1 (stream) (FLK-60) |
| `smoothVelX`, `smoothVelY`, `bendRate` | `Float32Array` | Smoothed velocity and how fast its direction turns, rad/s; decide whether travel is straight (FLK-60) and light the stream's bends (FLK-63) |
| `density` | `Float32Array` | Neighbours within `murmur.densityRadius` this step, for the glow (FLK-64); rebuilt every step, never saved |
| `group` | `Uint8Array` | The group the spark is in, a slot of `groups` (0 is yours; PH1.12, DEC-0068); `LONE` (255) for a spark left behind or knocked loose, waiting (DEC-0078); `GONE` (254) for a spark that went out, which keeps its slot and is skipped by every system (DEC-0089); written by Groups, saved |
| `loose` | `Float32Array` | Seconds a spark knocked loose still drifts on its own momentum, unsteered and without flocking, before it flies back to its group (`group.scatterWait`, FLK-12, DEC-0090); written by Groups, read by Steering and Flocking, saved |

PH1.12 adds `group` and the `groups` table: `MAX_GROUPS` (32) slots, each with its kind (free, yours, hold, goto, join), its leader spark, the point it was sent to, its size, whether it has arrived, and since DEC-0072 its name, its colour and the group it is joining (`into`); slot 0 is always yours, led by `leader` (DEC-0068). PH1.11 adds `heading`, `turnRate`, `streamFactor`, `smoothVelX/Y`, `bendRate` and `density` for every spark, the flock's `shape` (mill, flow and swarm weights, FLK-34) and the leader's `trail` (its last 512 positions, a ring buffer written by Steering), all saved but `density` (DEC-0047). Headings start at 0, so a new flock starts calm. PH1.10 adds `avoidX/Y` (Avoidance) and `forceX/Y` (Forces), rebuilt every step and never saved, and `rocks`, the planets near the flock this step (DEC-0044); since DEC-0076 one list per group slot, the planets near that group. PH1.8 has `posX/Y`, `velX/Y`, `placeAngle`, `placeShare`, `lateral`, `steerX/Y` and `flockX/Y` for 100 sparks (`flock.count`), plus `seed`, `sparkCount`, `leader` (the index of the spark you fly, DEC-0036) and the spatial hash `grid` (DEC-0042); the other arrays arrive with the steps that need them. A new world puts the leader at rest at the origin and scatters the followers at rest over a disc (`flock.startRadius` 60 px, centred `flock.startX` -30 px from the leader) from the seeded `spawn` stream. The per-spark pull (`gravX/Y`) and `held` of the gravity controls were removed with them (DEC-0035).

PH2.5 adds two saved fields that are the flock's, not any spark's (DEC-0098): `pool` (a number, the light gathered and not yet spent, written by Light) and `motesTaken` (an `IdSet`, an open-addressed hash set of the IDs of the motes gathered, written by Motes). The motes themselves are not state: the seed and tuning place them.

Only sparks in the **active set** (the travelling flock, plus scattered sparks and outpost sparks within the active radius) are stepped. Outpost and captured sparks far away are stored compactly and not simulated (WLD-30).

**Simulation levels (DEC-0079, WS-03).** One save is played for months across a huge world, so nothing per step may grow with the area explored, the distance between things or play time (WS-01), and things are found by place through a spatial index (WS-02), as Field does for planets (DEC-0077). Near you and on screen, things run the full simulation at `sim.hz`; off screen or farther away, cheaper rules or a lower rate; far away, frozen and stored compactly, or moved along a cheap low-rate path (WLD-32, WLD-33). Changing level never pops, jumps or bursts with work, and stays deterministic (WS-04). Today every spark runs the full simulation; waiting sparks (DEC-0078) are the first that could drop a level. **Known limit (WS-06):** positions are `Float32Array`, exact only to 1/16 px at 1 million px from the start and 1/4 px at 4 million px; PH4.2 makes positions chunk-relative (or rebases the origin) before worlds get that big.

Veteran data (name, color, history lines) lives in a separate small table keyed by spark ID, since there are at most 12.

## Step order

The step is a pipeline of systems defined in `sim/pipeline.ts`; each system has a contract ([modularity.md](modularity.md)). Default order:

1. **Input apply:** commands for this tick, in order. PH1.7: each `thrust` adds its strength along its direction to the step's pushes, which add up, and emits `Thrust` (CTL-14); it also puts the group's **order** back to `lead`. (A `cut` command, DEC-0069, went with DEC-0080.) `brake` sets **braking**, saved state Input apply alone writes, in Lead only; a `mode` command clears it (CTL-21, DEC-0082). PH1.9 (DEC-0043): `send` sets the order to `goto` its point; `mode` sets it to `hold` (Send) or `lead`. PH1.10 (DEC-0044): a `send` point on or near a planet moves `send.planetClearance` clear of its surface. Slow time, camera and zoom are not commands: the loop runs fewer steps per real second and the sim never knows (SIM-04, CTL-08, DEC-0033).
2. **Groups** (PH1.12, DEC-0068, DEC-0073): counts each group and frees empty slots, then applies `send`, `join`, `split`, `merge`, `stop`, `name` and `colour` for every group but yours (your `send` and `stop` are Input apply's). A split's sparks are spread through the group by `lateral` (`pickSpread` in `sim/groups/pick.ts`) and led by the one nearest the point; the new group takes the first star name (`sim/groups/names.ts`) and colour no group in use has. A `join` group follows the leader of group `into` (yours when called back) and becomes part of it once within `group.gatherReach` of its edge; a group joining one that joins another follows it on, and one whose group is gone stops where it is. Groups never merge on their own (DEC-0072). Last, sparks left behind (FLK-14, DEC-0078): a spark more than `group.leaveDistance` from its group's leader (never a leader) leaves its group and is in none (`group` = `LONE`, 255); Steering slows it to a stop at `group.waitBrake`, Flocking leaves it alone, and nothing counts it in a group. A waiting spark rejoins the nearest group whose edge, plus `group.gatherReach`, comes within reach of it (FLK-11), and Groups emits `Gathered` (the spark; its new group in `value`) so the renderer can glint (UI-012, DEC-0093). The debug-only `debugLeave` command (the tuning panel's Leave some behind) leaves the `count` sparks of yours nearest a point waiting, drifting `group.scatterWait` first.
3. **Field** (PH1.10, DEC-0044): gathers into `rocks` every planet any spark could feel this step, within its pull or the farthest a spark looks or bends from its surface (`avoidReach`, below). This is the planets' broad phase. Since DEC-0077 it does this per patch of sparks: sparks are sorted into 512 px squares (`FIELD_CELL`), each square with sparks in it gets its own list in `rocks`, holding every planet within reach of any of its sparks, and `rockSlot` says which list each spark uses; every system reads a spark's own list (each leader its own). So the planets a spark checks depend only on where it is. One box round every spark (before DEC-0076), or round each group (DEC-0076), filled the space between sparks far apart, groups sent apart or sparks knocked off course and left behind, with planets that every spark then checked, so play slowed the further the flock spread. Lists keep the field's order, so a spark sees the planets near it in the same order as before and behaviour is unchanged. `RockField` remembers each tile's planets (4,096 tiles, remade when the seed or `field.*` tuning changes), so many small gathers cost little.
4. **Spatial hash:** sorts every spark into grid cells (`sim/spatial-grid.ts`, below).
5. **Avoidance** (PH1.10, FLK-82): each spark's turn away from planets (`avoidX/Y`) by the swappable avoidance model `avoid.model` picks, `flow` (the default, DEC-0071) or `lookAhead` (below); the leader turns only in Send.
6. **Steering:** how each spark wants to move, as an acceleration (`steerX/Y`). In Lead the step's pushes are a **kick** (DEC-0080): `lead.kick` × strength each, px/s, added to the leader's velocity in that one step and nothing more (`kickFrom`, `leadSteer`); about 200 full pushes from rest reach the top speed. (DEC-0065's burn, thrust that stayed on, and DEC-0046's burn of speed spent at `lead.acceleration` are gone.) A push also sets `orbitFree`, saved state that Steering alone writes, to `lead.orbitRelease`; it counts down each step without one (`orbitFreeAfter`), and only at 0 can a planet's orbit catch the leader (`orbitHold`, CTL-20). While braking its speed drops by `lead.brake` px/s² until it stops (after any kick that step), and braking keeps `orbitFree` at `lead.orbitRelease` as a push does (DEC-0082). Between pushes the leader keeps its speed (`lead.drag` is 0: no friction in space, DEC-0040) and is held to `lead.topSpeed` (`leadSteer` in `sim/motion.ts`). Every other spark follows it by the swappable steering model, `follow` (FLK-80, PH1.8), aiming at where the leader will be after this step; since PH1.11 Steering also records where the leader will be in its `trail`, along which the followers' places form the stream (DEC-0047, below). **In Send** (PH1.9, DEC-0043) the leader steers by its order instead (`sendSteer`, from UI-003 rev 2): sent (`goto`), it wants to fly straight at the point at `send.safeSpeed`, slowing by `send.arriveGain` per px still to go, so it settles there; holding, it wants to stop. It turns towards that at `send.response`, never harder than `avoid.agility`, and its speed is held under the safe speed × `send.leaderMargin`: above it, it slows at `lead.acceleration`, exactly, and holding it stops no harder than that, so it never stops faster than it can speed up (DEC-0046; until then a further `send.brake` stopped it in about 0.7 s, as in the mockup). Its followers then want no more than the safe speed × `send.followMargin`, so they go where it goes and mill where it stops (FLK-81). `steerLeader` picks the rule by the order; the heading line runs it too. **Since PH1.10** (DEC-0044) avoidance takes its share of each spark's agility first: a follower's steering, and the sent leader's, is cut to what is left (`steeringBudget`), as in UI-003. A sent leader aims past the first planet in its way, along the tangent to a circle `send.passMargin` beyond its surface on the side the line already leans to (`routeAround` in `sim/rocks.ts`), so it never stalls behind one. A follower's place moves `follow.planetGap` clear of planets, and a follower with a planet between it and its place heads round it the same way.
7. **Forces:** world forces on each spark's own motion (`forceX/Y`). PH1.10: rock pull (WLD-40, below), on every spark, the leader included. Ring rules and species traits join later.
8. **Flocking:** internal forces from neighbors by the swappable flocking model (`crowd` in PH1.8, `blend` with the stream in PH1.11, `drift` for the `orbits` look, DEC-0056), then the guarantees FLK-20 to FLK-22 (see below). Since PH1.10 each spark's flocking fades by its time to contact with a planet. Since PH1.11 (DEC-0047), before the model it reads last step's `Contact` events (a hit kicks the sparks round it, FLK-36, FLK-65), updates each follower's stream factor (FLK-60), kicks the turns near the leader on a push (FLK-32) and blends the flock's shape (FLK-34): see [The blend model](#the-blend-model-ph111).
9. **Integrate:** adds Steering's, Avoidance's, the Forces' and Flocking's accelerations to velocity, in that order, clamps to `flock.maxSpeed`, then moves. **Collisions are part of it** (DEC-0044), since Integrate owns velocity (MOD-02): a spark that reaches a planet's surface plus `rock.contactMargin` is put back on it; moving into it, it bounces back with `rock.bounce` (0.35) of that speed and keeps `rock.contactKeep` (0.7) of its velocity (UI-003), and a `Contact` event carries the spark, the planet and the speed into the surface. Rings no longer bring ice or spring planets (DEC-0107), so the bounce is the same on every planet.
10. **Impact model:** scatter, or a light-loss request, from each `Contact` (LGT rules, PH2.2). **Built in PH2.2** (DEC-0089), optional: the model `impact.model` picks (`bands`) judges each hit's speed into the surface (LGT-01) against `impact.soft` and `impact.hard`, scaled by toughness (1 until species, LGT-02). Past `soft` it emits `Scattered`; past `hard` also a `LightDelta` request of minus `(speed − hard) × impact.lossPerOverspeed` ÷ toughness (LGT-03); either way `Impact`. Its cost grows only with this step's hits. Groups handles `Scattered` and `SparkOut` at the start of the next step: a knocked-loose spark (never yours, never a group's leader) stays in its group with `loose` set to `group.scatterWait`: while it runs down, Steering and Flocking leave the spark alone, so it drifts on its momentum, then it flies back like any follower, unless it is past `group.leaveDistance` and left behind (DEC-0090); a spark that went out becomes `GONE`, and a sent group whose leader went out is led by the member nearest it.
11. **Healing** (PH2.4, DEC-0095), optional: heals sparks by where they are (LGT-10). Each step it takes one slice of the sparks, so each has a turn every 0.25 s (`HEAL_EVERY`); for a spark in play and short of full light, the model `heal.model` picks (`places`) gives its rate: `heal.zoneRate` inside the lit zone (`heal.zoneRadius` round the start planet, until beacons, PH4.3), `heal.hearthRate` within `heal.hearthReach` of the hearth planet's surface, added up to `heal.cap`. It emits a `LightDelta` request for the rate times 0.25 s, never past full. It writes nothing; its cost per step is a share of the spark count (DEC-0079).
12. **Motes** (PH2.5, DEC-0098), optional: loose light (LGT-13). Motes are placed tile by tile (`motes.tileSize`) from the `motes` stream by `MoteField` in `sim/motes/field.ts`, as planets are, and never saved; each wanders round its place on a circle up to `motes.wander` wide, worked out from the time. Each step Motes finds every tile within `motes.reach` + `motes.wander` of a spark in play, each once, and for each mote there not in `motesTaken` looks in the spatial hash for a spark within `motes.reach`. The first it finds gathers it: the mote's ID joins `motesTaken`, a set only Motes writes, and `MoteTaken` carries the spark, the ID (in `rockId`) and `motes.worth` (in `value`) to Light. Its cost is one pass over the sparks to find their tiles and the motes in those few tiles (DEC-0079).
13. **Light:** apply light requests, healing, sparks going out. **Built in PH2.1** (DEC-0086): owns `light`; for now it only applies the debug `debugLight` command (the tuning panel's Hit and Heal): every spark within `radius` of the point gains `amount`, `falloff` of it less at the edge, kept within 0 to 100, and a loss never takes your spark below `light.youMin` (LGT-08, DEC-0084). It looks at the sparks only when a command comes, never every step (DEC-0079). **PH2.2** (DEC-0089): it applies Impact's `LightDelta` requests the same way, and a spark other than yours whose light reaches 0 emits `SparkOut` (LGT-04); a spark already `GONE` is never changed. **PH2.4** (DEC-0095): Healing's requests heal sparks the same way. **PH2.5** (DEC-0098): it owns `pool`, the light gathered, and adds each `MoteTaken`'s value to it; while the pool holds light, every 0.25 s (`SPEND_EVERY`) it takes one slice of the sparks and gives each the spend model's (`motes.spend`: `auto` or `none`) amount, never more than it is missing or the pool holds, taking it from the pool (LGT-15).
14. **Gloom:** contact, capture, freeing, spread (low rate).
15. **Social:** give/attack from orbit, trust, kin, joining, resettling (low rate where possible).
16. **Outposts:** leave/recall, growth, pressure (low rate).
17. **Veterans:** promotion, history lines, memory sky.

Systems marked low rate run every N ticks and only for chunks in the active radius. Any optional system can be disabled (MOD-07). **Strays** (below) is an optional low-rate system that runs after Integrate.

## Planets (PH1.10)

**The rings (PH4.2, DEC-0111, DEC-0112).** With `field.layout` 1, the default, the planets and rock fields come from `RingsField` in `sim/rings-field.ts`, as mockup UI-016 rev 2 approved: rings 1, 2 and 3 (and everything past, like ring 3) each have a grid of planet cells `field.spacing` (3.6) screens of `field.screen` (1,300 px) wide, a planet in a cell by `field.planetChance` with a ring's own sizes and three hues (looks 5 to 13), now and then companions (`field.groupChance`), each planet picking its ring across a band round the edges in content/rings (GEN-03); rock fields (look 14) have a grid of their own and keep clear of planets and home. Each grid has its own stream and a fixed-size cache, and cells are made only where gathered, so nothing grows with the area explored (DEC-0079); positions use hashing, arithmetic and square roots only (SIM-03). The systems that gather planets list `rings.order` and `rings.toScreens` as content they read (MOD-11). Layout 0 keeps the PH1 test field below, which tests of flying through planets ask for (`testField` in tests/support/space.ts).

The PH1 test field (layout 0) is made from the world seed, tile by tile, by `RockField` in `sim/rocks.ts` (DEC-0044), as in UI-003 rev 2: each `field.tileSize` (520 px) tile has a planet with chance `field.firstChance` (0.75) and a second with `field.secondChance` (0.35), `field.minRadius` (20 px) plus up to `field.radiusRange` (84 px) wide, small ones commoner, centred in the middle 60% of the tile and at least `field.gap` apart. None comes within `field.clearStart` (300 px, plus its radius) of the start, and a warm start planet sits at (`field.startPlanetX`, `field.startPlanetY`), 52 px, where home goes in PH4.4. Each tile has its own `field` stream; every draw is made whether a planet is kept or not, and distances are compared squared, so every engine makes the same field (SIM-03). Nothing about planets is saved: the same seed and tuning give the same field. Code that needs planets gathers those near a box into a reused `RockList` (structure of arrays), so nothing allocates once it is big enough; the `getRocks` query does the same for the screen.

**Rock pull** (WLD-40, Forces): `rock.pull` (0.45) × `rock.pullScale` (180 px/s²) × (r / `rock.pullRadius` (60 px))^`rock.pullSizeExponent` (1) × (r / d)², fading linearly from the surface to nothing at `rock.pullRange` (4) radii; none inside the planet.

**Avoidance, `flow` model** (FLK-82, DEC-0071, UI-008; `avoid.model` 1, the default): sparks go round planets like water round a rock. A spark slower than `avoid.minSpeed` doesn't bend. Otherwise, for each planet within `avoid.flowBand` (35 px) plus `avoid.flowTime` (0.35 s) of its speed beyond the clearance (`avoid.clearance`, less in a narrow gap as below), the part of its velocity going into the planet is taken away, smoothly more the closer it is (all of it at the clearance), and the rest scaled back to the speed it had; inside the clearance it also leans outwards; dead on, it picks a side by where it is (`flowRound`, rocks.ts). It turns to that at `avoid.flowResponse` (6 per s), never harder than its agility, but heading squarely into a close planet the turn takes more of the agility, all of it at the clearance, so steering and pull can't press it in. It never brakes. With `flow` on, the `orbit` and `follow` steering models spread places within their planet gap plus `avoid.spread` (40 px) of a planet over that band (`spreadOffRocks`) instead of onto one circle, and bend their wanted velocity with `flowRound`, so the flock circles and passes planets without piling up on them. At top speed `flow` bends from further out than `lookAhead` looks, so Field and the heading line pad their planet search by `avoidReach`, the larger of the two.

**Avoidance, `lookAhead` model** (FLK-82, from UI-003; `avoid.model` 0, the default until DEC-0071): a spark slower than `avoid.minSpeed` doesn't look. Otherwise it looks `avoid.lookTime` (1.1 s) of its speed ahead plus `avoid.lookMin` (18 px), up to `avoid.lookAhead` (110 px). Of the planets in that corridor (its path widened to each planet's radius plus `avoid.clearance`, 24 px since DEC-0057, it was 9 px; between two planets closer than 2.5 × that, 0.4 of the gap, so sparks thread it down the middle), it turns from the one whose surface is nearest along its path: to the side the planet is not on, more sideways the more squarely it is ahead, braking by `avoid.brake` (0.35) of the turn, growing with urgency by `avoid.urgency` up to the full agility. Below the safe speed it never fails (FLK-83): every send across seeded fields arrives and the leader never touches a planet; a big planet's pull can draw a spark crossing its face onto the surface at a crawl while it turns away, a brush, never a hit ([testing-strategy.md](testing-strategy.md#contract-tests)).

## Movement and flocking models

How sparks follow or go somewhere (the steering model) and how they move around each other (the flocking model) are strategies behind interfaces, so either can change without touching anything else (MOD-03). The leader's own flight in Lead is a plain rule (`leadSteer`, CTL-14). Models are registered by id (`STEERING_MODELS`, `FLOCKING_MODELS`) and each registered model runs through its contract suite; a choice on the tuning panel comes with the second model of a kind (`flock.model` since PH1.11, DEC-0042, DEC-0047).

```ts
interface SteeringModel {
  readonly id: string;                       // "follow" (FLK-80); going to a point joins in PH1.9
  // Writes steerX/steerY for the sparks of group leader.group but its leader, leader.index,
  // no harder than avoid.agility (PH1.12: Steering calls it once for each group).
  // `leader` is where that leader will be after this step.
  step(view: SteeringView, leader: LeaderMotion, steerX: Float32Array, steerY: Float32Array, ctx: StepContext): void;
}
```

**The `follow` model (FLK-80, UI-003 rev 2):** the swarm's centre trails the leader by `follow.behind` (0.18 s) of its velocity, and its radius is `follow.radius` + `follow.radiusPerSpark` × √(followers + 1). Each spark's place turns round the centre at `follow.spin`, at its own `placeAngle` and `placeShare` of the radius. Its wanted velocity is `follow.gain` per px to its place plus `follow.matchLeader` of the leader's velocity, no faster than the leader's top speed × `follow.speedOverTop` + `follow.speedExtra`; it turns towards it at `follow.response` per second, no harder than `avoid.agility`. A follower left far behind by a sudden burst takes several seconds to catch up, as in the mockup. Design: [flock-and-light.md](../design/flock-and-light.md#following-and-avoiding). Research: [research/flocking.md](../research/flocking.md). Mockup: UI-001 rev 3 (`prototypes/flocking-mockup.html`).

**Groups you sent (PH1.12, DEC-0068):** Steering runs the model once for your group, with your leader, and once for each sent group, with its leader steered by its order as in Send (`hold`, or `goto` its point; a called-back group goes to your leader) but with no kick and its plume unformed. A sent leader paces itself to its sparks: its safe speed is scaled by `(group.waitSpread − spread) / (group.waitSpread − group.goSpread)`, from 0 to 1, where spread is the group's rms distance from its middle over its radius, so it waits for them to gather after a split. Only your group forms the stream.

**The stream's shape (PH1.11, FLK-61, FLK-62, DEC-0047)** is the `follow` model's, as in UI-003 rev 2. Steering records the leader's position each step in `trail`. A follower with a stream factor above 0 moves its place, by that factor, to the trail point `stream.lead` (0.12 s) + rank × `stream.spacing` (0.012 s) back, its rank being its order among the followers, and across the leader's heading by its `lateral` number × (`stream.width` + `stream.widthLoose` × (1 − factor)) (4 px, plus 8 while forming). So at full stream the followers line up along the path the leader took, and a tight turn's tail cuts the corner, since a follower turns no harder than its agility. The planet gap and routing then apply as before. In Send, followers want up to the faster of `send.safeSpeed` and the leader's speed, × `send.followMargin`, so they keep up while the leader slows (DEC-0047).

The `GrabModel` interface (`touch` and `uniform` grabs) was removed with the grab (DEC-0035).

```ts
interface FlockingModel {
  readonly id: string;                       // "crowd" (PH1.8) | "blend" (PH1.11) | "drift" (DEC-0056)
  // Adds internal forces into ax/ay (zeroed) for the followers; the leader gets none.
  // Also writes each follower's heading, turnRate and density (PH1.11); the view carries
  // streamFactor, the smoothed velocity and the shape, which the Flocking system keeps,
  // and each spark's group (PH1.12). The Flocking system keeps FLK-20 to FLK-22 around it,
  // for each group.
  step(view: FlockingView, ax: Float32Array, ay: Float32Array, ctx: StepContext): void;
}
```

The `crowd` model (PH1.8) is the mockup's: separation within `flock.separationRadius` (9 px) of up to `flock.separation` (150 px/s²), falling to nothing at the radius, plus a shimmer of `flock.shimmer` (26 px/s²) per spark, two slow waves whose phase comes from its place and whose pace from its `lateral` number. Since PH1.11 it also counts each spark's close neighbours for the glow and faces it along its velocity, with no turning of its own (no light waves). `flock.model` picks the model on the tuning panel: 0 `crowd`, 1 `blend` (DEC-0047).

### The `orbits` look (PH1.11 again, DEC-0054 to DEC-0056)

`flock.model` 2 picks the `orbit` steering model and the `drift` flocking model together, ported from the approved mockup UI-004 rev 8 (`prototypes/flock-study-mockup.html`).

- **Steering keeps the plume** (`sim/plume.ts`): each step it records where the leader will be on `path`, a point every `orbit.pathStep` (2 px), and eases `plume`: `form` towards 0 at rest and 1 above `orbit.formSpeed` (100 px/s) at `orbit.formRate`, the leader's speed at `orbit.speedEase`, its last heading, and a clock that runs at `orbit.pace`. The plume's point starts `orbit.gap` + `orbit.gapPerSpeed` × speed behind the leader and is `orbit.tail` × the flock radius × (1 − e^(−speed / `orbit.tailSpeed`)) long, all × `form`; the flock radius is `orbit.radius` + `orbit.radiusPerSpark` × √(followers + 1).
- **The `orbit` model** (`sim/steering/orbit.ts`): followers are dealt into groups (`orbit.groupsPerRoot` × √followers, at least 14) with traits from the `orbit-group` and `orbit-spark` streams, cached in the model. Each group has a place down the plume, an orbit size (1/√size sets how fast it turns, `orbit.spin`), a tilt (up to `orbit.tilt`), a node that drifts, a slide (`orbit.slide`, `orbit.slideRate`) and a sway (`orbit.swayFront`, `orbit.swayBack`, `orbit.swayRate`). A spark's orbit centre is the path point at its group's place (sliding, reflected at the ends) after the gap, moved sideways by the sway; its orbit is `orbit.restSize` × the radius at rest and `orbit.plumeFront` + `orbit.plumeBack` × place, × `orbit.flare`, in flight, stretched `orbit.stretch` along the path. It wants the centre's velocity along the path plus its own along the orbit plus `orbit.pull` per px to its orbit point, turning at `orbit.response`, capped by agility (FLK-82). Orbit points ease to a stop `orbit.frontSoft` before a line `orbit.front` + `orbit.frontPerSpeed` × speed behind the leader, and a spark past it is pushed back at `orbit.pushBack`, so none passes the leader in steady flight (DEC-0054). Planet clearance and routing are as `follow`'s. It writes `depth`, the orbit's height over the radius.
- **The `drift` model** (`sim/flocking/drift.ts`): turbulence, the curl of three slow plane waves in the leader's frame (`drift.turbulence` × radius px/s, longest wave `drift.scale` × radius, changing at `drift.pace` on the plume clock), worked out on a 17 × 17 grid and blended, calmer by `drift.calm` at the plume's point; and clumping, `drift.clump` of the way towards the mean velocity of the spark's cell on a 48 × 48 grid, both at `drift.response`, held to `drift.maxAccel`. It writes `heading` along the velocity, `turnRate` 0 and `density` from the grid. With `drift` the Flocking system skips the stream factor, push waves and shapes below.

### The blend model (PH1.11)

`sim/flocking/blend.ts`, ported from UI-001 rev 4's `stepBlend` (DEC-0047). For each follower:

- **Neighbours (FLK-30):** its `murmur.k` (7) nearest, by a ring search of the spatial hash over at most `murmur.searchRings` (4) rings (below).
- **Heading and turn rate (FLK-31, FLK-33):** the turn rate moves towards the neighbours' mean heading by `murmur.alignment` (34, doubled while flowing), held back by inertia (0.15 + 1.4 × `murmur.turnInertia`) and damped at `murmur.waveDamping` (5 per s), plus seeded noise (`murmur.noise`; a `murmur` stream reset each tick, more while swarming). Neighbours' headings are read as they were before the step, so the order sparks are stepped in doesn't matter. A streaming spark's heading turns to its travel.
- **Wanted velocity (FLK-30, FLK-34):** its heading at `murmur.selfSpeed` (70 px/s, less while flowing), towards its neighbours' centre (`murmur.cohesion`), away from any within `murmur.separationRadius` (15 px) at `murmur.separation`, towards the followers' centre (`murmur.groupPull`), a wobble (`murmur.wobble`) and, while milling, a swirl round the centre (`murmur.millSwirl`, `murmur.millInward`). Its velocity against the followers' mean turns towards that at `murmur.response`.
- **Streaming (FLK-61):** all of that fades by its stream factor, which brings in keeping apart (`stream.separation`, a 60% narrower radius) and matching its neighbours' velocity (`stream.matchVelocity`).
- **Held to `murmur.maxAccel`** (120 px/s²), so avoidance always has the upper hand (FLK-83).

Around the model, the Flocking system (`sim/flocking/system.ts`) keeps:

- **The stream factor (FLK-60):** each follower's velocity smoothed at `stream.smoothing` per s, and how fast its direction bends, smoothed at `stream.turnSmoothing`. The factor grows by 1 / `stream.formTime` a second while the smoothed speed is above `stream.minSpeed` × `lead.topSpeed` and the bend below `stream.straightTurnRate`, and the spark touched nothing this step; otherwise it falls by 1 / `stream.breakTime`. The leader's is always 0.
- **Waves from pushes (FLK-32):** a push kicks the turn rate of followers within `murmur.swipeReach` (60 px) of the leader towards the push's direction, up to `murmur.swipeKick`, less further out.
- **Disturbances (FLK-36, FLK-65):** a `Contact` at or past `impact.soft` kicks followers within `murmur.disturbReach` (45 px) by up to `murmur.disturbKick` and multiplies their stream factor by `stream.disturbed` (0.4).
- **The shape (FLK-34):** mill while the order isn't Lead and the leader is slower than 20% of the safe speed, flow while the followers' mean speed is above `stream.minSpeed` of top speed, otherwise swarm, each weight easing towards its target over `murmur.stateBlendTime` (1 s).

| Model | Kind | Neighbors | Notes |
|---|---|---|---|
| `orbit` + `drift` | Steering + Flocking | One coarse grid | Default (`flock.model` 2, DEC-0056): the `orbits` look, below |
| `blend` | Flocking | k nearest (about 7) | `flock.model` 1 (PH1.11). Murmuration (FLK-30 to FLK-36) blended per spark with the stream (FLK-60 to FLK-65) by `streamFactor` |
| `crowd` | Flocking | All within a radius | `flock.model` 0 (PH1.8). Gentle boids forces; no light waves |
| `murmurationOnly` | Flocking | k nearest | Not built: `blend` with streaming switched off |
| `leadStream` | Steering (follow) | Path | Not built: UI-001 rev 2, a lead with limited turning draws a path the others follow. Kept for comparison only |

**Groups (FLK-44, removed by DEC-0035; replaced in PH1.12 by groups the player draws, CTL-16):** the harness rebuilds groups every step with union-find over neighbor links shorter than `group.linkDistance` (longer while streaming), using the k-nearest results. It stores each group's size, center and mean velocity in `view.groups`. The largest group is the **main group**, which the camera follows through a query.

**The guarantees** are kept by the Flocking system around the model (`sim/flocking/guarantees.ts`), so a model can't break them even by mistake. Since PH1.12 (DEC-0068) each group (`group`) is its sparks but its leader, and each is kept separately; leaders get no flocking. **Fading near surfaces (FLK-22):** each spark's flocking acceleration is scaled by its time to contact along its velocity over `flock.surfaceFadeTime` (0.15 s), down to nothing at contact; no surfaces until PH1.10. **Making it momentum-neutral (FLK-20):** then the group's fade-weighted mean is subtracted, so the group's sum is exactly zero. **Bounding internal motion (FLK-21):** if flocking would push a spark faster than `flock.maxRelativeSpeed` (150 px/s, scaled up by `streamFactor` from PH1.11) against the group's mean velocity, or push one already faster any faster, the whole group's flocking is scaled down for that step, just enough. Scaling the whole group keeps the sum exactly zero; a per-spark clamp broke FLK-20 when sparks were heaped tight. It bounds flocking's push, not velocity, which Integrate owns (MOD-02), so a follower can catch up faster than its group. In flight with full-strength turns it never bites (DEC-0042). The regather pull on small nearby stragglers (FLK-45) is added after the mean is removed, since it moves sparks between groups.

**Finding k nearest neighbors:** search the spark's spatial-hash cell, then rings of cells outward until k candidates are found and the next ring can't hold anything closer. Keep a fixed-size insertion-sorted buffer of k entries per spark (no allocations). Expected cost about O(N·k). The world is unbounded, so the hash maps cell coordinates to a fixed table and checks each candidate's real cell.

**Visual output:** the model writes `heading`, `turnRate` and `density`, the Flocking system `streamFactor` and `bendRate`; the renderer reads them through `getSparkArrays` to orient, brighten and dim spark sprites (FLK-32, FLK-63, FLK-64). The renderer never computes flocking itself.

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

- Uniform grid with cells `flock.cellSize` (16 px) wide (`sim/spatial-grid.ts`, rebuilt every step by the **Spatial hash** system, DEC-0042); until PH1.11 the cells were the crowd model's `flock.separationRadius` (DEC-0047).
- The world is unbounded, so each cell's coordinates hash into a fixed table of slots (a power of two at least twice the sparks). Sparks are sorted by slot with a counting sort into flat arrays (slot starts, a sorted index array, each spark's cell), so building allocates nothing once the arrays are big enough. Two cells can share a slot, so a search checks each candidate's real cell. Searching never changes the grid (checked by the MOD-02 contract test).
- Used for spark-spark neighbors. Planets have their own broad phase: the Field system keeps only those near each patch of sparks each step, a handful, so each spark checks its own short list with a cheap box test (DEC-0044, DEC-0077). Rocks will be indexed per chunk (PH4).

## Random streams

`sim/rng.ts` (PH1.8, SIM-06): `createRng(seed, name, a?, b?)` gives a stream from the world seed, a name and up to two whole numbers (a chunk's coordinates, for example). The name is hashed with FNV-1a and mixed with the rest by the murmur3 finaliser; the stream is mulberry32. Whole-number arithmetic only, so every engine gives the same numbers (SIM-03). Streams so far: `spawn` (where a new world's sparks start and their places), `field` (PH1.10: one per tile of the planet field, from the tile's coordinates), `motes` (PH2.5: one per tile of loose light, DEC-0098) and `murmur` (PH1.11: the blend model's heading noise, reset each tick from the tick number, DEC-0047). `RngStream` is a stream that can be reset to another seed, name and coordinates without allocating. The world seed is `DEFAULT_SEED` (1) until worlds are generated (PH4.2).

## Collision shapes

Rocks are circles and rounded boxes only (WLD rule). New planet kinds change size, pull and look, not shape complexity or surface behavior, unless a decision says otherwise (DEC-0107).

## Commands

```ts
type Command =
  | { t: "thrust"; tick: number; angle: number; strength: number }
  | { t: "send"; tick: number; x: number; y: number; group?: number }
  | { t: "join" | "stop"; tick: number; group: number }
  | { t: "split"; tick: number; group: number; count: number; x: number; y: number }
  | { t: "merge"; tick: number; groups: number[] }
  | { t: "name"; tick: number; group: number; name: string }
  | { t: "colour"; tick: number; group: number; colour: number }
  | { t: "brake"; tick: number; on: boolean }
  | { t: "mode"; tick: number; mode: "lead" | "send" }
  | { t: "give"; tick: number; rockId: number; amount: number }
  | { t: "attack"; tick: number; rockId: number }
  | { t: "leave" | "recall"; tick: number; rockId: number; count: number };
```

`angle` is in radians in screen convention (0 is right, π/2 is down) and `strength` is 0 to 1 (CTL-14); Steering adds each push to the leader's velocity at once as `strength × lead.kick` px/s along `angle`, and nothing more (DEC-0080). A push with no strength or no direction is ignored, and a push puts the group back in Lead. (`cut`, a tap in Lead that turned the engine off, DEC-0069, went with DEC-0080.) `brake` is a finger held still in Lead: on, the leader brakes at `lead.brake` until it stops or a `brake` off comes; ignored in Send, and a `mode` ends it (CTL-21, DEC-0082). `send` sends the group to world point `x`, `y` (CTL-15); a point that is not a number is ignored. `mode` is the player switching (CTL-13): to Send the group holds where it is, to Lead it coasts on (DEC-0043). Commands wait in a queue in the app and apply at the very next step (CTL-05). Since PH1.12 (DEC-0068, DEC-0073) `send` names a `group` (0, yours, by default); several groups are sent by one `send` each in the same tick. `join` calls group `group` back to you. `split` takes `count` sparks of a group (never its leader, so never you) as a new group that goes to `x`, `y`, a clear place the app chose beside it (`app/split-place.ts`). `merge` makes `groups` one: the others join yours if it is among them, else the biggest, which is renamed after them all. `stop` stops a group where it is, cancelling its send or call back. `name` and `colour` rename and recolour a group; yours stays gold. A group that doesn't exist, a count that isn't a whole number above 0, a point that isn't a number and a split with no free slot are ignored. Which groups are selected is view state, not a command (DEC-0072); the how-many card's `count` went with it.

Commands are logged in debug builds so any session can be replayed exactly ([EP-037](../roadmap/backlog.md)).

## Heading line

The heading line in Lead (UI-003, DEC-0038) comes from `sim/heading.ts`, read through the `headingPath` query. It copies the leader's position and velocity and steps the copy forward with the same functions the systems use (avoidance in Send, `steerLeader` with no push, rock pull, `moveSpark`, then touching planets), at the same step length, in the same order and with the same number rounding, for `lead.headingHorizon` seconds (1.6). It never touches the live state, and the path is exactly the leader's future, which unit tests check point by point (DEC-0039), past and onto planets too. Since PH1.10 (DEC-0044) it ends where the leader would first touch a planet, with `hit` set and the speed into the surface (`hitSpeed`), so the screen can show whether that hit would hurt (FLK-84). It replaced the gravity preview (FLK-50, removed by DEC-0035).

## Events

Each step fills an event buffer (`{ type, tick, sparkId?, rockId?, value? }`, plus the index of the system that emitted it) that consumers drain after the step. Event types are an enum in `sim/events.ts`; adding one is cheap, renaming one is a breaking change for consumers. The numbers are never saved.

- **Between systems:** a system sees each event of a type it consumes exactly once, at its next turn after it was emitted. Events from earlier systems arrive in the same step; events from later systems arrive on the next step (for example the Gloom's `LightDelta` requests reach Light one step later). See [modularity.md](modularity.md#how-the-skeleton-implements-this) (DEC-0026).
- **Outside the sim:** `sim.createEventReader(types)` gives render, audio and histories a reader; read it after every step. The buffer keeps the last full step and the current one, so a reader that falls further behind counts what it missed.
- **Storage:** typed-array columns that grow by doubling and are compacted at the start of each step, so steady play allocates nothing (SIM-05).
