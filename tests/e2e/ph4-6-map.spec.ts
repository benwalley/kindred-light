import { expect, test } from '@playwright/test';
import { withoutSky } from './debug-hook';

/**
 * PH4.6 (UI-020 rev 2, DEC-0125, DEC-0126): pinch out past play's farthest zoom to the map, tap a
 * mark for its card, fly Back to you; the Journal pauses the game and holds Settings.
 */
test('PH4.6: the map, its cards and Back to you; the Journal pauses and keeps Settings', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await withoutSky(page);
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const map = () => page.evaluate(() => window.klDebug?.map() ?? { mapness: 0, card: false });
  const zoom = () => page.evaluate(() => window.klDebug?.zoom() ?? 0);
  const tick = () => page.evaluate(() => window.klDebug?.tick() ?? 0);

  // Pinch (the wheel) out past camera.zoomMin: the map takes over.
  const box = page.viewportSize() ?? { width: 390, height: 844 };
  await page.mouse.move(box.width / 2, box.height / 2);
  for (let k = 0; k < 120 && (await map()).mapness < 1; k++) await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await map()).mapness).toBe(1);
  expect(await zoom()).toBeLessThan(0.22);
  await expect(page.getByRole('button', { name: 'Back to you' })).toBeVisible();

  // Tap the mark of the group you fly: its card, in words, with its star name (DEC-0131).
  const you = await page.evaluate(() => {
    const l = window.klDebug?.leader() ?? { x: 0, y: 0 };
    return window.klDebug?.toScreen(l.x, l.y) ?? { x: 0, y: 0 };
  });
  expect(await page.evaluate(({ x, y }) => window.klDebug?.mapMarkAt(x, y)?.kind, you)).toBe(
    'group',
  );
  await page.mouse.click(you.x, you.y);
  await expect.poll(async () => (await map()).card).toBe(true);
  const card = page.getByRole('dialog', { name: 'On the map' });
  await expect(card).toContainText('Vega');

  // Back to you: the camera flies back into play.
  await card.getByRole('button', { name: 'Back to you' }).click();
  await expect.poll(async () => (await map()).mapness).toBe(0);
  await expect.poll(zoom).toBeGreaterThan(1);

  // The Journal pauses the game.
  await page.getByRole('button', { name: /^Journal/ }).click();
  const journal = page.getByRole('dialog', { name: 'Journal' });
  await expect(journal).toBeVisible();
  await expect(journal).toContainText('Played');
  const paused = await tick();
  await page.waitForTimeout(400);
  expect(await tick()).toBe(paused);

  // Settings: Graphics held at Low, kept on this device.
  await journal.getByRole('tab', { name: 'Settings' }).click();
  await journal.getByRole('button', { name: 'Low' }).click();
  await expect.poll(() => page.evaluate(() => window.klDebug?.quality().tier)).toBe(0);
  await journal.getByRole('button', { name: 'Close' }).click();
  await expect(journal).toBeHidden();
  await expect.poll(tick).toBeGreaterThan(paused);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => window.klDebug?.quality().tier)).toBe(0);
  expect(errors).toEqual([]);
});

/**
 * SAV-13 (DEC-0123, PH4.6): a save section that can't be read starts fresh, and the Journal's
 * World page says so in one calm line.
 */
test('PH4.6: the Journal says calmly when part of the save started fresh (SAV-13)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await withoutSky(page);
  const boot = async (): Promise<void> => {
    await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
    await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  };
  await page.goto('./?debug');
  await boot();
  await expect
    .poll(async () => (await page.evaluate(() => window.klDebug?.save()))?.writes ?? 0)
    .toBeGreaterThanOrEqual(1);

  // Spoil the beacons section where it is stored.
  await page.evaluate(async () => {
    const all = await indexedDB.databases();
    const name = all.find((d) => d.name?.startsWith('kindred-light'))?.name;
    if (!name) throw new Error('no save database');
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onerror = () => reject(open.error ?? new Error('open failed'));
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('sections', 'readwrite');
        tx.objectStore('sections').put('not a section', 'beacons');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error ?? new Error('write failed'));
      };
    });
  });

  await page.reload();
  await boot();
  await expect(page.locator('html')).toHaveAttribute('data-save', 'loaded');
  await page.getByRole('button', { name: /^Journal/ }).click();
  const journal = page.getByRole('dialog', { name: 'Journal' });
  await expect(journal).toContainText(
    "Part of the saved world couldn't be read, so the beacons are unlit again.",
  );
  await journal.getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});
