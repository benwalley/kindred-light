import { expect, test } from '@playwright/test';
import { presetTuning } from './debug-hook';

/**
 * PH5.3 (LGT-30 to LGT-33, GLM-35, DEC-0151): beside a Gloom planet, Send a swarm from the tuning
 * panel; its shades come for the group you fly, lock onto sparks and drain them, and the sparks
 * drain them back until the shades go out and the swarm is gone.
 */
test('PH5.3: a swarm comes, fights and goes out', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // A quick fight, no swarms of the Gloom's own, and no sky (CI's software WebGL is slow).
  await presetTuning(page, {
    'fx.sky': 0,
    'gloom.drain': 8,
    'gloom.swarmChance': 0,
    'gloom.stayGrow': 0,
    'camera.zoomStart': 1.3,
  });
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const fight = () =>
    page.evaluate(() => window.klDebug?.fight() ?? { swarms: 0, shades: 0, light: 0, duels: 0 });

  const panel = async (action: string) => {
    await page.locator('.kl-tune-button').click();
    await page.locator(`[data-action="${action}"]`).click();
    await page.getByRole('button', { name: 'Close' }).click();
  };
  await panel('gloom');
  await expect.poll(() => page.evaluate(() => window.klDebug?.gloom() !== null)).toBe(true);
  expect((await fight()).swarms).toBe(0);

  await panel('swarm');
  await expect.poll(async () => (await fight()).swarms).toBe(1);
  expect((await fight()).shades).toBeGreaterThan(0);
  await expect.poll(async () => (await fight()).duels, { timeout: 30_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await fight()).shades, { timeout: 30_000 }).toBe(0);
  expect((await fight()).swarms).toBe(0);
  expect(errors).toEqual([]);
});
