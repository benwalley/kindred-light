# Kindred Light

A single-player mobile web game where you use a swarm to collect light.

You play a flock of tiny lights in an endless dark hollow, and you steer it by choosing which way gravity pulls, starting from the part of the flock you touch. Free settlements from the Gloom, earn the trust of the species who live there, and they join you. One continuous world, no levels: play for two minutes or for months, and everything you do stays done.

> Working title. The original design document called the game **Flock**; the final name is an open question ([OQ-01](docs/open-questions.md)).

## Status

PH0 (setup) is in progress: PH0.1 (project tooling), PH0.2 (full-screen PixiJS canvas), PH0.3 (game loop, performance overlay and tuning panel) and PH0.4 (the simulation's system skeleton) are done; PH0.6 (docs workflow for commits to `main`) is done too. PH0.5 (CI and preview deploys) is built and its first deploy ran; the preview goes live once GitHub Pages is set to serve the `gh-pages` branch ([one-time setup](docs/process/workflow.md#preview-urls)). Then the **PH0 gate**: an empty scene at 60 fps on the test phone, deployed automatically. See the [status board](docs/roadmap/phases.md#status-board).

## Development

Needs Node 24 (see `.nvmrc`).

```bash
npm install                       # once
npx playwright install chromium   # once, for the smoke tests
npm run dev       # dev server, also reachable from a phone on the same Wi-Fi
npm run check     # type check, lint, format check, docs check, unit tests, build, bundle size
npm run size      # gzipped JS size against the 500 KB budget (PERF-06), after a build
npm run docs:check  # decision log, records, DEC/OQ references and doc links (DEC-0030)
npm run e2e       # Playwright smoke test in a phone viewport
npm run screenshot  # phone-sized portrait and landscape PNGs of the built game (default ?debug) in test-results/screenshots
```

Add `?debug` to the game's URL for the developer tools: a display test pattern, the performance overlay (top left) and the tuning panel (**Tune**, top right). Tuning panel edits are kept on that device until you press **Reset all**; to make one permanent, copy it from **Changes** into `src/config/tuning.ts`.

## Preview builds

Work is committed straight to `main` (DEC-0029). Every push is checked by CI and, if it passes, published to GitHub Pages: the current game is at <https://benwalley.github.io/kindred-light/main/>, and <https://benwalley.github.io/kindred-light/> lists every build, including any branch at `/b/<branch-name>/` (DEC-0028, [workflow](docs/process/workflow.md#preview-urls)).

## Starting a development session

Run this from the project folder at the start of every new session:

```bash
claude "Read AGENTS.md and follow it. Check the status board in docs/roadmap/phases.md, then continue from the first step that isn't done."
```

In the Claude desktop app, open this folder in a new Code session and send the same text as the first message. The session then reads the rules in [AGENTS.md](AGENTS.md), picks up the next unfinished step, and stops for your approval at each step and mockup.

## Documentation

| Start here | |
|---|---|
| [docs/README.md](docs/README.md) | Map of the docs, conventions, and how to change them when a decision changes |
| [docs/vision.md](docs/vision.md) | Pitch, the five pillars, what we refuse to do |
| [docs/design/](docs/design/README.md) | Game design, one file per system |
| [docs/technical/](docs/technical/README.md) | Architecture, simulation, rendering, saves, performance |
| [docs/process/](docs/process/README.md) | Standards, workflow, playtesting |
| [docs/roadmap/](docs/roadmap/README.md) | Milestones, phases, long-term backlog |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every decision and change of mind |
| [docs/open-questions.md](docs/open-questions.md) | What is still undecided |
| [AGENTS.md](AGENTS.md) | Rules for human and AI development sessions |

## Stack (planned)

TypeScript (strict), Vite, PixiJS v8, Vitest, Playwright. Pure deterministic simulation at 120 Hz, IndexedDB saves, installable PWA. See [architecture](docs/technical/architecture.md).
