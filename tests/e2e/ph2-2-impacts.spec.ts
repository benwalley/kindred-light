import { expect, test } from '@playwright/test';
import { withoutSky } from './debug-hook';

/**
 * PH2.2 (DEC-0089): a spark with no light left goes out (LGT-04) and is gone for good, while
 * your spark never goes out (LGT-08). Two presses of the tuning panel's Hit near you empty the
 * sparks at its centre.
 */
test('PH2.2: sparks with no light go out and stay out; yours never does', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame.
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const light = () => page.evaluate(() => window.klDebug?.light());

  await page.getByRole('button', { name: /^Tune/ }).click();
  await page.locator('[data-action="hit"]').click();
  await page.locator('[data-action="hit"]').click();
  await expect.poll(async () => (await light())?.out ?? 0).toBeGreaterThan(0);
  const hurt = await light();
  expect((hurt?.lit ?? 0) + (hurt?.out ?? 0)).toBe(100);
  expect(hurt?.you).toBeGreaterThanOrEqual(10);

  // Heal fills every spark still lit; those that went out stay out.
  await page.locator('[data-action="heal"]').click();
  await expect.poll(async () => (await light())?.mean).toBe(100);
  expect((await light())?.out).toBe(hurt?.out);
  expect(errors).toEqual([]);
});
