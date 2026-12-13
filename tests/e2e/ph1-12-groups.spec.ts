import { expect, test, type Page } from '@playwright/test';
import { doubleTap } from './debug-hook';

const groups = (page: Page) => page.evaluate(() => window.klDebug?.groups() ?? []);

test('PH1.12 CTL-16, DEC-0067, DEC-0068: the card sends part of your group, and a sent group can be selected', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');

  await doubleTap(page, 195, 422);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('send');
  await page.waitForTimeout(400);

  // A tap on you opens the card, at half: 50 of your 99 followers.
  const you = await page.evaluate(() => {
    const d = window.klDebug;
    const g = d?.groups()[0];
    return d && g ? d.toScreen(g.x, g.y) : { x: 195, y: 422 };
  });
  await page.mouse.click(you.x, you.y);
  const card = page.locator('.kl-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('50');
  await expect(card).toContainText('of 99');
  expect(await page.evaluate(() => window.klDebug?.cardOpen())).toBe(true);

  // A tap on space sends them off as their own group; you and the rest stay.
  await page.mouse.click(195 + 150, 422);
  await expect(card).toBeHidden();
  await expect.poll(async () => (await groups(page)).length).toBe(2);
  const [mine, sent] = await groups(page);
  expect(mine?.size).toBe(50);
  expect(sent?.size).toBe(50);
  await expect(page.locator('.kl-chip')).toContainText('you + 49 · 1 out');

  // A tap on the sent group selects it and opens its card.
  await page.waitForTimeout(1500);
  const at = await page.evaluate(() => {
    const d = window.klDebug;
    const g = d?.groups().find((x) => x.id !== 0);
    return d && g ? d.toScreen(g.cx, g.cy) : { x: 0, y: 0 };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.klDebug?.selected())).not.toBe(0);
  await expect(card).toBeVisible();
  await expect(page.locator('.kl-chip')).toContainText('group of 50');

  // Back in Lead the selection goes back to your group and the card closes.
  await doubleTap(page, 195, 250);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('lead');
  await expect(card).toBeHidden();
  expect(await page.evaluate(() => window.klDebug?.selected())).toBe(0);

  expect(errors).toEqual([]);
});
