import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

const button = (page: Page) => page.locator('.skip-btn');
const html = (page: Page) => page.locator('html');

/** Press "Read the output" and wait for the sweep to end. */
async function readOutput(page: Page): Promise<void> {
  await button(page).click();
  await expect(html(page)).toHaveClass(/output/);
  await expect(html(page)).not.toHaveClass(/sweeping/, { timeout: 5000 });
}

test.describe('reading the output', () => {
  test.beforeEach(({ page }) => returningVisitor(page));

  test('the output is light, readable and marks five facts', async ({ page }, info) => {
    await page.goto('/');
    await readOutput(page);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(241, 243, 244)');
    expect(await page.evaluate(() => CSS.highlights.get('key-fact')?.size)).toBe(5);
    for (const s of ['.rail', '.net-strip', '.spec-hud >> nth=0']) await expect(page.locator(s)).toBeHidden();
    for (const width of [360, 850, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/screens/${info.project.name}-output-${width}.png`, fullPage: true });
    }
  });

  test('the tagline does not overlap the name on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await readOutput(page);
    const name = (await page.locator('h1').boundingBox())!;
    const line = (await page.locator('[data-spec="hero-1"]').boundingBox())!;
    expect(line.y).toBeGreaterThanOrEqual(name.y + name.height);
    expect(Math.abs(line.x - name.x)).toBeLessThanOrEqual(4);
  });

  test("switching mid-page keeps the reader's place", async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => document.querySelector('#bloons')!.scrollIntoView({ behavior: 'instant', block: 'start' }));
    await page.waitForTimeout(600);
    const top = () =>
      page.evaluate(() => {
        const w = window as unknown as { __el?: Element };
        w.__el ??= [...document.querySelectorAll('h2, h3, h4, p')].find((e) => e.getBoundingClientRect().top > 0)!;
        return w.__el.getBoundingClientRect().top;
      });
    const before = await top();
    await readOutput(page);
    await page.waitForTimeout(400); // nothing scrolls it away afterwards
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(3);
  });

  test('on a phone the button never covers the text', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await readOutput(page);
    const btn = (await button(page).boundingBox())!;
    const list = (await page.locator('#contact dl').boundingBox())!;
    expect(btn.y).toBeGreaterThanOrEqual(list.y + list.height);
    await button(page).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(':focus')).toHaveCSS('outline-color', 'rgb(20, 23, 28)');
  });
});

test('switching during the intro leaves nothing behind', async ({ page }) => {
  await page.goto('/');
  await expect(html(page)).toHaveClass(/intro-on/);
  await readOutput(page);
  await expect(page.locator('.intro-canvas, .tok-rej, .is-struck, .is-draft')).toHaveCount(0);
  await expect(page.locator('h1 .name-layer')).toHaveText('Charlie Qiu');
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
});
