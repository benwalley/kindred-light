---
id: DEC-0011
title: Game content as validated data
status: Accepted
date: 2026-12-06
deciders: [Project owner, Lead developer]
supersedes: []
affects: [docs/technical/architecture.md, docs/technical/content-pipeline.md, docs/design/world.md, src/content]
---

# DEC-0011: Game content as validated data

## Context

The game is meant to grow for years: new rings, rock types, species and names after 1.0. If each is a code branch (`if species === "clinger"`), every addition risks the core and old saves.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Content as typed, validated data in `src/content/`, with behaviors as parameterized sim modules | Additions are mostly data; tests catch bad data; stable IDs protect saves; enables tooling and data packs later | Slightly more up-front design in PH4 |
| Hard-coded content | Fastest for the first three species | Grows into tangled branches; harder to test and to extend |

## Decision

Species, rings, rock types, name parts and history templates live as typed data with validation tests and stable string IDs. The sim reads behavior parameters from data. A genuinely new behavior is code first, then data (CNT-04). The folder layout adds `app/`, `content/`, `platform/` and `debug/` to the original plan.

## Consequences

- PH4.1 sets up the registries; PH6 and PH8 add species and rings mostly as data.
- Saves store content IDs through a saved ID table (CNT-01).
- Tooling (EP-041) and data packs (EP-044) become possible later.

## Follow-up

- [x] Owner confirms (status → Accepted): confirmed 2026-12-28, at the start of PH4 (DEC-0107). Rock types became planet kinds, since rings no longer change surfaces (DEC-0107).
