// Builds mockup UI-026 (attacking, the Held and the warning, PH5.1) into one page: bundles main.ts
// (the game's display, sky, spark textures and wave of energy, the approved shades, fight and
// smoke, PixiJS) and puts it into shell.html.
// Run from the repo root: node prototypes/gloom-ui/build.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(tmpdir(), 'ui026-build');

await build({
  configFile: false,
  logLevel: 'warn',
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/ui026/"' },
  build: {
    outDir,
    emptyOutDir: true,
    minify: true,
    lib: { entry: join(here, 'main.ts'), formats: ['iife'], name: 'UI026', fileName: () => 'main.js' },
  },
});
const js = readFileSync(join(outDir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const out = join(here, '..', 'gloom-ui-mockup.html');
writeFileSync(out, shell.replace('/*BUNDLE*/', () => js));
console.log(`wrote ${out} (${Math.round((shell.length + js.length) / 1024)} KB)`);
