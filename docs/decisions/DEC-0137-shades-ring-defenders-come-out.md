---
id: DEC-0137
title: Shades ring their planet as your sparks ring yours; defenders come out to meet attackers; longer fights that show who is winning
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: []
affects: [docs/design/gloom.md, docs/design/flock-and-light.md, docs/design/ui-mockups.md, docs/roadmap/phases.md]
---

# DEC-0137: Shades ring their planet as your sparks ring yours; defenders come out to meet attackers; longer fights that show who is winning

## Context

On 2026-12-30 the owner tried mockup UI-022 rev 2 (the Gloom and the fight, PH5.1, DEC-0136). In rev 2 a Gloom planet's shades drifted inside its smoke and rose to meet sparks one by one; the fights mixed both sides into one tangle. The owner said:

> You're getting closer, but not quite. Let's mock up each piece individually. Shades. Fight, and Smoke.
>
> Also, the shades should orbit a planet they take exactly like we orbit our planets, and the taken should also orbit but even closer to the planet and very slowly.
>
> Any time an attacking force gets close to a planet the defenders should come out and fight rather than waiting to get attacked.
>
> Fights should take even longer and be more obvious who's winning. So the defenders should stay closer to the planet for instance
>
> So you'll mockup up one thing and we'll revise till it's perfect then move to the next

## Decision

1. **Shades ring their planet** the way your sparks ring yours (OUT-02, DEC-0119): one ring just above its surface, evenly spaced, the ring slowly turning, each shade with a tiny drift of its own. The **Held** (GLM-39) ring it too, even closer to the planet and turning very slowly.
2. **Defenders come out:** whenever an attacking force comes near a planet, its defenders come out to meet it and fight, rather than waiting to be attacked. This holds both ways: a Gloom planet's shades against your sparks, and your planet's sparks and guards against a swarm (GLM-37).
3. **Defenders stay close to their planet** while they fight, so the two sides stay apart, the defenders between the planet and the attackers.
4. **Fights take longer** than DEC-0136's several seconds, and **it is plain who is winning**. How it shows is for the fight mockup to find.
5. **One piece at a time:** UI-022 is split into three mockups, each revised until the owner is happy before the next starts: the shades (UI-023), then the fight, then the smoke.

## Consequences

- A Gloom planet reads at a glance like one of yours: a ring of dark sparks instead of gold ones, and how full the ring is shows how strong it is (GLM-11).
- A fight becomes two lines facing each other at the planet's edge, which makes it easier to see which side is winning and easier to judge when to reinforce or pull back.
- **Performance (DEC-0079):** a ring is drawn from a count, an angle and a turn, as home's is; a far Gloom planet stays a count. Defenders look for attackers near their own planet through the spatial index.
- **Save:** nothing new; a planet's ring is its count of shades (and of Held).
- **Code:** nothing built yet.

## Follow-up

- [x] Docs updated: gloom (GLM-10, GLM-37, GLM-43, GLM-44, Look), flock-and-light (LGT-33), ui-mockups, phases (PH5.1)
- [x] Changelog line added
- [ ] Mockup UI-023, the shades
- [ ] Then the fight, then the smoke
