---
id: DEC-0035
title: Send and Lead replace gravity steering
status: Accepted
date: 2026-12-09
deciders: [Project owner]
supersedes: [DEC-0016, DEC-0032]
affects: [docs/vision.md, docs/design/controls.md, docs/design/flock-and-light.md, docs/design/information-and-journal.md, docs/design/onboarding.md, docs/design/accessibility.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/glossary.md, docs/roadmap/phases.md, AGENTS.md, src/input, src/sim/grab, src/sim/input-apply, src/sim/preview.ts]
---

# DEC-0035: Send and Lead replace gravity steering

## Context

The owner decided that travelling and meeting others is the focus, not navigation (DEC-0034), and answered the control questions in that record on 2026-12-09.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Keep gravity steering | Built (PH1.1), distinctive | Makes navigation the main skill, which the owner no longer wants |
| Send only (tap a point) | Simplest, calm | Loses the fun of flying |
| **Send and Lead** | Calm travel when you want it, real flying when you want it | Two modes to switch between on a phone |

## Decision

**P1 becomes "Easy to lead, risky to rush."** Moving the flock is one tap or one swipe, and flying stays fun: each swipe makes you faster or turns you. Depth comes from the world, the people in it, and how fast you dare to fly.

| Rule | What the owner decided |
|---|---|
| Two modes | **Lead:** your leader spark (DEC-0036) stays in the middle of the screen while the world moves around it. **Send:** a free camera; you move around in space and tap points to send sparks there. |
| Switching | A **double tap** switches between Lead and Send. |
| Thrust (Lead) | A swipe gives the leader a push in the swipe's direction. **The swipe's speed sets the push's strength** (changed by DEC-0038: the swipe's **length** sets it). Pushes add up: a swipe along your travel makes you faster, a swipe across it turns you, a swipe against it slows you. The leader coasts between swipes. The selected group follows the leader. |
| Send speed | Send always travels at a **safe speed**, slow enough that the sparks can always avoid what is in the way. Over time the safe speed can be increased (upgrades, OQ-26). |
| Avoidance | Sparks steer around planets and other things on their own. Above the safe speed they can fail to: some hit things and get hurt (LGT rules). So risk lives in Lead, and it is always the player's choice. |
| Groups | At first the whole flock follows. Drawing a loop around sparks splits them off as a group. You can have several groups; one is selected at a time, and the selected group is the one that follows or is sent. |
| Zoom | Pinch zooms smoothly in and out. Zoomed all the way out is the map. Information cards move to a long press on a thing. |

Removed: swipe-sets-gravity, tap-to-float, the grab (FLK-40 to FLK-46, CTL-10), the gravity preview dots and swipe gauge (UI-002), and the per-spark pull. Carried forward from DEC-0016: a slow flock that is a murmuration while milling and a stream when travelling straight (FLK-30 to FLK-36, FLK-60 to FLK-65). Carried forward from DEC-0032: top speed about 160 px/s as the starting top speed in Lead (raised to about 420 px/s by DEC-0038). Whether slow motion stays while a finger is down in Lead, and how deep, is tested in mockup UI-003 ([OQ-28](../open-questions.md); about 30%, DEC-0038).

## Consequences

- Easier: playing calmly (Send never crashes), accessibility (Send works with any pointer), longer trips without fatigue.
- Harder: two modes must never be confused; double tap must not fire a stray send in Send mode.
- Pillars: P1 rewritten (owner's call). P2 depends on DEC-0036. P3, P4, P5 unchanged.
- No save format exists yet; none affected. PH1.1's code (DEC-0033) is replaced in the new PH1.

## Follow-up

- [x] Docs updated: vision, controls, flock-and-light, information-and-journal, onboarding, glossary, tuning-reference, ui-mockups, phases, AGENTS.md
- [x] Mockup UI-003 approved (DEC-0038)
- [x] Code: replace `input/`, `sim/grab/`, `sim/input-apply/`, `sim/preview.ts`; add the Steering system (PH1.7, DEC-0039)
- [ ] Code: the follow model (PH1.8), Send (PH1.9), the Avoidance system with contract tests (PH1.10), groups (PH1.12); update the technical docs as they are built
