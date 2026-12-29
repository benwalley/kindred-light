---
id: DEC-0119
title: Tap the planet you orbit to put sparks on it or take them off; one spark settles your first planet
status: Accepted
date: 2026-12-29
deciders: [Project owner]
supersedes: []
affects: [docs/vision.md, docs/process/development-standards.md, docs/design/controls.md, docs/design/outposts.md, docs/design/world.md, docs/open-questions.md, docs/design/ui-mockups.md, docs/roadmap/phases.md]
---

# DEC-0119: Tap the planet you orbit to put sparks on it or take them off; one spark settles your first planet

## Context

PH4.4 is finding and settling your first planet (DEC-0110). Mockup UI-019 rev 1 offered three ways to settle it: Stop beside it, Orbit it once, or Land on it gently. All three were automatic: nothing you chose. It also had new sparks wait in loose orbits round home, taken in by any group passing close (FLK-11).

How you send sparks into a planet, to claim, feed or attack it, has been open since DEC-0064 (OQ-34). Lead has had no taps at all (DEC-0067: "Lead stays gestures only").

## The owner's words

> I want to be able to tap a planet once I'm orbiting it, and then choose how many of my sparks go onto the planet. This is how I'll choose to attach or help a planet or things like that as well.
>
> For the initial planet, I'll just need to send a single spark in order to settle it. Then the ring starts and fills up and starts to glow. The sparks that are on the planet orbit super closely (basically touching) and are evenly orbiting rather than the fancy animation we've created. They go slightly different speeds from each other, but it's just a single ring fairly evenly spaced.
>
> Then tapping the planet is also how I send sparks away from the planet (choose how many) and they create a group or I can have them join a group that's currently orbiting.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| How you settle (UI-019 rev 1) | Stop, Orbit, Land | **None of them:** tap the planet you orbit and send sparks onto it; one spark settles the first |
| Where the planet card opens | Lead while orbiting (changes DEC-0067); Send only; both | **Lead, while orbiting** |
| "The ring" that fills | The planet's ring of sparks; a gold settling ring; both | **A gold settling ring**, then it glows |
| How home looks | Glow, Rim, Lights | **Glow** |
| How a new spark comes | Rise, Bud, Flare | **Bud** |

## Decision

1. **The planet card.** In Lead, while your leader orbits a planet (CTL-20), a tap on that planet opens a small card beside it. On it you choose how many of your sparks go **onto** the planet, or how many of its sparks come **off**. Sparks taken off make a new group beside it, or join a group orbiting there. The same card is how you will attach to or help planets later (OQ-34, OQ-41).
2. **Sparks on a planet** orbit it in one ring just above its surface, nearly touching it, fairly evenly spaced, each at a slightly different speed. They belong to the planet: a group passing by does not take them in (unlike left-behind sparks, FLK-11).
3. **The first planet** is settled by sending one spark onto it. A gold settling ring closes round it; then it glows as home (Glow) and its light spreads (DEC-0120). New sparks come as a bud on its surface that pops into the ring (Bud), up to its limit (OUT-02, OUT-15).
4. **P1 and STD-D01 change:** Lead stays gestures only, save this one tap on the planet you are orbiting. Amends DEC-0067; Send's cards are unchanged.

## Consequences

- OQ-34 is mostly answered: putting sparks onto a planet and taking them off is one card. Attacking a Gloom planet (PH5) and talking with a settlement (PH6, OQ-41) are expected to use it too, each with its own mockup.
- **P1:** still no permanent buttons or menus. The card opens only from a tap on the planet you are orbiting, so it can't open by accident while flying, and a tap anywhere else in Lead still does nothing. P2 to P5 are unchanged.
- **Controls:** a single tap in Lead now has a meaning in one place. It must not slow the double tap that switches modes, and a hold still brakes (CTL-21).
- **Save (PH4.5):** home's state (settled or not, sparks on it) is new world state, saved with the rest.
- **Code:** nothing built yet; PH4.4 builds it after UI-019 rev 2 is approved. Sparks on a planet are sim state, written by one system (MOD-02), and the card is a render/app concern.

## Follow-up

- [x] Docs updated: vision (P1), development-standards (STD-D01), controls (CTL-23), outposts (OUT-01, OUT-02), world (WLD-20), ui-mockups (UI-019), phases (PH4.4)
- [x] Open question partly answered: OQ-34
- [x] Changelog line added
- [x] Mockup UI-019 rev 2: the planet card, the ring of sparks, the settling ring, Glow and Bud, the wave of energy (DEC-0120); revs 3 to 7, approved 2026-12-29
- [x] Build in PH4.4 once approved (DEC-0122)
