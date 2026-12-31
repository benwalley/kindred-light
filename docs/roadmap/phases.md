---
title: Development phases
status: approved
owner: Project owner
last_updated: 2026-12-31
decisions: [DEC-0006, DEC-0012, DEC-0013, DEC-0014, DEC-0015, DEC-0016, DEC-0017, DEC-0018, DEC-0019, DEC-0020, DEC-0021, DEC-0022, DEC-0023, DEC-0024, DEC-0025, DEC-0026, DEC-0027, DEC-0028, DEC-0029, DEC-0030, DEC-0031, DEC-0032, DEC-0033, DEC-0034, DEC-0035, DEC-0036, DEC-0037, DEC-0038, DEC-0039, DEC-0040, DEC-0041, DEC-0042, DEC-0043, DEC-0044, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0058, DEC-0061, DEC-0064, DEC-0065, DEC-0066, DEC-0067, DEC-0068, DEC-0070, DEC-0072, DEC-0073, DEC-0080, DEC-0081, DEC-0082, DEC-0083, DEC-0084, DEC-0085, DEC-0086, DEC-0088, DEC-0089, DEC-0090, DEC-0091, DEC-0092, DEC-0093, DEC-0094, DEC-0095, DEC-0096, DEC-0097, DEC-0098, DEC-0100, DEC-0102, DEC-0104, DEC-0105, DEC-0106, DEC-0107, DEC-0108, DEC-0109, DEC-0110, DEC-0111, DEC-0112, DEC-0113, DEC-0114, DEC-0115, DEC-0116, DEC-0118, DEC-0119, DEC-0120, DEC-0121, DEC-0122, DEC-0123, DEC-0124, DEC-0126, DEC-0127, DEC-0128, DEC-0129, DEC-0131, DEC-0134, DEC-0135, DEC-0137, DEC-0138, DEC-0141, DEC-0144, DEC-0146, DEC-0147, DEC-0148, DEC-0149, DEC-0150, DEC-0151, DEC-0152, DEC-0153, DEC-0154]
---

# Development phases

Ten phases, each ending in a playable build tested on a phone. Work one phase at a time, in order, and one numbered step at a time inside a phase. Steps marked **(mockup first)** start with a phone-viewable mockup and wait for the owner's approval before building ([ui-mockups.md](../design/ui-mockups.md), DEC-0015). After each step: a preview link and a short list of what to try on the phone (STD-09, STD-11). A phase starts only when the previous gate is met **and the owner has confirmed it**.

## Status board

Update this table as work moves. Estimates are rough guesses for one developer working with an AI assistant; replace them with actuals as phases finish, and use the actuals to re-estimate the rest.

| Phase | Milestone | Status | Estimate | Actual | Gate report |
|---|---|---|---|---|---|
| PH0 Setup | M0 | Done | 2–4 days | 1 day | Owner confirmed 2026-12-06 on the iPhone 17: preview opens, overlay and tuning panel work, 60 fps |
| PH1 Flock travel | M1 | Done | 2–3 weeks | 10 days | Owner confirmed 2026-12-15 on the phone: Lead with small kicks and hold to brake, Send and groups, planets, the Orbits flock; PH1.13 skipped (DEC-0081). Released as 0.1.0 |
| PH2 Light, impacts and healing | M1 | Done | 1–2 weeks | 8 days | Owner confirmed 2026-12-23 on the phone: risky landings, losses you cause, sparks going out, waiting sparks that glint when found, healing at the lit zone and the hearth, loose motes and the pool. Exit checklist: every LGT and FLK rule built has a unit test (feel and look rules with no number checked on the phone); 300 sparks about 0.2 ms a sim step, flat over 20 minutes spread 40,000 px wide (PERF-01, DEC-0079). Released as 0.2.0 |
| PH3 Visual style tests | M2 | Done | 1–2 weeks | 3 days | Owner confirmed 2026-12-28 on the phone: the space behind the flock in Aurora (UI-015 rev 7) with crisp sparks (DEC-0106), quality tiers that pick themselves and hold T3 on the iPhone 17 (DEC-0105). Exit checklist: OQ-06 closed (DEC-0106); T0 and T1 checked on the test phone by holding them (no lower-end phone to hand; slower phones are covered by the governor's faked-phone tests); danger readable at every tier, as tiers change only the backdrop and the followers' glow and planets keep their rims. Released as 0.3.0 |
| PH4 The world | M3 | Done | 2–4 weeks | 3 days | Owner closed it 2026-12-30 after confirming every step on the phone: the rings, the dark and beacons, settling home, saves, the map and Journal, glowing rocks and crystals. Exit checklist: generation across seeds tested (`ph4-exit-generation`); save round trip tested (DEC-0123); storage eviction checked on the iPhone, Android not to hand (DEC-0124). PH5 not started until the owner says. Released as 0.4.0 |
| PH5 The Gloom | M3 | In progress | 1–3 weeks | | |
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

## PH1: Flock travel

**Goal:** the toy. Flying your leader with the flock streaming behind (Lead), and sending it safely across space with a tap (Send), must feel good with plain shapes (DEC-0035).

> **Changed (2026-12-09):** this phase was "Flock movement", built around gravity steering (DEC-0016). The owner replaced that with Send and Lead (DEC-0034, DEC-0035). Steps PH1.2 to PH1.5 are removed; the new steps start at PH1.6, because step IDs are never reused.

| Step | Work |
|---|---|
| PH1.0 | Approve the flock look and feel mockup (UI-001 rev 3: grab, murmuration, stream forming, speed; **approved 2026-12-06; rev 4 adds rock pull, approved 2026-12-06**) and the swipe and preview mockup (UI-002: **approved 2026-12-06** with the recommended options; rev 2 makes the flock slower and slow motion 8%, DEC-0032). **(mockup first)** UI-002 is superseded by UI-003 (DEC-0035). |
| PH1.1 | Port the Fall controls at the new speeds (CTL-01 to CTL-05). **Built 2026-12-06** (DEC-0033), then **replaced by DEC-0035** before the phone check: the gravity controls go in PH1.7. What it added that stays: the spark arrays, the Integrate system, the command queue, the follow camera and the play scene. |
| PH1.2 | Removed (DEC-0035): 100 sparks with each spark's own pull and the `uniform` grab. |
| PH1.2b | Removed (DEC-0035): the `touch` grab. |
| PH1.2c | Removed (DEC-0035): moved to PH1.11. |
| PH1.3 | Removed (DEC-0035): moved to PH1.10. |
| PH1.4 | Removed (DEC-0035): the camera is part of PH1.7 and PH1.9. |
| PH1.5 | Removed (DEC-0035): moved to PH1.13. |
| PH1.6 | **(mockup first)** Approve mockup **UI-003**: Lead (thrust by swipe length, camera on the leader), Send (tap to send at the safe speed, free camera), double tap to switch, the selected group following and avoiding planets, the rush telegraph above the safe speed, groups by drawing a loop, and pinch zoom out to a map. Answers [OQ-28](../open-questions.md) (slow motion in Lead). **Done 2026-12-09:** rev 2 approved (DEC-0038). |
| PH1.7 | Lead on one spark, you, as approved in UI-003 rev 2 (DEC-0038): the `thrust` command with strength from swipe length and the gold thread (CTL-05, CTL-14), slow motion at about 30% while a finger is down (CTL-19), the heading line and speed ring, top speed about 420 px/s, coasting, the camera centred on the leader, pinch zoom (CTL-17). Remove the gravity controls (`setGravity`, `float`, Grab, the preview). **Built 2026-12-09** (DEC-0039): a new Steering system turns pushes into the leader's flight; the heading line runs the sim's own code on a copy. A tap does nothing until PH1.9. **Done 2026-12-09:** the owner confirmed it on the phone, with no friction in space (DEC-0040). |
| PH1.8 | 100 sparks following the leader: typed arrays, spatial hash, the **Steering** system with its `follow` model, and the **Crowd** flocking model first. Contract tests (FLK-20 to FLK-22, FLK-80). Also the seeded random streams (`sim/rng.ts`, SIM-06) for where sparks start and their places, the spark count on the overlay, and the sim benchmark in CI. Starting numbers: [tuning-reference.md](../design/tuning-reference.md#following-ph18), from UI-003 rev 2. **Built 2026-12-09** (DEC-0042): new Spatial hash and Flocking systems; the Flocking system keeps FLK-20 to FLK-22 around any model; `npm run bench` and its CI job. **Done 2026-12-11:** the owner confirmed it on the phone. |
| PH1.9 | Send: double tap to switch (CTL-13), free camera that pans, tap to send the selected group at the safe speed with a destination marker, milling on arrival (FLK-81, CTL-15, CTL-18). **Built 2026-12-11** (DEC-0043): switching is a `mode` command and the group has an order (Lead, hold, go to a point); the mode chip, corner marks, switch label and ripple, the edge arrow back to you. **Done 2026-12-11:** the owner confirmed it on the phone. |
| PH1.10 | Planets and avoidance: circles with pull and halo (WLD-40 to WLD-43), the **Avoidance** system with look-ahead and agility, collisions, and the rush telegraph (FLK-82 to FLK-84). Contract tests for avoidance: never fails below the safe speed. **Built 2026-12-11** (DEC-0044): a seeded test field until PH4.2; new Field, Avoidance and Forces systems; bounces in Integrate with a `Contact` event; sent groups go round planets; warm followers, hit flashes and the heading line's cross. **Done 2026-12-11:** the owner confirmed it on the phone. |
| PH1.11 | The **blend** flocking model: murmuration (FLK-30 to FLK-36) and stream forming behind the leader (FLK-60 to FLK-65), with light waves and density dimming. **Built 2026-12-11** (DEC-0047): `flock.model` picks `blend` (default) or `crowd` on the tuning panel; the stream forms along the leader's trail in the `follow` model; pushes and hits start waves; the shape mills, swarms or flows; followers stretch and brighten as they turn and dim where packed. **Rebuilt 2026-12-13 as the `orbits` look** (DEC-0054 to DEC-0056, UI-004 rev 8): the `orbit` steering model and the `drift` flocking model, the new default (`flock.model` 2); `blend` and `crowd` stay on the tuning panel. **Revised 2026-12-13** (DEC-0058, UI-004 rev 9): the speed ring shows where you're headed, a full push is 100 px/s, sparks 1.25× bigger. The leader orbits a planet instead of resting on it (CTL-20, DEC-0061). Swipes set the engine's thrust, which stays on (CTL-14, DEC-0065, UI-005). **Done 2026-12-13:** the owner confirmed it on the phone. |
| PH1.12 | **(mockup first)** Groups: in Send, choose how many of the selected group to send on a small card, and later how many of each kind (DEC-0066, DEC-0067, mockup UI-006 rev 2, **approved 2026-12-13**); tap a group to select it and open its card, gathering scattered sparks (CTL-16, FLK-86). Was: draw a loop to split. **Built 2026-12-13** (DEC-0068): a new Groups system owns which group each spark is in; `send` takes a group and a count and `join` calls a group back; a sent group is led by one of its sparks and waits for them to gather; groups merge where one stops. The card, the chosen sparks' glow, sent groups' counts, lines and rings. Scattered and left-behind sparks gather in PH2. **Changed 2026-12-15** (DEC-0070): tap a group for Split and Info, a marker on each group, names, several groups at once to send or Merge; mockup UI-007 rev 5 **approved 2026-12-15** (DEC-0072): select by taps, send by a hold (0.15 s, choose who goes at 1.2 s), double tap a moving group to stop it, floating Split, Merge and Info, markers, names and colours; groups merge only with Merge. **Rebuilt 2026-12-15** (DEC-0073): `split`, `merge`, `stop`, `name` and `colour` commands; names and colours in the groups table; taps select at once, a hold sends, a longer hold opens the chooser; the toast, markers, edge arrows, floating buttons, split card, info popup and chooser. The how-many card is gone. Group markers show in Lead too (DEC-0074). **Done 2026-12-15:** the owner confirmed it on the phone. |
| PH1.13 | Every movement number on the tuning panel. Command log and a determinism test. **Skipped 2026-12-15** (the owner, DEC-0081): the movement numbers are already on the tuning panel; the command log and a full determinism test wait for saves or replays. |
| PH1.14 | Swipes give a small kick (about 200 full swipes to top speed, nothing stays on), a single tap in Lead does nothing, and play starts zoomed in at twice the old closest zoom (DEC-0080). **Built 2026-12-15** (DEC-0080): `lead.kick`, `lead.orbitRelease` and `camera.zoomStart` on the tuning panel. **Done 2026-12-15:** the owner confirmed it on the phone. |
| PH1.15 | **(mockup first)** A way to stop in Lead (the owner: a stop button or a long swipe back). Mockup UI-010 rev 1 (Button, Swipe back, Hold, Tap; <https://claude.ai/artifact/6YRorNoMbBM6hUjw2cg6sg>): **the owner chose Hold, 2026-12-15** (DEC-0082). **Built 2026-12-15** (DEC-0082): hold a finger still in Lead to brake (`brake` command, `braking` state, `lead.brake`, `input.brakeHold`), the cool toast and the chevrons. **Done 2026-12-15:** the owner confirmed it on the phone. |

**Gate:** flying and sending 100 sparks through a field of planets feels good on a phone; a crash at speed feels like your own choice; switching between Lead and Send is never confusing; the owner signs off on the feel and the numbers in [tuning-reference.md](../design/tuning-reference.md).

**Exit checklist:** determinism test passing (waived by the owner, DEC-0081: SIM-02 tests cover it until saves or replays); sim under 4 ms at 100 sparks on the test phone (steering, avoidance and flocking included); tuning values recorded in [tuning-reference.md](../design/tuning-reference.md).

---

## PH2: Light, impacts and healing

**Goal:** stakes. Landing becomes a skill and loss becomes your fault.

| Step | Work |
|---|---|
| PH2.1 | **(mockup first:** it changes how every spark looks, STD-17**)** Give each spark light from 0 to 100, shown as brightness. Mockup UI-011 rev 1 (Dim, Ash, Shrink, Gutter; <https://claude.ai/artifact/XxX3Mq3SYk74LEKHneehvU>) **the owner chose Shrink, 2026-12-19** (DEC-0083). **Built 2026-12-19** (DEC-0086): a new Light system owns each spark's saved `light`, every spark starts full, and sparks are drawn smaller and dimmer with less light, their glow going out (`light.shrinkTo`, `light.dimTo`, `light.showEase`); your spark never drops below `light.youMin` (DEC-0084). Nothing changes light in play until PH2.2: the tuning panel's **Hit near you** and **Heal all** try it. **Done 2026-12-19:** the owner confirmed it; for now being weak only makes your spark dimmer (DEC-0088). |
| PH2.2 | Add the three impact bands (bounce, scatter, lose light) and sparks going out (LGT-01 to LGT-04, LGT-06), with the rush telegraph approved in UI-003 (LGT-07, FLK-84). Decided: your own spark never goes out, it gets weak (DEC-0084, OQ-30); every spark holds 100 for now (DEC-0085, OQ-25). For now being weak only makes your spark dimmer (DEC-0088); what it does in play stays open ([OQ-35](../open-questions.md#oq-35)). **Built 2026-12-19** (DEC-0089): a new optional Impact system turns each hit into a band (`impact.model`, `bands`); past `impact.soft` the spark is knocked loose (since DEC-0090 it drifts on its momentum for `group.scatterWait`, then flies back to its group), past `impact.hard` it also loses `impact.lossPerOverspeed` light per px/s over; Light puts out a spark with none left, which swells amber and fades (UI-003) and is gone (`GONE`, skipped by every system). The rush telegraph is PH1.10's. **Done 2026-12-22:** the owner confirmed it. |
| PH2.3 | **(mockup first)** Scattering and gathering of loose sparks (FLK-10 to FLK-14). Already built: knocked loose sparks drift and fly back (FLK-12, DEC-0090), left-behind sparks wait (FLK-14, DEC-0078) and rejoin a group that passes (FLK-11); rivals collecting them (FLK-13) come with species in PH6. A spark left waiting keeps its light; only the Gloom can take it (FLK-10, DEC-0091). Whether a waiting spark looks different: mockup UI-012 rev 1 (Same, Ring, Beacon, Cool; <https://claude.ai/artifact/XvjNHnk8f3qCK5WGzejzrc>), **the owner chose Same, with Glint when found, 2026-12-22** (DEC-0093). **Built 2026-12-22** (DEC-0093): Groups emits `Gathered` as a group takes a waiting spark back, and a pale gold ring glints there; the tuning panel's **Leave some behind** (`debugLeave`) leaves the 8 sparks nearest you waiting, to try it. **Done 2026-12-22:** the owner confirmed it. Strays (FLK-70, FLK-75, WLD-32) move to PH5.3 (DEC-0092). |
| PH2.4 | **(mockup first:** a lit zone and a hearth are new things in play**)** Add one lit zone and one hearth that heal the flock (LGT-10). How they show, and the healing rates: mockup UI-013 rev 1 (Zone: Wash, Edge, Dust, None; Hearth: Glow, Corona, Flame; Healing: Grow, Glimmer, Motes; <https://claude.ai/artifact/TqTv2MiVECyrnqAQvMgsh1>): **the owner chose Wash, Glow and Glimmer, 2026-12-23,** with 2, 10 and at most 15 light a second (DEC-0094). Revs 2 and 3 tried faint wisps of light from the hearth; the owner turned them down for now (DEC-0096). **Built 2026-12-23** (DEC-0095): a new optional Healing system asks Light for the light the lit zone (`heal.zoneRadius` round the start planet) and the hearth (a new planet in the test field, `field.hearth*`) give, a slice of the sparks each step, added up to `heal.cap`; the Wash, the hearth's Glow and Glimmer are drawn as in UI-013; `heal.*` on the tuning panel. **Done 2026-12-23:** the owner confirmed it. |
| PH2.5 | **(mockup first:** loose motes and the pool are new things in play**)** Add loose light motes to collect, and the collected-light pool. How motes look, what gathering shows, whether the pool shows in play, and how it is spent to heal: mockup UI-014 rev 1 (Motes: Seed, Ember, Star; Gather: Absorb, To you, Pop; Pool: None, Halo, Orbit, Corner; Spend: Not yet, Button, Auto; <https://claude.ai/artifact/D5ZzkgtxGK4MkcuqbvswJd>): **the owner chose Ember, Absorb, Halo and Auto, 2026-12-23** (DEC-0097), Auto to be revisited at PH4.3. **Built 2026-12-23** (DEC-0098): a new optional Motes system places motes from the seed, tile by tile, and keeps those gathered; Light keeps the pool and spends it by a swappable spend model (`motes.spend`); Ember, Absorb and Halo are drawn; every number is under `motes.*` on the tuning panel. **Done 2026-12-23:** the owner confirmed it. |

**Gate:** a trip with risky landings creates real tension; losses always feel caused by the player's own swipe.

**Exit checklist:** unit tests for every LGT and FLK rule implemented; 300 sparks within sim budget.

---

## PH3: Visual style tests

**Goal:** the game looks like itself, within budget.

| Step | Work |
|---|---|
| PH3.1 | Build the shader pipeline: nebula background, parallax stars, additive spark sprites, trails, light map, bloom ([rendering.md](../technical/rendering.md)). **Built 2026-12-26** (DEC-0100): a new `render/effects/` with the nebula, far and near star layers, the light map, trails and bloom, shaders in `render/shaders/`, colours from `render/styles/` (one style, Plain, the game's colours); sparks were already additive sprites. Each pass is its own switch under `fx.*` on the tuning panel, **all off**, so nothing on screen changes until the style round (DEC-0075's crisp sparks stay as approved); spark lights and trails are capped (DEC-0079). **Done 2026-12-27**, with PH3.2: its nebula and star layers were replaced by the sky (DEC-0102); the light map, trails and bloom stay off until PH3.4. |
| PH3.2 | **(mockup first: the style test is the mockup round)** Build the four styles (Nebula, Ember, Aurora, Abyss) as switchable palettes on the same scene. **Built 2026-12-27** (DEC-0102): the round became mockup UI-015, and the owner approved rev 7, the space behind the flock: volumetric nebulae lit gold round hot blue-white stars, small bubbles and knots, a textured deep blue sky with golden star clouds and many tiny stars, and depth stars behind the world (`render/effects/` sky, nebula cache, depth stars; `nebula.frag`, `sky.frag`). Palettes **Aurora** (default), Violet and Plain (`fx.style`) stand in for the four styles; the owner's dial values are the defaults; one switch, `fx.sky`, on. Exact and fixed in cost anywhere in a huge world (DEC-0079). Bloom, trails and the light map stay off; which a style turns on is PH3.4's. **Done 2026-12-27:** the owner confirmed it. |
| PH3.3 | Add automatic quality tiers driven by measured frame time. Also: a test that no frame draws more than `fx.skyStrips` strips of the nebula cache (PH3.2's browser test sees that it was drawn in strips, not how many a frame; DEC-0079). **Built 2026-12-27** (DEC-0104): four tiers as caps on the tuned `fx.*` values (T3 the approved look; T2 fewer sky samples; T1 a half-size nebula cache, no bloom; T0 no sky, the star tile), picked by a swappable governor (`budget`, `fixed`; `app/quality/`) that judges frame times against 60 fps (30 on a screen capped there, Low Power Mode), descends while slow, keeps the best tier at the bottom, climbs after good play and never flickers; remembered per device (SAV-06). A tier change redraws the sky in strips and fades it, never all at once; the nebula cache's scheduling is a pure `NebulaPlan`, unit-tested over 20,000 frames for at most `fx.skyStrips` strips a frame. **Done 2026-12-28:** the owner approved the lower tiers on the phone and switched automatic on (`quality.force` −1), followers keeping their glow at T0 (DEC-0105). |
| PH3.4 | The owner scores the styles on a real phone and picks one ([scoring sheet](../process/playtesting.md#style-test-scoring)). **Done 2026-12-28** (DEC-0106): after PH3.3 on the phone the owner picked the look as built, **Aurora** (UI-015 rev 7), with bloom, trails and the light map off and the sparks crisp; no scoring sheet, as the round had become UI-015. Violet and Plain stay behind `?debug`; the Gloom's look waits for PH5. |

**Gate:** a chosen style that runs within budget on the test phone at the highest tier it can hold.

**Exit checklist:** decision recorded and [OQ-06](../open-questions.md) closed; low-end device checked at T0/T1; danger readable at every tier.

---

## PH4: The world

**Goal:** one persistent world that grows outward from home.

> **Planned 2026-12-28** (DEC-0107, closes OQ-29): rings take turns, a species then a monster, and the old ring rules (ice, springs, cracked rock, deep wells, currents, still zones) are dropped. PH4 generates rings 1 to 3 as planets that differ by size, spacing and colour; their encounters come when their systems exist (species in PH6, monsters once fighting exists, OQ-39). DEC-0011 (content as data) is confirmed.

> **Changed 2026-12-28** (DEC-0110): the opening and the loop. A new game starts with about 10 sparks near one empty planet that you settle as home, which makes sparks; you explore for motes and glowing rocks that your swarm mines for lasting upgrades; planets are few and very far apart, now and then in small groups, with rock fields between. PH4.2 and PH4.4 change below and PH4.7 is added; roaming Gloom swarms go to PH5, talking and taking settlements to PH6.

| Step | Work |
|---|---|
| PH4.1 | Set up `content/` registries (rings, planet kinds) with validation and the saved ID table (DEC-0011, CNT-01 to CNT-03, DEC-0107). **Built 2026-12-28** (DEC-0108): `src/content/` with the rings 1 to 7 (distances, encounter kind taking turns, planet kind weights), the planet kinds `planet`, `hearth` and `home`, a strings table, `validateContent` run by a unit test, the saved ID table (`idTable`, `remapIds`) for PH4.5, and the pipeline rejecting contracts that list content no registry has (MOD-11). Content is pure like the sim (ESLint, `tsconfig.sim.json`). Nothing reads it yet and nothing on screen changes; PH4.2's generation is the first reader. **Done 2026-12-28:** the owner moved on to PH4.2. |
| PH4.2 | Generate chunks from a seed: rings 1 to 3 with their own planet sizes and colours (DEC-0107), few planets very far apart with rare small groups and rock fields between (DEC-0110), the places of glowing rocks (PH4.7), light motes ([world-generation.md](../technical/world-generation.md)). Gathered motes are gone for good (DEC-0109, closes [OQ-36](../open-questions.md#oq-36)), as PH2.5 built them. How the rings look gets a mockup before it is built (STD-17): mockup UI-016 rev 1 (Planets: Even, Grows, Clusters; Colour: Same, Rings, Deepen; Edge: Blend, Sharp; the real game with its planets swapped; <https://claude.ai/artifact/QWhbTYGSG55SaPEHZ3qoCx>), the owner chose **Grows, Rings, Blend** and asked for few planets far apart (DEC-0110); rev 2 (rock fields and groups too) was **approved** with Very far, Rocks Some, Groups Rare (DEC-0111). **Built 2026-12-28** (DEC-0112): `RingsField` (`src/sim/rings-field.ts`) generates rings 1 to 3 and on from the seed, cell by cell, as UI-016 rev 2 shows, behind `field.layout` 1; every number is in `tuning.field` and on the debug panel; the renderer draws the rings' colours and the rocks. The start planet, hearth and lit zone stay until PH4.4; glowing rocks' places move to PH4.7 (OQ-40 is open). **Done 2026-12-28:** the owner closed it. |
| PH4.3 | **(mockup first)** Darkness where you haven't been (DEC-0114), and beacons that light a region permanently (WLD-10 to WLD-17). Revisit Auto spending of the light pool (LGT-15, DEC-0097) now that beacons take light too. Mockup UI-017 rev 1 (Dark: None, Dim, Dark; Beacon: Ember, Ring, Crystal; Feed: Near, Stop, Card; Moment: Wave, Fade; <https://claude.ai/artifact/JZ3QHibyfeZxWx3Q7oCuoH>); rev 2 takes the dark from a second mockup (UI-018, dropped): never-visited black, where you have been Dim, bright round your groups, a Cloud edge, beacons lighting a round area with the Wave. **Approved 2026-12-29 with Ring and Stop** (DEC-0115). Rev 3 (DEC-0116): sight about half (625 px), where you have been as bright as where you are, nothing shows in the dark. **Built 2026-12-29** (DEC-0118): two new optional systems: Beacons places beacons from the seed and takes the pool while you stop beside one, and Sight remembers where your groups have seen. Light pours the pool into a beacon before hurt sparks (LGT-15), and lit beacons heal. The renderer draws the dark (one shader pass, cloud edge), the Ring beacons, the light flowing in, the flare, the Wave and the zoom-out moment. Every number is under `beacons.*`, `sight.*` and `heal.beaconRate` on the tuning panel, which also has Fill the pool and Jump to a beacon. Nothing is saved yet (PH4.5). **Changes asked 2026-12-29** (DEC-0120): the light spreading from a newly lit beacon becomes a wave of energy in one strong colour, its look chosen in UI-019 rev 2. **Changed wave built 2026-12-29** with PH4.4 (DEC-0122): the smoke wave (Wisps) with the zoom out tied to the light, and a spark of light inside a filling beacon (DEC-0121). **Owner confirmed 2026-12-29** on the phone. |
| PH4.4 | **(mockup first)** Find and settle your first planet: a new game starts with you and about 10 sparks near one empty planet, the only thing close by; settling it makes it home, in your colour, and it makes sparks up to its limit whenever you hold it (WLD-20, OUT-02, DEC-0110, DEC-0064). Replaces the test field's start planet, hearth and lit zone. Mockup UI-019 rev 1 (Start: Beside, Near, Far; Settle: Stop, Orbit, Land; Home: Glow, Rim, Lights; New: Rise, Bud, Flare; the real game as built through PH4.3; <https://claude.ai/artifact/NEg318fqepyaXwstiL9bU9>): the owner chose Glow and Bud and asked for the **planet card** in place of the three ways to settle: tap the planet you orbit to put sparks on it or take them off, one spark settles the first planet, a gold ring closes and it glows, and its sparks wait in one tight ring (DEC-0119); rev 2 added the planet card and the wave; revs 3 to 5 made the wave smoke (Wisps, a gold edge and a blue trail, the zoom out with it, DEC-0120) and refined the card: in one place, from a tap in Send too, showing how many sparks it takes (DEC-0121). Rev 7 (the smoke ends exactly as the light does, with the owner's own wave numbers) **approved 2026-12-29**. **Built 2026-12-29** (DEC-0122): a new optional system, Home, takes `putOn` and `takeOff` from the planet card, settles home with one spark, buds up to its limit and heals in its light; sparks on it are `HELD`; the hearth and the lit zone are gone; a new game starts with 10 sparks about 550 px from the planet. Every number is under `home.*` and `wave.*` on the tuning panel. Nothing is saved yet (PH4.5). **Owner confirmed 2026-12-29** on the phone. |
| PH4.5 | Save and load the whole world and flock with IndexedDB, with schema versioning and the first golden save ([save-system.md](../technical/save-system.md)). **Built 2026-12-29** (DEC-0123): `src/save/`, sections with their own versions, written every 5 s and when the page is hidden, only what changed; a newer build's save is left alone, a broken one backed up; New world on the tuning panel; golden save `tests/saves/v1.json`. **Owner confirmed 2026-12-29** on the phone. |
| PH4.6 | **(mockup first)** Add the map screen (lit regions, unfinished business markers) and the Journal shell with Settings. Mockup UI-020 rev 1 (Look: World, Chart, Stars; Marks: Glyphs, + Words, + Pulse; Map: Pinch only or a glyph; Journal: Sheet or Full; Later pages: dim or hidden; <https://claude.ai/artifact/CLW8eQzsQUUwKeU4JRe7z7>): the owner chose **World, + Words, Sheet + tabs, Pinch only, later pages hidden** (DEC-0125); rev 2 **approved 2026-12-29**. **Built 2026-12-29** (DEC-0126): pinch out past play's farthest zoom to the map (the dark pass drawn coarser far out), marks with words for home, your groups, lit and started beacons and sparks waiting, a card for each, Back to you; on the map a drag moves the camera in Lead too. The Journal glyph pauses the game and opens World and Settings (Graphics, Motion, Your world). Every number is under `map.*` on the tuning panel. **Owner confirmed 2026-12-29** on the phone. |
| PH4.7 | **(mockup first)** Glowing rocks: your swarm mines one by swarming it for a lasting upgrade to the whole swarm, and it is used up; richer farther out (PRG-09, DEC-0110). Which upgrades, how much and how mining looks are decided first ([OQ-40](../open-questions.md#oq-40)). **Decided 2026-12-29** (DEC-0127): glowing rocks lie in groups; tap a group and pick groups to mine it, about 10 sparks to a rock, all at once; each rock holds a crystal or nothing (a surprise); crystals go into your stores and are set for good into a planet you hold from its planet card. Speed, Toughness, Sight and Light help the whole swarm; holds more sparks and makes sparks faster help their planet (defence and Strength wait for PH5); a taken planet loses its crystals (built with taking, PH5). A Stores page in the Journal. Mockup UI-021 rev 1 (Rocks: Embers, Geodes, Halo; Mining: Swarm, Peck, Draw; Found: Crack, Burst, Rise; Card: crystal row or tab; <https://claude.ai/artifact/JgS8GfBGmFCnsyfCHpU2Sf>): the owner chose **Geodes** for now (drawn properly with the planets later, EP-047), **Peck**, **Rise** and the **crystal row** (DEC-0128); rev 2 **approved 2026-12-29**, with a tap on rocks your leader is near opening their card in Lead too. **Built 2026-12-30** (DEC-0129): an optional Crystals system, rocks from the seed, crystals' boosts in the tuning every system reads, a `crystals` save section (schema 2), the rocks' card, the crystal row and the Journal's Stores page. **Owner confirmed 2026-12-30** on the phone. |

**Gate:** a player can explore outward for 30 minutes, light beacons, close the app and continue exactly where they were.

**Exit checklist:** generation determinism test across seeds; save round-trip test; storage eviction behavior checked on iOS and Android and noted in [DECISIONS.md](../DECISIONS.md). *So far:* generation across seeds is tested (`tests/unit/ph4-exit-generation.test.ts`: planets, rocks, motes, beacons, glowing rocks and their crystals, the same for the same seed in any order of looking, different for each seed); the save round trip is tested (PH4.5, DEC-0123); eviction checked by the owner on the iPhone, Android not to hand (DEC-0124). PH4 closes after PH4.6 and PH4.7 (DEC-0124).

---

## PH5: The Gloom

**Goal:** pressure and the signature moment. **End of M3: base functionality complete.**

Re-planned (DEC-0134) around the Gloom as shades and the planets it holds (GLM-30 to GLM-38): it is always the enemy, a fight dims a spark (LGT-33), nothing is captured, you attack a Gloom planet from its planet card, and it comes for your planets with a warning when a swarm enters their light. Monsters come later (PH8). Started 2026-12-30.

| Step | Work |
|---|---|
| PH5.1 | **(mockup first)** The Gloom's look and the fight (VIS-06): shades, a Gloom planet and its shadow (GLM-11), a Gloom planet keeping Held sparks (GLM-39), sparks and shades draining each other as they fight (LGT-33), attacking from the planet card (GLM-10), the warning at your planet (GLM-37). Mockup UI-022, then piece by piece, each approved before the next (DEC-0137): the shades (UI-023, approved, DEC-0138), the fight (UI-024, approved, DEC-0141), the smoke (UI-025, approved, DEC-0144); then, at the owner's choice, the attack card, the Held's choice and the warning (UI-026, approved, DEC-0149). **Done 2026-12-30:** every mockup approved; the warning is the Journal beating red (DEC-0147, DEC-0148), and the attack card says nothing of the Gloom's strength (DEC-0146). |
| PH5.2 | Gloom planets and shades: some planets start Gloom-held from the seed, more and stronger farther out; each makes shades up to a limit; its shadow shows how many it holds; some also keep Held sparks; saved (GLM-30, GLM-11, GLM-39, GEN). **Built 2026-12-30** (DEC-0150): an optional Gloom system; which planets, their limits, shades' light and Held from the seed (about a third of ring 2's planets, half of ring 3's, most past it); shades worked out from play time (one each 30 s up to the limit); the approved smoke, thicker with more shades, and the rings of shades and Held; a `gloom` save section (schema 5); on the tuning panel, Jump to a Gloom planet and Thin the Gloom. Tapping a Gloom planet does nothing yet: its card comes with attacking (PH5.4). **Done 2026-12-30:** the owner confirmed it. |
| PH5.3 | The fight: sparks and shades meet and trade light (LGT-30 to LGT-33); small roaming swarms attack your groups (GLM-35); which side is stronger is readable before you commit (LGT-32). Fight numbers set by feel. **Built 2026-12-30** (DEC-0151): an every-10-s chance for each of your groups near a Gloom planet to draw a swarm, rising the longer it stays put; shades share your sparks out, lock within reach and drain them as they are drained back, spare sparks helping; moving away breaks a lock and shades can't keep up with a sent group; a swarm that can't find a fight goes home. Drawn with the approved shades and fight (UI-023, UI-024): ribbon beams, glitter, shades shrinking as they fade, bursts. You judge the Gloom's strength by how many shades come and how they fade, never by a number (DEC-0146). The Gloom's section of the save goes to version 2 (schema 6); on the tuning panel, Send a swarm and every fight number under `gloom`. **Done 2026-12-30:** the owner confirmed it. |
| PH5.4 | Attacking a Gloom planet from its planet card, and freeing it when its last shade is gone; a freed planet with only shades is empty again, yours to settle; at a planet with Held sparks (who never fight, GLM-40) choose on the card to take it, leave them, or give them light, which brightens them; how they react comes with trust in PH6 (GLM-10, GLM-33, GLM-16, GLM-41, GLM-42, DEC-0135). Holding any planet, not only home, is built here too, and the Held who join you are plain sparks until PH6.2 (DEC-0152). **Built 2026-12-30** (DEC-0153): tap a Gloom planet (in Lead within 300 px of it, in Send from anywhere) for its card as UI-026 rev 3 shows: whose sparks and how many, Attack with n; the brightest go and stand just off it, the rest wait behind. Its whole ring comes out in a line to meet them; Pull back sends yours away and the defenders home. With its last shade gone it is freed ("Freed" for now; the moment is PH5.7) and never fills again: with no Held it is empty and its card settles it like home; with Held, the card opens on them: Take it (yours, a third of them budding on it as plain sparks), Leave them (brightening slowly) or Give them light (from your sparks nearby; warm motes fly down and they brighten). Any planet nobody holds can be settled like home, holding sparks by its size, gold once settled. Schema 7 (`home` 2, `gloom` 3); on the tuning panel, Jump to the Held and every number under `gloom`. **Done 2026-12-31:** the owner confirmed it. |
| PH5.5 | The Gloom comes for your planets: a warning when a swarm enters a planet's light, an attack that starts slowly and speeds up, sparks on and near it defending, a planet taken (losing its crystals, OUT-16); the Gloom takes empty planets (GLM-31, GLM-37, GLM-38). **Built 2026-12-31** (DEC-0154): every 10 s each planet you hold may draw a raid (3%) from the nearest Gloom planet within 6 screens, half its shades, at most 16; it drifts in at 40 px/s and, once in the planet's light, the Journal beats red (DEC-0148) and it comes from 25 px/s, faster each second. At the planet its ring's sparks come off as a group of guards on the raid's side and it makes no sparks; beaten, the guards go back on, and the Journal says under Lately that it held. With no spark of yours near it and none on it for 4 s it is taken: a Gloom planet refilling by its size, its crystals lost; home too, which can be freed and settled again. Near your planets and groups the Gloom also raids the nearest empty planet (2% a check) and planets whose Held you left. Schema 8 (`home` 3, `gloom` 4); on the tuning panel, Raid a planet and every number under `gloom`. |
| PH5.6 | Strays, moved from PH2.3 (DEC-0092): they drift until they land on or orbit a planet, travelling beyond the active area on a cheap path (FLK-70, FLK-75, WLD-32), and fight shades they meet (GLM-15). Groups no longer become strays: a new leader takes over at once (FLK-85, DEC-0131). |
| PH5.7 | **(mockup first)** The freeing moment: slow-down, light burst, sound placeholder (GLM-12). |

**Gate:** freeing a large Gloom planet is the best moment in the game so far, in playtests.

**Exit checklist:** Gloom readable at every tier; Gloom doesn't change while the app is closed (test); with Gloom planets and swarms across a huge world, a sim step stays flat over a long session spread wide (PERF-01, DEC-0079).

---

## PH6: Species and trust

**Goal:** connection. The world remembers you.

> **To re-plan before PH6 starts:** after beating any Gloom at a settlement you attack or talk; talking may earn a landing, where you charge with their light and they start to trust you; destroying a population makes the planet yours, with some joining you Bound; once they let you land, destroying them is twice as easy (SOC-58, DEC-0110, [OQ-41](../open-questions.md#oq-41)).

| Step | Work |
|---|---|
| PH6.1 | Add settlements with hearths and trust, starting with three species (Glimmers, Clingers, Puffs) and their traits, as content data. |
| PH6.2 | **(mockup first)** Add meeting settlements from orbit: no landing, give and attack from orbit, healing in orbit, Bound sparks (SOC-50 to SOC-56, CTL-06, CTL-07, CTL-11, CTL-12); the Held who joined you on Take it (PH5.4) become Bound then (DEC-0152). Strays at settlements (SOC-25, SOC-26). |
| PH6.3 | Add kin reputation, joining at high trust and rivals at low trust (SOC-12 to SOC-32). |
| PH6.4 | Make attacking darken the area and strengthen the Gloom, and add resettling of empty rocks (SOC-57). **(mockup first)** Add pinch-in rock cards and the Journal's Colonies and Species pages. |
| PH6.5 | Balance: run scripted kind and greedy play to check that kindness out-earns attacking after about one hour (SOC-40). |

**Gate:** playtesters notice and talk about how species react to them, without being told.

**Exit checklist:** balance bots in nightly CI; trust never shown as a number in play; legal note reviewed (DEC-0007).

---

## PH7: Veterans, outposts and home

**Goal:** your own story.

> **To re-plan before PH7 starts:** planets you hold make sparks up to a limit and level up when fed (DEC-0064, OUT-02, OUT-14, OUT-15, SOC-23, SOC-24), every spark has a short story, and veterans have real extra power (PRG-01, PRG-02). The steps below are the earlier plan.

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

> **To re-plan before PH8 starts:** rings take turns, a species then a monster, and the old ring rules are dropped (DEC-0107): ring 4 brings monster B, ring 5 species C, ring 6 monster C ([OQ-38](../open-questions.md#oq-38), [OQ-39](../open-questions.md#oq-39)). PH8.1 to PH8.3 below are the earlier plan.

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
| PH9.2 | Make it installable as a PWA and fully offline, locked to portrait, with the approved "turn your phone" hint in landscape (DEC-0041). |
| PH9.3 | Do a performance pass on a low-end phone and tune the quality tiers. |
| PH9.4 | Run a balance and tuning pass from real playtest sessions. Accessibility settings complete ([accessibility.md](../design/accessibility.md)). |
| PH9.5 | Release checklist: legal check (OQ-07), name final (OQ-01), monetization decided (OQ-03), store or hosting pages, `v1.0.0` tag. |

**Gate:** new players learn to play without help, and testers want to keep playing after a week.

---

## After PH9

Work moves to the [backlog](backlog.md), planned in horizons. Each backlog epic that is picked up gets its own short phase-style plan (steps and a gate) appended below this line, numbered `PH10`, `PH11`, and so on.
