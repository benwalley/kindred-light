import { expect, test, type Page } from '@playwright/test';
import { doubleTap, hold, startAtZoom, withoutSky } from './debug-hook';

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
  // Written at zoom 1; play starts close in since DEC-0080.
  await startAtZoom(page, 1);
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame.
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
}

test('PH1.9 CTL-13, CTL-15, CTL-18, DEC-0072: double tap to Send, hold to send, double tap back', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const chip = page.locator('.kl-chip');
  await expect(chip).toContainText('Lead');

  // A single tap in Lead stays in Lead (it does nothing, DEC-0080).
  await page.mouse.click(300, 600);
  await page.waitForTimeout(400);
  expect(await mode(page)).toBe('lead');
  expect((await order(page))?.kind).toBe('lead');

  await doubleTap(page, 195, 422);
  await expect.poll(() => mode(page)).toBe('send');
  await expect.poll(async () => (await order(page))?.kind).toBe('hold');
  await expect(chip).toContainText('Send · 1 selected');

  // In Send a finger down never slows time (CTL-19), and a drag moves the camera, not you.
  await page.mouse.move(100, 700);
  await page.mouse.down();
  await page.mouse.move(160, 640, { steps: 4 });
  await page.waitForTimeout(200);
  expect(await timeScale(page)).toBeCloseTo(1, 5);
  await page.mouse.move(100, 700, { steps: 4 });
  // A pause before lifting, so the camera doesn't slide on (CTL-22) and stays where it started.
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForTimeout(400);
  expect((await order(page))?.kind).toBe('hold');
  expect((await leader(page))?.speed ?? 1).toBeLessThan(1);

  // A hold sends the selected group (the one you flew) to the point under it (DEC-0072): the camera is
  // where it started, on the leader at the world's origin, so 150 px right of the centre is
  // (150, 0).
  await hold(page, 195 + 150, 422, 350);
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

test('CTL-22 DEC-0117: in Send a pan lifted while moving slides on and stops; one that paused does not', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await doubleTap(page, 195, 422);
  await expect.poll(() => mode(page)).toBe('send');
  const origin = () => page.evaluate(() => window.klDebug?.toScreen(0, 0) ?? { x: 0, y: 0 });

  /**
   * Drags right at 3,000 px/s for 80 ms (24 px every 8 ms), then lifts at once or after `pause`
   * ms, and returns where the world's origin was on screen just before the lift. The pointer
   * events are sent from one synchronous loop in the page, timed by busy-waiting, so a busy
   * machine can't stretch the gaps between them past `camera.flingWindow` (0.08 s): Playwright's
   * own `mouse.move` calls took about 33 ms each in headless Chrome, and longer under load.
   */
  const pan = (pause: number): Promise<number> =>
    page.evaluate(async (pause) => {
      const x0 = 80;
      const y = 600;
      const target = document.elementFromPoint(x0, y) ?? document.body;
      const send = (type: string, x: number): void => {
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: x,
            clientY: y,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            bubbles: true,
            cancelable: true,
          }),
        );
      };
      const busy = (ms: number): void => {
        const end = performance.now() + ms;
        while (performance.now() < end) {
          // Wait without yielding, so nothing else runs between the events.
        }
      };
      send('pointerdown', x0);
      let x = x0;
      for (let k = 1; k <= 10; k++) {
        busy(8);
        x += 24;
        send('pointermove', x);
      }
      // A pause only grows on a busy machine, so the paused lift stays a no-slide lift.
      if (pause > 0) await new Promise((done) => setTimeout(done, pause));
      else busy(4);
      const before = window.klDebug?.toScreen(0, 0).x ?? 0;
      send('pointerup', x);
      return before;
    }, pause);

  // Lifted while moving: the world keeps moving right after the finger has gone, then stops.
  const lifted = await pan(0);
  await page.waitForTimeout(1000);
  const slid = (await origin()).x - lifted;
  expect(slid).toBeGreaterThan(60);
  const settled = (await origin()).x;
  await page.waitForTimeout(2500);
  const rest = (await origin()).x;
  await page.waitForTimeout(300);
  expect(Math.abs((await origin()).x - rest)).toBeLessThan(1);
  expect(rest).toBeGreaterThanOrEqual(settled);

  // Paused before lifting: it stays where the finger left it.
  const paused = await pan(300);
  await page.waitForTimeout(800);
  expect(Math.abs((await origin()).x - paused)).toBeLessThan(2);
  expect(errors).toEqual([]);
});
