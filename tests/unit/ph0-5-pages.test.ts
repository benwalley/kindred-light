import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listHeads, publishBuild } from '../../scripts/pages/deploy.mjs';
import { renderIndex, sortBuilds } from '../../scripts/pages/index-page.mjs';
import { previewBasePath, previewSlug, previewTarget } from '../../scripts/pages/paths.mjs';
import { tuningStorageKey } from '../../src/debug/tuning-overrides';

describe('PH0.5: preview paths on GitHub Pages (DEC-0028)', () => {
  it('puts main at /main/ and other branches under /b/<slug>/', () => {
    expect(previewTarget('main')).toBe('main');
    expect(previewTarget('ci/PH0.5-ci-previews')).toBe('b/ci-ph0-5-ci-previews');
    expect(previewBasePath('kindred-light', 'main')).toBe('/kindred-light/main/');
    expect(previewBasePath('kindred-light', 'feat/PH1.2-flock')).toBe(
      '/kindred-light/b/feat-ph1-2-flock/',
    );
  });

  it('makes folder-safe slugs of at most 60 characters', () => {
    expect(previewSlug('Fix/LGT-03 loss_rounding!')).toBe('fix-lgt-03-loss-rounding');
    const long = previewSlug(`feat/${'x'.repeat(56)}-tail`);
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(() => previewSlug('///')).toThrow();
  });

  it('keeps tuning panel edits per build path, and the old key at /', () => {
    expect(tuningStorageKey('/')).toBe('kindred-light:debug:tuning');
    expect(tuningStorageKey('/kindred-light/main/')).not.toBe(
      tuningStorageKey('/kindred-light/b/feat-x/'),
    );
  });
});

describe('PH0.5: builds index page', () => {
  const build = (branch: string, time: string) => ({
    branch,
    target: previewTarget(branch),
    sha: '0123456789abcdef',
    subject: 'feat: something',
    time,
    run: null,
  });

  it('lists main first, then the newest branch builds', () => {
    const sorted = sortBuilds([
      build('feat/a', '2026-12-01T00:00:00.000Z'),
      build('main', '2026-11-01T00:00:00.000Z'),
      build('feat/b', '2026-12-05T00:00:00.000Z'),
    ]);
    expect(sorted.map((b) => b.branch)).toEqual(['main', 'feat/b', 'feat/a']);
  });

  it('escapes branch names and commit subjects', () => {
    const html = renderIndex([
      { ...build('feat/<script>', '2026-12-01T00:00:00.000Z'), subject: 'a "b" & <c>' },
    ]);
    expect(html).not.toContain('<script>');
    expect(html).toContain('feat/&lt;script&gt;');
    expect(html).toContain('a &quot;b&quot; &amp; &lt;c&gt;');
    expect(html).toContain('href="b/feat-script/?debug"');
  });
});

describe('PH0.5: publishing to the gh-pages branch', () => {
  let root: string;
  let remote: string;
  let source: string;

  const git = (args: string[], cwd: string) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  function pushBranch(branch: string) {
    git(['push', '--quiet', remote, `HEAD:refs/heads/${branch}`], source);
  }

  function deleteBranch(branch: string) {
    git(['push', '--quiet', remote, `:refs/heads/${branch}`], source);
  }

  function dist(label: string) {
    const dir = join(root, `dist-${label}`);
    mkdirSync(join(dir, 'assets'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), `<p>${label}</p>`);
    writeFileSync(join(dir, 'assets', 'game.js'), `console.log('${label}')`);
    return dir;
  }

  function publish(branch: string, label = branch, extra: Partial<PublishOptions> = {}) {
    return publishBuild({
      remote,
      branch,
      sha: 'abcdef0123456789',
      subject: `build ${label}`,
      distDir: dist(label.replace(/\W/g, '-')),
      retryDelayMs: 0,
      ...extra,
    });
  }

  /** The files on gh-pages, read from a fresh clone. */
  function site() {
    const dir = mkdtempSync(join(root, 'site-'));
    git(['clone', '--quiet', '--branch', 'gh-pages', remote, dir], root);
    return {
      read: (path: string) => readFileSync(join(dir, path), 'utf8'),
      files: git(['ls-files'], dir).trim().split('\n').sort(),
      commits: Number(git(['rev-list', '--count', 'HEAD'], dir).trim()),
    };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'kindred-light-pages-test-'));
    const bare = join(root, 'remote.git');
    git(['init', '--quiet', '--bare', bare], root);
    remote = pathToFileURL(bare).href;
    source = join(root, 'source');
    git(['init', '--quiet', '-b', 'main', source], root);
    writeFileSync(join(source, 'README'), 'x');
    git(['add', '.'], source);
    git(
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        'commit',
        '--quiet',
        '--no-gpg-sign',
        '-m',
        'init',
      ],
      source,
    );
    pushBranch('main');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('creates gh-pages with the build, a build record, .nojekyll and the index', () => {
    const result = publish('main');
    expect(result.target).toBe('main');
    const s = site();
    expect(s.files).toEqual([
      '.nojekyll',
      'index.html',
      'main/assets/game.js',
      'main/build.json',
      'main/index.html',
    ]);
    expect(JSON.parse(s.read('main/build.json'))).toMatchObject({
      branch: 'main',
      target: 'main',
      sha: 'abcdef0123456789',
      subject: 'build main',
    });
    expect(s.read('index.html')).toContain('href="main/"');
  });

  it('keeps other builds, replaces its own, and keeps gh-pages to one commit', () => {
    pushBranch('feat/a');
    publish('main', 'main-1');
    publish('feat/a');
    publish('main', 'main-2');
    const s = site();
    expect(s.commits).toBe(1);
    expect(s.read('main/index.html')).toBe('<p>main-2</p>');
    expect(s.read('b/feat-a/index.html')).toBe('<p>feat-a</p>');
    expect(s.read('index.html')).toContain('href="b/feat-a/"');
  });

  it('removes previews of branches that no longer exist', () => {
    pushBranch('feat/a');
    pushBranch('feat/b');
    publish('feat/a');
    publish('feat/b');
    deleteBranch('feat/a');
    publish('main');
    const s = site();
    expect(s.files.some((f) => f.startsWith('b/feat-a/'))).toBe(false);
    expect(s.files).toContain('b/feat-b/index.html');
    expect(s.read('index.html')).not.toContain('feat/a');
  });

  it('starts again when another deploy moves gh-pages first, losing neither build', () => {
    pushBranch('feat/a');
    pushBranch('feat/b');
    publish('main');
    const result = publish('feat/a', 'feat/a', {
      // Another branch deploys between this deploy's clone and its push.
      beforePush: (attempt: number) => {
        if (attempt === 1) publish('feat/b');
      },
    });
    expect(result.attempts).toBe(2);
    const s = site();
    expect(s.files).toContain('b/feat-a/index.html');
    expect(s.files).toContain('b/feat-b/index.html');
    expect(s.files).toContain('main/index.html');
  });

  it('lists the remote branches', () => {
    pushBranch('feat/a');
    expect([...listHeads(remote).keys()].sort()).toEqual(['feat/a', 'main']);
  });
});

type PublishOptions = Parameters<typeof publishBuild>[0];
