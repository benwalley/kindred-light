import { expect, test } from '@playwright/test';
import { presetTuning } from './debug-hook';

/**
 * PH5.2 (GLM-30, GLM-11, DEC-0150): Jump to a Gloom planet from the tuning panel; it is full of
 * shades; Thin the Gloom leaves it one, and it fills again while you play.
 */
test('PH5.2: a Gloom planet is full, thins, and fills again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // A shade every 2 s to watch it fill, and no sky (CI's software WebGL is slow).
  await presetTuning(page, { 'fx.sky': 0, 'gloom.refill': 2, 'camera.zoomStart': 1.3 });
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const gloom = () => page.evaluate(() => window.klDebug?.gloom() ?? null);

  const panel = async (action: string) => {
    await page.locator('.kl-tune-button').click();
    await page.locator(`[data-action="${action}"]`).click();
    await page.getByRole('button', { name: 'Close' }).click();
  };
  await panel('gloom');
  const near = await gloom();
  expect(near).not.toBeNull();
  if (!near) return;
  await expect
    .poll(() => page.evaluate(() => window.klDebug?.leader().y ?? 0))
    .toBeGreaterThan(near.y + near.r);
  expect(near.limit).toBeGreaterThan(1);
  expect(near.shades).toBe(near.limit);

  await panel('thin-gloom');
  await expect.poll(async () => (await gloom())?.shades).toBe(1);
  await expect.poll(async () => (await gloom())?.shades, { timeout: 20_000 }).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
