import { expect, test, type Page } from '@playwright/test';
import './debug-hook';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

const leader = (page: Page) => page.evaluate(() => window.klDebug?.leader());
const mode = (page: Page) => page.evaluate(() => window.klDebug?.mode());
const order = (page: Page) => page.evaluate(() => window.klDebug?.order());
const timeScale = (page: Page) => page.evaluate(() => window.klDebug?.timeScale() ?? -1);

async function open(page: Page): Promise<void> {
  // Controls, not the flock's cost: the PH1.8 hundred sparks (debugSparkCount).
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
}

/**
 * Two quick taps at the same spot, 60 ms apart (CTL-13). Each event carries its own time, as
 * a phone's touches do, and the game times taps by it (DEC-0062): Playwright waits for each
 * event to be handled before sending the next, so on CI's slow software WebGL the taps would
 * otherwise land more than the 250 ms window apart (DEC-0063).
 */
async function doubleTap(page: Page, x: number, y: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  for (const time of [start, start + 0.06]) {
    for (const type of ['mousePressed', 'mouseReleased'] as const) {
      await cdp.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1,
        timestamp: time,
      });
    }
  }
  await cdp.detach();
}

test('PH1.9 CTL-13, CTL-15, CTL-18: double tap to Send, tap to send, double tap back', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const chip = page.locator('.kl-chip');
  await expect(chip).toContainText('Lead');

  // A single tap in Lead does nothing.
  await page.mouse.click(300, 600);
  await page.waitForTimeout(400);
  expect(await mode(page)).toBe('lead');
  expect((await order(page))?.kind).toBe('lead');

  await doubleTap(page, 195, 422);
  await expect.poll(() => mode(page)).toBe('send');
  await expect.poll(async () => (await order(page))?.kind).toBe('hold');
  await expect(chip).toContainText('Send · you + 99');

  // In Send a finger down never slows time (CTL-19), and a drag moves the camera, not you.
  await page.mouse.move(100, 700);
  await page.mouse.down();
  await page.mouse.move(160, 640, { steps: 4 });
  await page.waitForTimeout(200);
  expect(await timeScale(page)).toBeCloseTo(1, 5);
  await page.mouse.move(100, 700, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  expect((await order(page))?.kind).toBe('hold');
  expect((await leader(page))?.speed ?? 1).toBeLessThan(1);

  // A tap sends the group to the point under it: the camera is where it started, on the
  // leader at the world's origin, so 150 px right of the centre is (150, 0).
  await page.mouse.click(195 + 150, 422);
  await expect.poll(async () => (await order(page))?.kind).toBe('goto');
  const sent = await order(page);
  expect(sent?.x).toBeCloseTo(150, 0);
  expect(sent?.y).toBeCloseTo(0, 0);
  // It goes there at the safe speed (75 px/s), and arrives.
  await expect.poll(async () => (await leader(page))?.speed ?? 0).toBeGreaterThan(40);
  expect((await leader(page))?.speed ?? 999).toBeLessThan(75 * 1.08);
  await expect.poll(async () => (await order(page))?.arrived, { timeout: 10_000 }).toBe(true);

  await doubleTap(page, 195, 422);
  await expect.poll(() => mode(page)).toBe('lead');
  // The screen switches at once; the sim's order at its next step.
  await expect.poll(async () => (await order(page))?.kind).toBe('lead');
  await expect(chip).toContainText('Lead');
  // The double tap that switched never sent anyone.
  expect((await order(page))?.x).toBeCloseTo(150, 0);

  expect(errors).toEqual([]);
});
