// Builds mockup UI-019 (your first planet, PH4.4) into one page: bundles main.ts (the real game:
// src/sim, src/render, src/app, PixiJS) and puts it into shell.html. Only the play scene and the
// beacons' layer change as they are bundled, and only here: settle.ts's UNDER layer goes under
// the dark, just over the planets' outlines, and its OVER layer over the dark; the start planet's
// look comes from settle.ts (empty rose, then home); settle.ts draws each frame just after the
// planets and ends it after the beacons; a lit beacon's thin front becomes settle.ts's wave of
// energy (DEC-0120). Home heals with the lit zone's rule, so the zone's Wash is hidden.
// Run from the repo root: node prototypes/settle/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui019-build');
const settle = JSON.stringify(join(here, 'settle.ts'));

/** Replaces `from` in `code` exactly once, or stops the build. */
function swap(code, from, to, file) {
  const at = code.indexOf(from);
  if (at < 0 || code.indexOf(from, at + 1) >= 0) throw new Error(`UI-019: can't find one "${from.slice(0, 50)}" in ${file}`);
  return code.slice(0, at) + to + code.slice(at + from.length);
}

const hooks = {
  name: 'ui019-settle',
  enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0].replaceAll('\\', '/');
    if (file.endsWith('/src/render/beacons-layer.ts')) {
      const front = swap(
        code,
        `            fronts
              .circle(sx(wx), sy(wy), reach * shape.scale * zoom)
              .stroke({ width: 2, color: LIT, alpha: 0.6 * shape.front });`,
        '            __ui019.wave(sx(wx), sy(wy), reach * shape.scale * zoom, shape.front, zoom, id);',
        file,
      );
      // Rev 4: the zoom out runs with the light: it keeps the light's edge just inside the screen
      // as it spreads (\`to\` fits its full reach; the wave's reach is easeOut of the time).
      const zoomed = swap(
        front,
        '    if (time < outTime) return lerpLog(from, to, time / Math.max(0.01, outTime));',
        '    if (time < outTime) return Math.min(from, to / Math.max(1e-3, easeOut(clamp01(time / Math.max(0.01, outTime)))));',
        file,
      );
      // Rev 5: the beacons' light bursts out on home's curve (\`burst\`), and the zoom with it.
      const spreadOut = swap(
        swap(zoomed, 'to / Math.max(1e-3, easeOut(clamp01(', 'to / Math.max(1e-3, __ui019.spread((', file),
        '    return { scale: easeOut(k), front: k < 1 ? 1 - k : 0 };',
        '    return { scale: __ui019.spread(k), front: k < 1 ? 1 - k : 0 };',
        file,
      );
      // Rev 5: a spark of light inside the beacon grows as it fills, until it fills the middle.
      const cored = swap(
        spreadOut,
        '    shapes.circle(x, y, core).fill({ color: lit ? LIT : DEAD_CORE, alpha: 1 });',
        '    __ui019.beaconCore(shapes, x, y, core, fill, lit, clock, reduced);',
        file,
      );
      return `import * as __ui019 from ${settle};\n${cored}`;
    }
    if (!file.endsWith('/src/render/play-scene.ts')) return undefined;
    let out = swap(code, '    outlines,\n    fx.darkness,', '    outlines,\n    __ui019.UNDER,\n    fx.darkness,', file);
    out = swap(out, '    darkness.mesh,\n    beacons.over,', '    darkness.mesh,\n    __ui019.OVER,\n    beacons.over,', file);
    out = swap(
      out,
      'const camera = createCamera(clampZoom(tuning.camera.zoomStart, tuning.camera));',
      'const camera = createCamera(clampZoom(tuning.camera.zoomStart, tuning.camera));\n  __ui019.setCamera(camera);',
      file,
    );
    // Rev 5: the planet card in Send puts on sparks from the selected groups.
    out = swap(out, '      selectedGroups = next;', '      selectedGroups = next;\n      __ui019.setSelected(next);', file);
    out = swap(out, 'const look = rocks.look[k] ?? 0;', 'const look = __ui019.look(rocks.look[k] ?? 0);', file);
    out = swap(
      out,
      'drawPlanets(w, h, zoom, sx, sy, reduced ? 0 : Math.sin(clock * HEARTH_BREATHE_PACE));',
      'drawPlanets(w, h, zoom, sx, sy, reduced ? 0 : Math.sin(clock * HEARTH_BREATHE_PACE));\n      __ui019.frame(sx, sy, zoom, seconds, reduced);',
      file,
    );
    out = swap(
      out,
      'drawDark(w, h, zoom, sx, sy, lx, ly, seconds, reduced);',
      'drawDark(w, h, zoom, sx, sy, lx, ly, seconds, reduced);\n      __ui019.endFrame();',
      file,
    );
    // Home heals in its light (the lit zone's rule) without the lit zone's Wash over everything.
    out = swap(out, 'wash.visible = zone.r > 0;', 'wash.visible = false;', file);
    return `import * as __ui019 from ${settle};\n${out}`;
  },
};

await build({
  configFile: false,
  logLevel: 'warn',
  plugins: [hooks],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui019/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI019', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'settle-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
