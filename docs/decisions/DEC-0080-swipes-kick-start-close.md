---
id: DEC-0080
title: Swipes give a small kick, and play starts close in
status: Accepted
date: 2026-12-15
deciders: [Project owner]
supersedes: [DEC-0065, DEC-0069]
affects: [AGENTS.md, docs/design/controls.md, docs/design/tuning-reference.md, docs/technical/simulation.md, docs/technical/modularity.md, docs/technical/architecture.md, docs/open-questions.md, docs/roadmap/phases.md, src/config/tuning.ts, src/sim/motion.ts, src/sim/steering, src/sim/heading.ts, src/sim/input-apply, src/sim/state.ts, src/sim/commands.ts, src/sim/queries, src/app/play.ts, src/render/camera.ts, src/render/play-scene.ts, src/main.ts]
---

# DEC-0080: Swipes give a small kick, and play starts close in

## Context

Since DEC-0065 a swipe in Lead added thrust that stayed on (25 px/s² for a full swipe, at most 125 px/s²), so the leader kept speeding up until its top speed, 420 px/s; a tap turned the thrust off (DEC-0069). On 2026-12-15, after calling phase 1 finished, the owner asked for something different:

> I want each swipe to give you a tiny instantaneous bit of thrust, but then stop speeding up. Just a tiny bit though so it would take about 200 swipes to get to max speed.

and, because a new game will start with just your one spark:

> I want to start zoomed in a lot, so I want you to make about double the max zoom in.

They also asked for a way to come to a stop (a stop button, or a long swipe back). That is UI, so it gets a mockup first and its own decision.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Keep thrust that stays on, with a much smaller thrust | No change to the engine | Still speeds up on its own, which the owner no longer wants |
| **Each swipe adds a small speed at once, and nothing more** | Exactly what was asked; simple; the speed you have is the sum of your swipes | Turning or slowing at speed takes as many swipes as getting there; planets' pull is far stronger than a swipe (below) |

## Decision

**A swipe is a small kick.** Each swipe adds `lead.kick` × its strength to the leader's speed at once, along the swipe, and then nothing more: the leader coasts at its new speed (no friction in space, DEC-0040). `lead.kick` is 2.1 px/s, so about **200 full swipes** take you from rest to the top speed, 420 px/s. The swipe's length still sets its strength (CTL-14, DEC-0038), swipes still add up, and a swipe back takes speed off. A push in Send still puts you back in Lead.

- **No engine is left on.** The burn (the thrust left on, saved state) is gone, and so are `lead.thrust` and `lead.maxThrust`. Supersedes DEC-0065.
- **A single tap in Lead does nothing again.** The `cut` command (DEC-0069) is removed; there is no thrust left to cut. Supersedes DEC-0069. Stopping is designed separately (mockup first).
- **Orbits (CTL-20):** the orbit used to catch the leader only with no thrust on, which is now always. Instead a push lets the orbit go for `lead.orbitRelease` (2 s); after that with no push, it catches a slow leader again. How long is left is new saved state, `orbitFree`, written only by Steering. The heading line counts it down the same way, so it still shows exactly where the leader goes.
- **Zoom:** the closest zoom, `camera.zoomMax`, doubles from 2.2 to 4.4, and **play starts there**: a new `camera.zoomStart`, 4.4. Pinch out as before.
- Debug builds now apply saved tuning panel edits when the game boots, before the world and the camera are made, so an edit to `camera.zoomStart` (or the spark count) takes effect on reload. Before, they were applied a moment later, too late for anything read once at the start.

Every new number is on the tuning panel.

## Consequences

- **Planets are much stronger than a swipe.** A planet's pull is about 80 px/s² at the surface of a 60 px planet, and the orbit's speed about 55 px/s; a swipe adds 2.1 px/s. Near a planet you can't climb out by swiping at these numbers: once an orbit catches you, leaving takes dozens of swipes in quick succession or a bigger `lead.kick`. The owner is told and will decide after trying it (with the stop control's mockup).
- Turning at speed takes as many swipes as reaching that speed. The stop control and Send (which flies you at the safe speed) cover most of that.
- Tests that need the leader at a speed keep giving it one directly (`tests/support/space.ts`), as before.
- **Saves:** none exist yet; the burn is replaced by `orbitFree` in the state.
- With 1,000 sparks at the start, the closest zoom shows them large; the game will start with one spark later.
