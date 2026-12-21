import { test, expect } from '@playwright/test';

const ABOUT = 'I\'m a second-year Honours Specialization Computer Science student';
test('scrolling decodes About and it ends with exact text', async ({ page }) => {
  await page.goto('/');
  await page.locator('#about').scrollIntoViewIfNeeded();
  const layer = page.locator('#about p[data-decode] .decode-layer').first();
  await expect(layer).toContainText(ABOUT, { timeout: 6000 });
  // Both About paragraphs are in view on desktop and decode together (~4 s incl. the 1.2 s struck-draft
  // linger, ruling R5), so allow 6 s rather than the plan's 3 s for the last struck draft to clear.
  await expect(page.locator('#about .tok-rej')).toHaveCount(0, { timeout: 6000 });
  for (const p of await page.locator('#about p[data-decode]').all())
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
});
test('skip renders everything final at once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to output' }).click();
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
  await expect(page.locator('.tok-rej')).toHaveCount(0);
  await expect(page.locator('[data-spec="hero-1"] .spec-layer')).toHaveText('Charlie is an ML engineer.');
});
test('reduced motion shows final content on load', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await expect(page.locator('#next p[data-decode] .decode-layer')).toContainText('Below is a map');
});
test('deep link renders content above the anchor', async ({ page }) => {
  await page.goto('/#next');
  for (const p of await page.locator('#about p[data-decode]').all())
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
});
test('a fast flick past About leaves it fully written', async ({ page }) => {
  await page.goto('/');
  await page.mouse.wheel(0, 6000);
  await page.waitForTimeout(300);
  for (const p of await page.locator('#about p[data-decode]').all())
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
});
test('content exists without JavaScript', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await expect(page.locator('#about')).toContainText(ABOUT);
});
test('skip pressed while a struck draft lingers leaves no struck word behind', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.decode-layer .tok-rej').first()).toBeAttached({ timeout: 6000 });
  await page.getByRole('button', { name: 'Skip to output' }).click();
  await expect(page.locator('.tok-rej')).toHaveCount(0);
  await expect(page.locator('.spec-tok.is-struck')).toHaveCount(0);
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
  await expect(page.getByRole('button', { name: 'Output rendered' })).toBeDisabled();
});
test('section index and skip are reachable by keyboard with an amber focus ring', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Skip to output' })).toBeVisible();
  const order: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement?.textContent ?? ''));
  }
  expect(order).toEqual(['About', 'Projects', 'Skip to output']);
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!);
    return `${s.outlineStyle} ${s.outlineColor}`;
  });
  expect(ring).toBe('solid rgb(255, 176, 0)');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Output rendered' })).toBeDisabled();
});
test('hero is final within 4000 ms of navigation even when webfonts are slow (R9)', async ({ page }, info) => {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.locator('[data-spec="hero-2"]')).toHaveClass(/is-complete/, { timeout: 4000 });
  const ms = Date.now() - t0;
  console.log(`HERO ${info.project.name} fonts +600 ms: complete at ${ms} ms`);
  expect(ms).toBeLessThanOrEqual(4000);
  await expect(page.locator('[data-spec="hero-1"] .spec-layer')).toHaveText('Charlie is an ML engineer.');
  await expect(page.locator('[data-spec="hero-2"] .spec-layer')).toHaveText('Speaks English · 中文 (intermediate).');
});
