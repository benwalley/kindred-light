---
title: Systems, contracts and safe change
status: approved
owner: Lead developer
last_updated: 2026-12-30
decisions: [DEC-0003, DEC-0011, DEC-0014, DEC-0016, DEC-0019, DEC-0020, DEC-0026, DEC-0033, DEC-0035, DEC-0039, DEC-0042, DEC-0043, DEC-0044, DEC-0046, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0068, DEC-0071, DEC-0076, DEC-0077, DEC-0080, DEC-0082, DEC-0086, DEC-0089, DEC-0090, DEC-0093, DEC-0095, DEC-0098, DEC-0104, DEC-0108, DEC-0115, DEC-0118, DEC-0122, DEC-0123, DEC-0126, DEC-0129, DEC-0131, DEC-0132, DEC-0133, DEC-0134, DEC-0150]
---

# Systems, contracts and safe change

> **Changed (DEC-0035, DEC-0039):** gravity steering is gone. Since PH1.7 the leader flies by `thrust` commands through the **Steering** system, and the heading line replaced the gravity preview. The rest of the new PH1 is described here as it is built: `send` and the follow model so far, **Avoidance** since PH1.10 (DEC-0044); `select` and `split` next.

The design will keep changing for years. This document describes how the code is split so that **changing how one thing works does not break the rest of the game**: each piece of behavior is a system with a written contract, systems talk only through shared state they are allowed to touch and through events, swappable rules sit behind interfaces with shared tests, and every optional system can be switched off without crashing the game.

## The idea in one picture

```mermaid
flowchart LR
  Cmd[Commands] --> Pipeline
  subgraph Pipeline[Simulation pipeline, fixed order]
    S1[Input apply] --> S1g[Groups] --> S1a[Field] --> S1c[Avoidance] --> S1b[Steering] --> S2[Forces] --> S3[Flocking model] --> S4[Integrate and collisions] --> S6[Impact model] --> S7[Light] --> S8[Gloom] --> S9[Social] --> S10[Outposts] --> S11[Veterans]
  end
  Pipeline -->|state, read-only| Queries[Queries]
  Pipeline -->|events| Bus[Event buffer]
  Queries --> Render
  Queries --> UI[Journal / map]
  Bus --> Render
  Bus --> Audio
  Bus --> Histories[Veteran histories / timeline]
```

## Rules

| ID | Rule |
|---|---|
| MOD-01 | **Systems have contracts.** Every simulation system declares what state it reads, what state it writes, which commands and events it consumes, which events it emits, its tuning namespace and its content fields. Contracts live next to the code (`sim/<system>/contract.ts`) and are summarized in the table below. |
| MOD-02 | **One writer per piece of state.** Each field (for example `light`, `trust`, `velX`) has exactly one owning system that writes it. Other systems that want to change it emit a **request** (for example `LightDelta { sparkId, amount, cause }`) that the owner applies in its turn. This stops two systems from fighting over the same value and makes "who changed this?" answerable. |
| MOD-03 | **Swappable rules sit behind interfaces.** Rules we expect to change (steering, avoidance, flocking, stray choices, impacts, healing, trust, Gloom spread, veteran promotion, chunk generation, ring rules, quality tiers, gesture mapping) are strategy interfaces with a default implementation, selected by a tuning key. A new version is written beside the old one, switched on, compared, and the old one deleted later. |
| MOD-04 | **Contract tests for every implementation.** Each interface has one shared test suite that any implementation must pass (for example the flocking guarantees FLK-20 to FLK-22 and FLK-50 to FLK-53). A new implementation that passes is safe to plug in. |
| MOD-05 | **Events are the integration surface.** Systems never call each other. Render effects, audio, histories, the Journal timeline and other systems react to events. Event types are append-only: add new ones freely; renaming or removing one needs a decision. Consumers ignore event types they don't know. |
| MOD-06 | **Queries, not raw arrays, outside the sim.** Render and UI read through `sim/queries/` (for example `getSparkCard(id)`, `getColonySummary(rockId)`, `getFlockCenter()`), so the internal data layout can change without touching the Journal or renderer. The renderer may use a documented fast path for spark arrays, behind one adapter. |
| MOD-07 | **Optional systems can be switched off.** Gloom, social, outposts, veterans, healing and murmuration effects each have `systems.<name>.enabled`. With any of them disabled, the game still runs, saves and loads. A knockout test proves this for every optional system. |
| MOD-08 | **The pipeline is data.** The step order lives in one list (`sim/pipeline.ts`). At startup in debug builds, the pipeline is validated: every state a system reads is either persistent or written by an earlier system, and no field has two writers. |
| MOD-09 | **Invariants are checked every step in debug builds:** no NaN or infinite values, light in 0–100, spark counts only change with a matching event, IDs unique, references valid. A broken invariant stops the debug build with the system name that broke it. |
| MOD-10 | **Each system owns its save section.** A system serializes its own state into its own section with its own section version and migrations, so changing how outposts work migrates only the outposts section ([save-system.md](save-system.md#save-sections)). As built (PH4.5, DEC-0123): `src/save/schema.ts` lists the sections, each saved field in exactly one (tested). |
| MOD-11 | **Tuning and content are namespaced per system.** `tuning.flock.*`, `tuning.impact.*`, `tuning.gloom.*`; content fields are read only by the systems that declare them. Removing a system removes its namespace cleanly. |
| MOD-12 | **The same split applies outside the sim.** Render layers (nebula, world, Gloom, light map, trails, sparks, bloom) are independent modules that each read queries and events and can be turned off; Journal pages are independent views over queries; input gestures map to commands through one mapper. As built (PH4.6, DEC-0126): the map's marks and card read queries only (`map.on` 0 turns the map off), and the Journal is one module that play can leave out; its sim queries (`getExploredStamp`, `getExploredFarthest`, `getTally`, `getBeaconsStarted`) only read. |

## How the skeleton implements this

Built in PH0.4 (DEC-0026). Where each rule lives in the code:

| Rule | Code |
|---|---|
| MOD-01 contracts | `SystemContract` in `sim/system.ts`: `name`, `summary`, `reads`, `writes`, `commands`, `consumes`, `emits`, `tuning`, `content`, `optional`. Fields are named from the catalogue in `sim/state.ts`, where each is marked **saved** (persists between steps and in the save) or rebuilt every step. |
| MOD-02 one writer | Checked when the pipeline is built. The pipeline itself owns `tick`. |
| MOD-05 events | `sim/events.ts`. Each system sees each event of a type it consumes **exactly once, at its next turn** after it was emitted: from earlier systems in the same step, from later systems on the next step. A system sees only the commands and event types its contract lists; with debug checks on, emitting an unlisted type stops the build. |
| MOD-06 queries | `sim/queries/`. `createSim` returns `queries` and `createEventReader`; the app never touches the state. |
| MOD-07 switching off | `tuning.systems.<name>.enabled`, read before every step. Switching a system on or off re-validates the pipeline, so a hidden dependency fails with a message naming both systems. A system switched back on skips events from while it was off. |
| MOD-08 pipeline as data | `SYSTEMS` in `sim/pipeline.ts`. Validated every time it is built or a switch changes: one writer per field; each read is the system's own field, a saved field, or written earlier this step by a running system; every consumed event has an emitter; required systems stay on; tuning namespaces exist. |
| MOD-11 content fields | `CONTENT_FIELDS` in `content/index.ts` (PH4.1, DEC-0108): `createSim` hands it to the pipeline, which rejects a contract listing a content field no registry has. |
| MOD-09 invariants | `sim/invariants.ts`. With debug checks on (dev server, `?debug`, tests), every invariant runs after every system and on the state as loaded; the first failure halts the sim and names the system. |

## System contracts (first version)

Update this table whenever a system is added or its contract changes. **Built so far** (PH2.2, DEC-0039, DEC-0042, DEC-0043, DEC-0044, DEC-0047, DEC-0068), in order: Input apply, which reads `led` and `groups` and writes the step's `thrust` and `braking` (DEC-0082); Groups, which reads `seed`, positions and `lateral` and writes each spark's `group`, the `groups` table and `led`, the group you fly (from `send`, `stop`, `join`, `split`, `merge`, `mode` and `thrust`: splits, sent groups' points, which group is flown, merges where one stops; a send to a planet stops beside it; DEC-0131 gave it the flown group too, whose `order` Input apply used to write); Field, which reads `seed` and positions and writes `rocks`, the planets near the flock; Spatial hash, which reads positions and writes `grid`; Avoidance, which reads positions, velocities, `rocks`, `led` and `groups` and writes `avoidX/Y` (the `lookAhead` model); Steering, which reads `led`, `groups`, positions, velocities, places, `lateral`, `streamFactor`, `thrust`, `avoidX/Y` and `rocks` and writes `steerX/Y`, the leader's `orbitFree` and its `trail` (the leader by its pushes as small kicks (DEC-0080) in Lead or where it was sent in Send, round planets in its way, everyone else by the `follow` model, all within what avoidance left of their agility); Forces, which reads positions and `rocks` and writes `forceX/Y` (rock pull); Flocking, which reads `seed`, positions, velocities, places, `lateral`, `grid`, `rocks`, `thrust` and `led`, consumes `Contact` and writes `flockX/Y` and the look and stream state: `heading`, `turnRate`, `streamFactor`, smoothed velocity, `bendRate`, `density` and the flock's `shape` (the `blend` or `crowd` model, fading near planets; DEC-0047); Integrate, which adds all four, moves every spark, bounces it off planets and emits `Contact`; Impact (PH2.2, DEC-0089, optional), which turns each `Contact` past `impact.soft` into `Scattered` and past `impact.hard` also into a `LightDelta` request; Healing (PH2.4, DEC-0095, optional), which reads `tick`, positions, `group`, `light` and, from PH4.3, `seed` and `beaconsLit`, and asks Light for the light the lit zone, the hearth and lit beacons give (`LightDelta`, a slice of the sparks each step, by the `places` model); Motes (PH2.5, DEC-0098, optional), which reads `tick`, `seed`, positions, `group` and `grid`, writes `motesTaken` and emits `MoteTaken` for each loose mote a spark gathers; Beacons (PH4.3, DEC-0118, optional), which reads `seed`, `led`, `groups`, and the group leaders' positions and velocities, writes `beaconFill` and `beaconsLit`, asks Light for light while a group's leader is stopped beside an unlit beacon (`BeaconFeed`), adds what Light gave (`BeaconFed`) and emits `BeaconLit`; Light (PH2.1, DEC-0086), which owns each spark's `light`, applies those requests and the debug `debugLight` command (the tuning panel's Hit and Heal), emits `SparkOut` for any spark that reaches 0 (since DEC-0131 none is kept lit, as your spark was by DEC-0084), spreads gathered light over the sparks, the emptiest first, up to the limit (PH2.5; DEC-0132 took away the pool and its spend model), and for a `BeaconFeed` takes light from the feeding group's sparks, each keeping a fifth of its limit, and emits `BeaconFed` (PH4.3); and Sight (PH4.3, DEC-0118, optional), which reads `tick`, positions, `group` and `groups` and writes `explored`, where your groups have seen. Groups takes both in next step: a knocked-loose spark waits as `LONE` for `group.scatterWait` before it can be gathered, and one that went out is `GONE`, keeping its slot, skipped by every system. PH4.4 adds Home (DEC-0122, optional) right after Input apply, which owns `home` and `sparkCount`, takes `putOn` and `takeOff`, and emits `PutOn`, `TakeOff`, `Landed`, `Budded` and `HomeSettled`; a spark on a planet is `HELD`, skipped like `GONE`. PH4.7 adds Crystals (DEC-0129, optional) right after Home, which owns `crystals`, takes `mine`, `setCrystal` and `debugCrystal`, and emits `MineOn`, `MineOff`, `RockMined` and `CrystalSet`; a spark mining is `HELD` too (Groups and Integrate take `MineOn` and `MineOff` as they take home's events), and the crystals' boosts reach every system through the boosted tuning the pipeline hands each step (`tuningFor`). All but Impact, Healing, Motes, Beacons, Sight, Home and Crystals are required: without Flocking, sparks would pile onto one point; without the others, planets would mean nothing. Collisions are part of Integrate, which owns velocity (DEC-0044). Every system is checked to write only what it owns (MOD-02, `sim-system.contract.ts`). Grab and groups (PH1.1) was removed with the gravity controls (DEC-0035). Slow motion, camera and zoom are applied outside the sim (SIM-04, CTL-08); switching mode is a command since PH1.9 (DEC-0043).

| System | Reads | Writes (owns) | Consumes | Emits | Swappable via |
|---|---|---|---|---|---|
| Input apply | commands, `led`, `groups`, `sparkCount` | `thrust` (the step's pushes), `braking` (DEC-0082) | `thrust`, `brake`, `mode` (DEC-0131: `send` and `stop` are Groups', and the old `order` became the flown group's kind) | `Thrust` | Gesture mapper (outside sim) |
| Groups (PH1.12) | commands, `seed`, positions, `lateral`, `crystals` (a group with miners away keeps its slot, DEC-0133) | `group` (`LONE` waiting, `GONE` out, DEC-0089, `HELD` on a planet, DEC-0122), `groups`, `loose` (seconds a knocked-loose spark drifts; Steering and Flocking leave it alone meanwhile, DEC-0090), `led` (the group flown in Lead, or flown last, DEC-0131) | `send`, `stop`, `join` (into any group), `split`, `merge`, `name`, `colour`, `mode` and `thrust` (which group is flown, DEC-0131), `takeOff` (PH4.4), `debugLeave` (debug only, DEC-0093); `Scattered`, `SparkOut` (PH2.2); `PutOn`, `Budded` (`HELD`), `TakeOff` (PH4.4, DEC-0122) | `Gathered` (a waiting spark taken back, PH2.3, DEC-0093); later `GroupSplit`, `GroupJoined` | — |
| Field | `seed`, positions | `rocks` (the planets near each patch of sparks, one list per 512 px square with sparks in it) and `rockSlot` (which list each spark uses); both rebuilt every step (DEC-0077) | — | — | Chunks of a generated world (PH4) |
| Spatial hash | positions, `group` (leaves out sparks that went out) | `grid` (rebuilt every step) | — | — | — |
| Avoidance | positions, velocities, `rocks`, `led`, `groups` | `avoidX/Y` | — | — | Avoidance model (`flow`, the default, or `lookAhead`, by `avoid.model`, DEC-0071) |
| Steering | `led`, `seed`, positions, velocities, places, `lateral`, `streamFactor`, `thrust`, `braking`, `avoidX/Y`, `rocks`, `group`, `groups` | `steerX/Y`, `orbitFree`, `trail`, `path`, `plume`, `depth` | — | — | Steering model (`follow`, or `orbit` for the `orbits` look: `tuning.flock.model`, DEC-0056) |
| Forces | positions, `rocks` (later world rules, species) | `forceX/Y` (rock pull) | — | — | Ring rule modules |
| Flocking | `seed`, positions, velocities, places, `lateral`, `grid`, `rocks`, `thrust`, `led`, `plume`, `group`, `groups` (later state, species) | `flockX/Y`, `heading`, `turnRate`, `streamFactor`, `smoothVelX/Y`, `bendRate`, `density`, `shape` | `Contact` | (later `AgitationWave`) | Flocking model (`tuning.flock.model`: `crowd`, `blend` or `drift`, PH1.11, DEC-0056) |
| Integrate | `steerX/Y`, `avoidX/Y`, `forceX/Y`, `flockX/Y`, `rocks`, `group` (a spark out of play stays still), `led`, `groups` | `posX/Y`, `velX/Y`, capped at `flock.maxSpeed`, kept out of planets with a bounce | `debugJump` (debug only, PH4.3, DEC-0118); `TakeOff` (sets the spark just above home, PH4.4); `MineOff` (sets a miner beside its rock, PH4.7) | `Contact` | — |
| Strays | stray sparks, rocks, settlements, Gloom | stray state and coarse paths | `Contact` | `StrayArrived`, `StrayBefriended`, `StrayAttacked`, `StraySettled`, `StrayFoughtGloom`; trust, outpost and Gloom requests | `tuning.stray.model` |
| Impact model (built, PH2.2, DEC-0089; optional) | contacts (later toughness) | — (scattering is Groups', light is Light's) | `Contact` | `Impact`, `Scattered`, `LightDelta` requests | `tuning.impact.model` (`bands`) |
| Healing model (built, PH2.4, DEC-0095; optional) | positions, `group`, `light`, `home` (home's light once settled, PH4.4, DEC-0122); `seed`, `beaconsLit` (lit beacons, PH4.3, DEC-0118; later outposts, Menders) | — (light is Light's) | — | `LightDelta` requests | `tuning.heal.model` (`places`) |
| Motes (built, PH2.5, DEC-0098; optional) | `tick`, `seed`, positions, `group`, `grid` | `motesTaken` | — | `MoteTaken` | — (motes are placed by `MoteField` from the seed and `motes.*`) |
| Beacons (built, PH4.3, DEC-0118; optional) | `seed`, `led`, `groups` (any group's leader stopped near a beacon feeds it, DEC-0131), positions, velocities | `beaconFill`, `beaconsLit` | `BeaconFed` | `BeaconFeed` (a request to Light), `BeaconLit` | — (beacons are placed by `BeaconSites` from the seed and `beacons.*`) |
| Light | `LightDelta` requests, healing sources (built, PH2.1: `sparkCount`, positions, the debug `debugLight` command; PH2.2: `LightDelta`, `group`; PH2.5: `tick`, `MoteTaken`; PH4.3: `BeaconFeed`) | `light` (built, PH2.1, DEC-0086; up to `light.limit`, and gathered light spreads into it, DEC-0132) | `LightDelta`, `MoteTaken`, `BeaconFeed` (PH4.3), `give`, `attack` | `SparkOut`, `BeaconFed` (PH4.3), `Healed` | — (the spend model went with the pool, DEC-0132; healing rules are the Healing model's, DEC-0095) |
| Sight (built, PH4.3, DEC-0118; optional) | `tick`, positions, `group`, `groups` | `explored` (where you have been, for good) | — | — | — |
| Gloom (built in part, PH5.2, DEC-0150; optional) | `tick`, `seed` (its planets, limits and Held come from the seed and the planet field, `sim/gloom/sites.ts`); later positions, spark light and worth | `gloom` (the Gloom planets whose shades changed, each with the tick; shades now are worked out when asked); later shades in fights, swarms | `debugGloom` (debug only); later `Contact` | — for now; later `Freed`, `PlanetTaken`, `GloomWarning`, `LightDelta` | later `tuning.gloom.model` |
| Social | events, commands | trust, kin reputation, joiners | `give`, `attack`, `Freed` | `TrustChanged`, `Joined`, `RivalChanged` | `tuning.trust.model` |
| Home (built, PH4.4, DEC-0122; optional) | `tick`, `seed`, positions, `group`, `groups`, `light` | `home`, `sparkCount` | `putOn`, `takeOff` | `PutOn`, `TakeOff`, `Landed`, `Budded`, `HomeSettled`, `LightDelta` (filling sparks taken off) | — |
| Crystals (built, PH4.7, DEC-0129; optional) | `tick`, `seed`, `sparkCount`, positions, `group`, `groups`, `home` | `crystals` | `mine`, `setCrystal`, `debugCrystal` (debug only) | `MineOn`, `MineOff`, `RockMined`, `CrystalSet` | — (its boosts are applied by `BoostedTuning`, contract-tested) |
| Outposts | commands, positions | outposts, outpost sparks, light lines | later the planet card's commands for other planets | `OutpostFounded`, `OutpostThreatened`, `OutpostLost` | — |
| Veterans | events, spark ages | veteran table, memory sky | most events | `VeteranPromoted`, `HistoryLine`, `VeteranLost` | `tuning.veterans.promotion` |
| World / chunks | flock position | loaded chunks, deltas | — | `ChunkLoaded` (`BeaconLit` is Beacons', PH4.3) | `generatorVersion`, ring modules |

## Changing how something works: the safe path

1. **Find the owner.** Look up the system in the table above and read its contract and design doc rules.
2. **Write the new behavior beside the old.** New strategy implementation or new system version; don't edit the old one in place if it's behind an interface.
3. **Switch with a tuning key** so both can be compared on the phone (and, for look and feel, in a mockup first; see [UI mockups](../design/ui-mockups.md)).
4. **Run the safety net:** contract tests, knockout tests, invariants, determinism (update the stored hash on purpose, with a reason), golden saves.
5. **Migrate the save section** if the system's saved shape changed (MOD-10).
6. **Record the decision** and update the design doc's rules ([docs/README.md](../README.md#how-to-change-the-docs-when-a-decision-changes)).
7. **Delete the old implementation** once the owner is happy, in its own small PR.

## Outside the simulation

The same rules hold for swappable rules outside the sim (MOD-12). **Quality tiers** (PH3.3, DEC-0104): the quality controller (`app/quality/quality.ts`) is the one writer of the tier drawn; who picks it is a `QualityGovernor` (`app/quality/governor.ts`), `budget` or `fixed` by `quality.model`, registered in `QUALITY_MODELS` and run through `tests/contracts/quality-governor.contract.ts`. It reads only frame timings from the loop and the device preferences (`platform/device-prefs.ts`); the renderer reads the tier and caps its fx values with it (`render/quality/tiers.ts`). With `quality.force` set, no governor runs.

If a change needs a system to write state it doesn't own, or to read something no earlier system produces, that is a contract change: update the contract and this table in the same PR, and say so in the PR description.
