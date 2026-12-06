import { describe, expect, it } from 'vitest';
import { anchors, checkDocs, frontMatter, links, slug } from '../../scripts/docs/rules.mjs';

const header = (title: string) =>
  `---\ntitle: ${title}\nstatus: living\nowner: Project owner\nlast_updated: 2026-12-06\n---\n\n`;

const logRow = (n: number, status = 'Accepted', record = '—') =>
  `| DEC-${String(n).padStart(4, '0')} | 2026-12-06 | What. | Why. | ${status} | docs | ${record} |`;

/** A tiny docs folder that passes, to break one rule at a time. */
function healthy(): Map<string, string> {
  return new Map([
    [
      'docs/DECISIONS.md',
      `${header('Decision log')}| ID | Date | Decision | Why | Status | Affects | Record |\n|---|---|---|---|---|---|---|\n` +
        [
          logRow(1, 'Superseded by DEC-0002'),
          logRow(2, 'Accepted', '[record](decisions/DEC-0002-thing.md)'),
        ].join('\n'),
    ],
    [
      'docs/decisions/DEC-0002-thing.md',
      '---\nid: DEC-0002\ntitle: Thing\nstatus: Accepted\ndate: 2026-12-06\n---\n\n# DEC-0002\n',
    ],
    [
      'docs/decisions/README.md',
      `${header('Decision records')}| Record | Status |\n|---|---|\n| [DEC-0002 Thing](DEC-0002-thing.md) | Accepted |\n`,
    ],
    [
      'docs/open-questions.md',
      `${header('Open questions')}| <a id="oq-01"></a>OQ-01 | Name? | Closed (DEC-0002) |\n`,
    ],
    [
      'docs/CHANGELOG.md',
      `${header('Changelog')}## Unreleased\n\n- Linked [the log](DECISIONS.md) and [OQ-01](open-questions.md#oq-01).\n`,
    ],
    [
      'docs/templates/feature-spec.md',
      '---\ntitle: "Feature: <name>"\nlast_updated: YYYY-MM-DD\n---\n',
    ],
    ['src/sim/pipeline.ts', '// One writer per field (DEC-0002).\n'],
  ]);
}

const run = (files: Map<string, string>) =>
  checkDocs(files, (path: string) => files.has(path) || path === 'src' || path === 'docs')
    .map((p: { file: string; message: string }) => `${p.file}: ${p.message}`)
    .join('\n');

describe('PH0.6: docs check (DEC-0030)', () => {
  it('passes a healthy docs folder, and skips templates', () => {
    expect(run(healthy())).toBe('');
  });

  it('wants the standard header on every doc', () => {
    const files = healthy();
    files.set('docs/vision.md', '# Vision\n');
    files.set(
      'docs/glossary.md',
      header('Glossary').replace('living', 'final').replace('2026-12-06', '6 Dec'),
    );
    const problems = run(files);
    expect(problems).toContain('docs/vision.md: has no YAML header');
    expect(problems).toContain('header status "final" is not one of');
    expect(problems).toContain('last_updated "6 Dec" is not YYYY-MM-DD');
  });

  it('keeps the decision log in order, with known statuses that supersede forwards', () => {
    const files = healthy();
    const log = files.get('docs/DECISIONS.md') ?? '';
    files.set(
      'docs/DECISIONS.md',
      log
        .replace('Superseded by DEC-0002', 'Superseded by DEC-0001')
        .concat(`\n${logRow(4, 'Done')}`),
    );
    const problems = run(files);
    expect(problems).toContain('DEC-0001 is superseded by an earlier decision, DEC-0001');
    expect(problems).toContain('DEC-0004 is out of order: expected DEC-0003');
    expect(problems).toContain('DEC-0004 status "Done" is not a known status');
  });

  it('matches each decision record to its log line and the records index', () => {
    const files = healthy();
    files.set(
      'docs/decisions/DEC-0002-thing.md',
      (files.get('docs/decisions/DEC-0002-thing.md') ?? '').replace(
        'status: Accepted',
        'status: Proposed',
      ),
    );
    files.set('docs/decisions/README.md', header('Decision records'));
    const problems = run(files);
    expect(problems).toContain('status "Proposed" differs from the log\'s "Accepted"');
    expect(problems).toContain('docs/decisions/README.md: DEC-0002-thing.md is not listed');
  });

  it('finds DEC and OQ references that do not exist, in docs and in code', () => {
    // Built from parts so this file does not itself mention missing IDs.
    const [dec, oq] = ['DEC-' + '0099', 'OQ-' + '42'];
    const files = healthy();
    files.set('src/sim/pipeline.ts', `// See ${dec} and ${oq}.\n`);
    const problems = run(files);
    expect(problems).toContain(`src/sim/pipeline.ts: ${dec} is not in the decision log`);
    expect(problems).toContain(`src/sim/pipeline.ts: ${oq} is not in open-questions.md`);
  });

  it('finds links to missing files and missing headings, but not ones in code', () => {
    const files = healthy();
    files.set(
      'docs/CHANGELOG.md',
      `${header('Changelog')}## Unreleased\n\n[gone](design/gone.md), [bad anchor](open-questions.md#oq-99), ` +
        '[ok](https://example.com), `[in code](nowhere.md)`\n',
    );
    const problems = run(files);
    expect(problems).toContain('link to design/gone.md points at nothing');
    expect(problems).toContain(
      'link to open-questions.md#oq-99 names a heading that does not exist',
    );
    expect(problems).not.toContain('nowhere.md');
    expect(problems).not.toContain('example.com');
  });

  it('wants an Unreleased section in the changelog', () => {
    const files = healthy();
    files.set('docs/CHANGELOG.md', `${header('Changelog')}## 0.0.1\n`);
    expect(run(files)).toContain('has no "## Unreleased" section');
  });

  it('makes anchors the way GitHub does', () => {
    expect(slug('How to change the docs when a decision changes')).toBe(
      'how-to-change-the-docs-when-a-decision-changes',
    );
    expect(slug('PH0: Setup')).toBe('ph0-setup');
    expect(slug('Style test scoring')).toBe('style-test-scoring');
    expect([...anchors('# A\n## A\n```\n# Not a heading\n```\n<a id="x"></a>')]).toEqual([
      'a',
      'a-1',
      'x',
    ]);
  });

  it('reads headers and links', () => {
    expect(frontMatter('---\nid: DEC-0001\nstatus: Proposed   # note\n---\n')).toEqual({
      id: 'DEC-0001',
      status: 'Proposed',
    });
    expect(frontMatter('# No header\n')).toBeNull();
    expect(links('[a](../b.md#c) [d](#e)\n')).toEqual([
      { target: '../b.md', anchor: 'c', line: 1 },
      { target: '', anchor: 'e', line: 1 },
    ]);
  });
});
