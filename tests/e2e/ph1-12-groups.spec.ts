import { expect, test, type Page } from '@playwright/test';
import { doubleTap, hold, startAtZoom, withoutSky } from './debug-hook';

const groups = (page: Page) => page.evaluate(() => window.klDebug?.groups() ?? []);
const selected = (page: Page) => page.evaluate(() => [...(window.klDebug?.selected() ?? [])]);
const panels = (page: Page) => page.evaluate(() => window.klDebug?.panels());
/** Group `id`'s middle on screen. */
const groupAt = (page: Page, id: number) =>
  page.evaluate((g) => {
    const d = window.klDebug;
    const found = d?.groups().find((x) => x.id === g);
    return d && found ? d.toScreen(found.cx, found.cy) : { x: -1, y: -1 };
  }, id);

test('PH1.12 CTL-16, DEC-0072: select, Split, hold to send, stop, Merge, choose who goes, Info', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  // Written at zoom 1; play starts close in since DEC-0080.
  await startAtZoom(page, 1);
  // The sky off (DEC-0103): in CI's software WebGL it slows every frame.
  await withoutSky(page);
  await page.goto('./?debug&sparks=100');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  await expect.poll(() => page.evaluate(() => typeof window.klDebug)).toBe('object');

  await doubleTap(page, 195, 422);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('send');
  await page.waitForTimeout(400);
  // The group you flew is selected, so Split and Info float at the bottom right.
  expect(await selected(page)).toEqual([0]);
  const splitButton = page.getByRole('button', { name: 'Split the selected group' });
  await expect(splitButton).toBeVisible();
  await expect(page.getByRole('button', { name: 'Info about the selected group' })).toBeVisible();

  // Split half off: the new group is named after the next star (the first, Vega, is ours;
  // DEC-0131) and selected.
  await splitButton.click();
  const card = page.getByRole('dialog', { name: 'Split the group' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: '½' }).click();
  await card.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(card).toBeHidden();
  await expect.poll(async () => (await groups(page)).length).toBe(2);
  const [mine, vega] = await groups(page);
  expect(mine?.size).toBe(50);
  expect(mine?.name).toBe('Vega');
  expect(vega?.size).toBe(50);
  expect(vega?.name).toBe('Lyra');
  await expect.poll(() => selected(page)).toEqual([vega?.id]);
  await page.waitForTimeout(2500);

  // A tap on space deselects everything, and then a hold sends no one.
  await page.mouse.click(40, 160);
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(page.locator('.kl-chip')).toContainText('nothing selected');
  await expect(splitButton).toBeHidden();
  await hold(page, 40, 700, 350, false);
  await expect(page.locator('.kl-toast')).toContainText('Nothing selected');
  await page.mouse.up();
  expect((await groups(page)).every((g) => !g.moving)).toBe(true);

  // Tap both groups: Merge floats instead of Split.
  const vegaAt = await groupAt(page, vega?.id ?? -1);
  await page.mouse.click(vegaAt.x, vegaAt.y);
  await page.waitForTimeout(450);
  const youAt = await groupAt(page, 0);
  await page.mouse.click(youAt.x, youAt.y);
  await expect.poll(async () => (await selected(page)).length).toBe(2);
  await expect(page.getByRole('button', { name: 'Merge the selected groups' })).toBeVisible();

  // Hold on space: the toast says who goes; let go and both go there.
  await hold(page, 195, 230, 400, false);
  await expect(page.locator('.kl-toast')).toContainText('Send');
  await page.mouse.up();
  await expect.poll(async () => (await groups(page)).filter((g) => g.moving).length).toBe(2);
  await expect.poll(() => page.evaluate(() => window.klDebug?.order().kind)).toBe('goto');

  // Double tap the moving group you split off: it stops, and the selection is as it was.
  await page.waitForTimeout(300);
  const moving = await groupAt(page, vega?.id ?? -1);
  await doubleTap(page, moving.x, moving.y);
  await expect
    .poll(async () => (await groups(page)).find((g) => g.id === vega?.id)?.moving)
    .toBe(false);
  expect((await selected(page)).length).toBe(2);

  // Merge: the others join the biggest (the first tapped of equals, here Lyra), renamed after
  // them all (DEC-0131); the info of the merged group opens.
  await page.getByRole('button', { name: 'Merge the selected groups' }).click();
  const info = page.getByRole('dialog', { name: 'Group info' });
  await expect(info).toBeVisible();
  await expect.poll(async () => (await groups(page)).length, { timeout: 20_000 }).toBe(1);
  await expect.poll(() => selected(page)).toEqual([vega?.id]);
  expect((await groups(page))[0]?.name).toBe('Merged Lyra and Vega');
  await info.getByRole('button', { name: 'Close info' }).click();
  await expect(info).toBeHidden();

  // Hold on: the chooser opens with the merged group ticked; Cancel sends no one.
  await hold(page, 60, 700, 1600, false);
  await expect.poll(async () => (await panels(page))?.chooser).toBe(true);
  await page.mouse.up();
  const chooser = page.getByRole('dialog', { name: 'Choose who goes' });
  await expect(chooser.getByRole('button', { name: 'Send 1 group' })).toBeVisible();
  await chooser.getByRole('button', { name: 'Cancel' }).click();
  await expect(chooser).toBeHidden();

  // Info shows its name.
  await page.getByRole('button', { name: 'Info about the selected group' }).click();
  await expect(info).toBeVisible();
  await expect(info.getByRole('textbox', { name: 'Group name' })).toHaveValue(
    'Merged Lyra and Vega',
  );

  // Back in Lead you fly the selected group, everything closes and it stays selected (DEC-0131).
  // (Popups keep clear of the bottom 84 px, so a double tap there is on space.)
  await doubleTap(page, 40, 800);
  await expect.poll(() => page.evaluate(() => window.klDebug?.mode())).toBe('lead');
  await expect(info).toBeHidden();
  expect(await selected(page)).toEqual([vega?.id]);
  expect(await page.evaluate(() => window.klDebug?.order().kind)).toBe('lead');

  expect(errors).toEqual([]);
});
