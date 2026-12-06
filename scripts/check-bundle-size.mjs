// Fails when the built JavaScript is over the PERF-06 budget: 500 KB gzipped, excluding audio
// (performance-budget.md). Counts every .js file in dist, the ?debug chunk included, so the
// number can only overstate what a player downloads. Run after `vite build` (CI does).
//
// Usage: node scripts/check-bundle-size.mjs [distDir]
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 500; // PERF-06
const KB = 1024;
const distDir = process.argv[2] ?? 'dist';

function* jsFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* jsFiles(path);
    else if (entry.name.endsWith('.js')) yield path;
  }
}

const files = [...jsFiles(distDir)].map((path) => ({
  name: relative(distDir, path),
  gzip: gzipSync(readFileSync(path), { level: 9 }).length,
}));
if (files.length === 0) throw new Error(`No .js files in ${distDir}; run vite build first`);

files.sort((a, b) => b.gzip - a.gzip);
const total = files.reduce((sum, f) => sum + f.gzip, 0);
for (const f of files) console.log(`${(f.gzip / KB).toFixed(1).padStart(8)} KB  ${f.name}`);
console.log(
  `${(total / KB).toFixed(1).padStart(8)} KB  total gzipped (budget ${BUDGET_KB} KB, PERF-06)`,
);

if (total > BUDGET_KB * KB) {
  console.error(
    `Over the PERF-06 bundle budget by ${((total - BUDGET_KB * KB) / KB).toFixed(1)} KB`,
  );
  process.exit(1);
}
