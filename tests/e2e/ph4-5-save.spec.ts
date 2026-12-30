import { expect, test } from '@playwright/test';
import { withoutSky } from './debug-hook';

/**
 * PH4.5 (DEC-0123, SAV-04, SAV-09): the world is kept in IndexedDB as you play and carries on
 * after a reload; New world forgets it.
 */
test('PH4.5: the world is saved as you play, carries on after a reload, and New world forgets it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await withoutSky(page);
  const boot = async (): Promise<void> => {
    await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
    await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  };
  const save = () => page.evaluate(() => window.klDebug?.save());
  const light = () => page.evaluate(() => window.klDebug?.light());

  await page.goto('./?debug');
  await boot();
  await expect(page.locator('html')).toHaveAttribute('data-save', 'new');
  // The first write comes with the first frames.
  await expect.poll(async () => (await save())?.writes ?? 0).toBeGreaterThanOrEqual(1);

  // Something to remember: dim some sparks, then wait for the next write (every 5 s).
  await page.getByRole('button', { name: /^Tune/ }).click();
  await page.locator('[data-action="hit"]').click();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect.poll(async () => (await light())?.mean ?? 100).toBeLessThan(100);
  const before = (await save())?.writes ?? 0;
  await expect
    .poll(async () => (await save())?.writes ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(before);
  const saved = await save();
  const dimmed = (await light())?.mean ?? 100;

  await page.reload();
  await boot();
  await expect(page.locator('html')).toHaveAttribute('data-save', 'loaded');
  // It carries on from the save: the same sparks, still dim, its clock no earlier.
  expect(await page.evaluate(() => window.klDebug?.tick() ?? 0)).toBeGreaterThanOrEqual(
    saved?.lastTick ?? 0,
  );
  expect((await light())?.mean).toBeCloseTo(dimmed, 0);

  // New world: the save is forgotten and a new world begins, at full light.
  await page.getByRole('button', { name: /^Tune/ }).click();
  await page.locator('[data-action="new-world"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-save', 'new');
  await boot();
  expect((await light())?.mean).toBe(100);
  expect(errors).toEqual([]);
});
