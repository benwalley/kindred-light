import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * Proves the lint rules that keep src/sim pure actually fire (STD-01, TEC-01, SIM-01, STD-03).
 * Each snippet is linted as if it lived at the given path; the files don't need to exist.
 */
const eslint = new ESLint();

async function ruleIdsFor(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? m.message);
}

const SIM_FILE = 'src/sim/flocking/example.ts';

describe('STD-01: the simulation cannot reach rendering, DOM or browser APIs', () => {
  it.each([
    ["import { Container } from 'pixi.js';", 'PixiJS'],
    ["import { Sprite } from 'pixi.js/sprite';", 'a PixiJS subpath'],
    ["import { camera } from '../../render/camera';", 'render/'],
    ["import { journal } from '../../ui/journal';", 'ui/'],
    ["import { swipe } from '../../input/swipe';", 'input/'],
    ["import { audio } from '../../platform/audio';", 'platform/'],
    ["import { loop } from '../../app/loop';", 'app/'],
    ["import { store } from '../../save/store';", 'save/'],
    ["import { panel } from '../../debug/panel';", 'debug/'],
    ["import { readFileSync } from 'node:fs';", 'Node APIs'],
  ])('rejects %s (%s)', async (line) => {
    const ids = await ruleIdsFor(`${line}\nexport const x = 1;\n`, SIM_FILE);
    expect(ids).toContain('no-restricted-imports');
  });

  it.each(['document.title', 'window.innerWidth', 'performance.now()', 'Date.now()'])(
    'rejects the browser global in `%s`',
    async (expr) => {
      const ids = await ruleIdsFor(`export const x = ${expr};\n`, SIM_FILE);
      expect(ids).toContain('no-restricted-globals');
    },
  );

  it('STD-03: rejects Math.random', async () => {
    const ids = await ruleIdsFor('export const x = Math.random();\n', SIM_FILE);
    expect(ids).toContain('no-restricted-properties');
  });

  it('allows imports between sim modules and from config and content', async () => {
    const code = [
      "import { a } from './groups';",
      "import { b } from '../events';",
      "import { tuning } from '../../config/tuning';",
      "import { species } from '../../content/species';",
      'export const x = a + b + tuning + species;',
      '',
    ].join('\n');
    expect(await ruleIdsFor(code, SIM_FILE)).toEqual([]);
  });

  it('does not restrict code outside src/sim', async () => {
    const code =
      "import { Container } from 'pixi.js';\nexport const x = [Container, document.title, Math.random()];\n";
    expect(await ruleIdsFor(code, 'src/render/example.ts')).toEqual([]);
  });
});
