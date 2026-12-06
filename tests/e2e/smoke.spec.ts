import { expect, test } from '@playwright/test';

test('PH0.1: the built app boots in a phone viewport without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('Kindred Light');
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'ok');
  expect(errors).toEqual([]);
});
