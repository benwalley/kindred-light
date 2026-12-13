import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createSim, type Command } from '../../src/sim';
import { createState } from '../../src/sim/state';

/**
 * The sim benchmark (PH1.8, testing-strategy.md#performance): the whole game pipeline at 300,
 * 1,000 and 4,000 sparks (PERF-03, DEC-0048) with the default look (`orbits`, DEC-0056), debug checks off as for players, timed over 1,200 steps (10 sim seconds)
 * of flight with turns. Reports the median of several runs in ms per step, and writes them as
 * JSON to `BENCH_OUT` (default test-results/bench.json) for scripts/bench/compare.mjs.
 */
const SPARKS = [300, 1000, 4000];
const TICKS = 1200;
const SAMPLES = 5;

function msPerStep(sparks: number): number {
  const tuning = createTuning();
  // flock.count is read only when a world is made, so make one of this size.
  const { startRadius, startX } = tuning.flock;
  const state = createState({ sparks, seed: 1, startRadius, startX });
  const sim = createSim({ tuning, state, checks: false });
  const push = (angle: number): Command[] => [
    { t: 'thrust', tick: sim.queries.getTick(), angle, strength: 1 },
  ];
  // Settle first, so the flock is formed and the code is warm.
  sim.step(push(0));
  for (let i = 0; i < 240; i++) sim.step();
  const samples: number[] = [];
  for (let s = 0; s < SAMPLES; s++) {
    const start = performance.now();
    for (let i = 0; i < TICKS; i++) sim.step(i % 300 === 0 ? push(i / 150 + s) : undefined);
    samples.push((performance.now() - start) / TICKS);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(SAMPLES / 2)] ?? 0;
}

it('PERF-01: times a sim step at 300, 1,000 and 4,000 sparks', () => {
  const results: Record<string, number> = {};
  for (const sparks of SPARKS) results[String(sparks)] = msPerStep(sparks);
  const out = process.env['BENCH_OUT'] ?? 'test-results/bench.json';
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
  for (const [sparks, ms] of Object.entries(results)) {
    console.log(`${sparks.padStart(5)} sparks: ${ms.toFixed(4)} ms per step`);
    expect(ms).toBeGreaterThan(0);
  }
});
