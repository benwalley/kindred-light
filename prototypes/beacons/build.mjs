// Builds mockup UI-017 (beacons and the dark, PH4.3) into one page: bundles main.ts (the real
// game: src/sim, src/render, src/app, PixiJS) and puts it into shell.html. Only the play scene
// changes as it is bundled, and only here: darkness.ts's layer (UI-018's) goes over the sky,
// planets and motes and hears the camera each frame; beacons.ts's layer goes over it, and hears
// the camera and each frame, just before the planets are drawn. Run from the repo root:
// node prototypes/beacons/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui017-build');
const beacons = JSON.stringify(join(here, 'beacons.ts'));
const darkness = JSON.stringify(join(here, 'darkness.ts'));

/** Replaces `from` in `code` exactly once, or stops the build. */
function swap(code, from, to, file) {
  const at = code.indexOf(from);
  if (at < 0 || code.indexOf(from, at + 1) >= 0) throw new Error(`UI-017: can't find one "${from.slice(0, 50)}" in ${file}`);
  return code.slice(0, at) + to + code.slice(at + from.length);
}

const hooks = {
  name: 'ui017-beacons',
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
    __ui017d.DARK.mesh,
    under,`,
      file,
    );
    out = swap(out, 'display.stage.addChildAt(root, 0);', 'display.stage.addChildAt(root, 0);\n  __ui017.attach(root);', file);
    out = swap(
      out,
      'const camera = createCamera(clampZoom(tuning.camera.zoomStart, tuning.camera));',
      'const camera = createCamera(clampZoom(tuning.camera.zoomStart, tuning.camera));\n  __ui017.setCamera(camera);',
      file,
    );
    out = swap(
      out,
      'fx.begin(camera.x, camera.y, zoom, w, h, seconds);',
      'fx.begin(camera.x, camera.y, zoom, w, h, seconds);\n      __ui017d.DARK.frame(camera.x, camera.y, zoom, w, h, seconds);',
      file,
    );
    out = swap(
      out,
      'drawPlanets(w, h, zoom, sx, sy, reduced ? 0 : Math.sin(clock * HEARTH_BREATHE_PACE));',
      '__ui017.frame(fx, sx, sy, zoom, w, h, seconds, reduced);\n      drawPlanets(w, h, zoom, sx, sy, reduced ? 0 : Math.sin(clock * HEARTH_BREATHE_PACE));',
      file,
    );
    return `import * as __ui017 from ${beacons};\nimport * as __ui017d from ${darkness};\n${out}`;
  },
};

await build({
  configFile: false,
  logLevel: 'warn',
  plugins: [hooks],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui017/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI017', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'beacons-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
