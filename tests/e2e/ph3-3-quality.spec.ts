import { expect, test, type Page } from '@playwright/test';
import { cheapNebulae, fixedTier, presetTuning, rememberTier } from './debug-hook';

/**
 * PH3.3 (VIS-R02, DEC-0104): quality tiers. A tier change redraws the sky's cache a few strips a
 * frame, never all at once, and T0 fades the sky out to the star tile; a phone that remembered T0
 * starts there without drawing the sky at all; automatic tiers run without errors.
 */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

const draws = (page: Page) =>
  page.evaluate(
    () =>
      window.klDebug?.skyDraws() ?? { atOnce: -1, inStrips: -1, most: -1, shown: -1, starTile: -1 },
  );

async function boot(page: Page): Promise<void> {
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
}

test('PH3.3: a tier change redraws the sky in strips, and T0 shows the star tile', async ({
  page,
}) => {
  // CI draws WebGL in software (DEC-0103).
  test.slow();
  const errors = collectErrors(page);
  await cheapNebulae(page);
  // T1 draws the cache smaller than T3 does, so the change redraws it (its grade changes).
  await presetTuning(page, { 'quality.t1SkyRes': 3 });
  await fixedTier(page, 3);
  await boot(page);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-tier', '3');
  await expect.poll(async () => (await draws(page)).atOnce).toBe(1);
  await expect.poll(async () => (await draws(page)).shown).toBe(1);
  const start = await draws(page);
  // A full sky brings its own stars: the star tile is hidden under it.
  expect(start.starTile).toBe(0);

  await page.getByRole('button', { name: /^Tune/ }).click();
  const panel = page.getByRole('region', { name: 'Tuning panel' });
  const force = panel.getByRole('spinbutton', { name: 'quality.force' });
  await force.fill('1');
  await force.press('Enter');
  await expect(html).toHaveAttribute('data-tier', '1');
  await expect.poll(async () => (await draws(page)).inStrips).toBeGreaterThan(start.inStrips);
  let now = await draws(page);
  expect(now.atOnce).toBe(1);
  expect(now.most).toBeLessThanOrEqual(2);
  await expect(page.locator('[data-stat="tier"]')).toHaveText('T1 set');

  // T0: the sky fades out and the star tile shows instead.
  await force.fill('0');
  await force.press('Enter');
  await expect(html).toHaveAttribute('data-tier', '0');
  await expect.poll(async () => (await draws(page)).shown).toBe(0);
  expect((await draws(page)).starTile).toBe(1);

  // Back to T3: the sky comes back in strips and fades in.
  await force.fill('3');
  await force.press('Enter');
  await expect(html).toHaveAttribute('data-tier', '3');
  await expect.poll(async () => (await draws(page)).shown, { timeout: 15_000 }).toBe(1);
  now = await draws(page);
  expect(now.starTile).toBe(0);
  expect(now.atOnce).toBe(1);
  expect(now.most).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('PH3.3: a phone that settled at T0 starts there and never draws the sky', async ({ page }) => {
  const errors = collectErrors(page);
  await presetTuning(page, { 'quality.force': -1 });
  await rememberTier(page, 0);
  await boot(page);
  await expect(page.locator('html')).toHaveAttribute('data-tier', '0');
  const q = await page.evaluate(() => window.klDebug?.quality());
  expect(q?.auto).toBe(true);
  expect(q?.start).toBe(0);
  expect(q?.remembered?.tier).toBe(0);
  await page.waitForTimeout(1500);
  const d = await draws(page);
  expect(d.atOnce).toBe(0);
  expect(d.inStrips).toBe(0);
  expect(d.shown).toBe(0);
  expect(d.starTile).toBe(1);
  expect(errors).toEqual([]);
});

test('PH3.3: two days later, a phone that settled at T0 tries T1', async ({ page }) => {
  await presetTuning(page, { 'quality.force': -1 });
  await rememberTier(page, 0, 49);
  await boot(page);
  await expect(page.locator('html')).toHaveAttribute('data-tier', '1');
});

test('PH3.3: automatic tiers run without errors, and never draw the sky whole', async ({
  page,
}) => {
  test.slow();
  const errors = collectErrors(page);
  await cheapNebulae(page);
  await presetTuning(page, { 'quality.force': -1, 'quality.t1SkyRes': 3 });
  await boot(page);
  await expect.poll(async () => (await draws(page)).atOnce).toBe(1);
  // Long enough for the warmup and a few windows (CI's software WebGL may well drop a tier).
  await page.waitForTimeout(10_000);
  const q = await page.evaluate(() => window.klDebug?.quality());
  expect(q?.auto).toBe(true);
  expect(q?.model).toBe('budget');
  expect(['watching', 'checking', 'trying', 'resting', 'warmup']).toContain(q?.state);
  await expect(page.locator('html')).toHaveAttribute('data-tier', String(q?.tier));
  // Whatever tier it picked, the camera held still: the sky was drawn whole only at the start.
  expect((await draws(page)).atOnce).toBe(1);
  expect(errors).toEqual([]);
});
