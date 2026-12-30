---
title: Roadmap
status: living
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0006, DEC-0012, DEC-0031, DEC-0035, DEC-0134]
---

# Roadmap

Build in ten phases, each ending in a playable build tested on a phone. Feel comes first, then light and danger, then the look, then the world and its people. Do not start a phase until the previous phase's gate is met (DEC-0006).

Phases are grouped into **milestones** so there are clear, shippable points along the way, and the long-term **backlog** holds everything after 1.0. Details: [phases.md](phases.md) and [backlog.md](backlog.md).

## Milestones to 1.0

| Milestone | Phases | What you can do at the end | Why it matters |
|---|---|---|---|
| **M0 Foundation** | PH0 | Open a preview link on a phone; empty scene at 60 fps | Every later step ships the same way |
| **M1 Feel** | PH1, PH2 | Fly and send a flock, dodge, crash, scatter, lose light, heal | The toy is fun on its own; everything else rests on this |
| **M2 First light** | PH3 | The same toy, in the chosen look, at budget | The game looks like itself |
| **M3 Core loop** | PH4, PH5 | Explore a persistent generated world, light beacons, free Gloom planets, come back tomorrow to the same world | **Base functionality complete:** the full minute-to-hour loop works end to end |
| **M4 Kindred** | PH6, PH7 | Species, trust, rivals, veterans, memory sky, outposts, home | The game's heart: connection and your own story |
| **M5 Release 1.0** | PH8, PH9 | Rings 4–6, sound, onboarding, offline PWA, polish | Public release |

```mermaid
flowchart LR
  PH0[PH0 Setup] --> PH1[PH1 Flock travel] --> PH2[PH2 Light, impacts, healing]
  PH2 --> PH3[PH3 Visual style tests] --> PH4[PH4 The world] --> PH5[PH5 The Gloom]
  PH5 --> PH6[PH6 Species and trust] --> PH7[PH7 Veterans, outposts, home]
  PH7 --> PH8[PH8 Deeper rings and sound] --> PH9[PH9 Polish and release]
  PH0 -.- M0((M0))
  PH2 -.- M1((M1))
  PH3 -.- M2((M2))
  PH5 -.- M3((M3 core loop))
  PH7 -.- M4((M4))
  PH9 -.- M5((M5 1.0))
```

Each phase ends in a gate: its playable build has to meet the gate before the next phase starts.

## Getting base functionality done soon

The fastest route to a playable core loop is to run M0 to M3 without detours:

- **Scope discipline:** anything not listed in PH0 to PH5 goes to the backlog, even if it is small.
- **Plain shapes until PH3** (STD-D07). Don't spend time on looks before feel.
- **Data-driven content from PH4** (DEC-0011), so PH6 and PH8 add species and rings as data instead of rewrites.
- **Ship every step** to a preview link so the owner can check feel on a phone the same day.
- **Option (needs a decision):** if an earlier shareable build matters more than the look, PH3 can be time-boxed to one week with a single style and the full style test moved to later. This changes phase order, so it needs the owner's call (DEC-0012 records the current choice: keep the original order).

## After 1.0: horizons

The backlog is organized into horizons. Each epic lists the pillars it serves and whether it needs a decision first.

| Horizon | Theme | Examples |
|---|---|---|
| **H1 Deepen** (1.x) | Make what exists richer | Species requests, settlement growth, veteran personalities, photo mode, adaptive music, accessibility expansion, save export |
| **H2 Expand** (2.x) | New places and rules | Rings 7+, zero-g seas, split gravity, rare species, Gloom variants, landmarks, wordless lore |
| **H3 Reach** | More players, more devices | Localization, tablet and desktop layouts, controller, app-store wrappers |
| **H4 Explore** | Ideas that need a decision because they touch a pillar or a refusal | Optional cloud save, additional worlds, asynchronous kindness between players, mod support |

Engineering epics (replays, seed viewer, worker simulation, WebGPU, device lab) are scheduled whenever they unblock other work.

## Risks

| ID | Risk | Impact | Mitigation | Owner |
|---|---|---|---|---|
| RISK-01 | The movement doesn't feel good enough | Everything rests on it | PH1 gate requires owner sign-off; tuning panel; Fall prototype as reference | Lead developer |
| RISK-02 | Real-time losses feel unfair | Breaks the attachment loop | Telegraphing rules (LGT-06, LGT-07), PH2 gate question | Lead developer |
| RISK-03 | Bloom and light map blow the mobile budget | Breaks P5 | Quality tiers from PH3; measure bloom alone | Lead developer |
| RISK-04 | Browser clears the save (especially iOS Safari when not installed) | Breaks P4 | Install prompt at a natural moment, persistent storage request, save export ([save-system.md](../technical/save-system.md)) | Lead developer |
| RISK-05 | Emergent social systems are unbalanced (greed wins) | Breaks P3 | Balance bots nightly, SOC-40 target | Lead developer |
| RISK-06 | Scope creep from a large feature list | Base never ships | Milestones, backlog discipline, decisions for scope changes | Owner |
| RISK-07 | Trust web is too close to a patented system | Legal | Distinct design (DEC-0007), legal check before launch (OQ-07) | Owner |
| RISK-08 | Generator changes move rocks under old saves | Breaks P4 | Generator versioning (GEN-05), golden saves | Lead developer |
| RISK-09 | PixiJS major version changes | Rework | Version pinned; upgrade only by decision | Lead developer |
| RISK-10 | The test phone (iPhone 17) is much faster than the target mid-range phone | Builds pass on the test phone but stutter for most players; breaks P5 | Leave headroom on gate numbers; low-end Android check at PH3 and PH9.3; quality tiers from PH3 (DEC-0031) | Lead developer |

Review risks at each milestone.
