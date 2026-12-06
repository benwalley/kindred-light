// Publishes a build to the GitHub Pages site (PH0.5, STD-09, DEC-0028).
//
// The site lives on the `gh-pages` branch, which always holds a single commit: every deploy
// rebuilds it from the current site plus this build, so the repository doesn't grow with every
// push. Each deploy also removes previews whose branch no longer exists and rewrites the index.
// Two deploys at once are safe: the push only succeeds if gh-pages is still the commit this
// deploy started from (force-with-lease), and otherwise the deploy starts again.
//
// Usage (in CI; see .github/workflows/ci.yml):
//   node scripts/pages/deploy.mjs base-path        prints the Vite base path for this branch
//   node scripts/pages/deploy.mjs publish <dist>   publishes <dist> as this branch's build
//
// Reads GITHUB_REPOSITORY, GITHUB_REF_NAME, GITHUB_SHA, GITHUB_TOKEN, GITHUB_SERVER_URL and
// GITHUB_RUN_ID. PAGES_REMOTE overrides the git remote (used by the tests).
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderIndex } from './index-page.mjs';
import { previewBasePath, previewTarget } from './paths.mjs';

const PAGES_BRANCH = 'gh-pages';
const BOT = {
  GIT_AUTHOR_NAME: 'github-actions[bot]',
  GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
  GIT_COMMITTER_NAME: 'github-actions[bot]',
  GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
};

function git(args, cwd, env) {
  return execFileSync('git', args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Branch name → commit for every branch on the remote. */
export function listHeads(remote) {
  const heads = new Map();
  for (const line of git(['ls-remote', '--heads', remote]).split('\n')) {
    const [sha, ref] = line.split('\t');
    if (sha && ref?.startsWith('refs/heads/')) heads.set(ref.slice('refs/heads/'.length), sha);
  }
  return heads;
}

function readBuild(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'build.json'), 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Removes branch previews whose branch is gone (or that have no build record), keeping
 * `keepTarget`, and returns the records of the builds that remain.
 */
function pruneAndCollect(site, heads, keepTarget) {
  const builds = [];
  const main = readBuild(join(site, 'main'));
  if (main) builds.push(main);
  const branchDir = join(site, 'b');
  if (!existsSync(branchDir)) return builds;
  for (const name of readdirSync(branchDir)) {
    const dir = join(branchDir, name);
    const build = readBuild(dir);
    if (build && (`b/${name}` === keepTarget || heads.has(build.branch))) builds.push(build);
    else rmSync(dir, { recursive: true, force: true });
  }
  return builds;
}

function sleep(ms) {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Publishes `distDir` as `branch`'s build. Returns the folder it went to, the builds now on
 * the site and how many attempts it took.
 *
 * @param {{
 *   remote: string;
 *   branch: string;
 *   sha: string;
 *   subject: string;
 *   distDir: string;
 *   runUrl?: string | null;
 *   time?: string;
 *   maxAttempts?: number;
 *   retryDelayMs?: number;
 *   beforePush?: (attempt: number) => void;
 * }} options
 */
export function publishBuild({
  remote,
  branch,
  sha,
  subject,
  distDir,
  runUrl = null,
  time = new Date().toISOString(),
  maxAttempts = 5,
  retryDelayMs = 2000,
  beforePush,
}) {
  const target = previewTarget(branch);
  const record = { branch, target, sha, subject, time, run: runUrl };

  for (let attempt = 1; ; attempt++) {
    const heads = listHeads(remote);
    const site = mkdtempSync(join(tmpdir(), 'kindred-light-pages-'));
    try {
      // The commit this deploy builds on; empty means gh-pages must not exist yet.
      let lease = '';
      if (heads.has(PAGES_BRANCH)) {
        git(['clone', '--quiet', '--depth', '1', '--branch', PAGES_BRANCH, remote, site]);
        lease = git(['rev-parse', 'HEAD'], site).trim();
      } else {
        git(['init', '--quiet', '-b', PAGES_BRANCH, site]);
      }

      const out = join(site, target);
      rmSync(out, { recursive: true, force: true });
      cpSync(distDir, out, { recursive: true });
      writeFileSync(join(out, 'build.json'), `${JSON.stringify(record, null, 2)}\n`);
      const builds = pruneAndCollect(site, heads, target);
      // Serve files as they are; Jekyll would hide any file starting with "_".
      writeFileSync(join(site, '.nojekyll'), '');
      writeFileSync(join(site, 'index.html'), renderIndex(builds));

      git(['add', '--all'], site);
      const tree = git(['write-tree'], site).trim();
      const message = `deploy: ${target} at ${sha.slice(0, 7)} (${branch})`;
      const commit = git(['commit-tree', '--no-gpg-sign', tree, '-m', message], site, BOT).trim();

      beforePush?.(attempt);
      try {
        git(
          [
            'push',
            '--quiet',
            `--force-with-lease=refs/heads/${PAGES_BRANCH}:${lease}`,
            remote,
            `${commit}:refs/heads/${PAGES_BRANCH}`,
          ],
          site,
        );
        return { target, builds, attempts: attempt };
      } catch (error) {
        // Another deploy moved gh-pages first (or the network failed): start again.
        if (attempt >= maxAttempts) throw error;
      }
    } finally {
      rmSync(site, { recursive: true, force: true });
    }
    sleep(retryDelayMs * attempt);
  }
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function main(argv) {
  const [command, distDir] = argv;
  const repository = requireEnv('GITHUB_REPOSITORY');
  const branch = requireEnv('GITHUB_REF_NAME');

  if (command === 'base-path') {
    process.stdout.write(`${previewBasePath(repository.split('/')[1], branch)}\n`);
    return;
  }
  if (command === 'publish' && distDir) {
    const remote =
      process.env['PAGES_REMOTE'] ??
      `https://x-access-token:${requireEnv('GITHUB_TOKEN')}@github.com/${repository}.git`;
    const server = process.env['GITHUB_SERVER_URL'];
    const runId = process.env['GITHUB_RUN_ID'];
    const result = publishBuild({
      remote,
      branch,
      sha: requireEnv('GITHUB_SHA'),
      subject: git(['log', '-1', '--format=%s']).trim(),
      distDir,
      runUrl: server && runId ? `${server}/${repository}/actions/runs/${runId}` : null,
    });
    const owner = repository.split('/')[0].toLowerCase();
    const site = `https://${owner}.github.io/${repository.split('/')[1]}/`;
    console.log(`Published ${branch} to ${site}${result.target}/ (attempt ${result.attempts})`);
    console.log(`Builds on the site: ${result.builds.map((b) => b.branch).join(', ')}`);
    return;
  }
  throw new Error('Usage: deploy.mjs base-path | deploy.mjs publish <dist>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
