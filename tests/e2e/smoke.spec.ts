import { test, expect } from '@playwright/test';

test('page renders with the visual system', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Charlie Qiu');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(5, 5, 5)');
  const h1Font = await page.locator('h1').evaluate(el => getComputedStyle(el).fontFamily);
  expect(h1Font).toContain('Playfair Variable');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "JetBrains Mono Variable"'))).toBe(true);
});
