# Kindred Light: rules for development sessions

This file is for anyone (human or AI) working in this repository. It overrides any instructions inherited from parent folders: **this is a game project**, not an Adobe Commerce or other e-commerce project, and rules written for those projects do not apply here.

## What this project is

Kindred Light is a single-player mobile web game: you lead a flock of tiny lights through an endless universe, flying them yourself (Lead) or sending them across space with a tap (Send). You meet the species who live there, make friends and enemies, free settlements from the Gloom, and earn the trust of those who join you (DEC-0034, DEC-0035). TypeScript, Vite, PixiJS v8, a pure deterministic simulation, local saves, PWA.

**The docs in [docs/](docs/README.md) are the source of truth.** Start with:

1. [docs/README.md](docs/README.md): where everything lives and how to change it
2. [docs/vision.md](docs/vision.md): the five pillars and what we refuse to do
3. [docs/technical/modularity.md](docs/technical/modularity.md): how systems are split so changes stay safe
4. [docs/roadmap/phases.md](docs/roadmap/phases.md): the current phase and its steps
5. [docs/process/development-standards.md](docs/process/development-standards.md): rules and the definition of done
6. The design and technical docs for whatever you are touching

## Rules for every session

- Follow [development-standards.md](docs/process/development-standards.md) exactly, including the definition of done.
- Work one phase at a time, in order. Do not start a phase until its gate is met and the owner has confirmed it.
- Inside a phase, do one numbered step at a time. After each step, give the owner a preview link and a short list of what to try on their phone.
- Never change a design pillar or remove a feature without asking the owner first. If something in the design doesn't work in practice, explain why and propose an alternative.
- Put every gameplay number in `src/config/tuning.ts` and on the debug tuning panel so feel can be tuned together.
- Keep `docs/DECISIONS.md` and `docs/CHANGELOG.md` up to date. `npm run check` includes `npm run docs:check`, which fails on log, record, ID and link slips (DEC-0030).
- Ask the owner when a choice is genuinely theirs (look, feel, naming, scope, pillars). Decide sensible technical details yourself and record them in `docs/DECISIONS.md`.
- Reference IDs (`PH2.3`, `LGT-03`, `DEC-0012`, `EP-014`) in commits, PRs and test names.
- **UI needs approval first.** When work changes what the player sees, make a phone-viewable mockup (interactive if it moves), save its source in `prototypes/`, share it, and stop that UI work until the owner approves. Record it in [docs/design/ui-mockups.md](docs/design/ui-mockups.md). The UI being good matters a lot to the owner.
- **Build for a huge world played for months** ([DEC-0079](docs/decisions/DEC-0079-built-for-a-huge-world.md)). One save can last months, with sparks, groups and outposts spread across a huge area. Nothing per frame or per step may grow with the area explored, the distance between things or play time; find things by place through a spatial index; things far away or off screen may simulate more cheaply, as long as the player never notices. Every new system says how it scales, and performance is checked with the flock spread wide over a long session.
- **Keep systems independent.** Follow [docs/technical/modularity.md](docs/technical/modularity.md): one writer per piece of state, events between systems, swappable rules behind interfaces with contract tests, optional systems that can be switched off. A change to how one thing works must not break the rest of the game.

## When the owner changes their mind

The owner will change decisions over time; that is expected. When they state a change ("make the rings shorter", "drop rivals", "rename Puffs to Drifters"):

1. Add a line to `docs/DECISIONS.md` with the next `DEC-nnnn`, status `Accepted` (the owner said it). Supersede any earlier decision it overturns.
2. Write a full record in `docs/decisions/` if it changes a pillar, a system's core rule, the stack or the save format.
3. Update every affected doc, using the impact checklist in [docs/README.md](docs/README.md#impact-checklist). Add the decision ID to each doc's `decisions:` header and bump `last_updated`.
4. Close any open question it answers in `docs/open-questions.md`.
5. Add a "Docs" line to `docs/CHANGELOG.md`.
6. If code already implements the old behavior, say what needs to change and whether saves are affected before changing it.

If the change would break a pillar or a refusal (NO-nn), say so plainly and ask for confirmation before recording it.

## Reference feel

Gravity steering is gone (DEC-0035): the Fall prototype and mockup UI-002 are history. The new controls are **Lead** (the group you fly keeps its leader, an ordinary spark, mid-screen: no spark is you, DEC-0131; a swipe gives a small kick of speed in its direction, the swipe's length sets how much, and then it coasts with no friction (DEC-0040): about 83 full swipes from rest to top speed (DEC-0113); swipes add up, a swipe back takes speed off (DEC-0080; it replaced thrust that stayed on, DEC-0065); hold a finger still to brake to a stop (DEC-0082, mockup UI-010: <https://claude.ai/artifact/6YRorNoMbBM6hUjw2cg6sg>); play starts zoomed fully in (DEC-0080); in Send it stops no faster than a heavy rocket (DEC-0046), and time never slows (DEC-0046); the selected group follows) and **Send** (free camera; tap groups to select them and hold on a point to send them at a safe speed, as in mockup UI-007 rev 5: <https://claude.ai/artifact/JjcvdDBfiK9Tkk23k931pM>, DEC-0072), with a double tap to switch and pinch to zoom out to the map. Sparks avoid planets on their own and can fail only above the safe speed. Their feel is set by mockup **UI-003 rev 2** (approved, DEC-0038): <https://claude.ai/artifact/WD6L3FptCvYfXNyjKrbqkT>, with top speed about 420 px/s. The flock's look stays UI-001 rev 4: <https://claude.ai/artifact/6Uq9BBwMHBnT3ZYtoMdkYB> (a murmuration that forms a stream on straight travel).

## Starting a new development session

Read the docs above, check the status board in [phases.md](docs/roadmap/phases.md), and continue from the first step that isn't done. If nothing has been built yet, start with PH0.1.
