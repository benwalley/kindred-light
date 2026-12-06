---
title: Content pipeline
status: review
owner: Lead developer
last_updated: 2026-12-06
decisions: [DEC-0011]
---

# Content pipeline

The game will grow for years through new rings, rock types, species and names. To make that cheap and safe, content is **data** in `src/content/`, described by TypeScript types and checked by validation tests. The simulation reads behavior parameters from the data; it does not branch on content names (TEC-05, DEC-0011).

## Registries

| Registry | File | Holds |
|---|---|---|
| Species | `content/species.ts` | ID, display name, toughness, movement trait parameters, trust unlock, shape/motion signature for readability, palette hooks |
| Rings | `content/rings.ts` | Order, distance range, rule parameters (grip, spring force, wells, currents, still zones), rock palette weights, species list, Gloom strength curve, ambience |
| Rock types | `content/rockTypes.ts` | Surface behavior (friction, restitution, throw force, breakability, gravity field), allowed shapes, visual hooks |
| Names | `content/names.ts` | Name parts for generated spark names, per species where useful |
| Histories | `content/histories.ts` | Templates for veteran history lines, keyed by event type |

## Rules

| ID | Rule |
|---|---|
| CNT-01 | Content IDs are stable strings (`"clinger"`, `"ice"`). Saves store IDs or indexes mapped through a saved ID table, so reordering a registry never corrupts a save. |
| CNT-02 | Removing or renaming a content ID requires a save migration. |
| CNT-03 | Every registry has a validation test (ranges, references between registries, unique IDs). |
| CNT-04 | A new **behavior** (a physics rule no existing parameter can express, such as split gravity) is code: it gets a design doc update, a sim module, tests, and then data parameters. A new **variation** (another icy rock, another species using existing traits) is data only. |
| CNT-05 | Display names live in one strings table for localization ([EP-028](../roadmap/backlog.md)); registries refer to string keys. |

## Adding a species (checklist)

1. Design: add a row to [species-and-trust.md](../design/species-and-trust.md) with trait, toughness, trust unlock and ring. Confirm it serves a pillar and needs no new control.
2. Data: add the entry to `content/species.ts` and its strings.
3. If the trait is a new behavior: add the sim module and tests first (CNT-04).
4. Visuals: shape or motion signature that reads without color (ACC-03).
5. Tests: validation passes, determinism hash updated intentionally, a unit test for the trait.
6. Docs: [DECISIONS.md](../DECISIONS.md) line, [CHANGELOG.md](../CHANGELOG.md), [glossary.md](../glossary.md) if it introduces a word.

## Adding a ring or rock type

Same checklist, using [world.md](../design/world.md). New rings only affect chunks the player has never visited (GEN-05).
