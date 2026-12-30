---
title: Game design index
status: living
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0106, DEC-0107, DEC-0134]
---

# Game design

One file per system. Each file says what the player experiences, lists its rules with stable IDs, shows the starting numbers (the real ones live in the tuning file), and ends with open items and future extensions.

| System | File | Rule prefix | First built in | Status |
|---|---|---|---|---|
| Controls and gestures | [controls.md](controls.md) | `CTL` | PH1 | approved |
| Flock, impacts, light and healing | [flock-and-light.md](flock-and-light.md) | `FLK`, `LGT` | PH1, PH2 | approved; flock feel per DEC-0016, rock pull per DEC-0017 (mockup rev 4 approved), strays per DEC-0019 |
| The world: rings, planets, beacons, home | [world.md](world.md) | `WLD` | PH4, PH8 | approved; rock pull (DEC-0017); rings take turns, a species then a monster (DEC-0107) |
| The Gloom | [gloom.md](gloom.md) | `GLM` | PH5 | approved; strays (DEC-0019); fighting the Gloom from orbit (DEC-0020) |
| Species, trust and the social web | [species-and-trust.md](species-and-trust.md) | `SOC` | PH6 | approved; strays (DEC-0019, DEC-0021); meeting settlements from orbit (DEC-0020) |
| Outposts | [outposts.md](outposts.md) | `OUT` | PH7 | approved; strays who settle, joined settlements, resettling (DEC-0019 to DEC-0021) |
| Seeing information and the Journal | [information-and-journal.md](information-and-journal.md) | `INF` | PH4, PH6, PH7 | approved |
| Progression, veterans and stakes | [progression.md](progression.md) | `PRG` | PH7 | approved |
| Visual direction | [visual-direction.md](visual-direction.md) | `VIS` | PH3 | approved; style Aurora (DEC-0106) |
| Sound and haptics | [audio.md](audio.md) | `AUD` | PH5 placeholder, PH8 | draft (OQ-04) |
| Teaching without text | [onboarding.md](onboarding.md) | `ONB` | PH9 | draft |
| Accessibility | [accessibility.md](accessibility.md) | `ACC` | every phase | draft |
| Starting numbers | [tuning-reference.md](tuning-reference.md) | — | PH0 onward | living |
| UI mockups and approval | [ui-mockups.md](ui-mockups.md) | `UIM` | before any visible change | living |

## How the systems connect

```mermaid
flowchart LR
  Gesture[Swipe / tap / hold] --> Flock
  Flock -->|impacts| Light
  Light -->|frees| Gloom
  Gloom -->|shades dim| Light
  Flock -->|give / attack from orbit| Trust
  Trust -->|joining, gifts, healing, routes| Flock
  Trust -->|attacking darkens| Gloom
  Beacons -->|light regions| World
  World -->|new rule per ring| Gesture
  Flock -->|leave sparks| Outposts
  Outposts -->|light, healing, lines| World
  Light -->|survivors| Veterans
  Veterans -->|keepers| Outposts
  Veterans -->|lost| MemorySky[Memory sky]
```

## Adding a new system

Copy [../templates/system-doc.md](../templates/system-doc.md), pick an unused rule prefix, add a row above, and record a decision if it touches a pillar or adds input.
