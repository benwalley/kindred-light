import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    // Reachable from a phone on the same network (STD-06).
    host: true,
  },
  preview: {
    host: true,
  },
  build: {
    target: 'es2022',
  },
  test: {
    // Unit tests, shared contract suites (MOD-04) and knockout runs (MOD-07).
    include: [
      'tests/**/*.test.ts',
      'tests/contracts/**/*.contract.ts',
      'tests/knockout/**/*.knockout.ts',
    ],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
});
