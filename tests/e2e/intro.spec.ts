import { test, expect } from '@playwright/test';

test('the name still shows if the script never loads', async ({ page }) => {
  await page.route('**/src/main.ts', (r) => r.abort());
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveClass(/opening-pending/);
  await expect(page.locator('html')).not.toHaveClass(/opening-pending/, { timeout: 4000 });
  // Styles come with the script, so only check that nothing hides the text any more.
  await expect(page.locator('h1')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
});
