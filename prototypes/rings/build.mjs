// Builds mockup UI-016 (the rings, PH4.2) into one page: bundles main.ts (the real game: src/sim,
// src/render, src/app, PixiJS) and puts it into shell.html. Two of the game's modules are changed
// as they are bundled, and only here: the planet field becomes ring-field.ts's RingField, and the
// play scene's planet textures and outline colours come from ring-look.ts. Run from the repo root:
// node prototypes/rings/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui016-build');

/** Replaces `from` in `code` exactly once, or stops the build. */
function swap(code, from, to, file) {
  const at = code.indexOf(from);
  if (at < 0 || code.indexOf(from, at + 1) >= 0) throw new Error(`UI-016: can't find one "${from.slice(0, 50)}" in ${file}`);
  return code.slice(0, at) + to + code.slice(at + from.length);
}

const rings = {
  name: 'ui016-rings',
  enforce: 'pre',
  transform(code, id) {
    const file = id.split('?')[0].replaceAll('\\', '/');
    if (file.endsWith('/src/sim/rocks.ts')) {
      let out = swap(code, 'export class RockField {', 'class GameRockField {', file);
      out += `\nexport { RingField as RockField } from ${JSON.stringify(join(here, 'ring-field.ts'))};\n`;
      return out;
    }
    if (file.endsWith('/src/render/play-scene.ts')) {
      let out = swap(
        code,
        `const planetTextures = [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE].map((hue) =>
    planetTexture(hue),
  );`,
        'const planetTextures = __ui016.planetTextures;',
        file,
      );
      out = swap(
        out,
        `const planetColors = [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE].map(
    ([r, g, b]) => (r << 16) | (g << 8) | b,
  );`,
        'const planetColors = __ui016.planetColors;',
        file,
      );
      return `import * as __ui016 from ${JSON.stringify(join(here, 'ring-look.ts'))};\n${out}`;
    }
    return undefined;
  },
};

await build({
  configFile: false,
  logLevel: 'warn',
  plugins: [rings],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui016/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI016', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'rings-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
