---
id: DEC-0136
title: Fights take time; sparks and shades drain each other, and the Gloom looks like dark sparks and smoke
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/design/gloom.md, docs/design/ui-mockups.md, docs/glossary.md]
---

# DEC-0136: Fights take time; sparks and shades drain each other, and the Gloom looks like dark sparks and smoke

## Context

On 2026-12-30 the owner tried mockup UI-022 rev 1 (the Gloom and the fight, PH5.1). In rev 1 a spark that met a shade wiped it out at once and dimmed (DEC-0134, LGT-33). The owner said:

> Fights should be slower. When two things fight, there should be something like electricity between them as they drain each other's light and then pop with a little puff of light (slightly similar to expanding light) as one goes out. It should be slow enough that you could send more reinforcements or retreat. There can be multiple sparks or gloom attacking a single one if there is an outnumbering.
>
> The shades should look the same as sparks except be dark instead of light. So maybe a purple core with blackness around.
>
> The shadow should be more like the planet just being covered in dark smoke. But review how the background and expanding light look cool. That's the vibe.

## Decision

1. **A fight takes time and drains both ways** (replaces DEC-0134 point 5 and LGT-33). A spark and a shade that come within reach lock together, and each drains the other's light while they stay close. A shade holds light as a spark does (its strength; more farther out). The one whose light runs out goes out, with a small puff of light like a little wave of energy (WLD-13).
2. **Outnumbering:** several sparks can drain one shade at once, and several shades one spark, so the bigger side wins sooner and loses less.
3. **Slow enough to choose** (lengthened by DEC-0137, which also has defenders come out to meet attackers): a fight of one against one lasts several seconds, so you can send more sparks or pull back. Moving out of reach ends a fight.
4. *(Amended by [DEC-0139](../DECISIONS.md): two beams of light meeting in a bright knot, and the loser goes out in a tiny pop.)* **It shows as electricity** between the two while they drain each other. This amends GLM-23: the fight is still light and dark draining each other, never weapons.
5. **The look, for UI-022 rev 2:** a shade looks like a spark, but dark: a purple core with blackness round it. A Gloom planet's shadow is dark smoke covering it, in the same spirit as the space behind (UI-015) and the wave of energy (UI-019).
6. Worth (species, age and veteran status, upgrades; LGT-31) scales how fast a spark drains a shade; it is 1 until those are built. The numbers are tuning values, set by feel in the mockup and in PH5.3.

## Consequences

- Fights become a thing you watch and act on: reinforce, retreat, or bring more. The planet card's bar (LGT-32) compares light on both sides, not counts.
- **Performance (DEC-0079):** a fight links nearby sparks and shades found through the spatial index; each link costs a little per step while it lasts; nothing grows with the world.
- **Save:** shades now carry light; when PH5.2 builds the Gloom's save section it holds each Gloom planet's shades as a count and their strength, and a swarm's shades as a count and light.
- **Code:** nothing built yet.

## Follow-up

- [x] Docs updated: flock-and-light (LGT-33), gloom (GLM-11, GLM-23, GLM-32, Look), glossary (Shade), ui-mockups
- [x] Changelog line added
- [ ] Mockup UI-022 rev 2
