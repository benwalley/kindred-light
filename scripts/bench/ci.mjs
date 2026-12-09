// CI: runs the sim benchmark on this commit and on the commit before it, on the same runner,
// and fails when a spark count got more than BENCH_MAX_REGRESSION (default 0.15) slower
// (testing-strategy.md#performance, PH1.8). The two are run in turn, twice each, and the
// faster run of each kept, so a noisy moment on the runner is less likely to fail the build.
//
// The commit before is BASE_SHA (the push's previous head), else where this branch left main,
// else HEAD~1. A base without the benchmark is skipped: this commit's numbers are printed only.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compareBench, formatRows } from './compare.mjs';

const root = resolve('.');
const maxRegression = Number(process.env['BENCH_MAX_REGRESSION'] ?? '0.15');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return '';
  }
};

function baseCommit() {
  const head = git('rev-parse', 'HEAD');
  const given = process.env['BASE_SHA'] ?? '';
  if (
    /^[0-9a-f]{40}$/.test(given) &&
    !/^0+$/.test(given) &&
    tryGit('cat-file', '-t', given) === 'commit'
  ) {
    return given;
  }
  const forked = tryGit('merge-base', 'origin/main', 'HEAD');
  if (forked && forked !== head) return forked;
  return tryGit('rev-parse', 'HEAD~1');
}

function bench(dir, out) {
  execFileSync('npx', ['vitest', 'run', '--config', 'vitest.bench.config.ts'], {
    cwd: dir,
    stdio: 'inherit',
    env: { ...process.env, BENCH_OUT: out },
  });
  return JSON.parse(readFileSync(out, 'utf8'));
}

const fastest = (a, b) =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Math.min(v, b[k] ?? v)]));

const work = mkdtempSync(join(tmpdir(), 'kl-bench-'));
const base = baseCommit();
const worktree = join(work, 'base');
let baseDir;
if (base) {
  git('worktree', 'add', '--detach', worktree, base);
  baseDir = worktree;
  if (existsSync(join(baseDir, 'vitest.bench.config.ts'))) {
    symlinkSync(join(root, 'node_modules'), join(baseDir, 'node_modules'), 'dir');
  } else {
    console.log(`The commit before (${base.slice(0, 7)}) has no benchmark: nothing to compare.`);
    baseDir = undefined;
  }
}

let headResult = bench(root, join(work, 'head-1.json'));
let summary;
if (baseDir) {
  let baseResult = bench(baseDir, join(work, 'base-1.json'));
  baseResult = fastest(baseResult, bench(baseDir, join(work, 'base-2.json')));
  headResult = fastest(headResult, bench(root, join(work, 'head-2.json')));
  const rows = compareBench(baseResult, headResult, maxRegression);
  summary = `Sim benchmark against ${base.slice(0, 7)}:\n${formatRows(rows)}`;
  console.log(summary);
  if (rows.some((r) => r.over)) {
    console.error(`Slower by more than ${(maxRegression * 100).toFixed(0)}% (PERF-01)`);
    process.exitCode = 1;
  }
} else {
  summary = `Sim benchmark:\n${formatRows(compareBench({}, headResult, maxRegression))}`;
  console.log(summary);
}

if (process.env['GITHUB_STEP_SUMMARY']) {
  appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `\`\`\`\n${summary}\n\`\`\`\n`);
}
if (base) tryGit('worktree', 'remove', '--force', worktree);
