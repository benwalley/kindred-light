import { expect, test } from '@playwright/test';
import { cheapNebulae, fixedTier, presetTuning } from './debug-hook';

/**
 * PH3.1 (DEC-0100): with every render pass switched on (the sky, on by default since PH3.2, the
 * light map, trails, bloom) the game boots, keeps stepping and draws without a WebGL or page
 * error, and within the draw-call budget (PERF-04).
 */
test('PH3.1: every render pass on, the game runs without errors', async ({ page }) => {
  // Every pass at once is the heaviest thing CI's software WebGL draws (DEC-0103): three times the
  // time, and a cheaper nebula (the same passes and draws).
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await presetTuning(page, {
    'fx.sky': 1,
    'fx.lightMap': 1,
    'fx.trails': 1,
    'fx.bloom': 1,
  });
  await cheapNebulae(page);
  // Every pass drawn, whatever CI's frame times (PH3.3).
  await fixedTier(page, 3);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const tick = () => page.evaluate(() => window.klDebug?.tick() ?? 0);
  const first = await tick();
  // A few swipes so the flock moves and trails form.
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(150, 500);
    await page.mouse.down();
    await page.mouse.move(250, 380, { steps: 4 });
    await page.mouse.up();
  }
  await expect.poll(tick, { timeout: 20_000 }).toBeGreaterThan(first + 120);
  // The overlay counts draw calls (WebGL only): under 50 with every pass on (PERF-04).
  await expect
    .poll(async () => {
      const text = (await page.locator('.kl-overlay').textContent()) ?? '';
      const draws = /draws\s+(\d+)/.exec(text);
      return draws ? Number(draws[1]) : -1;
    })
    .toBeGreaterThan(0);
  const text = (await page.locator('.kl-overlay').textContent()) ?? '';
  expect(Number(/draws\s+(\d+)/.exec(text)?.[1] ?? '999')).toBeLessThan(50);
  expect(errors).toEqual([]);
});
