// The Pages site's front page: a plain list of the builds on it, so a phone can pick one
// (PH0.5, DEC-0028). A developer page, not part of the game.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Main first, then branches with the newest build first. */
export function sortBuilds(builds) {
  return [...builds].sort((a, b) => {
    if (a.target === 'main') return -1;
    if (b.target === 'main') return 1;
    return b.time.localeCompare(a.time);
  });
}

function formatTime(iso) {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

function renderBuild(build) {
  const href = `${build.target}/`;
  return `      <li>
        <a class="name" href="${escapeHtml(href)}">${escapeHtml(build.branch)}</a>
        <a class="debug" href="${escapeHtml(href)}?debug">?debug</a>
        <div class="meta">${escapeHtml(build.sha.slice(0, 7))} · ${escapeHtml(formatTime(build.time))}</div>
        <div class="subject">${escapeHtml(build.subject)}</div>
      </li>`;
}

/** The whole index page for `builds` (each one a build.json record). */
export function renderIndex(builds) {
  const items = sortBuilds(builds).map(renderBuild).join('\n');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Kindred Light builds</title>
    <style>
      body { margin: 0; padding: 24px 16px; background: #05060a; color: #d8dce8;
        font: 16px/1.4 system-ui, sans-serif; }
      h1 { font-size: 20px; font-weight: 600; margin: 0 0 16px; }
      ul { list-style: none; margin: 0; padding: 0; }
      li { padding: 12px 0; border-top: 1px solid #1c2030; }
      a { color: #ffd98a; display: inline-block; min-height: 44px; line-height: 44px; }
      .name { font-weight: 600; margin-right: 16px; }
      .debug { color: #8fb4ff; }
      .meta, .subject { font-size: 14px; color: #8a90a4; }
      .empty { color: #8a90a4; }
    </style>
  </head>
  <body>
    <h1>Kindred Light builds</h1>
    <ul>
${items || '      <li class="empty">No builds yet.</li>'}
    </ul>
  </body>
</html>
`;
}
