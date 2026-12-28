---
title: Technical documentation index
status: living
owner: Lead developer
last_updated: 2026-12-06
---

# Technical documentation

| Document | Covers | Rule prefix |
|---|---|---|
| [architecture.md](architecture.md) | Stack, layers, folder layout, frame loop, input commands, sim events, boundaries | `TEC` |
| [simulation.md](simulation.md) | Fixed step, determinism, data layout, spatial hash, RNG | `SIM` |
| [world-generation.md](world-generation.md) | Chunks, seeds, rings, persistence of changes | `GEN` |
| [rendering.md](rendering.md) | Render pipeline, shaders, quality tiers | `REN` |
| [save-system.md](save-system.md) | IndexedDB layout, schema versions, migrations, backups | `SAV` |
| [performance-budget.md](performance-budget.md) | Frame budgets, device targets, how we measure | `PERF` |
| [modularity.md](modularity.md) | Systems, contracts, single writers, swappable models, knockout tests, safe change path | `MOD` |
| [content-pipeline.md](content-pipeline.md) | Adding rings, planet kinds, species, monsters and names as data | `CNT` |
| [testing-strategy.md](testing-strategy.md) | Unit, determinism, save, balance, end-to-end, performance tests | `TST` |

Any change to the stack, the sim/render boundary, determinism guarantees or the save format needs a decision record ([../DECISIONS.md](../DECISIONS.md)).
