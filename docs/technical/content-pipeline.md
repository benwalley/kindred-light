---
title: Content pipeline
status: review
owner: Lead developer
last_updated: 2026-12-28
decisions: [DEC-0011, DEC-0107, DEC-0108]
---

# Content pipeline

The game will grow for years through new rings, planet kinds, species, monsters and names. To make that cheap and safe, content is **data** in `src/content/`, described by TypeScript types and checked by validation tests. The simulation reads behavior parameters from the data; it does not branch on content names (TEC-05, DEC-0011).

## Registries

| Registry | File | Holds |
|---|---|---|
| Species | `content/species.ts` (PH6) | ID, display name, toughness, movement trait parameters, trust unlock, shape/motion signature for readability, palette hooks |
| Rings | `content/rings.ts` | Order, distance range, planet look (sizes, spacing, colour hooks), planet kind weights, the ring's one new encounter (a species or a monster, by ID; DEC-0107), Gloom strength curve, ambience |
| Planet kinds | `content/planet-kinds.ts` | Role (plain planet, hearth planet, home), pull and size limits, visual hooks. Rings no longer change surfaces (DEC-0107), so there is no grip, throw or breaking |
| Monsters | `content/monsters.ts` | ID, display name, behaviour parameters, look hooks (from the phase that builds the first monster, OQ-39) |
| Strings | `content/strings.ts` | Display text by key (CNT-05): ring and planet kind names so far |
| Names | `content/names.ts` | Name parts for generated spark names, per species where useful |
| Histories | `content/histories.ts` | Templates for veteran history lines, keyed by event type |

## Rules

| ID | Rule |
|---|---|
| CNT-01 | Content IDs are stable strings (`"glimmers"`, `"hearth"`). Saves store IDs or indexes mapped through a saved ID table, so reordering a registry never corrupts a save. |
| CNT-02 | Removing or renaming a content ID requires a save migration. |
| CNT-03 | Every registry has a validation test (ranges, references between registries, unique IDs). |
| CNT-04 | A new **behavior** (a physics rule no existing parameter can express, such as split gravity) is code: it gets a design doc update, a sim module, tests, and then data parameters. A new **variation** (another icy rock, another species using existing traits) is data only. |
| CNT-05 | Display names live in one strings table for localization ([EP-028](../roadmap/backlog.md)); registries refer to string keys. |

## As built (PH4.1)

Built 2026-12-28 (DEC-0108). `src/content/`:

| File | What it holds |
|---|---|
| `registry.ts` | `createRegistry(name, entries)`: entries with stable IDs, found by `get(id)` or `indexOf(id)` |
| `rings.ts` | `RINGS`: rings 1 to 7 as in [world.md](../design/world.md#rings-outward-from-home): `order`, `fromScreens`, `toScreens` (Infinity for the outermost), `encounter` (`species`, `monster` or `mixed`), `encounterId` (null until PH6 and the monsters), `planetKinds` weights, `name` (a strings key, or null while unnamed) |
| `planet-kinds.ts` | `PLANET_KINDS`: `planet`, `hearth` and `home`, each with a `name`, a `look` (`cool`, `hearth`, `warm`) and whether it `heals` |
| `strings.ts` | `STRINGS`, the display text (CNT-05) |
| `ids.ts` | The saved ID table (CNT-01): `idTable(registry)` is what a save stores beside its indexes; `remapIds(saved, registry)` maps each saved index to this build's entry with the same ID, and lists IDs this build lacks (`NO_ENTRY`), which need a migration (CNT-02). PH4.5 uses it |
| `validate.ts` | `validateContent`: unique IDs in lowercase words joined by hyphens, references between registries, names in the strings table, rings in order from home with no gaps and the outermost endless, rings taking turns (WLD-01, DEC-0107), planet kind weights above 0 |
| `index.ts` | `CONTENT`, and `CONTENT_FIELDS`, every `<registry>.<field>` a system may list in its contract's `content`; the pipeline rejects any other (MOD-11) |

Content is as pure as the sim: ESLint forbids it browser and Node APIs, `Math.random` and imports from anywhere else in the game (sim and config included), and `tsconfig.sim.json` type-checks it with no DOM types. Nothing reads the registries yet: PH4.2's generation is the first reader. Numbers that differ per entry (a ring's distances) are content; scales that tune every entry at once (the world's px per screen) are tuning values (STD-02), added with their first reader.

## Adding a species (checklist)

1. Design: add a row to [species-and-trust.md](../design/species-and-trust.md) with trait, toughness, trust unlock and ring. Confirm it serves a pillar and needs no new control.
2. Data: add the entry to `content/species.ts` and its strings.
3. If the trait is a new behavior: add the sim module and tests first (CNT-04).
4. Visuals: shape or motion signature that reads without color (ACC-03).
5. Tests: validation passes, determinism hash updated intentionally, a unit test for the trait.
6. Docs: [DECISIONS.md](../DECISIONS.md) line, [CHANGELOG.md](../CHANGELOG.md), [glossary.md](../glossary.md) if it introduces a word.

## Adding a ring, planet kind or monster

Same checklist, using [world.md](../design/world.md). A ring brings exactly one new encounter: odd rings a species, even rings a monster (WLD-01, DEC-0107). New rings only affect chunks the player has never visited (GEN-05).
