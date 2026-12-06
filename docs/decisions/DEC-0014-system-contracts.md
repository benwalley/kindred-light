---
id: DEC-0014
title: Systems with contracts, so changes stay safe
status: Accepted
date: 2026-12-06
deciders: [Project owner]
supersedes: []
affects: [docs/technical/modularity.md, docs/technical/architecture.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/technical/testing-strategy.md, docs/process/development-standards.md]
---

# DEC-0014: Systems with contracts, so changes stay safe

## Context

The owner expects to change how parts of the game work over the years and asked that such changes never break the rest of the game. A pure, deterministic sim (DEC-0003) is necessary for this but not enough: systems inside the sim can still depend on each other in hidden ways.

## Decision

The simulation is a pipeline of systems. Each has a written contract (reads, owns, consumes, emits). Each field has one writer; other systems send requests. Systems communicate through events and never call each other. Rules likely to change sit behind interfaces with shared contract tests. Optional systems can be switched off, and knockout tests prove the game still runs without each. Render and UI read through queries. Each system owns its own save section with its own migrations. Full rules: [modularity.md](../technical/modularity.md).

## Consequences

- Swapping a model (flocking, impacts, trust, Gloom) is: write beside, switch by tuning key, pass contract tests, compare, delete the old one.
- A broken system is easy to locate (invariants name it) and can be disabled while the rest keeps working.
- A save problem in one system no longer loses the whole world (SAV-13).
- Some up-front work in PH0 (system skeleton, PH0.4) and a small per-system overhead for contracts and tests.
