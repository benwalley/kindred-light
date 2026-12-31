import { expect, test } from '@playwright/test';
import { presetTuning } from './debug-hook';

/**
 * PH5.4 (GLM-10, GLM-33, GLM-41, GLM-42, DEC-0152, DEC-0153, UI-026 rev 3): jump to a Gloom planet
 * with Held under it, thin it, tap it in Lead for its card and attack; once freed, its card turns
 * to the Held: Give them light opens how much, Leave them leaves them brightening, and Take it
 * makes the planet yours.
 */
test('PH5.4: attack a Gloom planet from its card, free it and choose for its Held', async ({
  page,
}) => {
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
  const gloom = () => page.evaluate(() => window.klDebug?.gloom() ?? null);
  const panel = async (action: string) => {
    await page.locator('.kl-tune-button').click();
    await page.locator(`[data-action="${action}"]`).click();
    await page.getByRole('button', { name: 'Close' }).click();
  };

  await panel('held');
  await expect.poll(async () => (await gloom())?.held ?? 0).toBeGreaterThan(0);
  const near = await gloom();
  if (!near) throw new Error('no Gloom planet with Held');
  await expect
    .poll(() => page.evaluate(() => window.klDebug?.leader().y ?? 0))
    .toBeGreaterThan(near.y + near.r);
  await panel('thin-gloom');
  await expect.poll(async () => (await gloom())?.shades).toBe(1);

  // Its card: attack with every spark of the group you fly.
  const tapPlanet = async () => {
    const at = await page.evaluate(
      (p) => window.klDebug?.toScreen(p.x, p.y) ?? { x: 0, y: 0 },
      near,
    );
    await page.mouse.click(at.x, at.y);
  };
  const card = page.getByRole('dialog', { name: 'Planet' });
  await tapPlanet();
  await expect(card).toContainText('Gloom planet');
  await expect(card).toContainText('Held sparks live under it');
  await card.getByRole('button', { name: /^Attack with \d+$/ }).click();
  await expect(card).toBeHidden();

  // Freed: the nearest Gloom planet is another now, and the card opens on the Held.
  await expect.poll(async () => (await gloom())?.id, { timeout: 40_000 }).not.toBe(near.id);
  await expect(card).toContainText('The Held', { timeout: 10_000 });
  await expect(card).toContainText('The Gloom is gone. What now?');

  await card.getByRole('button', { name: /^Give them light/ }).click();
  await expect(card.getByRole('button', { name: /^Give \d+ light$/ })).toBeVisible();
  await card.getByRole('button', { name: 'Back' }).click();
  await card.getByRole('button', { name: /^Leave them/ }).click();
  await expect(card).toContainText('Free, and slowly brightening');
  await expect(card.getByRole('button', { name: /^Leave them/ })).toBeHidden();

  await card.getByRole('button', { name: /^Take it/ }).click();
  await expect(card).toBeHidden();
  await expect(page.getByText('It’s yours')).toBeVisible();
  expect(errors).toEqual([]);
});
