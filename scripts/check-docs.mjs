// Checks the docs workflow (PH0.6, DEC-0030): headers, the decision log, decision records,
// DEC/OQ references and relative links. The rules are in scripts/docs/rules.mjs.
// Part of `npm run check`, so it runs before every push to main and in CI.
//
// Usage: node scripts/check-docs.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDocs } from './docs/rules.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Markdown checked in full. */
const DOC_ROOTS = ['docs', 'README.md', 'AGENTS.md', 'CLAUDE.md', '.github', 'prototypes'];
/** Code scanned only for DEC/OQ references. */
const CODE_ROOTS = ['src', 'tests', 'scripts', '.github', 'index.html'];
const CODE_FILE = /\.(ts|mjs|js|yml|html)$/;

/** Repo-relative paths of every file at or under `path` (a file or a folder). */
function* walk(path) {
  const full = join(root, path);
  if (!existsSync(full)) return;
  if (statSync(full).isFile()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(full, { withFileTypes: true, recursive: true })) {
    if (entry.isFile())
      yield relative(root, join(entry.parentPath, entry.name)).split(sep).join('/');
  }
}

const files = new Map();
for (const start of DOC_ROOTS) {
  for (const path of walk(start)) {
    if (path.endsWith('.md')) files.set(path, readFileSync(join(root, path), 'utf8'));
  }
}
for (const start of CODE_ROOTS) {
  for (const path of walk(start)) {
    if (CODE_FILE.test(path)) files.set(path, readFileSync(join(root, path), 'utf8'));
  }
}

const problems = checkDocs(files, (path) => existsSync(join(root, path)));
for (const p of problems) console.error(`${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
const docs = [...files.keys()].filter((p) => p.endsWith('.md')).length;
if (problems.length > 0) {
  console.error(
    `\n${problems.length} docs problem(s). Steps: docs/README.md, "How to change the docs".`,
  );
  process.exit(1);
}
console.log(
  `Docs check passed: ${docs} markdown files, decision log, records and links (DEC-0030).`,
);
