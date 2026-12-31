import { expect, test } from '@playwright/test';
import { presetTuning } from './debug-hook';

/**
 * PH5.5 (GLM-37, GLM-44, DEC-0148, DEC-0154, UI-026 rev 3): settle home, then a raid comes for it.
 * As it enters home's light the Journal's glyph turns red and beats; opened, the Journal says what
 * is happening with Go there, and the glyph stays a steady red. Home's sparks come out and beat
 * it off, and the Journal says under Lately that home held.
 */
test('PH5.5: a raid on home warns in the Journal, and home holds', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // A quick raid of a few shades and no Gloom of its own; no sky (CI's software WebGL is slow).
  await presetTuning(page, {
    'fx.sky': 0,
    'gloom.drain': 8,
    'gloom.swarmChance': 0,
    'gloom.stayGrow': 0,
    'gloom.raidChance': 0,
    'gloom.spreadChance': 0,
    'gloom.shadeSpeed': 400,
    'gloom.raidSpeed': 400,
    'gloom.raidSlow': 200,
    'gloom.raidMax': 3,
  });
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');

  // Settle home with five sparks of the group you fly.
  await page.evaluate(() =>
    window.klDebug?.queue({ t: 'putOn', rockId: 0xfffffffe, group: 0, count: 5, x: 0, y: 0 }),
  );
  await expect(page.getByRole('button', { name: 'Journal, something new' })).toBeVisible({
    timeout: 20_000,
  });

  // The raid.
  await page.evaluate(() => window.klDebug?.queue({ t: 'debugRaid', x: 0, y: 0 }));
  const glyph = page.locator('.kl-jg button');
  await expect(glyph).toHaveClass(/kl-beat/, { timeout: 60_000 });
  await expect(glyph).toHaveClass(/kl-red/);
  await glyph.click();
  const sheet = page.locator('.kl-jn');
  await expect(sheet).toContainText(/Shades are in Home’s light|The Gloom is attacking Home/);
  await expect(sheet.getByRole('button', { name: 'Go there' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  // Opened once: a steady red until the raid is over.
  await expect(glyph).not.toHaveClass(/kl-beat/);

  // Home's sparks beat it off: the glyph is red no more, and the Journal says home held.
  await expect(glyph).not.toHaveClass(/kl-red/, { timeout: 60_000 });
  await glyph.click();
  await expect(sheet).toContainText('Home held against the Gloom');
  expect(errors).toEqual([]);
});
