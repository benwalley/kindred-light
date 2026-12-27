import { expect, test } from '@playwright/test';
import { withoutSky } from './debug-hook';

/**
 * PH2.1 (DEC-0086): every spark has light, drawn as Shrink (UI-011). The tuning panel's Hit
 * takes light from a patch near your spark and Heal fills everyone again.
 */
test('PH2.1: Hit near you dims a patch, Heal fills the flock', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame.
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const light = () => page.evaluate(() => window.klDebug?.light());

  expect(await light()).toEqual({ you: 100, mean: 100, lowest: 100, lit: 100, out: 0 });

  await page.getByRole('button', { name: /^Tune/ }).click();
  await page.locator('[data-action="hit"]').click();
  await expect.poll(async () => (await light())?.lowest ?? 100).toBeLessThan(50);
  const hurt = await light();
  expect(hurt?.mean).toBeLessThan(100);
  // OQ-30, DEC-0084: your spark never drops below light.youMin (10).
  expect(hurt?.you).toBeGreaterThanOrEqual(10);

  await page.locator('[data-action="heal"]').click();
  await expect.poll(async () => (await light())?.mean).toBe(100);
  expect(errors).toEqual([]);
});
