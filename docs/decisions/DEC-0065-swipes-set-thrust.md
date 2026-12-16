---
id: DEC-0065
title: Swipes set the engine's thrust, which stays on
status: Superseded by DEC-0080
date: 2026-12-13
deciders: [Project owner]
supersedes: []
affects: [docs/design/controls.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/technical/simulation.md, docs/technical/rendering.md, docs/open-questions.md, AGENTS.md, src/config/tuning.ts, src/sim/motion.ts, src/sim/steering, src/render/play-scene.ts, src/render/hud.ts]
---

# DEC-0065: Swipes set the engine's thrust, which stays on

> **Superseded by [DEC-0080](DEC-0080-swipes-kick-start-close.md)** (2026-12-15): each swipe is now a small kick to the speed, and nothing stays on.

## Context

Since DEC-0046 a swipe in Lead added a speed (`lead.thrust`, 100 px/s for a full swipe since DEC-0058) to a **burn** that the leader's engine spent at `lead.acceleration` (60 px/s²): each push built up over a couple of seconds, then the engine went quiet and the leader coasted. On 2026-12-13 the owner asked for something different:

> Instead of swipes working the way they currently do, I want them to adjust the thrust. So each one adds a little thrust in the direction you swipe. So if you have thrust going, you'll continually accelerate in the given direction until you hit your max speed. If you do a bunch of swipes in a row, you'll accelerate faster and if you swipe backward you'll decelerate.

Mockup **UI-005** (<https://claude.ai/artifact/8ZAG23DYbgdSgRUDQ3dWGA>, `prototypes/thrust-mockup.html`) showed it on the Orbits flock, with two ways a swipe against your thrust could work and three ways to show the thrust. The owner chose:

- a swipe against your thrust **takes some off** (it adds like any other swipe), not "cuts it at once";
- **no thrust display for now**;
- **drop the speed ring's gold "where you're headed" mark** (DEC-0058), which means little once the thrust stays on, because any thrust heads you for top speed.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A swipe against the thrust takes some off (chosen) | Exactly "each one adds a little thrust in the direction you swipe"; one simple rule | With a lot of thrust on, the first swipes back only weaken it before you slow |
| A swipe against the thrust cuts it at once, then the next one brakes | Coasting and slowing are quick from any thrust | A second rule to learn; not what the owner described |

## Decision

A swipe adds thrust, `lead.thrust` × its strength (25 px/s² for a full swipe; strength still from the swipe's length, DEC-0038), along the swipe to the thrust the leader's engine has on. **The thrust stays on:** the leader keeps speeding up along it until `lead.topSpeed` (420 px/s) and stays there. Swipes add up as vectors: several in a row speed you up faster, a swipe across turns the thrust, and swiping back takes thrust off and, past zero, slows you. The engine holds at most `lead.maxThrust` (125 px/s², five full swipes). After a swipe that leaves less thrust than it found, thrust under a third of a full swipe is cut to zero, so two equal and opposite swipes leave you coasting. There is still no friction (DEC-0040).

## Consequences

- **Steering:** the saved `burn` now holds the thrust on, px/s², instead of a speed still to add (amends DEC-0046 for Lead). `addThrust` replaces `addBurn`; `leadSteer` adds the thrust every step and never spends it; `headedSpeed` is gone. Switching to Send still drops it. No saves exist yet, so none are affected.
- **Send is unchanged:** `lead.acceleration` (60 px/s²) stays as the engine that slows and stops the leader in Send (DEC-0046). Full thrust (125 px/s²) now speeds you up about twice as hard as Send stops you; the owner may want them matched.
- **The screen:** the speed ring shows only your speed; the gold arc and dot, the dimmed part you will lose, the hollow preview dot and the chip's `→ target` go (amends DEC-0058), and so does the push's dashed new-heading line. The heading line runs the same rules, so it now curves with the thrust. The push arrow and the thread while swiping stay.
- **Planets:** the leader orbits a planet (CTL-20) only with no thrust on; thrusting into a planet presses it against the surface until you swipe away. One full swipe away frees it from orbit (tested).
- **Tests:** a push no longer gives a speed, so the instant engine in the tests is replaced by a test-only `kick` that sets the leader's speed.
- **P1, "Easy to lead, risky to rush":** still easy to start flying (one swipe and you're off) and to cruise (cancel your thrust), and building up thrust is what makes you rush.

## Follow-up

- [x] Docs updated: controls (CTL-14), tuning-reference, ui-mockups (UI-005), simulation, rendering, open-questions (OQ-26), AGENTS.md
- [x] Changelog line added
- [x] Code and tests: `sim/motion.ts`, Steering, `config/tuning.ts`, `render/play-scene.ts`, `render/hud.ts`; Lead, Send, orbit, planet and flocking tests
- [ ] The owner tries it on the phone and tunes `lead.thrust`, `lead.maxThrust` and `lead.topSpeed` on the tuning panel
- [ ] Maybe later: a thrust display (UI-005's arrow or flame), if flying without one is hard to read
