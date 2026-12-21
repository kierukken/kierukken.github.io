import { test, expect, type Page } from '@playwright/test';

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
  // Final review #3: headings above the anchor are rendered too (complete, not playing).
  await expect(page.locator('[data-spec="about"]')).toHaveClass(/is-complete/);
  await expect(page.locator('[data-spec="about"] .spec-layer')).toHaveText('About');
  await expect(page.locator('[data-spec="hero-1"]')).toHaveClass(/is-complete/);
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
const HERO_FINAL = ['Charlie is an ML engineer.', 'Speaks English · 中文 (intermediate).'];
const LEFTOVER = '.hero .is-struck, .hero .is-draft, .hero .spec-ghosts, .hero .is-dissolving';

/** R9b: hero text final (data-text-final, exact text, no leftovers) within 4000 ms of navigation;
 *  is-complete (after the colour settle) within 5000 ms. */
async function heroBudget(page: Page, label: string): Promise<void> {
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.locator('[data-spec="hero-2"][data-text-final]')).toBeAttached({ timeout: 4000 });
  const textFinal = Date.now() - t0;
  await expect(page.locator('[data-spec="hero-1"][data-text-final]')).toBeAttached({ timeout: 1 });
  for (const [i, text] of HERO_FINAL.entries())
    expect(await page.locator(`[data-spec="hero-${i + 1}"] .spec-layer`).textContent()).toBe(text);
  expect(await page.locator(LEFTOVER).count()).toBe(0);
  await expect(page.locator('[data-spec="hero-2"]')).toHaveClass(/is-complete/, { timeout: 5000 - (Date.now() - t0) });
  const complete = Date.now() - t0;
  console.log(`HERO ${label}: text-final ${textFinal} ms, is-complete ${complete} ms`);
  expect(textFinal).toBeLessThanOrEqual(4000);
  expect(complete).toBeLessThanOrEqual(5000);
}

test('hero text is final within 4000 ms of navigation (R9b)', async ({ page }, info) => {
  await heroBudget(page, `${info.project.name} normal fonts`);
});

test('hero text is final within 4000 ms of navigation even when webfonts are slow (R9b)', async ({ page }, info) => {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await heroBudget(page, `${info.project.name} fonts +600 ms`);
});

// Final review #3: a section's heading starts no later than its paragraphs (same start line).
test('the About heading has text whenever its first paragraph has tokens (no scrolling)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __headingLate: number; __paraSeen: boolean };
    w.__headingLate = 0;
    w.__paraSeen = false;
    const tick = () => {
      const para = document.querySelector('#about p[data-decode] .decode-layer');
      const head = document.querySelector('#about h2 .spec-layer');
      if (para && para.querySelector('.tok')) {
        w.__paraSeen = true;
        if (!head || !(head.textContent ?? '').trim()) w.__headingLate++;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __paraSeen: boolean }).__paraSeen, null, { timeout: 8000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __headingLate: number }).__headingLate)).toBe(0);
});

// Final review #2: finished text can be selected with the mouse; Ctrl+A copies each paragraph once.
test('drag-selecting a finished paragraph selects its text; select-all has each paragraph once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to output' }).click();
  const dragSpec = async (id: string, final: string) => {
    const line = page.locator(`[data-spec="${id}"]`);
    await line.scrollIntoViewIfNeeded();
    const toks = line.locator('.spec-layer .spec-tok');
    const a = (await toks.first().boundingBox())!;
    const b = (await toks.last().boundingBox())!;
    await page.mouse.move(a.x + 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
    const sel = (await page.evaluate(() => window.getSelection()!.toString())).trim();
    expect(sel.length).toBeGreaterThan(3);
    expect(final).toContain(sel);
  };
  await dragSpec('hero-1', 'Charlie is an ML engineer.');
  await dragSpec('projects', 'Selected projects');
  const para = page.locator('#about p[data-decode]').first();
  await para.scrollIntoViewIfNeeded();
  const src = (await para.locator('.sr-text').textContent())!;
  const toks = para.locator('.decode-layer .tok-w');
  const a = (await toks.nth(2).boundingBox())!;
  const b = (await toks.nth(9).boundingBox())!;
  await page.mouse.move(a.x + 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  const sel = await page.evaluate(() => window.getSelection()!.toString());
  expect(sel.trim().length).toBeGreaterThan(10);
  expect(src).toContain(sel.trim());

  await page.keyboard.press('ControlOrMeta+a');
  const all = await page.evaluate(() => window.getSelection()!.toString().replace(/\s+/g, ' '));
  for (const p of await page.locator('p[data-decode]').all()) {
    const text = (await p.locator('.sr-text').textContent())!;
    expect(all.split(text).length - 1).toBe(1);
  }
  for (const text of ['Charlie is an ML engineer.', 'Selected projects'])
    expect(all.split(text).length - 1).toBe(1);
});
