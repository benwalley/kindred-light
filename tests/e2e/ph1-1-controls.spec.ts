import { expect, test, type Page } from '@playwright/test';

interface FlockReading {
  x: number;
  y: number;
  velX: number;
  velY: number;
  pullX: number;
  pullY: number;
}

declare global {
  interface Window {
    klDebug?: { flock(): FlockReading; timeScale(): number };
  }
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

const flock = (page: Page) => page.evaluate(() => window.klDebug?.flock());
const timeScale = (page: Page) => page.evaluate(() => window.klDebug?.timeScale() ?? -1);

async function open(page: Page): Promise<void> {
  await page.goto('./?debug');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
}

test('PH1.1 CTL-03, CTL-04, CTL-05: a swipe slows time while down and sets gravity on lift', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);

  await page.mouse.move(195, 420);
  await page.mouse.down();
  await page.mouse.move(260, 420, { steps: 5 });
  await page.mouse.move(400, 420, { steps: 5 });
  // Finger down: time eases to the slow factor (CTL-04).
  await expect.poll(() => timeScale(page)).toBeLessThan(0.2);
  expect((await flock(page))?.pullX).toBe(0);
  await page.mouse.up();

  // Lifted: full-strength gravity to the right (205 px is past full at 150 px).
  await expect.poll(async () => (await flock(page))?.pullX ?? 0).toBeGreaterThan(170);
  await expect.poll(async () => (await flock(page))?.velX ?? 0).toBeGreaterThan(20);
  await expect.poll(() => timeScale(page)).toBe(1);
  expect(Math.abs((await flock(page))?.pullY ?? 1)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('PH1.1 CTL-02: a tap floats: the pull fades to nothing and the spark keeps moving', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);

  await page.mouse.move(195, 300);
  await page.mouse.down();
  await page.mouse.move(195, 500, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await flock(page))?.pullY ?? 0).toBeGreaterThan(170);

  await page.mouse.click(100, 100);
  await expect
    .poll(async () => Math.hypot((await flock(page))?.pullX ?? 1, (await flock(page))?.pullY ?? 1))
    .toBeLessThan(1);
  expect((await flock(page))?.velY).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});
