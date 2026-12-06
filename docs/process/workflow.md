---
title: Workflow
status: review
owner: Lead developer
last_updated: 2026-12-06
decisions: [DEC-0010, DEC-0027, DEC-0028, DEC-0029, DEC-0030]
---

# Workflow

## Branches

- `main` is always playable and deployable.
- **Commit straight to `main`** (DEC-0029). Run `npm run check` (and `npm run e2e` when the change touches the app) before pushing; CI checks every push and deploys `main` to `/kindred-light/main/`, where the owner reviews each step on the phone.
- Branches are optional, for risky experiments. When used: short-lived branches named `<type>/<id>-<short-name>`, for example `feat/PH1.2-flock-arrays`, `fix/LGT-03-loss-rounding`, `docs/DEC-0012-ring-order`.
- Branches live days, not weeks. Large features land behind a debug flag rather than on a long branch.

## Commits

Conventional style with IDs (STD-13):

```text
feat(sim): scatter band between soft and hard limits (PH2.2, LGT rules)
fix(save): keep favorite flag through v3→v4 migration (SAV-01)
docs: record ring order change (DEC-0012)
```

Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `tune` (tuning-only changes).

## Landing a step on main

Without a PR, the definition of done is checked in two places (DEC-0030):

- **By machine, before every push:** `npm run check` runs the type check, lint, format check, **docs check**, unit tests, build and bundle size; `npm run e2e` too when the app changed. The docs check (`npm run docs:check`) fails on a doc without its header, a decision log line out of order or with an unknown status, a supersede pointing nowhere, a decision record out of step with its log line or the records index, a `DEC-nnnn` or `OQ-nn` that doesn't exist, or a relative link to a missing file or heading.
- **By judgement, in the hand-over:** the message that ends each step gives the owner:
  1. what changed, with the IDs it touches;
  2. the preview link (`/kindred-light/main/`, once CI is green) and 2–5 things to try on the phone;
  3. the definition-of-done items that apply, ticked or explained ([development-standards.md](development-standards.md#definition-of-done-for-any-task)): new numbers in `tuning.ts`, tests, saves still load, changelog, docs and decisions, mockup approval for anything visible, contracts, accessibility;
  4. anything the owner needs to decide or do.

The step is done when the owner has tried it, not when it is pushed.

## Pull requests

Optional since DEC-0029: work normally lands on `main` directly. When a PR is used, it uses the template in `.github/pull_request_template.md`:

- What changed and which IDs it touches.
- **How to test it on a phone** (STD-11).
- Checklist: definition of done, docs updated, decision logged if needed, save compatibility, budget impact.

## Continuous integration

Runs on every push and PR:

1. Install with a lockfile (`npm ci` or the chosen package manager).
2. Type check, lint (including the import-boundary rule), format check.
3. Unit, determinism, content validation and save tests.
4. Sim benchmark (compare to `main`).
5. Build; check bundle size against PERF-06 (`npm run size`).
6. Playwright smoke tests on the built app.
7. Deploy a **preview URL** for the branch (STD-09). Hosted on GitHub Pages (DEC-0027), laid out as below (DEC-0028).

Nightly: balance bots on several seeds, with a report artifact.

**As built (PH0.5, DEC-0028):** `.github/workflows/ci.yml` runs steps 1–3, 5 and 6 on every push to every branch (pull requests come from branches here, so they are covered by the same runs), building at the preview's sub-path so the smoke tests check the build that is deployed. Step 7 runs in a separate job, the only one allowed to write, using `scripts/pages/deploy.mjs`. Step 4 arrives with the first sim systems (PH1.2), the nightly bots with PH6.5.

### Preview URLs

GitHub Pages serves one site per repository, so builds share it by folder. The `gh-pages` branch holds the site as a single commit, rebuilt on every deploy.

| URL | What |
|---|---|
| `https://benwalley.github.io/kindred-light/` | Index of every build on the site, with commit and time, and a `?debug` link for each |
| `…/kindred-light/main/` | The latest build of `main` |
| `…/kindred-light/b/<branch-slug>/` | The latest build of a branch; the slug is the branch name in lowercase with `-` for anything else (`feat/PH1.2-flock` → `feat-ph1-2-flock`) |

**One-time setup:** in the repository's **Settings → Pages**, set **Source** to *Deploy from a branch*, **Branch** to `gh-pages` and the folder to `/ (root)`. Pages then serves whatever the deploy job pushes. Serving from `main` instead makes GitHub try to build the docs with Jekyll, which fails and serves nothing. The `gh-pages` branch carries a `.nojekyll` file so its files are served as they are.

A branch's preview is removed at the next deploy after the branch is deleted. Each build folder has a `build.json` saying which commit it is. All builds share one origin, so anything kept on the device is scoped by build path (tuning panel edits now, the world save from PH4).

## Environments

| Environment | Built from | Purpose |
|---|---|---|
| Preview | Every branch and PR | Phone testing for each step (`/b/<branch-slug>/`) |
| Main preview | `main` | Current playable build for playtesters (`/main/`) |
| Release | Tagged releases | Public build (from PH9; the site root) |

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
