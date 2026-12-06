---
title: Documentation guide
status: living
owner: Project owner
last_updated: 2026-12-06
decisions: [DEC-0010, DEC-0030]
---

# Kindred Light documentation

This folder is the source of truth for the game's design, technology, process and plan. It is written to last for years: every document has one job, every rule has a stable ID, and every change of mind is recorded as a decision instead of being silently edited away.

> **Name note:** the original design document calls the game **Flock**. The repository is named **kindred-light**. Until [OQ-01](open-questions.md#oq-01) is closed, these docs use **Kindred Light** for the project and treat "Flock" as an earlier working title. See [DEC-0009](DECISIONS.md).

## Where things live

Each topic has exactly one home. If two documents disagree, the one listed here wins, and the other must be fixed.

| Topic | Source of truth | Notes |
|---|---|---|
| Why the game exists, the five pillars, what we refuse to do | [vision.md](vision.md) | Pillar changes need owner approval. |
| How a system plays (controls, flock, world, Gloom, species, outposts, info, progression, look, sound) | [design/](design/README.md) | One file per system. |
| Starting gameplay numbers | [design/tuning-reference.md](design/tuning-reference.md) until code exists, then `src/config/tuning.ts` | Once code exists the tuning file wins and the doc is regenerated or marked stale. |
| How the code is built | [technical/](technical/README.md) | Architecture, simulation, save, rendering, performance. |
| How we work | [process/](process/README.md) | Standards, definition of done, workflow, playtesting. |
| What we build next and in what order | [roadmap/](roadmap/README.md) | Milestones, phases with gates, long-term backlog. |
| Every decision and change of mind | [DECISIONS.md](DECISIONS.md) and [decisions/](decisions/) | One line per decision, plus a record file for big ones. |
| Things not yet decided | [open-questions.md](open-questions.md) | Closing a question creates a decision. |
| What changed in each build and in the docs | [CHANGELOG.md](CHANGELOG.md) | |
| Words we use | [glossary.md](glossary.md) | |
| Research behind the design | [sources.md](sources.md) and [research/](research/) | Deeper research notes, one file per topic |
| UI mockups and their approval | [design/ui-mockups.md](design/ui-mockups.md) | Nothing visible is built before its mockup is approved |
| How systems are split so changes stay safe | [technical/modularity.md](technical/modularity.md) | |
| Rules for AI and human dev sessions | [../AGENTS.md](../AGENTS.md) | Loaded automatically by coding agents. |

## Map of the folder

```text
docs/
  README.md                 this guide: where things live, how to change them
  vision.md                 pitch, pillars, research, refusals
  DECISIONS.md              the decision log (one line per decision)
  CHANGELOG.md              build and doc changes
  open-questions.md         undecided items (OQ-nn)
  glossary.md               shared vocabulary
  sources.md                research and technical references
  research/                 deeper research notes (e.g. flocking)
  design/                   game design, one file per system
  technical/                architecture and engineering
  process/                  standards, workflow, playtesting
  roadmap/                  milestones, phases, backlog
  decisions/                full decision records (DEC-nnnn) and template
  templates/                templates for new docs, features and playtests
```

## Conventions

### Document header

Every document starts with a small YAML header:

```yaml
---
title: Short title
status: draft | review | approved | living | deprecated
owner: Project owner | Lead developer | ...
last_updated: YYYY-MM-DD
decisions: [DEC-0001, DEC-0004]   # decisions that shaped this doc (optional)
---
```

| Status | Meaning |
|---|---|
| `draft` | Being written; may change freely. |
| `review` | Ready for the owner to read; changes go through comments or a PR. |
| `approved` | Agreed. Changes need a decision entry. |
| `living` | Expected to change often (logs, backlog, tuning). Changes need only a changelog line. |
| `deprecated` | Kept for history; a banner points to its replacement. |

### Stable IDs

IDs never get reused or renumbered. Deleted items keep their ID with a "Removed, see DEC-nnnn" note, so old links and commit messages stay meaningful.

| Prefix | What | Example | Defined in |
|---|---|---|---|
| `P1`–`P5` | Design pillars | P3 Kindness compounds | vision.md |
| `NO-nn` | Things the game refuses to do | NO-02 Daily streaks | vision.md |
| `CTL-`, `FLK-`, `LGT-`, `WLD-`, `GLM-`, `SOC-`, `OUT-`, `INF-`, `PRG-`, `VIS-`, `AUD-`, `ONB-`, `ACC-` | Design rules per system | FLK-03 | design/*.md |
| `TEC-`, `SIM-`, `GEN-`, `REN-`, `SAV-`, `PERF-`, `CNT-`, `MOD-` | Technical rules | SIM-02 | technical/*.md |
| `STD-nn`, `STD-Dnn` | Development standards (do / don't) | STD-01 Pure sim, STD-D01 No new controls | process/development-standards.md |
| `RISK-nn` | Risks | RISK-04 Save eviction | roadmap/README.md |
| `UIM-nn`, `UI-nnn` | Mockup rules, mockup registry entries | UI-001 Flock look | design/ui-mockups.md |
| `M0`–`M5` | Milestones | M2 First light | roadmap/README.md |
| `PH0`–`PH9`, `PH4.2` | Phases and their steps | PH1.3 | roadmap/phases.md |
| `EP-nnn` | Backlog epics | EP-014 Photo mode | roadmap/backlog.md |
| `DEC-nnnn` | Decisions | DEC-0003 | DECISIONS.md |
| `OQ-nn` | Open questions | OQ-03 Monetization | open-questions.md |

Use these IDs in commit messages, pull requests, test names and code comments, for example `test("FLK-04: hard impact loses light in proportion to overspeed")`.

### Writing style

- Plain, short sentences. Say what the player sees and does before saying how it is built.
- Numbers in design docs are **starting values**, marked with "about". The real values live in the tuning file.
- Keep each fact in one place and link to it, rather than copying it.
- Mark anything undecided with `> **Open:** ... (OQ-nn)`.
- Mark anything superseded with `> **Changed:** ... (DEC-nnnn)` for one release cycle, then remove it; the decision record keeps the history.

## How to change the docs when a decision changes

This is the normal, expected way the docs evolve. Nothing here is frozen except by decision.

1. **Write the decision.** Add one line to [DECISIONS.md](DECISIONS.md) with the next `DEC-nnnn` number: date, what, why, status, affected docs. If it changes a pillar, a system's core rule, the stack or the save format, also copy [decisions/template.md](decisions/template.md) to `decisions/DEC-nnnn-short-name.md` and fill it in.
2. **Mark what it replaces.** If it overturns an earlier decision, set the old one's status to `Superseded by DEC-nnnn`. Never delete old lines.
3. **Update the source of truth.** Edit the documents listed under "affected docs". Add the decision ID to each document's `decisions:` header and bump `last_updated`.
4. **Follow the ripple.** Check the matching rows in the [impact checklist](#impact-checklist) below.
5. **Close questions.** If the decision answers an open question, mark it closed in [open-questions.md](open-questions.md) with the decision ID.
6. **Log it.** Add a line under "Docs" in [CHANGELOG.md](CHANGELOG.md).
7. **Check it.** Run `npm run docs:check` (also part of `npm run check` and CI). It catches the mechanical slips: a missing header, a log line out of order, a supersede pointing nowhere, a record out of step with its log line, an ID or link that leads nowhere (DEC-0030).

A coding agent asked to "change X" follows the same steps; see [AGENTS.md](../AGENTS.md).

### Impact checklist

| If you change... | Also check... |
|---|---|
| A pillar or a refusal | Every design doc, development standards, backlog epics (each lists the pillars it serves) |
| Controls or gestures | design/controls.md, design/information-and-journal.md, design/onboarding.md, design/accessibility.md, technical/architecture.md (input) |
| A number | design/tuning-reference.md (or `tuning.ts`), any design doc quoting it |
| How a system works | technical/modularity.md contract table, the system's design doc, its contract tests, its save section |
| Anything the player sees | design/ui-mockups.md (new or revised mockup and approval first) |
| A species, ring, rock type or other content | design/world.md, design/species-and-trust.md, technical/content-pipeline.md, roadmap phases that introduce it |
| The save format | technical/save-system.md, a migration, the changelog |
| Phase order or gates | roadmap/phases.md, roadmap/README.md milestones |
| Scope (adding or cutting a feature) | roadmap/backlog.md, roadmap/phases.md, the affected design doc |
| A name (game, species, ring) | glossary.md, then a search-and-replace across docs |

## Reviewing the docs

- At every phase gate, the lead developer checks that the design docs still match the build and marks drift as an issue or a decision.
- Every three months, or at each milestone, the owner skims `approved` docs and either re-confirms them (bump `last_updated`) or opens decisions.
