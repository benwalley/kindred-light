import { expect, test } from '@playwright/test';
import { doubleTap, presetTuning } from './debug-hook';

/**
 * PH4.7 (DEC-0127, DEC-0128, UI-021 rev 2): in Lead, tap glowing rocks you are near, send your
 * flock to mine them; the crystals found go into your stores; set one into home from its card's
 * crystal row, and the Journal's Stores page shows it.
 */
test('PH4.7: mine glowing rocks, set a crystal into home, see it in the Journal', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // Quick to mine, the camera back a little, and no sky (CI's software WebGL is slow).
  await presetTuning(page, {
    'fx.sky': 0,
    'crystals.mineTime': 1.5,
    'camera.zoomStart': 1.3,
  });
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const crystals = () =>
    page.evaluate(
      () => window.klDebug?.crystals() ?? { stores: [], set: [], jobs: [], mined: 0, boosts: {} },
    );

  // Settle home with one spark, then go to the nearest glowing rocks.
  await page.evaluate(() =>
    window.klDebug?.queue({ t: 'putOn', rockId: 4294967294, group: 0, count: 1 }),
  );
  const rocks = await page.evaluate(() => window.klDebug?.rocks() ?? null);
  expect(rocks).not.toBeNull();
  if (!rocks) return;
  await page.evaluate(
    (r) => window.klDebug?.queue({ t: 'debugJump', x: r.x, y: r.y + 200 }),
    rocks,
  );
  await expect
    .poll(() => page.evaluate(() => window.klDebug?.leader().y ?? 0))
    .toBeGreaterThan(rocks.y + 150);
  await page.waitForTimeout(1500);

  // A tap on them opens their card; mine with your flock.
  const at = await page.evaluate(
    (r) => window.klDebug?.toScreen(r.rocks[0]?.x ?? r.x, r.rocks[0]?.y ?? r.y) ?? { x: 0, y: 0 },
    rocks,
  );
  await page.mouse.click(at.x, at.y);
  const card = page.getByRole('dialog', { name: 'Glowing rocks' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('what’s inside shows once they’re mined');
  await card.getByRole('button', { name: /^Mine with \d+ sparks$/ }).click();
  await expect(card).toBeHidden();
  await expect.poll(async () => (await crystals()).jobs.length).toBe(1);
  await expect.poll(async () => (await crystals()).mined, { timeout: 60_000 }).toBe(rocks.left);
  await expect.poll(async () => (await crystals()).jobs.length, { timeout: 20_000 }).toBe(0);
  // Every spark went, its leader too (DEC-0133), so play went to Send; fly them again.
  expect(await page.evaluate(() => window.klDebug?.mode())).toBe('send');
  await doubleTap(page, 300, 700);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('lead');

  // Give a Speed crystal, go home, and set it from home's card in Send.
  const before = (await crystals()).stores.length;
  await page.evaluate(() => window.klDebug?.queue({ t: 'debugCrystal', kind: 0, ring: 2 }));
  await expect.poll(async () => (await crystals()).stores.length).toBe(before + 1);
  await page.evaluate(() => window.klDebug?.queue({ t: 'debugJump', x: -430, y: 640 }));
  await page.waitForTimeout(800);
  await doubleTap(page, 300, 700);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('send');
  await page.waitForTimeout(500);
  const home = await page.evaluate(() => window.klDebug?.toScreen(-430, 425) ?? { x: 0, y: 0 });
  await page.mouse.click(home.x, home.y);
  const planet = page.getByRole('dialog', { name: 'Planet' });
  await expect(planet).toBeVisible();
  await planet.getByRole('button', { name: /^Set one · \d+$/ }).click();
  await planet
    .getByRole('button', { name: /^Speed/ })
    .last()
    .click();
  await expect(planet).toContainText('it’s lost if Home is taken');
  await planet.getByRole('button', { name: 'Set Speed into Home' }).click();
  await expect.poll(async () => (await crystals()).set).toEqual([0]);
  expect((await crystals()).boosts['speed']).toBeGreaterThan(0);

  // The Journal's Stores page.
  await page.getByRole('button', { name: /^Journal/ }).click();
  const journal = page.getByRole('dialog', { name: 'Journal' });
  await journal.getByRole('tab', { name: 'Stores' }).click();
  await expect(journal).toContainText('Set in Home');
  await expect(journal).toContainText('top speed');
  expect(errors).toEqual([]);
});
