---
title: Development phases
status: approved
owner: Project owner
last_updated: 2026-12-09
decisions: [DEC-0006, DEC-0012, DEC-0013, DEC-0014, DEC-0015, DEC-0016, DEC-0017, DEC-0018, DEC-0019, DEC-0020, DEC-0021, DEC-0022, DEC-0023, DEC-0024, DEC-0025, DEC-0026, DEC-0027, DEC-0028, DEC-0029, DEC-0030, DEC-0031, DEC-0032, DEC-0033, DEC-0034]
---

# Development phases

Ten phases, each ending in a playable build tested on a phone. Work one phase at a time, in order, and one numbered step at a time inside a phase. Steps marked **(mockup first)** start with a phone-viewable mockup and wait for the owner's approval before building ([ui-mockups.md](../design/ui-mockups.md), DEC-0015). After each step: a preview link and a short list of what to try on the phone (STD-09, STD-11). A phase starts only when the previous gate is met **and the owner has confirmed it**.

## Status board

Update this table as work moves. Estimates are rough guesses for one developer working with an AI assistant; replace them with actuals as phases finish, and use the actuals to re-estimate the rest.

| Phase | Milestone | Status | Estimate | Actual | Gate report |
|---|---|---|---|---|---|
| PH0 Setup | M0 | Done | 2–4 days | 1 day | Owner confirmed 2026-12-06 on the iPhone 17: preview opens, overlay and tuning panel work, 60 fps |
| PH1 Flock movement | M1 | In progress (paused, DEC-0034) | 2–3 weeks | | |
| PH2 Light, impacts and healing | M1 | Not started | 1–2 weeks | | |
| PH3 Visual style tests | M2 | Not started | 1–2 weeks | | |
| PH4 The world | M3 | Not started | 2–4 weeks | | |
| PH5 The Gloom | M3 | Not started | 1–3 weeks | | |
| PH6 Species and trust | M4 | Not started | 3–4 weeks | | |
| PH7 Veterans, outposts and home | M4 | Not started | 3–5 weeks | | |
| PH8 Deeper rings and sound | M5 | Not started | 3–5 weeks | | |
| PH9 Polish and release | M5 | Not started | 2–4 weeks | | |

Status values: Not started, In progress, At gate, Done.

---

## PH0: Setup

**Goal:** every later step ships the same way, fast.

| Step | Work |
|---|---|
| PH0.1 | Create the project with Vite, TypeScript (strict), ESLint, Prettier, Vitest and Playwright. Add the import-boundary lint rule for `sim/` (STD-01). **Done 2026-12-06** (DEC-0023). |
| PH0.2 | Add PixiJS v8 (pinned) with a full-screen canvas that handles resize and device pixel ratio (capped at 2). **Done 2026-12-06** (DEC-0024). |
| PH0.3 | Add the fixed-step loop (120 Hz, capped catch-up), the performance overlay, the debug tuning panel and `config/tuning.ts`. **Done 2026-12-06** (DEC-0025). |
| PH0.4 | Add the system skeleton: `sim/pipeline.ts` with startup validation, system contracts, the event buffer, the queries layer, debug invariants, and empty contract and knockout test suites ([modularity.md](../technical/modularity.md), DEC-0014). **Done 2026-12-06** (DEC-0026). |
| PH0.5 | Set up CI (type check, lint, tests, build, bundle size) and preview deploys on every push, hosted on GitHub Pages (DEC-0027, closes [OQ-08](../open-questions.md)). **Built 2026-12-06** (DEC-0028): `/` lists the builds, `/main/` is main, `/b/<branch>/` each branch. **Done 2026-12-06**: the first deploys are live at <https://benwalley.github.io/kindred-light/main/>, served from the `gh-pages` branch ([one-time setup](../process/workflow.md#preview-urls)). |
| PH0.6 | Confirm the docs workflow (decision log, changelog) for commits straight to `main` (DEC-0029). The PR template exists and is kept for the occasional PR. **Done 2026-12-06** (DEC-0030): `npm run docs:check` in `npm run check` and CI; the definition of done moves to each step's hand-over ([workflow](../process/workflow.md#landing-a-step-on-main)). |

**Gate:** an empty scene runs at 60 fps on the test phone and deploys automatically.

**Exit checklist:** test phone chosen ([OQ-05](../open-questions.md), iPhone 17, DEC-0031); preview URL works on it; overlay shows frame and sim time; tuning panel edits a live value.

---

## PH1: Flock movement

**Goal:** the toy. Grabbing and steering a slow murmuration with one gesture must feel good with plain shapes (DEC-0016).

> **Paused after PH1.1 (DEC-0034, proposed 2026-12-09):** the owner is replacing gravity steering with Send and Lead controls. Do not build PH1.2 onward from this plan. When the owner answers the questions in [DEC-0034](../decisions/DEC-0034-travel-not-navigation.md), this phase is rewritten (a draft new PH1 is in that record).

| Step | Work |
|---|---|
| PH1.0 | Approve the flock look and feel mockup (UI-001 rev 3: grab, murmuration, stream forming, speed; **approved 2026-12-06; rev 4 adds rock pull, approved 2026-12-06**) and the swipe and preview mockup (UI-002: **approved 2026-12-06** with the recommended options; rev 2 makes the flock slower and slow motion 8%, DEC-0032). **(mockup first)** |
| PH1.1 | Port the Fall controls at the new speeds: swipe sets gravity direction and strength, tap floats, finger down slows time, dotted path preview (CTL-01 to CTL-05). **Built 2026-12-06** (DEC-0033): on one spark until the flock arrives in PH1.2, drawn as approved in UI-002 rev 2; waiting for the owner's phone check. |
| PH1.2 | Simulate 100 sparks as typed arrays with each spark's own pull and a spatial hash. Build the `uniform` grab and the **Crowd** flocking model first, plus the grouping harness and contract tests (FLK-20 to FLK-22, FLK-50 to FLK-53). |
| PH1.2b | Add the `touch` grab (FLK-40 to FLK-46, CTL-10): hold weights, hold-to-grow reach, spreading, held-spark glow, reach ring and the held-sparks preview. Contract tests for `GrabModel`. |
| PH1.2c | Add the **blend** flocking model: murmuration (FLK-30 to FLK-36) and stream forming (FLK-60 to FLK-65), including light waves and density dimming in the plain-shape renderer. |
| PH1.3 | Collide sparks with simple rocks (circles and rounded boxes) in a hand-made test area big enough for straight runs of several seconds. Add rock pull with its halo, and include it in the preview (WLD-40 to WLD-43). |
| PH1.4 | Camera follows the main group with look-ahead (FLK-03). A plain follow camera with look-ahead came forward into PH1.1 (DEC-0033); this step makes it follow the main group. |
| PH1.5 | Expose all movement numbers on the tuning panel. Add the command log and a determinism test. |

**Gate:** grabbing and steering 100 sparks through the test area feels good on a phone, splitting and regathering the flock is understandable, and the owner signs off on the feel and the numbers in [tuning-reference.md](../design/tuning-reference.md).

**Exit checklist:** determinism test passing; sim under 4 ms at 100 sparks on the test phone (grouping and grab included); tuning values recorded in [tuning-reference.md](../design/tuning-reference.md).

---

## PH2: Light, impacts and healing

**Goal:** stakes. Landing becomes a skill and loss becomes your fault.

| Step | Work |
|---|---|
| PH2.1 | Give each spark light from 0 to 100, shown as brightness. |
| PH2.2 | **(mockup first for the danger tint)** Add the three impact bands (bounce, scatter, lose light) and sparks going out (LGT-01 to LGT-04, LGT-06). Add preview tint for risky landings (LGT-07). |
| PH2.3 | Add scattering and gathering of loose sparks (FLK-10 to FLK-14), and strays leaving the active area and landing or orbiting (FLK-70, FLK-75, WLD-32). |
| PH2.4 | Add one lit zone and one hearth that heal the flock (LGT-10). |
| PH2.5 | Add loose light motes to collect, and the collected-light pool. |

**Gate:** a trip with risky landings creates real tension; losses always feel caused by the player's own swipe.

**Exit checklist:** unit tests for every LGT and FLK rule implemented; 300 sparks within sim budget.

---

## PH3: Visual style tests

**Goal:** the game looks like itself, within budget.

| Step | Work |
|---|---|
| PH3.1 | Build the shader pipeline: nebula background, parallax stars, additive spark sprites, trails, light map, bloom ([rendering.md](../technical/rendering.md)). |
| PH3.2 | **(mockup first: the style test is the mockup round)** Build the four styles (Nebula, Ember, Aurora, Abyss) as switchable palettes on the same scene. |
| PH3.3 | Add automatic quality tiers driven by measured frame time. |
| PH3.4 | The owner scores the styles on a real phone and picks one ([scoring sheet](../process/playtesting.md#style-test-scoring)). |

**Gate:** a chosen style that runs within budget on the test phone at the highest tier it can hold.

**Exit checklist:** decision recorded and [OQ-06](../open-questions.md) closed; low-end device checked at T0/T1; danger readable at every tier.

---

## PH4: The world

**Goal:** one persistent world that grows outward from home.

| Step | Work |
|---|---|
| PH4.1 | Set up `content/` registries (rings, rock types) with validation (DEC-0011). |
| PH4.2 | Generate chunks from a seed: rings 1 to 3 (stone, ice, spring), rocks, light motes ([world-generation.md](../technical/world-generation.md)). |
| PH4.3 | Add beacons that light a region permanently, and the darkness outside lit areas (WLD-10 to WLD-13). |
| PH4.4 | Add home as the first lit rock. |
| PH4.5 | Save and load the whole world and flock with IndexedDB, with schema versioning and the first golden save ([save-system.md](../technical/save-system.md)). |
| PH4.6 | **(mockup first)** Add the map screen (lit regions, unfinished business markers) and the Journal shell with Settings. |

**Gate:** a player can explore outward for 30 minutes, light beacons, close the app and continue exactly where they were.

**Exit checklist:** generation determinism test across seeds; save round-trip test; storage eviction behavior checked on iOS and Android and noted in [DECISIONS.md](../DECISIONS.md).

---

## PH5: The Gloom

**Goal:** pressure and the signature moment. **End of M3: base functionality complete.**

| Step | Work |
|---|---|
| PH5.1 | Add Gloom clouds that grow where light is low and drift between nearby rocks (GLM-01 to GLM-05). |
| PH5.2 | Add Gloom rocks with visible shadow strength, and freeing by pushing back the shadow with light: by landing on empty Gloom rocks and from orbit on inhabited ones (GLM-10, GLM-11). |
| PH5.3 | Add capture of sparks that go out near the Gloom, and their release when the rock is freed (GLM-14, GLM-21). Add the Strays system with its first choices: strays fight the Gloom or are picked off (GLM-15). |
| PH5.4 | **(mockup first)** Build the freeing moment: slow-down, light burst, sound placeholder (GLM-12). |

**Gate:** freeing a large Gloom rock is the best moment in the game so far, in playtests.

**Exit checklist:** Gloom readable at every tier; Gloom doesn't change while the app is closed (test).

---

## PH6: Species and trust

**Goal:** connection. The world remembers you.

| Step | Work |
|---|---|
| PH6.1 | Add settlements with hearths and trust, starting with three species (Glimmers, Clingers, Puffs) and their traits, as content data. |
| PH6.2 | **(mockup first)** Add meeting settlements from orbit: no landing, give and attack from orbit, healing in orbit, Bound sparks (SOC-50 to SOC-56, CTL-06, CTL-07, CTL-11, CTL-12). Strays at settlements (SOC-25, SOC-26). |
| PH6.3 | Add kin reputation, joining at high trust and rivals at low trust (SOC-12 to SOC-32). |
| PH6.4 | Make attacking darken the area and strengthen the Gloom, and add resettling of empty rocks (SOC-57). **(mockup first)** Add pinch-in rock cards and the Journal's Colonies and Species pages. |
| PH6.5 | Balance: run scripted kind and greedy play to check that kindness out-earns attacking after about one hour (SOC-40). |

**Gate:** playtesters notice and talk about how species react to them, without being told.

**Exit checklist:** balance bots in nightly CI; trust never shown as a number in play; legal note reviewed (DEC-0007).

---

## PH7: Veterans, outposts and home

**Goal:** your own story.

| Step | Work |
|---|---|
| PH7.1 | **(mockup first)** Promote long-lived sparks to veterans with names, trail colors and small bonuses (maximum 12). Add the Journal's Flock, single-spark and Memory pages, and the pinch-in flock view. |
| PH7.2 | Write short automatic histories for veterans. |
| PH7.3 | **(mockup first)** Build the home screen: settled species, veterans, and the memory sky of lost veterans. |
| PH7.4 | Let home grow as species settle, increasing healing and flock capacity. |
| PH7.5 | Add outposts: settling sparks on empty rocks, strays who settle (OUT-07), outpost growth, light lines between outposts, species and rock fit, keepers, and Gloom pressure on weak outposts ([outposts.md](../design/outposts.md)). |

**Gate:** playtesters remember at least one veteran by name after a few sessions, and choose to build several outposts without being prompted.

**Exit checklist:** long-haul playtest started; save migrations from PH4 to PH7 schemas tested.

---

## PH8: Deeper rings and sound

**Goal:** the world keeps teaching.

| Step | Work |
|---|---|
| PH8.1 | Add ring 4: deep wells (DEC-0022), cracked rock, and Stones. |
| PH8.2 | Add ring 5: currents and Menders. |
| PH8.3 | Add ring 6: still zones and Beacons-folk. |
| PH8.4 | Add procedural ambient sound and event chimes ([audio.md](../design/audio.md); music direction [OQ-04](../open-questions.md)). |
| PH8.5 | Add Android haptics where supported (iPhone browsers don't offer web vibration). |

**Gate:** each new ring teaches its rule without any text.

---

## PH9: Polish and release

**Goal:** a stranger can pick it up and keep it.

| Step | Work |
|---|---|
| PH9.1 | **(mockup first)** Teach the game through the first few rocks only, with no text tutorial ([onboarding.md](../design/onboarding.md)). |
| PH9.2 | Make it installable as a PWA and fully offline. |
| PH9.3 | Do a performance pass on a low-end phone and tune the quality tiers. |
| PH9.4 | Run a balance and tuning pass from real playtest sessions. Accessibility settings complete ([accessibility.md](../design/accessibility.md)). |
| PH9.5 | Release checklist: legal check (OQ-07), name final (OQ-01), monetization decided (OQ-03), store or hosting pages, `v1.0.0` tag. |

**Gate:** new players learn to play without help, and testers want to keep playing after a week.

---

## After PH9

Work moves to the [backlog](backlog.md), planned in horizons. Each backlog epic that is picked up gets its own short phase-style plan (steps and a gate) appended below this line, numbered `PH10`, `PH11`, and so on.
