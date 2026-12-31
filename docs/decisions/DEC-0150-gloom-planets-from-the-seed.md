---
id: DEC-0150
title: PH5.2 builds Gloom planets from the seed in an optional Gloom system, their shades worked out from play time, with a gloom save section (schema 5)
status: Accepted
date: 2026-12-30
deciders: [Lead developer]
supersedes: []
affects: [src/sim/gloom, src/sim/state.ts, src/save/schema.ts, src/render/gloom-layer.ts, src/render/shaders/shroud.frag, src/config/tuning.ts, docs/design/gloom.md, docs/technical/modularity.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/design/tuning-reference.md]
---

# DEC-0150: Gloom planets from the seed, shades from play time

## Context

PH5.2 puts the Gloom's planets into the game: some planets start Gloom-held from the seed, more and stronger farther out; each makes shades up to a limit; its smoke shows how many it holds; some also keep Held sparks; saved (GLM-30, GLM-11, GLM-39). The world is huge and played for months (DEC-0079), and gloom.md's plan for how it scales says a Gloom planet far from everything of yours is only a count of shades and when it last filled, brought up to date when next needed. The fight, attacking and taking planets come in PH5.3 to PH5.5, so this step must leave room for them without building them.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A: every Gloom planet's shades as state, refilled each step | Simple to read | Grows with the world explored; a step would touch every planet seen (DEC-0079) |
| B: which planets, their limits and Held from the seed; only planets whose shades changed kept, each as shades then and the tick then; shades now worked out when asked | Nothing per step; the save holds only planets fought over | Each question about a planet works out its Gloom again (a few numbers) |
| C: as B, but the shades shown as sim entities now | Ready for the fight | Out of scope for PH5.2; the fight (PH5.3) decides how shades move |

## Decision

Option B, as a new optional **Gloom** system, last in the step:

- **Which planets** (`sim/gloom/sites.ts`): each ring planet but the start planet, and none within `gloom.homeClear` (2) screens of home, is Gloom-held by its ring's chance from its own seeded stream (`gloom.chance1` to `chance3`: 15%, 35%, 50%). A full one holds `gloom.shadesN` shades per 100 px of its radius (14, 16, 20; ±15%), up to 64, each with its ring's light (`gloom.lightN`: 30, 45, 60, as a spark's). Past `gloom.farFrom` (15 screens, the end of ring 3) more are held (+1% a screen, up to 75%) and their shades are more and stronger (+5% a screen). 30% of Gloom planets also keep Held, about 10 per 100 px of radius (up to 32). Rock-field rocks are never held. Measured over seeds: about one ring 2 planet in three is held, with about 7 shades; in ring 3 about half, with about 13; past it most, with 17 to 25.
- **Shades** (`shadesAt`): a planet not in `gloom.planets` holds its full limit. One that has changed is kept as the shades it held and the tick then, and makes one more every `gloom.refill` (30) seconds of play, up to its limit; play time only passes while the game is open (NO-06). For now only the debug Thin the Gloom (`debugGloom`) changes one.
- **Queries** give the Gloom planets in a box, and the one nearest a point, with the shades each holds now; with the Gloom switched off, none (MOD-07).
- **The look** (`render/gloom-layer.ts`): the approved smoke (UI-025 rev 4, `shroud.frag`), its cover `gloom.thinnest` (0.6) with one shade left up to full from `gloom.fullCover` (24) shades; below about 0.6 the smoke barely shows in the game, and a Gloom planet must read at a glance (GLM-22). The shades' ring (UI-023 rev 2) and the Held's (UI-026) are drawn from the counts: not sim entities until the fight needs them.
- **Save:** a `gloom` section, version 1: the changed planets as `[id, shades, tick]`. Schema 5. An older save loads without it, every Gloom planet full.

## Consequences

- A step costs nothing for the Gloom but its commands; a query costs the planets in its box. The save grows only with the planets fought over.
- Which planets are held moves with the seed and the `gloom` numbers that place them (not live on the panel); a changed refill or smoke number is live.
- PH5.3 to PH5.5 add the fight, freeing and taking to this system and contract; a freed or taken planet will need its own record in `gloom.planets` (a later section version).
- Pillars: the Gloom is always the enemy (GLM-36); strength is shown by smoke and ring, never a number (NO-09).

## Follow-up

- [x] Docs updated: gloom.md, modularity.md, simulation.md, save-system.md, tuning-reference.md, phases.md
- [x] Changelog line added
- [x] Tests: `tests/unit/ph5-2-gloom.test.ts`, `tests/e2e/ph5-2-gloom.spec.ts`, golden save `tests/saves/v5.json`
