import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** CI builds and tests at the preview's sub-path, so the tested build is the deployed one (PH0.5). */
const BASE_PATH = process.env['BASE_PATH'] ?? '/';

/**
 * End-to-end smoke tests in a phone-sized viewport with touch (testing-strategy.md).
 * They run against the production build, served by `vite preview`. Tests open pages with
 * relative URLs (`./`, `./?debug`) so they work under any base path.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // One test at a time on CI (DEC-0099): each draws WebGL in software, and two at once on the
  // runner's few cores starved the tests that time frames (the loop's pace, holds, taps).
  ...(process.env.CI ? { workers: 1 } : {}),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        // 1, not a phone's 3 (the game draws at up to 2): CI draws WebGL in software, and at 2×
        // its frames ran so long that a double tap split and the loop fell behind (DEC-0063).
        // These tests check controls and the loop, not sharpness; `npm run screenshot` keeps 3.
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
