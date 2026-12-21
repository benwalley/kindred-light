---
id: DEC-0089
title: Impacts, scattering and sparks going out (PH2.2 build)
status: Accepted
date: 2026-12-19
deciders: [Lead developer]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/testing-strategy.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/roadmap/phases.md, src/sim/impact, src/sim/light, src/sim/groups, src/sim/state.ts, src/render/play-scene.ts]
---

# DEC-0089: Impacts, scattering and sparks going out (PH2.2 build)

> **Changed by DEC-0090** (2026-12-21, the owner): a spark knocked loose no longer leaves its group to brake and wait. It stays in its group, drifts on its momentum for `group.scatterWait` (1 s), then flies back; only one past `group.leaveDistance` is left behind.

## Context

PH2.2 makes hits matter: the three bands (bounce, scatter, lose light) and sparks going out (LGT-01 to LGT-04, LGT-06). The design says what each band does but not how the code splits it, what "going out and gone" means for the spark arrays, or what a scattered spark does before PH2.3 adds its glow and gathering rules. Every spark is an index into many typed arrays, owned by different systems (MOD-02), and the renderer and groups refer to sparks by index.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **A spark that went out keeps its slot, marked `GONE` in `group`** | No index ever changes; one owner (Groups) for who is in play; every system skips it with one check | Slots of sparks that went out stay in the arrays until new sparks reuse them |
| Remove it by moving the last spark into its slot | Arrays stay dense | Every system's per-spark arrays, the leaders' indices and the renderer's per-spark state would have to move together: many writers for one change (MOD-02), easy to get wrong |
| A separate `out` flag owned by Light | Light decides going out | Membership would then be decided in two places; Groups still has to recount and find leaders |

## Decision

- A new optional **Impact** system (after Integrate, before Light) judges each `Contact` with a swappable model (`impact.model`, MOD-03; `bands` is the only one): past `impact.soft` it emits `Scattered`, past `impact.hard` also a `LightDelta` request of `(speed − hard) × impact.lossPerOverspeed` (LGT-03; toughness 1 for every spark until species, LGT-02), and `Impact` for either. A hard hit scatters too: the bands add up. `lossPerOverspeed` starts at 1.2 light per px/s, as in mockup UI-003 (so a head-on hit at about 365 px/s puts out a full spark).
- **Light** applies `LightDelta` requests. A spark other than yours whose light reaches 0 emits `SparkOut` once. Your spark stops at `light.youMin` (LGT-08).
- **Groups** owns who is in play. On `SparkOut` the spark's `group` becomes `GONE` (254): it stays where it was, still, unlit, and every system skips it (not moved, no neighbours, no planets, not drawn, never healed). If it led a group you sent, the member nearest it leads instead; a group with nobody left frees its slot. On `Scattered` the spark leaves its group as a left-behind spark does (`LONE`, DEC-0078): it slows to a stop and waits, and no group gathers it for `group.scatterWait` (2 s), a new saved per-spark `loose` timer. Your spark and a group's leader are never knocked loose.
- **Render:** a spark that went out swells to twice its size in amber and fades over one second where it was (UI-003's look, approved with DEC-0038), then is never drawn again. Hits keep PH1.10's amber and red flashes; light loss shows as Shrink (DEC-0083). Together they meet LGT-06.

## Consequences

- One place decides membership, and no index ever moves, so the renderer's per-spark state and the groups' leaders stay valid.
- A MOD-09 invariant checks it: your spark and no group's leader is ever `GONE`, and a `GONE` spark has no light.
- **Scale (DEC-0079):** Impact's and Light's work grows only with this step's hits. Slots of sparks that went out are skipped with one check each, but they stay counted in `sparkCount`, so per-step loops still pass over them. The system that adds sparks (births at planets, PH7) must reuse `GONE` slots before growing the arrays, so slots grow only with the most sparks alive at once, never with play time. The save (PH4.5) may also drop them.
- FLK-85 (a leaderless group drifts, then its sparks become strays) is not built: a sent group simply gets a new leader. Send never goes past the safe speed, so this happens only through a debug hit; strays come later (PH2.3, OQ-19).
- What a scattered spark does on its own (FLK-10: glow faintly for about 60 s, then dim) and gathering by any passing group stay with PH2.3. For now it waits like a left-behind spark.
- Pillars: P3 (losses are the player's own swipe) is kept: below the safe speed sparks never hit hard (FLK-83), and the rush warning shows above it (FLK-84).
- Save format: new saved state `loose`, and the `GONE` value in `group`. Nothing is saved to disk yet (PH4.5), so there is nothing to migrate.

## Follow-up

- [x] Docs updated: flock-and-light, simulation, modularity, testing-strategy, tuning-reference, ui-mockups, phases
- [x] Changelog line added
- [x] Code and tests: `src/sim/impact`, `tests/contracts/impact-model.contract.ts`, `tests/unit/ph2-2-impacts.test.ts`
- [ ] PH7: new sparks reuse `GONE` slots
