import { expect, test } from '@playwright/test';
import { cheapNebulae, fixedTier } from './debug-hook';

/**
 * PH3.2 (UI-015 rev 7, DEC-0102): the space behind the flock is on by default. The game boots
 * and draws it without a WebGL or page error, within the draw-call budget (PERF-04), and as the
 * zoom eases out the nebula cache is drawn again a few strips a frame, not all at once
 * (DEC-0079: a frame's work stays fixed).
 */
test('PH3.2: the sky is on by default and redraws in strips as you zoom', async ({ page }) => {
  // CI draws WebGL in software (DEC-0103): three times the time, and a cheaper nebula, so each
  // strip is drawn before the zoom outruns the cache. When and how it is drawn is unchanged.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await cheapNebulae(page);
  // At the full look, whatever CI's frame times (PH3.3).
  await fixedTier(page, 3);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const draws = () =>
    page.evaluate(
      () =>
        window.klDebug?.skyDraws() ?? {
          atOnce: -1,
          inStrips: -1,
          most: -1,
          shown: -1,
          starTile: -1,
        },
    );
  // Drawn once at once when play starts.
  await expect.poll(async () => (await draws()).atOnce).toBeGreaterThanOrEqual(1);
  const start = await draws();

  // Zoom out slowly from the start (4.4) towards the map, a little at a time (the wheel: zoom ×
  // e^(-0.0015 per px)), so each step stays inside the cache's margin while the next is drawn.
  // The sky sits far back, so close in it hardly zooms; it needs the zoom well under 2.
  await page.mouse.move(195, 420);
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(400);
  }
  expect(await page.evaluate(() => window.klDebug?.zoom() ?? 9)).toBeLessThan(0.5);
  const after = await draws();
  expect(after.inStrips).toBeGreaterThan(start.inStrips);
  // A slow zoom never needs the whole cache at once (CI's software WebGL is slow, so allow one).
  expect(after.atOnce - start.atOnce).toBeLessThanOrEqual(1);
  // And no frame drew more than `fx.skyStrips` (2) strips (PH3.3, DEC-0079).
  expect(after.most).toBeGreaterThanOrEqual(1);
  expect(after.most).toBeLessThanOrEqual(2);

  // The overlay counts draw calls (WebGL only): under 50 with the sky on (PERF-04).
  await expect
    .poll(async () => {
      const text = (await page.locator('.kl-overlay').textContent()) ?? '';
      const found = /draws\s+(\d+)/.exec(text);
      return found ? Number(found[1]) : -1;
    })
    .toBeGreaterThan(0);
  const text = (await page.locator('.kl-overlay').textContent()) ?? '';
  expect(Number(/draws\s+(\d+)/.exec(text)?.[1] ?? '999')).toBeLessThan(50);
  expect(errors).toEqual([]);
});
