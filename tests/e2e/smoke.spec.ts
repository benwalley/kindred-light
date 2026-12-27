import { expect, test, type Page } from '@playwright/test';
import { withoutSky } from './debug-hook';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

/** The canvas's CSS box and backing-store size. */
async function canvasSize(page: Page) {
  return page.locator('#game canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const box = canvas.getBoundingClientRect();
    return {
      cssWidth: box.width,
      cssHeight: box.height,
      width: canvas.width,
      height: canvas.height,
    };
  });
}

test('PH0.1: the built app boots in a phone viewport without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('./');

  await expect(page).toHaveTitle('Kindred Light');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  expect(errors).toEqual([]);
});

test.describe("at a phone's 3×", () => {
  // The phone project runs at 1× (DEC-0063); these two check the cap, at a real phone's 3×.
  test.use({ deviceScaleFactor: 3 });

  test('PH0.2: a WebGL canvas fills the screen at a device pixel ratio capped at 2 (REN-02)', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
    await expect(page.locator('html')).toHaveAttribute('data-renderer', 'webgl');

    // The phone project emulates a 390×844 screen at 3×; the canvas draws at 2×.
    expect(await canvasSize(page)).toEqual({
      cssWidth: 390,
      cssHeight: 844,
      width: 780,
      height: 1688,
    });
    expect(errors).toEqual([]);
  });

  test('PH0.2: the canvas follows the screen when it rotates', async ({ page }) => {
    const errors = collectErrors(page);
    // The canvas's size, not the flock's cost: CI draws WebGL in software, and a thousand sparks
    // close in at 2× made its frames too slow for the resize to show in time (DEC-0087). The sky
    // off for the same reason (DEC-0103).
    await withoutSky(page);
    await page.goto('./?debug&sparks=100');
    await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');

    await page.setViewportSize({ width: 844, height: 390 });
    await expect
      .poll(() => canvasSize(page))
      .toEqual({ cssWidth: 844, cssHeight: 390, width: 1688, height: 780 });
    expect(errors).toEqual([]);
  });
});
