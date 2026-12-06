// Screenshots of the built game in a phone-sized browser, portrait and landscape (and, with
// ?debug, the tuning panel open), so a dev session can check what the screen looks like
// (development aid, not a test).
//
// Usage: npm run screenshot -- [query] [outDir]
//   query   URL query string, default "?debug"
//   outDir  where PNGs go, default test-results/screenshots (git-ignored)
//
// Serves dist/ with Vite's preview server on a free port, so nothing else needs to be running.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const query = process.argv[2] ?? '?debug';
const outDir = resolve(process.argv[3] ?? 'test-results/screenshots');
const PHONE = { width: 390, height: 844 };

await mkdir(outDir, { recursive: true });
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Preview server did not report a URL');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: PHONE,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));

  await page.goto(new URL(query, url).href);
  await page.waitForSelector('html[data-boot]');
  const boot = await page.locator('html').getAttribute('data-boot');

  const shots = [
    ['portrait', PHONE],
    ['landscape', { width: PHONE.height, height: PHONE.width }],
  ];
  for (const [name, size] of shots) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    const file = resolve(outDir, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }

  // With ?debug, also capture the tuning panel open (PH0.3).
  const tune = page.locator('.kl-tune-button');
  if ((await tune.count()) > 0) {
    await page.setViewportSize(PHONE);
    await tune.click();
    await page.waitForTimeout(250);
    const file = resolve(outDir, 'portrait-tuning.png');
    await page.screenshot({ path: file });
    console.log(file);
  }

  console.log(`boot: ${boot}`);
  if (errors.length > 0) console.log(`page errors:\n  ${errors.join('\n  ')}`);
} finally {
  await browser.close();
  await new Promise((done) => server.httpServer.close(done));
}
