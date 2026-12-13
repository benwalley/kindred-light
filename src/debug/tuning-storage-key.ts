/**
 * Every preview build shares one origin on GitHub Pages, so edits are kept per build path:
 * a branch preview's edits never change main's feel (PH0.5, DEC-0028). A build served from `/`
 * (the dev server, local previews) keeps the original key. Its own module, free of Vite, so
 * the smoke tests can use it.
 */
export function tuningStorageKey(basePath: string): string {
  const key = 'kindred-light:debug:tuning';
  return basePath === '/' ? key : `${key}@${basePath}`;
}
