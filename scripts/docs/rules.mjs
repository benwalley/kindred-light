// The docs check's rules (PH0.6, DEC-0030). Work lands on main without a PR (DEC-0029), so the
// mechanics of the docs workflow are checked by machine instead of by a reviewer's checklist:
//
//   - every doc has the header from docs/README.md (title, status, owner, last_updated)
//   - the decision log is numbered in order, uses known statuses, and supersedes forwards
//   - each decision record matches its log line and the records index
//   - every DEC-nnnn and OQ-nn mentioned anywhere (docs, code, tests) exists
//   - relative links between docs point at files and headings that exist
//   - the changelog has an Unreleased section to add to
//
// Pure: takes file contents, returns problems. scripts/check-docs.mjs reads the files.

export const DOC_STATUSES = ['draft', 'review', 'approved', 'living', 'deprecated'];
export const DECISION_STATUSES = ['Proposed', 'Accepted', 'Rejected', 'Deprecated'];

const LOG = 'docs/DECISIONS.md';
const RECORDS_INDEX = 'docs/decisions/README.md';
const OPEN_QUESTIONS = 'docs/open-questions.md';
const CHANGELOG = 'docs/CHANGELOG.md';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RECORD_FILE = /^docs\/decisions\/(DEC-\d{4})-[a-z0-9-]+\.md$/;

/** Docs that use a different header (decision records) or none (templates with placeholders). */
function headerKind(path) {
  if (!path.startsWith('docs/') || !path.endsWith('.md')) return 'none';
  if (path.startsWith('docs/templates/') || path === 'docs/decisions/template.md') return 'none';
  if (RECORD_FILE.test(path)) return 'record';
  return 'doc';
}

/** The YAML header as flat key/value strings (the docs only use one level), or null. */
export function frontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!match?.[1]) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([a-z_]+):\s*(.*?)\s*(#.*)?$/.exec(line);
    if (kv?.[1]) fields[kv[1]] = (kv[2] ?? '').replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

/** A real calendar date in YYYY-MM-DD form. */
function isDate(value) {
  if (!DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Splits a markdown table row into trimmed cells (no escaped pipes in our tables). */
function cells(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/** Rows of the decision log: { id, number, date, status, record, line }. */
export function parseLog(text) {
  const rows = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!/^\|\s*DEC-\d{4}\s*\|/.test(line)) return;
    const c = cells(line);
    rows.push({
      id: c[0],
      number: Number(c[0]?.slice(4)),
      date: c[1] ?? '',
      status: c[4] ?? '',
      record: c[6] ?? '',
      columns: c.length,
      line: i + 1,
    });
  });
  return rows;
}

/** Text with fenced code blocks and inline code blanked out, keeping line numbers. */
function withoutCode(text) {
  return text
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]*`/g, (code) => ' '.repeat(code.length));
}

/** GitHub's heading anchor: lowercase, punctuation dropped, spaces to dashes. */
export function slug(heading) {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Every anchor a markdown file offers: heading slugs (numbered when repeated) and id="...". */
export function anchors(text) {
  const found = new Set();
  const seen = new Map();
  for (const line of withoutCode(text).split(/\r?\n/)) {
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading?.[1] !== undefined) {
      const base = slug(heading[1]);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      found.add(n === 0 ? base : `${base}-${n}`);
    }
    for (const id of line.matchAll(/\bid="([^"]+)"/g)) if (id[1]) found.add(id[1]);
  }
  return found;
}

/** Repo-relative path of a link target, from the file that holds the link. */
function resolve(from, target) {
  const parts = from.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

/** Relative links in a markdown file: { target, anchor, line }. External links are skipped. */
export function links(text) {
  const found = [];
  withoutCode(text)
    .split(/\r?\n/)
    .forEach((line, i) => {
      for (const m of line.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        const href = m[1] ?? '';
        if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue; // https:, mailto:, ...
        const [path = '', anchor = ''] = href.split('#');
        found.push({ target: decodeURIComponent(path), anchor, line: i + 1 });
      }
    });
  return found;
}

/**
 * Checks the docs workflow. `files` maps repo-relative paths to their text: every markdown file
 * to check, plus source files scanned only for ID references. `exists(path)` says whether a
 * repo-relative file or folder exists (links may point at code and folders too).
 * Returns problems as { file, line?, message }, in file order.
 */
export function checkDocs(files, exists) {
  const problems = [];
  const add = (file, message, line) => problems.push(line ? { file, line, message } : { file, message });

  // Decision log: numbering, dates, statuses, supersedes, records.
  const log = files.get(LOG);
  const decisions = new Map();
  if (log === undefined) add(LOG, 'missing');
  else {
    const rows = parseLog(log);
    if (rows.length === 0) add(LOG, 'no decision rows found');
    rows.forEach((row, i) => {
      if (decisions.has(row.id)) add(LOG, `${row.id} is listed twice`, row.line);
      decisions.set(row.id, row);
      if (row.number !== i + 1) {
        add(LOG, `${row.id} is out of order: expected DEC-${String(i + 1).padStart(4, '0')}`, row.line);
      }
      if (row.columns !== 7) add(LOG, `${row.id} has ${row.columns} columns, expected 7`, row.line);
      if (!isDate(row.date)) add(LOG, `${row.id} date "${row.date}" is not YYYY-MM-DD`, row.line);
    });
    for (const row of rows) {
      const by = /^Superseded by (DEC-\d{4})$/.exec(row.status);
      if (by?.[1]) {
        const next = decisions.get(by[1]);
        if (!next) add(LOG, `${row.id} is superseded by ${by[1]}, which is not in the log`, row.line);
        else if (next.number <= row.number) {
          add(LOG, `${row.id} is superseded by an earlier decision, ${by[1]}`, row.line);
        }
      } else if (!DECISION_STATUSES.includes(row.status)) {
        add(LOG, `${row.id} status "${row.status}" is not a known status`, row.line);
      }
      const link = /\]\((decisions\/[^)]+)\)/.exec(row.record);
      if (link?.[1] && !files.has(`docs/${link[1]}`)) {
        add(LOG, `${row.id} links a record that does not exist: ${link[1]}`, row.line);
      }
    }
  }

  // Headers, and each record against its log line and the records index.
  const recordsIndex = files.get(RECORDS_INDEX) ?? '';
  for (const [path, text] of files) {
    const kind = headerKind(path);
    if (kind === 'none') continue;
    const header = frontMatter(text);
    if (!header) {
      add(path, 'has no YAML header (see docs/README.md, "Document header")', 1);
      continue;
    }
    if (kind === 'doc') {
      for (const key of ['title', 'status', 'owner', 'last_updated']) {
        if (!header[key]) add(path, `header is missing "${key}"`, 1);
      }
      if (header['status'] && !DOC_STATUSES.includes(header['status'])) {
        add(path, `header status "${header['status']}" is not one of ${DOC_STATUSES.join(', ')}`, 1);
      }
      if (header['last_updated'] && !isDate(header['last_updated'])) {
        add(path, `last_updated "${header['last_updated']}" is not YYYY-MM-DD`, 1);
      }
      continue;
    }
    const id = RECORD_FILE.exec(path)?.[1] ?? '';
    const name = path.slice('docs/decisions/'.length);
    const row = decisions.get(id);
    if (header['id'] !== id) add(path, `header id "${header['id'] ?? ''}" does not match the file name`, 1);
    if (!row) add(path, `${id} is not in the decision log`, 1);
    else {
      if (header['status'] !== row.status) {
        add(path, `status "${header['status'] ?? ''}" differs from the log's "${row.status}"`, 1);
      }
      if (!row.record.includes(`decisions/${name}`)) {
        add(LOG, `${id} has a record (${name}) but its Record column does not link it`, row.line);
      }
    }
    const listed = recordsIndex.split(/\r?\n/).find((l) => l.includes(`](${name})`));
    if (!listed) add(RECORDS_INDEX, `${name} is not listed`);
    else if (row && cells(listed)[1] !== row.status) {
      add(RECORDS_INDEX, `${name} is listed as "${cells(listed)[1]}", the log says "${row.status}"`);
    }
  }

  // Every DEC and OQ mentioned anywhere exists.
  const openQuestions = new Set(
    [...(files.get(OPEN_QUESTIONS) ?? '').matchAll(/id="oq-(\d+)"/g)].map((m) => `OQ-${m[1]}`),
  );
  for (const [path, text] of files) {
    text.split(/\r?\n/).forEach((line, i) => {
      for (const m of line.matchAll(/\bDEC-\d{4}\b/g)) {
        if (log !== undefined && !decisions.has(m[0])) add(path, `${m[0]} is not in the decision log`, i + 1);
      }
      for (const m of line.matchAll(/\bOQ-\d{2}\b/g)) {
        if (!openQuestions.has(m[0])) add(path, `${m[0]} is not in open-questions.md`, i + 1);
      }
    });
  }

  // Relative links in markdown point at things that exist.
  const anchorCache = new Map();
  for (const [path, text] of files) {
    if (!path.endsWith('.md')) continue;
    for (const link of links(text)) {
      const target = link.target ? resolve(path, link.target) : path;
      if (link.target && !exists(target)) {
        add(path, `link to ${link.target} points at nothing`, link.line);
        continue;
      }
      if (!link.anchor || !target.endsWith('.md')) continue;
      const targetText = files.get(target);
      if (targetText === undefined) continue; // outside the checked set
      if (!anchorCache.has(target)) anchorCache.set(target, anchors(targetText));
      if (!anchorCache.get(target).has(link.anchor)) {
        add(path, `link to ${link.target}#${link.anchor} names a heading that does not exist`, link.line);
      }
    }
  }

  // The changelog has somewhere to add the next line.
  const changelog = files.get(CHANGELOG);
  if (changelog !== undefined && !/^## Unreleased\s*$/m.test(changelog)) {
    add(CHANGELOG, 'has no "## Unreleased" section');
  }

  return problems;
}
