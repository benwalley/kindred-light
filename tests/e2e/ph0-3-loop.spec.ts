import { expect, test, type Page } from '@playwright/test';
import { presetTuning, stepsPerSecond, withoutSky } from './debug-hook';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

/** The overlay's tick count (it refreshes twice a second). */
async function overlayTick(page: Page): Promise<number> {
  const text = await page.locator('[data-stat="tick"]').textContent();
  return Number((text ?? '').replaceAll(',', ''));
}

async function openDebug(page: Page): Promise<void> {
  // The loop's pace, not the flock's cost: the PH1.8 hundred sparks (debugSparkCount), at zoom 1.
  // Close in (DEC-0080) planets and glows fill far more of the screen, and CI draws WebGL in
  // software, where filling pixels is what slows frames (DEC-0063).
  // Zoomed out with the wheel, not a saved edit, which the panel would count.
  // Catch-up up to 12 steps a frame, not 4 (DEC-0099): the pace is SIM-04's, kept down to 10 fps,
  // since CI's software WebGL draws under 30 fps; the cap itself is TEC-11's unit test. This one
  // is a saved edit, so the panel counts it.
  await presetTuning(page, { 'sim.maxStepsPerFrame': 12 });
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame. Counted too.
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
  const zoom = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
  await page.mouse.move(195, 420);
  await page.mouse.wheel(0, Math.log(zoom) / 0.0015);
  await expect.poll(() => page.evaluate(() => window.klDebug?.zoom() ?? 0)).toBeLessThan(1.05);
  // Wait for the first half-second summary.
  await expect.poll(() => overlayTick(page)).toBeGreaterThan(0);
}

test('PH0.3: without ?debug there is no overlay or panel, and the debug code is not loaded', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const scripts: string[] = [];
  page.on('request', (req) => {
    if (req.resourceType() === 'script') scripts.push(req.url());
  });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await page.waitForTimeout(300);

  await expect(page.locator('.kl-overlay')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Tune/ })).toHaveCount(0);
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => url.includes('debug-tools'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('PH0.3: the overlay shows frame and sim time, and the loop runs at 120 steps a second (STD-07, SIM-04)', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openDebug(page);

  for (const stat of ['fps', 'frame', 'sim', 'render', 'steps', 'draws', 'tick', 'time']) {
    await expect(page.locator(`[data-stat="${stat}"]`)).not.toHaveText(/^\s*–\s*$/);
  }
  await expect(page.locator('[data-stat="draws"]')).toHaveText(/^\d+$/);
  // ?sparks=100 made a world of 100 (debugSparkCount).
  await expect(page.locator('[data-stat="sparks"]')).toHaveText(/^\s*100$/);

  const rate = await stepsPerSecond(page);
  expect(rate).toBeGreaterThan(100);
  expect(rate).toBeLessThan(140);
  expect(errors).toEqual([]);
});

test('PH0.3: the tuning panel edits a live value (slow time at tuning.time.slowFactor, CTL-19)', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openDebug(page);

  await page.getByRole('button', { name: 'Tune' }).click();
  const panel = page.getByRole('region', { name: 'Tuning panel' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('spinbutton', { name: 'sim.hz' })).toBeDisabled();

  // Slow time at the default 1 (DEC-0046): time never slows, 120 steps a second.
  await panel.getByRole('checkbox', { name: 'Slow time' }).check();
  await expect(page.locator('[data-stat="time"]')).toHaveText('1.00');
  const slow = await stepsPerSecond(page);
  expect(slow).toBeGreaterThan(100);
  expect(slow).toBeLessThan(140);

  // Edit the factor live: about 60 steps a second.
  const box = panel.getByRole('spinbutton', { name: 'time.slowFactor' });
  await box.fill('0.5');
  await box.press('Enter');
  await expect(page.locator('[data-stat="time"]')).toHaveText('0.50');
  const edited = await stepsPerSecond(page);
  expect(edited).toBeGreaterThan(48);
  expect(edited).toBeLessThan(72);

  // The edit is marked, kept across a reload, and can be reset.
  await expect(panel.locator('[data-entry="time.slowFactor"]')).toHaveAttribute('data-changed');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  // Three: the factor, and openDebug's catch-up and sky.
  await expect(page.getByRole('button', { name: 'Tune · 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Tune · 3' }).click();
  await expect(panel.getByRole('spinbutton', { name: 'time.slowFactor' })).toHaveValue('0.5');
  await panel.getByRole('button', { name: 'Reset all' }).click();
  // Reset all switches the sky back on, and in CI's software WebGL its first frame is slow.
  await expect(panel.getByRole('spinbutton', { name: 'time.slowFactor' })).toHaveValue('1', {
    timeout: 15_000,
  });
  expect(errors).toEqual([]);
});

test('PH0.3: pause stops the simulation but the screen keeps drawing (TEC-12)', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openDebug(page);
  await page.getByRole('button', { name: 'Tune' }).click();
  await page.getByRole('checkbox', { name: 'Pause' }).check();
  await expect(page.locator('[data-stat="time"]')).toHaveText('0.00');

  // The overlay keeps updating (frames are drawn) but the tick stands still.
  const fps = page.locator('[data-stat="fps"]');
  await fps.evaluate((el) => (el.textContent = 'x'));
  await expect(fps).toHaveText(/^\s*\d+$/);
  const before = await overlayTick(page);
  await page.waitForTimeout(1500);
  expect(await overlayTick(page)).toBe(before);
  expect(Number(await fps.textContent())).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("DEC-0101: the tuning panel's search filters the values as you type", async ({ page }) => {
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await page.getByRole('button', { name: /^Tune/ }).click();
  const search = page.getByRole('searchbox', { name: 'Search tuning values' });
  const shown = page.locator('.kl-entry:visible');
  const all = await shown.count();

  await search.fill('bloom strength');
  await expect(shown).toHaveCount(1);
  await expect(page.locator('[data-entry="fx.bloomStrength"]')).toBeVisible();
  // Only its group's heading shows, and the loop switches hide while searching.
  await expect(page.locator('.kl-panel h3:visible')).toHaveText(['fx']);
  await expect(page.locator('[data-switch="pause"]')).toBeHidden();

  await search.fill('xyzzy');
  await expect(shown).toHaveCount(0);
  await expect(page.getByText('No values match.')).toBeVisible();

  // Escape clears the search first, then a second one closes the panel.
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(shown).toHaveCount(all);
  await search.press('Escape');
  await expect(page.locator('#kl-tuning-panel')).toBeHidden();
});
