---
id: DEC-0067
title: Send may have small cards; how many to send is chosen on one
status: Accepted
date: 2026-12-13
deciders: [Project owner]
supersedes: []
affects: [docs/vision.md, docs/process/development-standards.md, docs/design/controls.md, docs/design/ui-mockups.md, docs/roadmap/phases.md, docs/open-questions.md, prototypes/send-amount-mockup.html]
---

# DEC-0067: Send may have small cards; how many to send is chosen on one

**Status:** Accepted. The owner chose the Card from mockup UI-006 on 2026-12-13 and confirmed the change to P1 and STD-D01 the same day.

## Context

DEC-0066 (the owner): in Send you choose how many sparks go, and later how many of each kind, instead of splitting groups off by drawing a loop. Mockup UI-006 showed four ways to choose: a **Bar** at the screen edge, a **Card**, **Drag** (hold where they go, drag out) and **Pour** (hold and they pour out). Bar and Card put a control on screen in play, which pillar P1 ("all other depth comes … never from more buttons or menus", DEC-0035) and STD-D01 ("don't add buttons or menus to play") ruled out. Drag was recommended because it kept those rules.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Drag | No new control; uses the swipe's length scale; kinds by direction | Hidden until taught; one kind per gesture; competes with the camera drag |
| Pour | No new control; lovely to watch | Imprecise; no good way to pick kinds |
| Bar | Always visible; the share stays set; a bar per kind | A permanent control on screen in Send |
| **Card** | Clear and exact; a slider per kind scales to many kinds; only there when you ask for it | A menu in play: needs P1 and STD-D01 to change |

How far the rule changes:

| Option | Pros | Cons |
|---|---|---|
| Send's card only | P1 keeps almost all its force | The next similar need (planets, OQ-34) would need another exception |
| **Small cards in Send** | One consistent pattern for choosing in Send; Lead stays pure | P1 gets weaker in Send; each new card still needs a mockup |
| Relax it everywhere | Most freedom | Loses what keeps play simple |

## Decision

- **The Card** chooses how many go (UI-006 rev 2). Tap a group (your flock included) in Send and a small card opens above the dock with the count, a slider and None, ¼, ½, ¾, All; later, a slider for each kind. With the card open, a tap on space sends that many and the card closes. **Without the card, a tap sends everyone**, as before. The card remembers the amount last set (it starts at half). Tapping the group again closes the card without sending.
- **P1 and STD-D01 change:** Send may show **small cards** that open from what you tap and close when you act or tap elsewhere. Lead stays gestures only, and play gets no permanent buttons or menus. Every new card needs its own mockup and the owner's approval (UIM-01).

**P1 new wording:** "Moving the flock is one tap (Send) or one swipe (Lead), and flying stays fun: each swipe makes you faster or turns you. Sparks avoid danger on their own at a safe speed; rushing is your choice and your risk. All other depth comes from the world and the people in it, not from controls: Lead has only gestures, and Send adds only small cards that open from what you tap (DEC-0067), never permanent buttons or menus."

**STD-D01 new wording:** "Don't add buttons or menus to play. Lead is gestures only; Send may open a small card from what you tap (DEC-0067). If a feature needs any other control, redesign the feature."

## Consequences

- Choosing how many, and later how many of each kind, is exact and readable.
- A plain tap still sends the whole group, so Send stays one tap for the common case (P1).
- The card is a new kind of thing on screen; it must stay small, fast and beautiful (P5) and never cover the group it chooses from.
- A card on a planet may answer OQ-34 (sending into a planet, taking the sparks waiting there); that still needs its own mockup.
- The `send` command gains a count (and later counts by kind); the sim picks which sparks go. No saves exist yet.

## Follow-up

- [x] Docs updated: vision.md (P1), development-standards.md (STD-D01), controls.md (CTL-01, the Send table), ui-mockups.md (UI-006 approved), phases.md (PH1.12), open-questions.md (OQ-34 note)
- [x] Changelog line added
- [ ] PH1.12 built from UI-006 rev 2: the card, `send` with a count, select and gathering
