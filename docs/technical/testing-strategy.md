---
title: Testing strategy
status: approved
owner: Lead developer
last_updated: 2026-12-30
decisions: [DEC-0003, DEC-0014, DEC-0016, DEC-0019, DEC-0026, DEC-0028, DEC-0035, DEC-0039, DEC-0042, DEC-0044, DEC-0045, DEC-0047, DEC-0054, DEC-0055, DEC-0056, DEC-0057, DEC-0059, DEC-0060, DEC-0063, DEC-0068, DEC-0071, DEC-0089, DEC-0090, DEC-0098, DEC-0099, DEC-0103, DEC-0104, DEC-0108, DEC-0131, DEC-0132]
---

# Testing strategy

> **Changed (DEC-0035, DEC-0039):** gravity steering is gone. Since PH1.7 the leader flies by `thrust` commands through the **Steering** system, and the heading line replaced the gravity preview. The rest of the new PH1 (`send`, `select`, `split`, the follow model, **Avoidance**) is described here as it is built.

Emergent systems are cheap to code but need heavy testing and playtesting. Automated tests protect rules, determinism and saves; playtests protect feel ([playtesting.md](../process/playtesting.md)).

## Test layers

| Layer | Tool | What it protects | Runs |
|---|---|---|---|
| Unit | Vitest | Each sim rule, named by its rule ID | Every commit |
| Determinism | Vitest | Same inputs → same state hash | Every commit |
| Contract | Vitest | Every implementation of a swappable interface keeps its guarantees (MOD-04) | Every commit |
| Knockout | Vitest | The game runs, saves and loads with each optional system disabled (MOD-07) | Every commit |
| Invariants | Debug builds and all sim tests | No NaN, light in range, counts change only with events (MOD-09) | Every step in debug |
| Content validation | Vitest | Registries are consistent (CNT-03): `validateContent` in `tests/unit/ph4-1-content.test.ts` (DEC-0108) | Every commit |
| Save | Vitest | Round trips and migrations from every golden save | Every commit |
| Balance | Vitest (long-running suite) | Kindness beats greed by about one hour (SOC-40) and other balance targets | Nightly and before each phase gate |
| Performance | Vitest bench | Sim step cost at 300, 1,000 and 4,000 sparks (DEC-0056); bundle size | Every PR (bench), every build (size) |
| End-to-end smoke | Playwright, phone viewport | Boots, a swipe moves the leader and a tap sends, Journal opens and pauses, save survives reload, works offline | Every PR |
| Device | Manual on the test phone | Feel, frame time, readability | Every step and every gate |

Vitest tests get 30 s each (`testTimeout`, DEC-0060): sim runs of thousands of steps are slow on CI's shared runners, and the limit is there to catch a hang.

## Naming

Tests name the rule they check: `it("LGT-03: hard impact loses light in proportion to overspeed")`. A rule without a test is listed in the phase's exit checklist until it has one.

## Contract tests

One shared suite per interface (`tests/contracts/<interface>.contract.ts`), run against every registered implementation with `contractSuite()` from `tests/contracts/harness.ts`. Adding an implementation to the registry automatically runs it through the suite; a suite with no implementations yet shows as a to-do. The first suite, `sim-system.contract.ts`, runs every system in the game's pipeline (DEC-0026) and, since PH1.8, checks that each writes only the fields it owns by comparing every other field before and after each of its turns (MOD-02). PH1.8 adds `steering-model.contract.ts` and `flocking-model.contract.ts` (DEC-0042); since PH1.11 the flocking suite runs both `crowd` and `blend` (DEC-0047).

| Interface | Contract checks (examples) |
|---|---|
| `FlockingModel` | Sum of flocking accelerations is zero within ε for each group, and the group's centre stays put with nothing else acting (FLK-20); speed relative to the group mean never exceeds the cap, even with separation 20× too strong (FLK-21); zero flocking at contact (FLK-22); non-flocking sparks untouched (FLK-53); identical results for identical input and no allocations during `step` (FLK-52); `streamFactor` stays in 0..1 and falls while turning (FLK-60); handles 0, 1 and capacity sparks and several groups. The stream factor, waves, shapes and disturbances are the Flocking system's and are checked in `ph1-11-blend.test.ts` (PH1.11) |
| `SteeringModel` | At rest the followers settle round the leader; travelling, their centre is behind it and their mean velocity within 5% of its own; never steers harder than `avoid.agility`; leaves the leader's entry alone (FLK-80, FLK-82). Since PH1.12 a model steers only the sparks of its leader's group; groups are checked in `ph1-12-groups.test.ts`: splitting, a sent group's speed, spread and arrival, sending again, calling back, merging only where one stops, a full table, determinism and no hard planet hits (FLK-83) (DEC-0068) |
| `AvoidanceModel` (run for `flow` and `lookAhead`, DEC-0071) | Nothing ahead, a planet behind or well to the side: no turn; a planet ahead: turns to the side it is not on; looks farther the faster it goes; never harder than `avoid.agility`, and not at all below `avoid.minSpeed` (FLK-82). FLK-83: a spark passing any planet size at any offset below the safe speed never touches it without pull and never faster than a crawl with it; well above, it can hit hard; a group sent across seeded fields always arrives with the leader never touching and no follower hitting; in Lead at the safe speed no follower hits past `impact.soft`, at top speed some do (DEC-0044); a lone planet is passed about `avoid.clearance` clear, and a gap between two planets too narrow for twice that is threaded without stalling (DEC-0057) |
| `GrabModel` | Removed with the grab (DEC-0035) |
| `ImpactModel` (`bands`, PH2.2, DEC-0089) | Below soft limit never scatters or loses light; past it scatters, past hard loses light; outcome monotonic in impact speed; toughness scales limits; loss never negative. Unit tests (`ph2-2-impacts`) add the pipeline: the bands, LGT-03's loss, a knocked-loose spark keeping its momentum for `group.scatterWait` and then flying back, or left behind past `group.leaveDistance` (DEC-0090), going out and staying gone, any spark out, a group's leader too, with a new leader at once (FLK-85, DEC-0131; `dec-0131-no-spark-is-you` adds flying any group, losing the flown group, everything lost before home, and the flock 1 to 2 migration), and every light loss in a fast flight coming from a hit past the hard limit (LGT-06) |
| Light spreading (`spreadLight`, `giveLight`, DEC-0132; the `SpendModel` contract went with the pool) | Unit tests (`dec-0132-light-in-sparks`): a mote's light fills the emptiest first, never past the limit, nothing made and nothing lost but what no spark can hold; feeding takes the fullest most and never takes a spark below `light.keep` of its limit; Light crystals raise the limit. `ph2-5-motes` adds the pipeline: motes placed the same from the same seed, none near the start or a planet, gathered once, found far out in the world, and with Motes switched off nothing is gathered |
| `QualityGovernor` (`budget`, `fixed`, PH3.3, DEC-0104) | Starts at the tier it is reset to, having decided nothing; returns only tiers 0 to 3 the ladder offers; never moves when the ladder offers nothing; never lowers the look of a phone that keeps up, at 60, 120 or 30 Hz; ignores frame times that are not numbers. Unit tests (`ph3-3-governor`) run `budget` on faked phones (`tests/support/fake-device.ts`: a cost a frame by tier, shown at the next refresh, a seeded jitter, stalls and returns from the background): it holds T3 on every screen rate, in Low Power Mode (also switched on and off mid-play, on or off for a moment, and with rAF timestamps late and in whole ms; `lateMs`, `wholeMs`), with a slow sim, and through stalls and returns and the frames that catch up after them (which, not rested, would be judged slow); a steady 36 or 40 fps on a 144 or 120 Hz screen drops; frames straddling `stallMs`, and hitches every 4 to 59 frames that lower tiers remove, are judged; hitches no tier removes go back; a phone bound by the sky reaches T0 and stays; one slow only at T3 settles at T2; a descent that began uncapped is judged at 60 fps to the end; a slow T3 in Low Power Mode drops within two windows of it coming on; a drop or a climb that only moved the blame to the sim isn't kept; when nothing helps it goes back with a growing wait; a failed climb doubles the next wait; a phone at the edge decides at most twice an hour, at 60 Hz or 30. `ph3-3-quality` checks the controller (held at T3 with no writes; forcing, and automatic again from the last decision; memory and its retry; T3 never stored; one write per decision; Low Power Mode on mid-play or mid-descent writes nothing; the panel not judged; a redraw's hitch frame not judged, while frequent redraws still leave a slow phone judged), `ph3-3-tiers` the caps, and `ph3-3-sky-strips` the nebula plan over 20,000 frames: no frame but a first, look-edit, jump or turn frame draws more than `fx.skyStrips` strips, a whole draw is never owed past a fade, a tier change never draws the cache whole, every row is drawn once and every texture given back; a fading sky lets its cache go when the view leaves it; spare textures are only ever the size last taken |
| `TrustModel` | Trust stays in −100..+100; kindness beats greed in the bot comparison (SOC-40) |
| `StrayChoiceModel` | Pure and seeded: same stray, rock and seed give the same choice; only offers choices that fit the rock (no settling on populated rocks, no Gloom fight without Gloom); never writes state directly |
| `ChunkGenerator` | Pure; same chunk for same inputs; guarantees in GEN-07 hold |

## Knockout tests

For each optional system: disable it, run a scripted session of a few minutes, save, reload, and check invariants. A failing knockout test means some other system depends on that system without saying so in its contract.

Knockout runs live in `tests/knockout/*.knockout.ts` and use `runKnockout()` from `tests/knockout/harness.ts`, which also checks a run with every optional system off. New optional systems in the pipeline are picked up automatically. Save and reload join the run with saves (PH4.5).

## Determinism

- `hashState(sim)` produces a stable hash over spark arrays (rounded), world deltas and social state.
- Tests run a fixed seed with a fixed command script for N ticks and compare against a stored hash.
- When a change is meant to alter results, the stored hash is updated in the same PR with a one-line reason.
- A generation test compares the chunk hash for a set of seeds and coordinates across runs (SIM-03).

## Saves

- `tests/saves/vN.json` golden files for every schema version ever shipped.
- Every golden file must load and migrate to the latest version without error and pass invariants (spark counts, IDs unique, references valid).
- Round trip: save → load → hash equals the original.

## Balance bots

Headless runs of the simulation with scripted policies:

| Bot | Policy |
|---|---|
| Kind | Frees, gives, rests; never takes |
| Greedy | Takes whenever possible; frees only when blocked |
| Mixed | Takes early, makes amends later |
| Cautious | Brakes every landing, avoids the frontier |

Each bot runs several seeds for one to three simulated hours. Reports track light earned, flock size, trust, Gloom coverage and losses over time. Gate: kind overtakes greedy at about one hour (SOC-40).

## Performance

- A micro-benchmark (`npm run bench`, `tests/bench/sim-step.bench.ts`, kept out of `npm test`) runs the game's pipeline with debug checks off at 300, 1,000 and 4,000 sparks for 1,200 ticks of flight with turns and records the median ms per step of five runs. In CI its own job (`scripts/bench/ci.mjs`) runs it on the commit and on the commit before, in turn, twice each on the same runner, keeps the faster run of each, and fails when either count is more than 15% slower (`BENCH_MAX_REGRESSION`). The preview deploys without waiting for it; a red benchmark is still a red CI to fix (PH1.8, DEC-0042). First numbers on a desktop: 0.06 ms at 300 sparks, 0.22 ms at 1,000; since PH1.10's planets, 0.10 and 0.40 ms; since PH1.11's murmuration, 0.20 and 0.77 ms (DEC-0047).
- When a step adds new work for every spark, the benchmark may go red once against the commit before. That is not undone: time each system to check the cost is the new feature's and not waste, check it is within PERF-01, and record it under Performance in the changelog; the next commit is compared against it (DEC-0045).
- CI fails when the gzipped bundle exceeds PERF-06 (`npm run size`, DEC-0028).

## End-to-end smoke

Playwright with a phone viewport (about 390×844) and touch emulation, at a pixel ratio of 1 so CI's software WebGL keeps up (DEC-0063), one test at a time on CI so each has the whole runner (DEC-0099). The loop-pace tests preset `sim.maxStepsPerFrame` to 12, so they check SIM-04's pace down to 10 fps; the cap itself is a unit test (TEC-11, DEC-0099). A double tap sends each tap with its own time, as a phone's touches carry, so slow frames can't split it (DEC-0063). Keep these few and stable; they are a tripwire, not a feel test. Tests of the loop's pace and of controls open `./?debug&sparks=100`, a world of 100 sparks (debug builds only, `debugSparkCount`; DEC-0059): CI's software WebGL can't draw the default thousand at 120 steps a second, which says nothing about the loop; the flock's cost is the benchmark's (PERF-01). They also preset the sky off (`withoutSky`, DEC-0103): in software its nebulae and full-screen pass made every frame about three times as long and tipped the timed tests past 30 s. Tests that look at what is drawn hold the quality tier at T3 (`fixedTier`, DEC-0104), so CI's slow frames never lower it under them; `ph3-3-quality.spec.ts` forces tiers through the panel (a change redraws the sky in strips, T0 shows the star tile), starts a phone that remembered T0 (`rememberTier`) and runs the automatic tiers. The sky's own tests (PH3.1, PH3.2) keep it, with a cheaper nebula (`cheapNebulae`: 8 samples, a half-resolution cache; when and how it is drawn unchanged) and three times the time, and the boot tests, opened without `?debug`, draw it exactly as tuning.ts sets it.
