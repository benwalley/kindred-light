// Builds mockup UI-025 (the smoke, PH5.1, DEC-0136) into one page: bundles main.ts (the game's
// display, sky, spark textures and the smoke shader, PixiJS) and puts it into shell.html.
// Run from the repo root: node prototypes/smoke/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui025-build');

await build({
  configFile: false,
  logLevel: 'warn',
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui025/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI025', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'smoke-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
