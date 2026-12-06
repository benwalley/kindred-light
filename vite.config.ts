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
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
});
