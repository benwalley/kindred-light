# Kindred Light: rules for development sessions

This file is for anyone (human or AI) working in this repository. It overrides any instructions inherited from parent folders: **this is a game project**, not an Adobe Commerce or other e-commerce project, and rules written for those projects do not apply here.

## What this project is

Kindred Light is a single-player mobile web game: you steer a flock of tiny lights by choosing which way gravity pulls, free settlements from the Gloom, and earn the trust of the species who live there. TypeScript, Vite, PixiJS v8, a pure deterministic simulation, local saves, PWA.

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

The swipe, slow motion and preview should feel like the Fall prototype: <https://claude.ai/artifact/Nm3pmqcJGv4Vj5mkhXjTr2> (swipe length sets strength, tap to float), with slow motion deeper than Fall's: about 8% while the finger is down (DEC-0032). The flock itself is much slower and is pulled from where the swipe starts (DEC-0016, DEC-0032): gravity about 180 px/s², top speed about 160 px/s, a murmuration that forms a stream on straight travel. Rocks gently pull sparks in, so they can land, orbit or slingshot (DEC-0017). The current references are mockup UI-001 rev 4 for the flock: <https://claude.ai/artifact/6Uq9BBwMHBnT3ZYtoMdkYB>, and UI-002 rev 2 for swiping and the preview: <https://claude.ai/artifact/Kt16pFAHiA1ZiR1ATQutDE> (both approved; UI-002 rev 2 sets the speeds).

## Starting a new development session

Read the docs above, check the status board in [phases.md](docs/roadmap/phases.md), and continue from the first step that isn't done. If nothing has been built yet, start with PH0.1.
