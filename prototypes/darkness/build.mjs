// Builds mockup UI-018 (darkness where you haven't been, PH4.3, DEC-0114) into one page: bundles
// main.ts (the real game: src/sim, src/render, src/app, PixiJS) and puts it into shell.html. Only
// the play scene changes as it is bundled, and only here: darkness.ts's layer goes over the sky,
// planets and motes (under the lines, sparks and marks) and hears the camera each frame. Run from
// the repo root: node prototypes/darkness/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui018-build');

/** Replaces `from` in `code` exactly once, or stops the build. */
function swap(code, from, to, file) {
  const at = code.indexOf(from);
  if (at < 0 || code.indexOf(from, at + 1) >= 0) throw new Error(`UI-018: can't find one "${from.slice(0, 50)}" in ${file}`);
  return code.slice(0, at) + to + code.slice(at + from.length);
}

const darkness = {
  name: 'ui018-darkness',
  enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0].replaceAll('\\', '/');
    if (!file.endsWith('/src/render/play-scene.ts')) return undefined;
    let out = swap(
      code,
      `    fx.darkness,
    under,
    moteOrbs,
    moteHearts,`,
      `    fx.darkness,
    moteOrbs,
    moteHearts,
    __ui018.DARK.mesh,
    under,`,
      file,
    );
    out = swap(
      out,
      'fx.begin(camera.x, camera.y, zoom, w, h, seconds);',
      'fx.begin(camera.x, camera.y, zoom, w, h, seconds);\n      __ui018.DARK.frame(camera.x, camera.y, zoom, w, h, seconds);',
      file,
    );
    return `import * as __ui018 from ${JSON.stringify(join(here, 'darkness.ts'))};\n${out}`;
  },
};

await build({
  configFile: false,
  logLevel: 'warn',
  plugins: [darkness],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui018/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI018', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'darkness-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
