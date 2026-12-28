// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

/**
 * Folders the simulation must never import (STD-01, TEC-01). The sim's only inputs are
 * commands, tuning, content and its saved state; everything else reads from it.
 */
const SIM_FORBIDDEN_FOLDERS = ['render', 'ui', 'input', 'platform', 'app', 'save', 'debug'];

/** Browser and runtime globals the simulation must not touch (SIM-01). */
const SIM_FORBIDDEN_GLOBALS = [
  'window',
  'self',
  'globalThis',
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch',
  'performance',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'crypto',
  'Date',
  'process',
].map((name) => ({ name, message: `SIM-01: src/sim must stay pure; '${name}' is not allowed.` }));

/**
 * Lint rules for a folder that must stay pure and deterministic (STD-01, TEC-01, SIM-01, STD-03):
 * no rendering, no browser or Node APIs, none of `forbidden` folders, no Math.random.
 * @param {string} folder
 * @param {string[]} forbidden
 * @param {string} folderMessage
 * @returns {import('eslint').Linter.Config}
 */
function pureFolder(folder, forbidden, folderMessage) {
  return {
    files: [`${folder}/**/*.ts`],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'pixi.js', message: `STD-01: ${folder} must not import rendering.` }],
          patterns: [
            {
              group: ['pixi.js/*', '@pixi/*'],
              message: `STD-01: ${folder} must not import rendering.`,
            },
            {
              group: forbidden.flatMap((f) => [`**/${f}`, `**/${f}/**`]),
              message: folderMessage,
            },
            {
              group: ['node:*', 'fs', 'path', 'os', 'crypto'],
              message: `SIM-01: ${folder} must not import Node APIs.`,
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...SIM_FORBIDDEN_GLOBALS],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'STD-03 / SIM-06: use the seeded rng streams, never Math.random.',
        },
        {
          object: 'Math',
          property: 'hypot',
          message:
            'SIM-02 / PERF-01: use len() from sim/vec.ts; Math.hypot is slow and differs between engines (DEC-0045).',
        },
      ],
    },
  };
}

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'test-results/', 'playwright-report/', 'prototypes/'] },

  js.configs.recommended,
  ...tseslint.configs.strict,

  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // Tool configs, scripts and tests run in Node.
  {
    files: ['*.config.{js,ts}', 'tests/**/*.ts', 'scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },

  // STD-01 / TEC-01 / SIM-01 / STD-03: the simulation is pure and deterministic.
  pureFolder(
    'src/sim',
    SIM_FORBIDDEN_FOLDERS,
    'STD-01 / TEC-01: src/sim must not import render, ui, input, platform, app, save or debug code.',
  ),

  // TEC-05 / DEC-0011: content is data the sim reads, so it is just as pure, and it depends on
  // nothing else in the game (PH4.1).
  pureFolder(
    'src/content',
    [...SIM_FORBIDDEN_FOLDERS, 'sim', 'config'],
    'TEC-05: src/content is data; it must not import code from elsewhere in the game.',
  ),

  prettier,
);
