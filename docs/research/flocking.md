---
title: "Research: bird flocking physics"
status: review
owner: Lead developer
last_updated: 2026-12-13
decisions: [DEC-0013, DEC-0016, DEC-0048, DEC-0049, DEC-0050, DEC-0051, DEC-0052, DEC-0053, DEC-0054]
---

# Research: bird flocking physics

What real flocks (especially starling murmurations) and the classic models tell us, and what Kindred Light should borrow to make the flock look alive without hurting control or fairness. The design that comes out of this is in [flock-and-light.md](../design/flock-and-light.md#how-the-flock-moves-together-murmuration); the code structure is in [simulation.md](../technical/simulation.md#movement-and-flocking-models).

## Summary

1. **Use a fixed number of neighbors, not a radius.** Real starlings respond to about 6–7 nearest neighbors whatever the distance. This keeps a stretched flock together and suits ours, which stretches across rocks and bunches on landing.
2. **Give heading inertia so turns travel as waves.** In real flocks a turn starts with a few birds and sweeps across the group like a sound wave. That needs each bird to have turning momentum, not just a direction.
3. **Make the wave visible as light.** Agitation waves in murmurations are waves of *orientation*: birds roll, and the change in visible wing area makes a dark band sweep across the flock. Our version: a spark brightens and stretches while it turns, so a turn becomes a **ripple of light** across the flock. This is the "cool looking" core and fits the game's identity.
4. **Keep the physics honest by making flocking momentum-neutral.** Flocking forces only rearrange sparks *relative to each other*; their sum is removed within each group, so a group's center moves exactly as its sparks' pulls dictate. The swipe stays predictable and the preview path stays truthful (CTL-04, PRG-06).
5. **Let the shape change with state.** The same rules with different weights give a swirling mill, a loose swarm, or a tight parallel stream. We can map these to floating, resting and falling.
6. **Aim for "marginal opacity".** Real flocks settle at a density where you can still see a fair amount of sky through them. As a target, our flock's glow should cover roughly a third of its area: dense enough to bloom, open enough to read individual sparks.

## Findings

| Finding | Source | Use in Kindred Light |
|---|---|---|
| Three local rules (separation, alignment, cohesion) produce convincing flocks. | [Reynolds, Boids (1987)](https://www.red3d.com/cwr/boids/) | Baseline "Crowd" model; the original plan's FLK-01. |
| Particles at constant speed that copy their neighbors' average heading plus noise switch from disorder to collective motion as noise drops. | [Vicsek et al., PRL 1995](https://arxiv.org/abs/cond-mat/0611743) | A small, tunable **heading noise** keeps the flock shimmering instead of frozen. Turning it down makes the flock look calmer and more disciplined. |
| Repulsion, orientation and attraction zones produce swarm, torus (milling around an empty core), and parallel groups depending on the width of the orientation zone. The current state also depends on recent history ("collective memory"). | [Couzin et al., J. Theor. Biol. 2002](https://www.cs.princeton.edu/courses/archive/fall24/cos597C/bib/couzinKJRF.pdf) | Map states to play: **floating → mill/torus** (a slow living swirl), **resting → loose swarm**, **falling hard → parallel stream**. Blend weights over time so history shows. |
| Starlings interact with a fixed number of neighbors (six to seven), not all neighbors within a distance. This keeps cohesion when density changes. | [Ballerini et al., PNAS 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121) | **Topological neighbors** (k nearest, start k = 7). A flock spread across a rock field stays one flock instead of breaking into clumps. |
| Six or seven neighbors is the best trade-off between cohesion and individual effort, and the best number depends on flock thickness, not size. | [Young et al., PLoS Comput. Biol. 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3561045) | k is a tuning value; our flock is effectively 2D, so test 5–8. |
| Velocity correlations span the whole flock regardless of its size (scale-free), and flocks are highly ordered (polarization about 0.96), poised to respond strongly to disturbances. | [Cavagna et al., PNAS 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2900681) | A disturbance at one edge (an impact, the Gloom) should visibly travel through the **whole** flock, not just nearby sparks. |
| Turns start with a few birds and spread through the flock linearly and almost undamped, at about 20–40 m/s. Modeling this requires **behavioral inertia** (turning momentum). | [Attanasi et al., Nature Physics 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4173114) | Each spark has a heading plus a turn rate (a "spin" that alignment pushes on). This turns a swipe into a wave across the flock. |
| Waves of agitation in murmurations are orientation waves made by zigzag (skitter) motion; they likely show up because a rolling bird changes its visible wing area. Waves damp over time. | [Hemelrijk et al. 2015](https://link.springer.com/doi/10.1007/s00265-015-1891-3), [Storms et al. 2019](https://link.springer.com/10.1007/s00265-019-2734-4) | **Light waves:** a spark's brightness and stretch follow its turn rate, so orientation waves read as waves of light. Damp them with a tunable falloff. Danger nearby (the Gloom) can trigger a small agitation wave as a telegraph. |
| Large flocks self-organize to "marginal opacity": an observer sees a substantial fraction of sky through the flock (about 0.3–0.4 in measured starling flocks). Birds respond to the flock's projection as well as to nearest neighbors. | [Pearce et al., PNAS 2014](https://arxiv.org/pdf/1407.2414) | A **density target** for tuning separation and spark glow size: glow coverage about 30–40% of the flock's area. A weak long-range pull toward the flock's visible gaps can keep big flocks from clumping. |

## What we must not break

| Constraint | From | How the model respects it |
|---|---|---|
| One gesture moves the flock predictably | P1, CTL-04 | Flocking is momentum-neutral within each group; the preview follows the held sparks, which glow while the finger is down, so you see what you are moving. |
| Losses must feel caused by the player | PRG-06, LGT-07 | Each spark's speed relative to the flock's mean is capped, and flocking fades out near surfaces, so a landing's impact speed is set by the player's swipe, not by a random swirl. |
| Gravity still rules | FLK-02 | Each spark's pull and collisions dominate where groups go. The murmuration lives in the flock's shape, shimmer and waves; the stream in how it travels straight (DEC-0016). |
| Performance budget | PERF-01, PERF-03 | k-nearest via the spatial hash is about O(N·k). 300 sparks × 7 neighbors is cheap; 1,000 needs measuring. |
| Determinism | SIM-02 | Heading noise uses the seeded `rng.stream("flock")`. |

## Open questions to answer with the mockup and in PH1

- Does the light-wave effect read on a phone at 100–300 sparks, or does it need more sparks to look like a murmuration?
- How strong can internal motion be before players feel the flock "doesn't do what I swiped"?
- Should a swipe's turn spread as a visible wave starting from the side the swipe began (a nice touch), or only show through orientation?
- Does milling while floating feel alive or distracting?

## What the owner chose (DEC-0016)

After seeing mockup UI-001 rev 1 and rev 2, the owner asked for a much slower flock that keeps the murmuration, forms a dense stream when travelling straight, and is pulled from where the swipe starts rather than all at once, with a longer hold grabbing more. This research answers the last open question above: yes, a swipe's effect starts from the side it began, and goes further than a visible wave; it is a real pull on those sparks first.

| Idea | From | Used as |
|---|---|---|
| Information spreads through the flock by neighbors | Attanasi 2014, Cavagna 2010 | The pull spreads through touching sparks (FLK-42), so a strong small grab can outrun it and tear part of the flock away (FLK-45) |
| Flocks switch between swarm, mill and parallel states | Couzin 2002 | Murmuration while turning or floating, stream after steady straight travel (FLK-34, FLK-60) |
| Path and leader following | [Reynolds 1999](https://www.red3d.com/cwr/steer/) | Streaming sparks follow the nearest spark ahead, so the stream follows its own path (FLK-61, FLK-62) |

## Murmuration model rules (kept as an alternative)

The murmuration rules FLK-30 to FLK-36 are now part of the default flock ([flock-and-light.md](../design/flock-and-light.md#how-the-flock-moves-together-murmuration)). They can still run alone under uniform gravity as the `murmurationOnly` model with the `uniform` grab, which is what UI-001 rev 1 showed. The lead-from-the-front stream from rev 2 is kept as `leadStream` ([simulation.md](../technical/simulation.md#movement-and-flocking-models)).

## Thousands of sparks, and a look of its own (DEC-0048, DEC-0049)

The owner asked for thousands of sparks, allowed sparks to cross (a 2D view of 3D), and found the PH1.11 flock not beautiful enough: it turned in place at rest and drew a single line when flying. Measured on a desktop, `blend` costs 0.9 ms a step at 1,000 sparks and 3.0 ms at 3,000, mostly the k-nearest search and separation. With crossing allowed, neither is needed. Mockup UI-004 rev 1 tried a model of our own, `currents`, built from these ideas:

| Idea | From | Used as |
|---|---|---|
| Velocity on a grid instead of between pairs | Particle-in-cell fluid methods; Eulerian fields | One coarse grid round the flock each step; each spark reads its cell for alignment, spreading and glow crowding. Cost grows with N, not N·k |
| Curl noise: the curl of a potential is divergence-free | [Bridson, Hourihan and Nordenstam 2007](https://history.siggraph.org/?p=115355) | Turbulence from four moving plane waves: swirls without the sinks where plain noise bunches particles |
| Swarm, torus (mill) and parallel states from the same rules | [Couzin et al. 2002](https://www.cs.princeton.edu/courses/archive/fall24/cos597C/bib/couzinKJRF.pdf) | At rest: wandering vortices that sparks spiral into and are flung out of, so groups mill, merge and stream between each other. Flying: a parallel stream |
| A 2D view of 3D motion | The owner (DEC-0048) | The stream is a helix round the trail seen from the side; depth shows as size and brightness, so strands cross over each other |

Measured in the mockup on a desktop: 0.09 ms a step at 1,000 sparks and 0.2 to 0.45 ms at 4,000, about 10× cheaper than `blend` at the same count.

The owner turned rev 1 down (DEC-0049): its vortices and helix read as set shapes, and it switched between them at a speed. They asked for one way of following at every speed, not direct, natural and mesmerising. Rev 2, `following` (DEC-0050), keeps the grid, curl noise and crossing, and drops the shapes:

| Idea | From | Used as |
|---|---|---|
| Birds follow a hierarchy of who follows whom, with short delays | [Nagy, Ákos, Biro and Vicsek 2010](https://www.nature.com/articles/nature08891), pigeon flocks | Each spark follows one spark a little ahead of it in the order; the first few follow you. Turns ripple back down the chains, and the flock lags, bends and branches on its own |
| Chains of followers amplify errors unless each also hears the leader | String stability in vehicle convoys (cooperative adaptive cruise control) | Half of a spark's wanted velocity is yours, and the pull to its place is capped. Without both, measured in the mockup, chains frayed at speed and whole branches were flung out at rest |
| Birds can't hover | Real flocks over a roost | At rest sparks keep a cruising speed and the few who follow you wander round you, so the flock weaves instead of standing or turning in place |

Measured in the mockup on a desktop: 0.1 ms a step at 1,000 sparks, 0.33 ms at 4,000.

The owner turned rev 2 down too (DEC-0050): following other sparks made groups fall behind and surge ahead together. What they want is "excited children following a parent": mostly a line, varying side to side, individuals lagging and running to catch up, occasional flares and a light touch of spirals, "a mix of school of fish and smoke trail with a hint of embers". Rev 3, `trail` (DEC-0051), drops spark-to-spark following altogether: each spark relates only to your path, with its own weave and its own moments, so variety is individual and never collective. Places along the path are measured in distance, not time, so the line keeps its shape at every speed; at rest its head drifts round you and the line curls like smoke. 0.09 ms a step at 1,000 sparks, 0.31 ms at 4,000.

## Starting over: four ways to follow (UI-004 rev 6)

The owner turned down revs 3 to 5 and asked to start over (2026-12-13): natural, beautiful and interesting to just watch; everything following the leader, with fewer direction changes than a starling murmuration; some spiralling but not obvious; overlap is fine, but never a narrow stream. Five revisions each tried one idea in turn, so rev 6 is a study: four ideas, each from a different kind of real group, on one page with the same look, the same autopilot route and the same six sliders, to find the direction before tuning one.

| Model | From | How it follows | Where the life comes from |
|---|---|---|---|
| Swarm | Midge and gnat swarms: each insect is held to the swarm as if by a spring, and the swarm keeps a steady size while every insect moves ([Kelley and Ouellette 2013](https://www.nature.com/articles/srep01073)) | Each spark is pulled loosely, harder the further out it is, to where you were a moment ago; each has its own delay, so moving draws the cloud out behind you as a teardrop | Shared curl-noise turbulence in the flock's frame (patches move together), a little wander of its own, and a slow turn about a tilted axis |
| Orbits | Clouds of bodies on tilted orbits: a 2D view of 3D motion (DEC-0048), and inner orbits turning faster, as in a galaxy | Groups of about 25 sparks share a tilted orbit round where you were a moment ago and travel along it as an arc | The arcs cross and shear slowly; their planes drift; depth shows as size and brightness |
| Wake | A body moving through a fluid sheds eddies left and right behind it (a Kármán vortex street) | Each spark keeps a loose place in a disc round where you were a moment ago | Eddies shed as you move, drifting back along your path, wind the cloud's edges into curls; at rest a few slow eddies stir round you |
| School | Fish schools: swarm, mill and parallel groups from the same rules ([Couzin et al. 2002](https://www.cs.princeton.edu/courses/archive/fall24/cos597C/bib/couzinKJRF.pdf)) | Each spark swims with its neighbours' heading (read from the coarse grid), moves out of crowds, and steers to where you were a moment ago, with a limited turn rate and a minimum speed | It never stops, so at rest the school circles you in a mill; flying, it is one body that bends round turns |

All four keep DEC-0048: no pairwise neighbour search (the school reads the coarse grid, the rest need no neighbours), sparks may cross, and the cost grows with N. Measured in the headless check browser (software rendering, so slower than a phone's GPU path but the same JavaScript): about 0.06 to 0.3 ms a step at 1,000 sparks, at 60 steps a second.

The owner chose **Orbits** (DEC-0054), asking for a wedge with its point just behind the leader that no spark passes in steady flight, a tail that grows with speed but stays short, slower patterns, Swarm's turbulence, and a vague touch of School's clumping. Rev 7 places each orbiting group's centre a set distance back along the recorded path (as the `follow` stream did, but by distance, so the length is capped), sizes its orbit by the wedge's width there, squashes orbits along the path, and holds targets and sparks behind a line just behind the leader. School's alignment comes in as a small blend towards the grid cell's mean velocity, which makes neighbours move together without a neighbour search.

