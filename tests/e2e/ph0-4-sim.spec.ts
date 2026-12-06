import { expect, test, type Page } from '@playwright/test';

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

for (const url of ['./', './?debug']) {
  test(`PH0.4: the simulation pipeline builds and keeps running at ${url} (MOD-08, MOD-09)`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto(url);
    await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
    await expect(page.locator('html')).toHaveAttribute('data-sim', 'running');
    if (url.includes('debug')) {
      // With ?debug every step runs the debug checks; the sim must still advance.
      await expect.poll(() => overlayTick(page)).toBeGreaterThan(60);
    } else {
      await page.waitForTimeout(500);
    }
    await expect(page.locator('html')).toHaveAttribute('data-sim', 'running');
    expect(errors).toEqual([]);
  });
}
