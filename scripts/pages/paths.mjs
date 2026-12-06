// Where each build lives on the GitHub Pages site (PH0.5, DEC-0028). Pages serves one site per
// repository, so builds share it by folder:
//
//   /<repo>/              index of every build on the site
//   /<repo>/main/         the main branch
//   /<repo>/b/<slug>/     every other branch, slug made from the branch name
//
// The root is kept for the index now and for the release build from PH9.

/** Folder-safe name for a branch: lowercase letters, digits and dashes, at most 60 characters. */
export function previewSlug(branch) {
  const slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  if (!slug) throw new Error(`Branch name "${branch}" has no letters or digits to name a folder`);
  return slug;
}

/** The site folder a branch's build is published to: `main` or `b/<slug>`. */
export function previewTarget(branch) {
  return branch === 'main' ? 'main' : `b/${previewSlug(branch)}`;
}

/** The base path Vite builds with for a branch, for example `/kindred-light/b/feat-x/`. */
export function previewBasePath(repoName, branch) {
  return `/${repoName}/${previewTarget(branch)}/`;
}
