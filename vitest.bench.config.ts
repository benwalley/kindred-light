import { defineConfig } from 'vitest/config';

/**
 * The sim benchmark (testing-strategy.md#performance, PERF-01): `npm run bench`. Kept apart
 * from `npm test` so timing runs alone and never slows the unit tests. CI runs it against the
 * previous commit (scripts/bench/ci.mjs).
 */
export default defineConfig({
  test: {
    include: ['tests/bench/**/*.bench.ts'],
    testTimeout: 300_000,
    // One file, one worker: nothing else competes for the CPU while it times.
    fileParallelism: false,
  },
});
