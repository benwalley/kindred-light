---
title: Testing strategy
status: approved
owner: Lead developer
last_updated: 2026-12-09
decisions: [DEC-0003, DEC-0014, DEC-0016, DEC-0019, DEC-0026, DEC-0028, DEC-0035]
---

# Testing strategy

> **Changed (DEC-0035):** the parts of this doc about gravity commands (`setGravity`, `float`), the grab, per-spark pull and the gravity preview describe the PH1.1 build. The new PH1 replaces them with Send and Lead commands (`thrust`, `send`, `select`, `split`) and **Steering** and **Avoidance** systems behind interfaces with contract tests. Those parts are rewritten as that code lands.

Emergent systems are cheap to code but need heavy testing and playtesting. Automated tests protect rules, determinism and saves; playtests protect feel ([playtesting.md](../process/playtesting.md)).

## Test layers

| Layer | Tool | What it protects | Runs |
|---|---|---|---|
| Unit | Vitest | Each sim rule, named by its rule ID | Every commit |
| Determinism | Vitest | Same inputs → same state hash | Every commit |
| Contract | Vitest | Every implementation of a swappable interface keeps its guarantees (MOD-04) | Every commit |
| Knockout | Vitest | The game runs, saves and loads with each optional system disabled (MOD-07) | Every commit |
| Invariants | Debug builds and all sim tests | No NaN, light in range, counts change only with events (MOD-09) | Every step in debug |
| Content validation | Vitest | Registries are consistent (CNT-03) | Every commit |
| Save | Vitest | Round trips and migrations from every golden save | Every commit |
| Balance | Vitest (long-running suite) | Kindness beats greed by about one hour (SOC-40) and other balance targets | Nightly and before each phase gate |
| Performance | Vitest bench | Sim step cost at 300 and 1,000 sparks; bundle size | Every PR (bench), every build (size) |
| End-to-end smoke | Playwright, phone viewport | Boots, a swipe moves the leader and a tap sends, Journal opens and pauses, save survives reload, works offline | Every PR |
| Device | Manual on the test phone | Feel, frame time, readability | Every step and every gate |

## Naming

Tests name the rule they check: `it("LGT-03: hard impact loses light in proportion to overspeed")`. A rule without a test is listed in the phase's exit checklist until it has one.

## Contract tests

One shared suite per interface (`tests/contracts/<interface>.contract.ts`), run against every registered implementation with `contractSuite()` from `tests/contracts/harness.ts`. Adding an implementation to the registry automatically runs it through the suite; a suite with no implementations yet shows as a to-do. The first suite, `sim-system.contract.ts`, runs every system in the game's pipeline (DEC-0026).

| Interface | Contract checks (examples) |
|---|---|
| `FlockingModel` | Sum of flocking accelerations is zero within ε for each group (FLK-20); speed relative to the group mean never exceeds the cap (FLK-21); zero flocking at contact (FLK-22); non-flocking sparks untouched (FLK-53); identical results for identical input and no allocations during `step` (FLK-52); `streamFactor` stays in 0..1 and falls while turning (FLK-60); handles 0, 1 and capacity sparks and several groups |
| `GrabModel` | `held` stays in 0..1; the sparks nearest the touch are held most (FLK-40); a larger reach never holds fewer sparks (FLK-41); spreading never passes a pull across a gap wider than `grab.spreadDistance` and never raises a spark above its strongest neighbor (FLK-42); `uniform` holds everyone fully; deterministic |
| `ImpactModel` | Below soft limit never scatters or loses light; outcome monotonic in impact speed; toughness scales limits |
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

- A micro-benchmark steps 300 and 1,000 sparks for 1,200 ticks and records ms per step. CI fails when the median regresses more than 15% against the main branch (threshold tunable). Added to CI with the first sim systems (PH1.2, DEC-0028).
- CI fails when the gzipped bundle exceeds PERF-06 (`npm run size`, DEC-0028).

## End-to-end smoke

Playwright with a phone viewport (about 390×844) and touch emulation. Keep these few and stable; they are a tripwire, not a feel test.
