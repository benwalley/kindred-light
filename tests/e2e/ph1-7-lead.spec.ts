import { expect, test, type Page } from '@playwright/test';
import { presetTuning, withoutSky } from './debug-hook';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

const leader = (page: Page) => page.evaluate(() => window.klDebug?.leader());
const timeScale = (page: Page) => page.evaluate(() => window.klDebug?.timeScale() ?? -1);
const zoom = (page: Page) => page.evaluate(() => window.klDebug?.zoom() ?? -1);

/**
 * A hold long enough that a slow runner's pause between pressing and the first move (often
 * over the game's 0.25 s on CI) is never taken for a finger held still to brake (CTL-21).
 */
const HOLD = 1;

async function open(page: Page): Promise<void> {
  await presetTuning(page, { 'input.brakeHold': HOLD });
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame.
  await withoutSky(page);
  // A world of 100, as every control test (DEC-0059, DEC-0099): CI can't draw the thousand fast.
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');
}

/** Two touch fingers on the game, as Pointer Events: down at `from`, moved to `to`, lifted. */
async function pinch(
  page: Page,
  from: [[number, number], [number, number]],
  to: [[number, number], [number, number]],
): Promise<void> {
  await page.evaluate(
    ([from, to]) => {
      const target = document.getElementById('game');
      if (!target) throw new Error('no #game');
      const fire = (type: string, id: number, [x, y]: [number, number]) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: 'touch',
            isPrimary: id === 1,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        );
      fire('pointerdown', 1, from[0]);
      fire('pointerdown', 2, from[1]);
      for (let k = 1; k <= 6; k++) {
        const f = k / 6;
        const at = (i: 0 | 1): [number, number] => [
          from[i][0] + (to[i][0] - from[i][0]) * f,
          from[i][1] + (to[i][1] - from[i][1]) * f,
        ];
        fire('pointermove', 1, at(0));
        fire('pointermove', 2, at(1));
      }
      fire('pointerup', 1, to[0]);
      fire('pointerup', 2, to[1]);
    },
    [from, to] as const,
  );
}

test('PH1.7 CTL-14, DEC-0046, DEC-0080: a swipe never slows time and gives a small kick, no more', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  const velX = async () => (await leader(page))?.velX ?? 0;
  const swipe = async (toX: number) => {
    await page.mouse.move(195, 420);
    await page.mouse.down();
    await page.mouse.move((195 + toX) / 2, 420, { steps: 5 });
    await page.mouse.move(toX, 420, { steps: 5 });
    return page;
  };

  await swipe(400);
  // Finger down: time runs on (DEC-0046); nothing has moved yet.
  await page.waitForTimeout(300);
  expect(await timeScale(page)).toBe(1);
  expect((await leader(page))?.speed).toBe(0);
  await page.mouse.up();

  // Lifted: a full push to the right (205 px is past full at 150 px) adds lead.kick, 5.1 px/s (DEC-0113),
  // at once, and nothing more: the leader coasts at that speed (DEC-0040).
  await expect.poll(velX).toBeGreaterThan(2);
  const kicked = await velX();
  expect(kicked).toBeCloseTo(5.1, 3);
  await page.waitForTimeout(800);
  expect(await velX()).toBeCloseTo(kicked, 3);
  expect(Math.abs((await leader(page))?.velY ?? 1)).toBeLessThan(1e-3);

  // An equal swipe the other way takes it off again.
  await swipe(-10);
  await page.mouse.up();
  await expect.poll(async () => Math.abs(await velX())).toBeLessThan(1e-3);
  expect(errors).toEqual([]);
});

test('PH1.15 CTL-21, DEC-0082: hold a finger still to brake; lift to coast', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  const speed = async () => (await leader(page))?.speed ?? 0;
  // Five full swipes right: about 10.5 px/s.
  for (let k = 0; k < 5; k++) {
    await page.mouse.move(100, 420);
    await page.mouse.down();
    await page.mouse.move(200, 420, { steps: 3 });
    await page.mouse.move(300, 420, { steps: 3 });
    await page.mouse.up();
  }
  await expect.poll(speed).toBeGreaterThan(10);

  // Hold still: after input.brakeHold (HOLD here) the leader brakes to a stop, and the toast says so.
  await page.mouse.move(195, 600);
  await page.mouse.down();
  await expect(page.locator('.kl-toast')).toBeVisible();
  await expect.poll(speed).toBe(0);
  await expect(page.locator('.kl-toast')).toContainText('Stopped');
  await page.mouse.up();
  // Lifting ends it; it was not a tap, so nothing else happens.
  await expect(page.locator('.kl-toast')).toBeHidden();
  expect(await page.evaluate(() => window.klDebug?.mode())).toBe('lead');

  // A hold that moves off becomes a swipe: braking ends and the swipe kicks.
  await page.mouse.move(100, 420);
  await page.mouse.down();
  await page.waitForTimeout(HOLD * 1000 + 300);
  await page.mouse.move(200, 420, { steps: 3 });
  await page.mouse.move(300, 420, { steps: 3 });
  await expect(page.locator('.kl-toast')).toBeHidden();
  await page.mouse.up();
  await expect.poll(speed).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-02, DEC-0080: a tap does not push, and a single tap in Lead does nothing', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await page.mouse.click(100, 100);
  await page.mouse.click(300, 600);
  await page.waitForTimeout(200);
  expect((await leader(page))?.speed).toBe(0);
  await expect.poll(() => timeScale(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-17: pinch zooms, out past play into the map, and never pushes', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  // Play starts close in, at the closest zoom (camera.zoomStart, DEC-0080).
  expect(await zoom(page)).toBe(4.4);

  // Fingers closing from 200 px apart to 100 px: half as close.
  await pinch(
    page,
    [
      [95, 420],
      [295, 420],
    ],
    [
      [145, 420],
      [245, 420],
    ],
  );
  expect(await zoom(page)).toBeCloseTo(2.2, 5);

  // Pinching hard goes on past play's farthest zoom (camera.zoomMin) into the map (PH4.6, DEC-0126).
  await pinch(
    page,
    [
      [20, 420],
      [370, 420],
    ],
    [
      [190, 420],
      [200, 420],
    ],
  );
  expect(await zoom(page)).toBeCloseTo((2.2 * 10) / 350, 5);

  // The first finger moved 170 px, but a pinch is never a swipe.
  await page.waitForTimeout(200);
  expect((await leader(page))?.speed).toBe(0);
  await expect.poll(() => timeScale(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-17: the mouse wheel zooms too, for testing on a computer', async ({ page }) => {
  await open(page);
  await page.mouse.move(195, 420);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => zoom(page)).toBeLessThan(4.3);
  await page.mouse.wheel(0, 5000);
  await expect.poll(() => zoom(page)).toBeLessThan(0.22);
  // Out to the map's farthest zoom (map.zoomMin, PH4.6), and no farther.
  for (let k = 0; k < 6; k++) await page.mouse.wheel(0, 5000);
  await expect.poll(() => zoom(page)).toBeCloseTo(0.007, 5);
});
