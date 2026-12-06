---
title: Workflow
status: review
owner: Lead developer
last_updated: 2026-12-06
decisions: [DEC-0010]
---

# Workflow

## Branches

- `main` is always playable and deployable.
- Short-lived branches named `<type>/<id>-<short-name>`, for example `feat/PH1.2-flock-arrays`, `fix/LGT-03-loss-rounding`, `docs/DEC-0012-ring-order`.
- Branches live days, not weeks. Large features land behind a debug flag rather than on a long branch.

## Commits

Conventional style with IDs (STD-13):

```text
feat(sim): scatter band between soft and hard limits (PH2.2, LGT rules)
fix(save): keep favorite flag through v3→v4 migration (SAV-01)
docs: record ring order change (DEC-0012)
```

Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `tune` (tuning-only changes).

## Pull requests

Every PR uses the template in `.github/pull_request_template.md`:

- What changed and which IDs it touches.
- **How to test it on a phone** (STD-11).
- Checklist: definition of done, docs updated, decision logged if needed, save compatibility, budget impact.

## Continuous integration

Runs on every push and PR:

1. Install with a lockfile (`npm ci` or the chosen package manager).
2. Type check, lint (including the import-boundary rule), format check.
3. Unit, determinism, content validation and save tests.
4. Sim benchmark (compare to `main`).
5. Build; check bundle size against PERF-06.
6. Playwright smoke tests on the built app.
7. Deploy a **preview URL** for the branch (STD-09). Hosting provider is open ([OQ-08](../open-questions.md)).

Nightly: balance bots on several seeds, with a report artifact.

## Environments

| Environment | Built from | Purpose |
|---|---|---|
| Preview | Every branch and PR | Phone testing for each step |
| Main preview | `main` | Current playable build for playtesters |
| Release | Tagged releases | Public build (from PH9) |

Debug overlay and tuning panel are available in preview builds behind a toggle, and stripped or hidden in release builds.

## Versioning

| Thing | Scheme |
|---|---|
| Game build | Semantic versioning. `0.<phase>.<patch>` during development (for example `0.4.2` is the third build of PH4), `1.0.0` at release. |
| Save schema | Integer `schemaVersion`, bumped on any change (SAV-01). |
| World generator | Integer `generatorVersion` (GEN-05). |
| Content registries | Covered by the game version; IDs are stable (CNT-01). |

## Releases

1. Phase gate met and confirmed by the owner (for phase releases).
2. Changelog section finalized under the version number.
3. Tag `vX.Y.Z` on `main`; CI builds and deploys the release.
4. Service worker update path checked: an open game picks up the new version at the next launch, never mid-session, and migrations run before play.

## Issue tracking

Use one tracker (GitHub Issues unless decided otherwise). Labels: `phase:PHn`, `epic:EP-nnn`, `type:bug|feature|tune|docs|tech-debt`, `pillar:P1..P5`, `needs-decision`. An issue labelled `needs-decision` is resolved by a [DECISIONS.md](../DECISIONS.md) entry.
