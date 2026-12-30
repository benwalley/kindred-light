---
id: DEC-0115
title: Beacons and the dark, as mockup UI-017 rev 2
status: Accepted
date: 2026-12-29
deciders: [Project owner]
supersedes: []
affects: [docs/design/world.md, docs/design/visual-direction.md, docs/design/flock-and-light.md, docs/design/information-and-journal.md, docs/design/progression.md, docs/design/ui-mockups.md, docs/technical/save-system.md, docs/open-questions.md, docs/roadmap/phases.md]
---

# DEC-0115: Beacons and the dark, as mockup UI-017 rev 2

> **Amended by [DEC-0132](DEC-0132-light-lives-in-sparks.md) (2026-12-30):** there is no pool. A beacon is fed from the light of the stopped group's sparks, each keeping 20% of its limit.

> **Amended (DEC-0116, 2026-12-29):** sight is about 625 px (half), where you have been is as bright as where you are (not Dim), and nothing shows in the dark, beacons included (mockup UI-017 rev 3).

## Context

PH4.3 adds beacons that light a region for good, and the darkness outside lit areas (WLD-10 to WLD-13, VIS-03). On 2026-12-28 the owner asked for the world to be "completely dark where you haven't explored. So if you zoom out you can't see what's out there" (DEC-0114). Two mockups were made at once: UI-017 rev 1 (beacons, with a Dark switch that dimmed everything outside lit beacon regions) and UI-018 (darkness where you haven't been: Edge, Been, Memory). After seeing both, the owner (2026-12-29): "I like the look of beacons on Dim and the wave movement. However UI 18 has a cloud edge that I like better. And I want to implement the functionality where everywhere you've been is dim, and around you is lit in a large area. Beacons should light in a roundish circle as well." UI-017 rev 2 put those together, and the owner approved it with the Ring look and Stop to feed: "Looks good with ring and stop." UI-018 was dropped at the owner's word; its darkness lives on in UI-017 rev 2.

## Options considered

| Question | Options shown | The owner's choice |
|---|---|---|
| How unlit space looks | UI-017 rev 1: None, Dim, Dark (by beacon light only); UI-018: never-visited dark, visited Dim, Veil or Full | **Never-visited black, visited Dim, a large bright area round you** (UI-018's model) |
| The edge of light | UI-018: Crisp, Soft, Cloud; UI-017 rev 1: a soft polygon edge | **Cloud** |
| Memory | Remember everywhere you have been; see only where you are now | **Remember** (Now only stays the owner's maybe-later idea, OQ-42) |
| A beacon's region | Cells that fit together; a circle round the beacon | **A roundish circle** |
| How a region lights | Wave, Fade; zoom out or not | **Wave**, with the zoom out |
| How a beacon looks | Ember, Ring, Crystal | **Ring** |
| How you feed it | Near (pass close), Stop (stop beside it), Card (tap it in Send) | **Stop** |

## Decision

1. **The dark** (DEC-0114, WLD-14 to WLD-17): space you have never been near is black, however far you zoom out: no sky, planets, rocks or motes. Where your groups have been stays **Dim** (about 42% of full light) for good. Round each of your groups it is bright over a large area, your **sight** (about 1,250 px), and round your planet. The edge of light is **Cloud**: ragged, drifting slowly, like light pushing into fog. Your sparks, lines, marks and beacons always show.
2. **Beacons** (WLD-10 to WLD-13): dead lights placed from the seed, about one every 3 screens, clear of planets and rocks, never in home's own area. The first one, nearest home, starts half full. A dead beacon glints even in the black, so it can be found.
3. **The look: Ring.** A dark core inside a ring of 12 segments that light gold one by one as it is fed, so a half-fed beacon reads at a glance (WLD-12). Lit, the ring closes, the core shines warm white and a small tick goes slowly round it.
4. **Feeding: Stop.** Stop beside a beacon (brake by holding a finger still, as anywhere) within its reach (about 260 px) and the pool flows into it (about 500 light a second) while you stay; passing by takes nothing. Small motes of light fly from you to it. A beacon takes about 3,000 light, a drift and a half of motes. A half-fed beacon keeps its light for good. **LGT-15 revisited:** while you feed a beacon the pool goes to it; elsewhere the pool still heals hurt sparks on its own.
5. **Lighting a beacon: the Wave.** It flares; the camera eases out, past the farthest a pinch goes, to show its whole light, holds, and eases back (a touch stops it); after a second the light grows out from the beacon, a thin bright ring at its front, to a round area about 2,600 px across its middle, with the Cloud edge. It stays lit for good: bright like the area round you, and it heals the flock slowly (WLD-11). **Time does not slow** (DEC-0046 stands): the zoom out takes the place of WLD-13's and VIS-R03's short slow-down. With reduced motion there is no zoom and the light is there at once.
6. Every number above is a tuning value on the debug panel.

## Consequences

- PH4.3 builds a **Sight** system (where you have been) and a **Beacons** system (where beacons are, their light, feeding, lighting), and the darkness layer that draws them, replacing the PH2.4 lit zone round the start planet. PH4.4's home is bright like a beacon.
- **Scale (DEC-0079):** beacons are placed cell by cell from the seed and found by place; only cells near you are looked at. Where you have been is a coarse grid kept in chunks only where you have been: the one thing in a save that grows with the area flown, and only with it (WLD-17, WS-05). The darkness costs the same every frame, whatever the world: a small window of that grid round the camera goes to the GPU, rebuilt only when it moves or changes, and a bounded number of bright places.
- **Save:** two new sections, where you have been (`explored`) and each beacon's light (`beacons`); saves come in PH4.5.
- **Pillars:** P1 (rushing into the unknown is a real gamble, since rocks there can't be seen until your light reaches them); P4 (the world remembers where you went; lit beacons are lasting marks); P5 (your light carves the world out of the dark, VIS-03). No refusal is touched: nothing grows dark while you are away (NO-06).
- **Mockups:** UI-018 is not kept (its source was a separate session's and is discarded at the owner's word); UI-017 rev 2 is the reference for the build.

## Follow-up

- [x] Docs updated: world (WLD-10 to WLD-17), visual-direction (VIS-03, VIS-R03), flock-and-light (LGT-15), information-and-journal (the map), progression (PRG-09), ui-mockups (UI-017), save-system, open-questions (OQ-40, OQ-42), phases (PH4.3)
- [x] Changelog line added
- [ ] Code: PH4.3's build, as UI-017 rev 2
