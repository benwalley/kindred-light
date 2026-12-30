---
id: DEC-0084
title: Your own spark never goes out
status: Superseded by DEC-0131
date: 2026-12-19
deciders: [Project owner]
supersedes: []
affects: [docs/design/flock-and-light.md, docs/open-questions.md, docs/design/tuning-reference.md, docs/roadmap/phases.md, src/config/tuning.ts, src/sim/light]
---

# DEC-0084: Your own spark never goes out

> **Superseded by [DEC-0131](DEC-0131-no-spark-is-you.md) (2026-12-30):** no spark is you, and any spark can go out. `light.youMin` is gone.

## Context

Since DEC-0036 the player is a spark: the leader you fly. Every spark has light from 0 to 100, and a spark whose light reaches 0 goes out (LGT-04). [OQ-30](../open-questions.md#oq-30) asked what happens when that spark is yours, and had to be answered before light can be lost in PH2.2.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Your brightest or most trusted follower takes up your light, and you fly on as them | Keeps "you are a spark"; a loss you can see | Who you are changes under you; needs follower trust (OQ-31) |
| You wake at home | Clear consequence | Throws you back across a huge world (DEC-0079); home only exists from PH4.4 |
| The session ends | Simple | Punishing, at odds with P3 and the calm tone |
| **You never go out; low on light you are weak** (the owner) | Nothing is ever taken from you; crashes still cost your followers and your strength | Being weak must matter enough to keep crashes tense (PH2 gate) |

## Decision

Your spark's light never drops below `light.youMin` (10): it cannot go out, be captured or be lost. LGT-04 applies only to the other sparks. Low on light, your spark is **weak**. What weak does (for example slower, smaller kicks, a looser flock) is decided with PH2.2, when light can be lost ([OQ-35](../open-questions.md#oq-35)).

## Consequences

- No game-over and no respawn to design; the leader always exists, so the code never has to find a new one when yours is hurt.
- Crashes still have stakes through the followers (who scatter, dim and go out) and through being weak. PH2's gate (losses feel caused by your own swipe, risky landings create tension) is checked with that.
- Your spark shows its light like any other (UI-011, DEC-0083), so being low is visible without numbers (STD-D05).
- No save impact (saves come with PH4.5).

## Follow-up

- [x] Docs updated: flock-and-light.md (LGT-04, LGT-08), tuning-reference.md, phases.md
- [x] Open question closed: OQ-30; OQ-35 opened for what weak means
- [x] Changelog line added
- [x] Code: `light.youMin`, kept by the Light system (PH2.1)
