// Compares two sim benchmark results (tests/bench/sim-step.bench.ts) and fails when any spark
// count got slower by more than the allowed share (testing-strategy.md#performance).
//
// Usage: node scripts/bench/compare.mjs <base.json> <head.json> [maxRegression, default 0.15]
import { readFileSync } from 'node:fs';

/**
 * Returns one row per spark count in `head`, with the change against `base` and whether it is
 * over `maxRegression` (0.15 = 15% slower). A count missing from `base` is never over.
 */
export function compareBench(base, head, maxRegression) {
  return Object.entries(head).map(([sparks, ms]) => {
    const before = base[sparks];
    const change = typeof before === 'number' && before > 0 ? ms / before - 1 : undefined;
    return { sparks, before, ms, change, over: change !== undefined && change > maxRegression };
  });
}

export function formatRows(rows) {
  return rows
    .map(({ sparks, before, ms, change }) => {
      const was = before === undefined ? '     –' : before.toFixed(4);
      const delta =
        change === undefined ? '' : `  ${change >= 0 ? '+' : ''}${(change * 100).toFixed(1)}%`;
      return `${sparks.padStart(5)} sparks: ${was} → ${ms.toFixed(4)} ms per step${delta}`;
    })
    .join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [basePath, headPath, limit = '0.15'] = process.argv.slice(2);
  if (!basePath || !headPath) {
    console.error('Usage: node scripts/bench/compare.mjs <base.json> <head.json> [maxRegression]');
    process.exit(2);
  }
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const maxRegression = Number(limit);
  const rows = compareBench(read(basePath), read(headPath), maxRegression);
  console.log(formatRows(rows));
  if (rows.some((r) => r.over)) {
    console.error(`Slower by more than ${(maxRegression * 100).toFixed(0)}% (PERF-01)`);
    process.exit(1);
  }
}
