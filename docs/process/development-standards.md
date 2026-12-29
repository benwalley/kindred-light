---
title: Development standards
status: approved
owner: Project owner
last_updated: 2026-12-29
decisions: [DEC-0005, DEC-0007, DEC-0008, DEC-0014, DEC-0015, DEC-0029, DEC-0030, DEC-0067, DEC-0079, DEC-0119]
---

# Development standards

These rules protect the five pillars and the performance budget. Every session working on the game, human or AI, follows them. Changing a rule needs a decision entry.

## Do

| ID | Rule |
|---|---|
| STD-01 | **Keep the simulation pure.** Nothing in `sim/` imports rendering, DOM or browser APIs. Rendering only reads simulation state. |
| STD-02 | **Put every gameplay number in `config/tuning.ts`.** No magic numbers in code. Expose the important ones on a hidden debug tuning panel. |
| STD-03 | **Use the seeded RNG for everything in the simulation.** The same seed and inputs must always give the same world and outcome. |
| STD-04 | **Use typed arrays and object pools in hot loops.** No allocations per spark per frame. |
| STD-05 | **Version the save schema** and write a migration for every change. Never break an existing save. |
| STD-06 | **Test on a real phone every phase.** Desktop feel does not count. |
| STD-07 | **Keep an on-screen performance overlay** (frame time, sim time, spark count, draw calls) behind a debug toggle. |
| STD-08 | **Write unit tests for simulation rules:** impact thresholds, light loss, trust changes, chunk generation determinism, save round trips. |
| STD-09 | **Ship a playable build at the end of every step** and deploy it to a preview URL. |
| STD-10 | **Record decisions** in `docs/DECISIONS.md` (one line per decision: date, what, why) and keep `docs/CHANGELOG.md` current. `npm run docs:check` checks the mechanics (DEC-0030). |
| STD-11 | **Keep changes small:** one step, feature or fix per commit (or per PR, when one is used), with a short note on how to test it on a phone in the step's hand-over (DEC-0029). |
| STD-12 | **Respect reduced motion** and keep tap targets at least 44 px. |
| STD-13 | **Reference IDs.** Commits, PRs and tests name the rule, phase step, epic or decision they touch (for example `PH2.2`, `LGT-03`, `DEC-0012`). |
| STD-14 | **Docs change with behavior.** A PR that changes how something plays or is built updates the matching doc in the same PR ([docs/README.md](../README.md#how-to-change-the-docs-when-a-decision-changes)). |
| STD-15 | **Few dependencies.** A new runtime dependency needs a decision line with its purpose and gzipped size. |
| STD-16 | **Every change is reviewed and CI is green.** Work lands on `main` directly (DEC-0029): it passes `npm run check` before it is pushed, CI must stay green, and the owner reviews each step on the `main` preview. A PR, when one is used, is reviewed before merge. |
| STD-17 | **Mock up UI first and get approval.** Anything that changes what the player sees starts with a phone-viewable mockup; building waits for the owner's explicit approval ([ui-mockups.md](../design/ui-mockups.md)). |
| STD-18 | **Change behavior through contracts.** Respect system ownership, put changeable rules behind interfaces with contract tests, and keep optional systems switch-off-able ([modularity.md](../technical/modularity.md)). |

## Don't

| ID | Rule |
|---|---|
| STD-D01 | **Don't add buttons or menus to play.** Lead is gestures only, save a tap on the planet you orbit, which opens its card (DEC-0119); Send may open a small card from what you tap (DEC-0067). If a feature needs any other control, redesign the feature. |
| STD-D02 | **Don't hide danger.** No losses the player couldn't have seen coming. |
| STD-D03 | **Don't punish absence.** Nothing runs, decays or expires while the app is closed. |
| STD-D04 | **Don't use dark patterns:** no energy timers, streaks, loot boxes, fear-of-missing-out events or paywalls on progress. |
| STD-D05 | **Don't show trust or health as numbers during play.** Show it through light, color and behavior. |
| STD-D06 | **Don't exceed the performance budget.** If a feature does, it gets a cheaper version or a quality-tier fallback before it merges. |
| STD-D07 | **Don't polish visuals before the feel is right.** Phases 1 and 2 use plain shapes on purpose. |
| STD-D08 | **Don't copy the Nemesis system's specific mechanics** (patented by Warner Bros.); our trust web is its own design. |
| STD-D09 | **Don't add multiplayer, accounts or online features** in this plan (DEC-0004). |
| STD-D10 | **Don't add analytics or tracking** without the owner's explicit approval (DEC-0008). |
| STD-D11 | **Don't change a design pillar** without asking the owner first. |

## Definition of done for any task

1. It works on the test phone at 60 fps (or within the agreed fallback).
2. New numbers live in the tuning file.
3. Simulation changes have tests, and all tests pass.
4. Saves from the previous build still load.
5. The changelog is updated, and the preview build is deployed.
6. Docs touched by the change are updated (STD-14), and any new decision is logged.
7. Visible changes match an approved mockup (STD-17).
8. Contract, knockout and invariant checks pass (STD-18).
9. Accessibility baseline rules that apply are met ([accessibility.md](../design/accessibility.md)).
10. It scales to a world played for months ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md)): nothing per frame or step grows with the area explored, distances or play time; far and off-screen things have a cheaper level if they need one; anything it saves grows only with what the player made. Performance changes are checked with the flock spread wide over a long session.

## Code style

- TypeScript `strict`, no `any` in `sim/` (use `unknown` and narrow).
- ESLint and Prettier run in CI; formatting is never argued in review.
- An ESLint import-boundary rule enforces STD-01 and TEC-01.
- Files and folders in lowercase kebab or camel case as already used in the folder layout; one main export per sim module.
- Comments explain why, and cite rule IDs where a line implements a rule.
