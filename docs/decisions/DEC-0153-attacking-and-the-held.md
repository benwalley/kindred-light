---
id: DEC-0153
title: PH5.4 builds attacking from the planet card, defenders, freeing and the Held's choice in the Gloom system, other planets you hold in Home, with schema 7
status: Accepted
date: 2026-12-30
deciders: [Lead developer]
supersedes: []
affects: [src/sim/gloom, src/sim/home, src/sim/groups/system.ts, src/sim/integrate/system.ts, src/sim/state.ts, src/sim/events.ts, src/sim/commands.ts, src/sim/queries/index.ts, src/save/schema.ts, src/render/planet-card.ts, src/render/gloom-layer.ts, src/render/home-layer.ts, src/render/play-scene.ts, src/app/play.ts, src/debug/debug-tools.ts, src/config/tuning.ts, docs/design/gloom.md, docs/design/outposts.md, docs/technical/modularity.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/design/tuning-reference.md]
---

# DEC-0153: Attacking a Gloom planet, freeing it and the Held's choice

## Context

PH5.4 is attacking a Gloom planet from its planet card and freeing it when its last shade is gone (GLM-10, GLM-33); a freed planet with only shades is empty again, yours to settle (GLM-16); one with Held sparks, who never fight (GLM-40), asks on the card whether to take it, leave them or give them light (GLM-41, GLM-42, DEC-0135). The look is approved in mockup UI-026 rev 3 (DEC-0149), and so is its rule that the card never says how strong the Gloom is (DEC-0146). The owner chose to build holding any planet now, and that the Held who join you on Take it are plain sparks until Bound sparks come (DEC-0152). Defenders come out to meet attackers (GLM-44, DEC-0137). Systems must stay independent (modularity.md) and nothing may grow with the world (DEC-0079).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A: the attack is a Groups command that moves (and splits off) the attackers and emits `Attacking`; Gloom answers with a defending swarm and owns freeing and the Held; Home settles any planet | Each piece of state keeps one writer (MOD-02); with the Gloom off an attack is just a move | The UI works out which groups are fighting from where they stand |
| B: a new Attack system that owns attacks as records | Attacks are explicit state | A fourth system writing the same groups and shades; more coupling, more to save |
| C: other planets you hold as a second copy of Home's code | Home untouched | Two copies of the same rules to keep in step |

## Decision

Option A:

- **Attacking** (`attack` command, Groups): the planet card's Attack with n sends the `n` brightest sparks of the group (its leader stays with the rest) to stand `gloom.post` (24 px) plus `gloom.duel` beyond the surface on the side they come from; with all of them, the whole group goes. The rest go `gloom.alert` / 2 off the surface, behind the attackers, if not there yet. Groups emits `Attacking` (the attackers' slot, the planet, how many).
- **Defenders** (Gloom, `swarms.ts`): a planet attacked sends its whole ring out as a defending swarm (`SwarmKind.defend`), which isn't counted in the swarm caps and never gives up while attackers are within `gloom.alert` (300 px) of the surface or heading there. Its shades stand in a line, up to three rows, off the surface between the planet and the attackers, leaning out and in as they fight (UI-026 rev 3). With no attackers near or coming, they go home and rejoin the ring (Pull back).
- **Freed** (GLM-33): with the ring empty and no defender left, the planet is freed (`GloomFreed`, with its Held): it never fills again and isn't the Gloom's any more. With no Held it is nobody's, so it can be settled (GLM-16).
- **Who a planet belongs to** (`gloomStatus`, `sim/gloom/status.ts`): the Gloom's, its Held's (freed, Held living there) or nobody's, worked out from the seed and the few planets that changed. Systems can't see which others are switched on, so Gloom stamps the tick it last ran (`gloom.ranAt`): with the Gloom off, every planet is nobody's (MOD-07).
- **The Held** (Gloom, `held.ts`): `held` `leave` (only before a choice) leaves them dim, brightening by `gloom.heldBrighten` (0.02) a minute up to full; `give` takes up to the amount from your sparks within `gloom.giveReach` (200 px), the fullest first, each keeping `gloom.giveKeep` (15) (`LightDelta`, `HeldGiven`); they brighten by what was given over their number × `gloom.giveWorth` (80). How bright they are is kept as a value and a tick, so it costs nothing while time passes. `held` `take` marks them taken; Home makes the planet yours at once, settled, with a third of them (at least one) budding on it as plain sparks (DEC-0152).
- **Other planets you hold** (Home): `holds`, by planet ID, each a `Hold` (as home, with the planet's place and size). The planet card puts sparks on any planet nobody holds; it holds `home.holds` × its radius over the start planet's. A planet left empty and unsettled is dropped. Integrate sets a spark taken off at its own planet's ring.
- **The card** (`planet-card.ts`, `play.ts`): on a Gloom planet, an attack section in place of putting on; on a freed planet's Held, Take it, Leave them and Give them light; it opens itself on the Held 1.6 s after they are freed. In Lead a Gloom or Held planet's card opens within `gloom.alert` of it, so you attack without flying into its ring. A group counts as fighting there while it stands where attackers stand.
- **Save:** schema 7: `home` 2 adds `holds`; `gloom` 3 adds each changed planet's freed, choice and brightness, the tick Gloom last ran and the defenders' side. Older saves load with nothing freed and no other planet held.
- **Render:** freed planets lose their smoke and shades; the Held brighten with their light; given light flies down to them as warm motes; planets you hold turn gold like home. A "Freed" notice for now; the freeing moment is PH5.7.
- **Debug:** the tuning panel's Jump to the Held goes to the nearest Gloom planet with Held.

## Consequences

- A step costs the defend swarms in the fixed swarm room (one tally over the groups each), and `holds` as many planets as you hold: a planet you hold buds, as home does. Holding grows with what the player chooses to settle, not with the world explored; if a save ever holds hundreds, holds far from any group could tend more cheaply (DEC-0079).
- The UI's "fighting here" is worked out from where groups stand, so a group passing through the stand point briefly counts.
- A beacon beside a Gloom planet takes light from a group that stops to attack, as it does from any group stopped beside it (WLD-10).
- Held planets brighten from a stored value and tick, so nothing changes while the game is closed (NO-06).

## Follow-up

- [x] Docs updated: gloom.md, outposts.md, simulation.md, modularity.md, save-system.md, tuning-reference.md, phases.md
- [x] Changelog line added
- [x] Tests: `tests/unit/ph5-4-attack.test.ts`, `tests/e2e/ph5-4-attack.spec.ts`, golden save `tests/saves/v7.json`
