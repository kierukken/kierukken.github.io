import { test, expect } from '@playwright/test';

test('page renders with the visual system', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Charlie Qiu');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(5, 5, 5)');
  const h1Font = await page.locator('h1').evaluate(el => getComputedStyle(el).fontFamily);
  expect(h1Font).toContain('Playfair Variable');
  await page.evaluate(() => document.fonts.ready);
  for (const fam of ['Playfair', 'JetBrains Mono']) {
    expect(
      await page.evaluate(
        (f) => [...document.fonts].some((ff) => ff.family.includes(f) && ff.status === 'loaded'),
        fam,
      ),
    ).toBe(true);
  }
});
