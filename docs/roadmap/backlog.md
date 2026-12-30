---
title: Feature backlog
status: living
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0035, DEC-0104, DEC-0128, DEC-0134]
---

# Feature backlog

Everything beyond the 1.0 plan lives here, so the core can ship without losing good ideas. Each epic has a stable ID, the pillars it serves, its horizon and whether it needs a decision before work starts (because it touches a pillar, a refusal, the stack or the save).

**Adding an epic:** use the next free `EP-nnn`, fill in every column, and write a feature spec from [../templates/feature-spec.md](../templates/feature-spec.md) when it is picked up. **Rejecting an epic:** keep the row, set status to `Rejected (DEC-nnnn)`.

Status values: `Idea`, `Shaped` (spec written), `Planned` (has a phase), `In progress`, `Shipped (vX.Y)`, `Parked`, `Rejected`.

Horizons: **H1 Deepen**, **H2 Expand**, **H3 Reach**, **H4 Explore**, **ENG** (engineering, scheduled when it unblocks work). See [README.md](README.md#after-10-horizons).

## World and content

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-001 | Rings 7 and beyond | Regions mixing earlier rules, plus rare new rules added in updates | P4, P1 | H2 | No | Idea |
| EP-002 | Zero-g seas | Open regions with no gravity at all: only momentum and walls | P1, P4 | H2 | No | Idea |
| EP-003 | Split gravity | Zones where gravity differs by side, so the flock tears and rejoins | P1, P4 | H2 | No | Idea |
| EP-004 | New rock types | Mirror rocks that bounce light, crumbling rocks, magnetic rocks, light-eating moss | P1, P4 | H2 | No | Idea |
| EP-005 | Rare species | Species found only past ring 6, each with one new trait and one unlock | P2, P3 | H2 | No | Idea |
| EP-006 | Landmarks | Hand-authored set pieces placed by the generator at fixed rules (great wells, ancient beacons) | P4, P5 | H2 | No | Idea |
| EP-007 | Wordless lore | Discoverable traces of the hollow's past told through light and shape, collected in the Journal | P4 | H2 | No | Idea |
| EP-008 | Gloom variants | Slow storms, tendrils that reach for passing flocks (Gloom clouds were dropped, DEC-0134) | P3, P1 | H2 | No | Idea |
| EP-047 | Drawn planets and rocks | Redraw the planets with finer art, and the glowing rocks with them: the Geodes look stands until then (DEC-0128) | P5 | H1 | No (look: a mockup) | Idea |
| EP-009 | Ring palettes | Distinct color and nebula treatment per ring, within the chosen style | P5 | H1 | No | Idea |

## Social web

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-010 | Species requests | Settlements show wordless needs (light, escort, a cleared path) that deepen trust when met | P3 | H1 | No | Idea |
| EP-011 | Relations between species | Species that like or distrust each other, so helping one can cool another | P3 | H1 | Yes (balance) | Idea |
| EP-012 | Growing settlements | Settlements grow, change look and add people as trust rises | P3, P4, P5 | H1 | No | Idea |
| EP-013 | Visible kin gossip | Tiny messenger lights travel between kin settlements when news spreads | P3, P5 | H1 | No | Idea |

## Flock and veterans

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-014 | Photo mode | From the pinch-in view: frame, freeze and save an image of the flock | P5, P2 | H1 | No | Idea |
| EP-015 | Veteran personalities | One small, readable quirk per veteran (leads, lags, brakes early) | P2 | H1 | No | Idea |
| EP-016 | Bonded pairs | Veterans who survived together try to stay together; losing one affects the other's history | P2 | H1 | No | Idea |
| EP-017 | Spark lineage | Sparks born at outposts carry a trace of their keeper or species mix | P2, P4 | H1 | No | Idea |
| EP-018 | Memory sky constellations | Lost veterans from the same place or time form constellations above home | P2, P5 | H1 | No | Idea |

## Home and outposts

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-019 | Home districts | Each settled species shapes a part of home visibly | P4, P5 | H1 | No | Idea |
| EP-020 | Light-line travel | Better use of the outpost network: faster lines, junctions, choosing a destination on the map | P4 | H1 | Yes (P1: no new control) | Idea |
| EP-021 | Outpost specializations | Outposts that fit their rock unlock a role (healing post, Gloom ward, nursery) | P3, P4 | H1 | No | Idea |

## Player experience

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-022 | Adaptive music | Music layers with flock size, lit regions and danger | P5 | H1 | No | Idea |
| EP-023 | Haptics pass | Designed haptic language on Android | P5 | H1 | No | Idea |
| EP-024 | Calm mode | A setting where sparks can't go out, for relaxed play | P5 | H1 | Yes (touches P2 stakes) | Idea |
| EP-025 | Additional worlds | Start a second world with a new seed, keeping the first | P4 | H4 | Yes (P4 "single save") | Idea |
| EP-026 | Shareable seeds | Share a seed string so a friend can start in the same world shape; offline, no leaderboard | P4 | H3 | Yes (no online features) | Idea |
| EP-027 | Journal milestones | Discovery-based records in the Journal (first slingshot, first rival won back); never time-based | P2, P4 | H1 | No (must respect NO-05) | Idea |

## Platform and reach

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-028 | Localization | Strings table, translations, layout checks | — | H3 | Yes (languages, OQ-14) | Idea |
| EP-029 | Accessibility expansion | One-handed play, switch input, screen-reader map summaries, more palettes | P1 | H1 | No | Idea |
| EP-030 | Tablet and desktop layouts | Landscape and large screens without changing play | P5 | H3 | No | Idea |
| EP-031 | Controller and keyboard | Stick thrusts in Lead and moves a cursor in Send; same commands | P1 | H3 | No | Idea |
| EP-032 | App-store wrappers | Package the PWA for app stores | — | H3 | Yes (stores, fees, OQ-03) | Idea |
| EP-033 | Save export and import | Download and restore the world save as a file | P4 | H1 | No | Idea |
| EP-034 | Optional cloud save | Back up the world across devices | P4 | H4 | Yes (accounts, DEC-0004) | Idea |
| EP-035 | Monetization | Implement whatever OQ-03 decides, within the refusals | — | H3 | Yes (OQ-03) | Idea |

## Engineering

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-036 | Seed viewer | Debug tool to render any seed's map with ring and region overlays | P4 | ENG | No | Idea |
| EP-037 | Replays | Record commands and replay sessions exactly, for bug reports and tuning | — | ENG | No | Idea |
| EP-038 | Balance bot suite | Grow the PH6 bots into a full nightly suite with trend charts | P3 | ENG | No | Idea |
| EP-039 | WebGPU path | Optional WebGPU renderer on capable devices | P5 | ENG | Yes (stack) | Idea |
| EP-040 | Simulation in a worker | Move the sim off the main thread | P5 | ENG | Yes (architecture) | Idea |
| EP-041 | Content tooling | Hot-reload content data; generate tuning-reference.md from tuning.ts | — | ENG | No | Idea |
| EP-042 | Opt-in error reporting | Crash and error reports, only with player consent | — | ENG | Yes (DEC-0008) | Idea |
| EP-043 | Device lab | Automated performance runs on a set of real devices | P5 | ENG | No | Idea |
| EP-044 | Mod and data packs | Let players load content packs | P4 | H4 | Yes | Idea |
| EP-046 | Steady 30 fps frame pace | Let a quality tier aim for an even 30 fps on purpose (draw every other refresh) instead of a ragged 40, and tell a GPU-bound phone at 30 from Low Power Mode, for the low-end check (DEC-0104) | P5 | ENG | No | Idea |

## Explore (touches a pillar or refusal)

| ID | Epic | Summary | Pillars | Horizon | Decision first? | Status |
|---|---|---|---|---|---|---|
| EP-045 | Asynchronous kindness | Leave light for other players' worlds without accounts or chat | P3 | H4 | Yes (DEC-0004) | Parked |
