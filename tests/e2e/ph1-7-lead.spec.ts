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
const timeScale = (page: Page) => page.evaluate(() => window.klDebug?.timeScale() ?? -1);
const zoom = (page: Page) => page.evaluate(() => window.klDebug?.zoom() ?? -1);

async function open(page: Page): Promise<void> {
  await page.goto('./?debug');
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

test('PH1.7 CTL-14, DEC-0046, DEC-0065: a swipe never slows time and adds thrust that stays on', async ({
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

  // Lifted: a full push to the right (205 px is past full at 150 px) puts 25 px/s² of thrust
  // on (lead.thrust), and it stays on: the leader keeps speeding up.
  await expect.poll(velX).toBeGreaterThan(5);
  const early = await velX();
  await page.waitForTimeout(1000);
  expect(await velX()).toBeGreaterThan(early + 10);
  expect(Math.abs((await leader(page))?.velY ?? 1)).toBeLessThan(1);

  // An equal swipe the other way takes it off: the leader coasts at its speed (DEC-0040).
  await swipe(-10);
  await page.mouse.up();
  await page.waitForTimeout(200);
  const coasting = await velX();
  expect(coasting).toBeGreaterThan(20);
  await page.waitForTimeout(800);
  expect(await velX()).toBeCloseTo(coasting, 3);
  expect(errors).toEqual([]);
});

test('DEC-0069: a tap in Lead turns the engine off, and the leader coasts on', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  const velX = async () => (await leader(page))?.velX ?? 0;
  await page.mouse.move(195, 420);
  await page.mouse.down();
  await page.mouse.move(300, 420, { steps: 5 });
  await page.mouse.move(400, 420, { steps: 5 });
  await page.mouse.up();
  // The thrust is on: the leader keeps speeding up.
  await expect.poll(velX).toBeGreaterThan(5);

  // A tap cuts it: with no friction in space the leader coasts at the speed it had (DEC-0040).
  await page.mouse.click(195, 420);
  await page.waitForTimeout(200);
  const coasting = await velX();
  expect(coasting).toBeGreaterThan(5);
  await page.waitForTimeout(800);
  expect(await velX()).toBeCloseTo(coasting, 3);
  expect(await page.evaluate(() => window.klDebug?.mode())).toBe('lead');
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-02: a tap does not push', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await page.mouse.click(100, 100);
  await page.mouse.click(300, 600);
  await page.waitForTimeout(200);
  expect((await leader(page))?.speed).toBe(0);
  await expect.poll(() => timeScale(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-17: pinch zooms, stays inside the range, and never pushes', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  expect(await zoom(page)).toBe(1);

  // Fingers spreading from 100 px apart to 200 px: twice as close.
  await pinch(
    page,
    [
      [145, 420],
      [245, 420],
    ],
    [
      [95, 420],
      [295, 420],
    ],
  );
  expect(await zoom(page)).toBeCloseTo(2, 5);

  // Pinching in hard stops at the farthest zoom (camera.zoomMin).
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
  expect(await zoom(page)).toBeCloseTo(0.22, 5);

  // The first finger moved 170 px, but a pinch is never a swipe.
  await page.waitForTimeout(200);
  expect((await leader(page))?.speed).toBe(0);
  await expect.poll(() => timeScale(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('PH1.7 CTL-17: the mouse wheel zooms too, for testing on a computer', async ({ page }) => {
  await open(page);
  await page.mouse.move(195, 420);
  await page.mouse.wheel(0, -200);
  await expect.poll(() => zoom(page)).toBeGreaterThan(1.05);
  await page.mouse.wheel(0, 5000);
  await expect.poll(() => zoom(page)).toBeCloseTo(0.22, 5);
});
