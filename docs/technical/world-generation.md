---
title: World generation
status: approved
owner: Lead developer
last_updated: 2026-12-30
decisions: [DEC-0003, DEC-0004, DEC-0011, DEC-0107, DEC-0111, DEC-0112, DEC-0115, DEC-0118, DEC-0134, DEC-0135]
---

# World generation

The world is generated in square chunks from one seed around home. A chunk is always regenerated from `(seed, cx, cy, generatorVersion)`; only the player's changes are saved.

## Rings 1 to 3 as approved (PH4.2)

Mockup UI-016 rev 2 (DEC-0111) sets what PH4.2 generates; `prototypes/rings/ring-field.ts` is the reference. Each ring has its own grid of planet cells 3.6 screens wide (ring 3 × 1.15): a cell holds one planet 85% of the time, in its middle 70%, and 12% of those have one or two smaller companions close by. Across an edge band 1.5 screens wide a planet picks its ring by a weight that ramps through the band (GEN-03), and an outer ring's planet gives way to an inner ring's near it. Rock fields have a grid of their own and are dropped near planets and home. Nothing but your empty planet lies within 1.5 screens of home. Every number goes in `tuning.ts`.

**As built (PH4.2, DEC-0112):** `RingsField` in `src/sim/rings-field.ts`, behind `field.layout` 1 (layout 0 keeps the PH1 test field). Instead of square chunks with every kind of body, each grid (three planet grids, one rock-field grid) has its own cell size, and a cell is made from `(seed, grid, cx, cy)` alone (GEN-01, GEN-02) when a gather first touches it, then kept in a fixed-size cache. Loose motes keep their own tiles (PH2.5). Nothing about planets is saved yet; the generator version and per-chunk deltas (GEN-04, GEN-05) come with saves in PH4.5. Glowing rocks' places come with PH4.7, once OQ-40 says what they are.

## Rules

| ID | Rule |
|---|---|
| GEN-01 | `generate(seed, cx, cy)` is a pure function. Same inputs, same chunk, on every device (SIM-03). |
| GEN-02 | Each chunk uses its own RNG stream derived from `(seed, cx, cy)`, so chunks can be generated in any order. |
| GEN-03 | The ring of a chunk comes from its distance to home (in screens) and the ring table in `content/rings`. Edge chunks blend the two rings' palettes and rules by a deterministic weight (WLD-02). |
| GEN-04 | Saves store **deltas** per chunk (freed rocks, hearth light, trust, beacon fill, outposts, collected motes), never the generated base. |
| GEN-05 | Generation is versioned. Changing the generator for existing rings must not move rocks under an existing save: either keep the old generator version for chunks that have deltas, or write a migration that maps deltas. New rings and new content only apply to chunks never visited (see [save-system.md](save-system.md)). |
| GEN-06 | Only chunks within the active radius of the flock are generated and simulated; others are unloaded (with their deltas saved). |
| GEN-07 | Guarantees run after generation: no rock overlaps home, every chunk is reachable, each region has exactly one beacon, the first ring always contains a gentle teaching layout ([onboarding.md](../design/onboarding.md)). |

## Pipeline per chunk

1. Pick ring (or blend) from distance.
2. Place planets with a jittered grid or Poisson-disk sampler using the chunk stream, at the ring's sizes and spacing; choose planet kinds from the ring's weights (DEC-0107).
3. Place settlements on suitable rocks; assign species from the ring's species list; set starting hearth light and trust.
4. Seed the Gloom: some planets start as Gloom planets, more of them and holding more and stronger shades farther out (GLM-30, DEC-0134); some of those also keep Held sparks (GLM-39, DEC-0135).
5. Place loose light motes.
6. If the chunk holds the region's beacon, place it.
7. Run guarantees (GEN-07).
8. Apply saved deltas.

## Regions

A region is a group of chunks sharing one beacon. Region boundaries come from a coarse deterministic grid (or Voronoi on a coarse seed lattice) so they are stable and roughly evenly sized. Region size is a tuning value set in PH4.

**As built (PH4.3, DEC-0118):** regions are the cells of a square grid `beacons.spacing` (3) screens wide, cell (0, 0) spanning half a cell either side of the origin where you start: home's region, which has no beacon (home is its light). `BeaconSites` (`src/sim/beacons/sites.ts`) places each other cell's beacon from the `beacons` stream with the cell as its coordinates: a point at random in the cell's middle half, tried up to 10 times until it is `beacons.clear` (240) px clear of every planet and rock the field gathers there, else the last try (GEN-07's one beacon a region holds by construction). No trigonometry (SIM-03). Places are worked out on demand and remembered in a 64-cell table, forgotten when the seed or any planet or beacon placement tuning changes. The save keeps only each beacon's light and which are lit (GEN-04).

## Debug tooling

A seed viewer that renders the map of any seed at any zoom, with ring and region overlays, is planned as [EP-036](../roadmap/backlog.md) and is worth building early in PH4 if generation bugs slow us down.
