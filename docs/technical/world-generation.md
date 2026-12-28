---
title: World generation
status: approved
owner: Lead developer
last_updated: 2026-12-28
decisions: [DEC-0003, DEC-0004, DEC-0011, DEC-0107]
---

# World generation

The world is generated in square chunks from one seed around home. A chunk is always regenerated from `(seed, cx, cy, generatorVersion)`; only the player's changes are saved.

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
4. Seed the Gloom: some settlements start as Gloom rocks, with strength rising with distance.
5. Place loose light motes.
6. If the chunk holds the region's beacon, place it.
7. Run guarantees (GEN-07).
8. Apply saved deltas.

## Regions

A region is a group of chunks sharing one beacon. Region boundaries come from a coarse deterministic grid (or Voronoi on a coarse seed lattice) so they are stable and roughly evenly sized. Region size is a tuning value set in PH4.

## Debug tooling

A seed viewer that renders the map of any seed at any zoom, with ring and region overlays, is planned as [EP-036](../roadmap/backlog.md) and is worth building early in PH4 if generation bugs slow us down.
