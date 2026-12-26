import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

const status = (page: Page, id: string) => page.locator(`#${id} .stage-bar p`);
const press = (page: Page, id: string) => page.locator(`#${id} .stage-bar button`);
const show = (page: Page, sel: string) => page.locator(sel).evaluate((e) => e.scrollIntoView({ behavior: 'instant', block: 'center' }));

for (const path of ['/', '/?view=output']) {
  test(`projects fit at every width (${path})`, async ({ page }, info) => {
    await returningVisitor(page);
    await page.goto(path);
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    for (const width of [320, 375, 600, 819, 820, 900, 1024, 1240, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = await page.evaluate(() => {
        const out: string[] = [];
        const wide = document.documentElement.scrollWidth - innerWidth;
        if (wide > 0) out.push(`page scrolls sideways by ${wide}`);
        for (const e of document.querySelectorAll<HTMLElement>('#next :is(h3, .meta, .facts dd, .facts dt, .stage, .stage-bar, .stage-bar button, .stage-media, summary, .more p), .card :is(h4, p, dd, .stage-bar), .coop, .coop *, .race, .race *, .lap-panel, .lap-panel *')) {
          const r = e.getBoundingClientRect();
          if (!r.width || e.matches('.sr-text')) continue;
          if (r.left < 0 || r.right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1) out.push(`${e.closest('article, section')?.id} ${e.getAttribute('class') || e.tagName} spills`);
        }
        for (const s of document.querySelectorAll('.show')) {
          const [a, b] = [...s.children].map((c) => c.getBoundingClientRect());
          if (b?.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${s.parentElement!.id} text and picture overlap`);
        }
        return out;
      });
      expect(bad, `${width}`).toEqual([]);
    }
    await page.setViewportSize({ width: info.project.name === 'mobile' ? 390 : 1440, height: 900 });
    for (const id of ['chat-model', 'bloons', 'minecraft', 'uw-scavenger', 'league-wrapped', 'steals']) {
      await show(page, `#${id}`);
      await page.waitForTimeout(1000);
      await page.locator(`#${id}`).screenshot({ path: `test-results/screens/${info.project.name}-show-${id}${path === '/' ? '' : '-light'}.png` });
    }
    await expect.poll(() => page.locator('#steals img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1386);
  });
}

test('each demo answers its button, by mouse and by keyboard', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/?view=output');
  await show(page, '#bloons .stage');
  await press(page, 'bloons').click();
  await expect(status(page, 'bloons')).toHaveText('tier 12 · speed 4');
  await press(page, 'bloons').press('Enter');
  await expect(status(page, 'bloons')).toHaveText('tier 11 · speed 4');
  await show(page, '#minecraft .stage');
  await press(page, 'minecraft').click();
  await expect(status(page, 'minecraft')).toHaveText('server up again', { timeout: 5000 });
  await page.locator('#uw-scavenger summary').click();
  await expect(page.locator('.cards')).not.toHaveClass(/is-moving/); // while it glides, Playwright's retries scroll the page
  await show(page, '#uw-scavenger .stage');
  await press(page, 'uw-scavenger').click();
  await expect(status(page, 'uw-scavenger')).toHaveText('code accepted · riddle 2 of 3', { timeout: 4000 });
});

test('demos run only while they are on screen', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/?view=output');
  const stage = page.locator('#bloons .stage');
  await expect(stage).not.toHaveAttribute('data-running');
  await show(page, '#bloons .stage');
  await expect(stage).toHaveAttribute('data-running');
  await show(page, '#contact');
  await expect(stage).not.toHaveAttribute('data-running');
});

test('with reduced motion nothing moves, and a press goes straight to its result', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await show(page, '#minecraft .stage');
  const picture = () => page.locator('#minecraft canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await picture();
  expect(await page.locator('#minecraft canvas').evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v) => v > 0))).toBe(true);
  await page.waitForTimeout(900);
  expect(await picture()).toBe(before);
  await press(page, 'minecraft').click();
  await expect(status(page, 'minecraft')).toHaveText('server up again');
  expect(await picture()).not.toBe(before);
});

test('the network panel steps aside for the projects and comes back', async ({ page }, info) => {
  await returningVisitor(page);
  await page.goto('/');
  const net = page.locator(info.project.name === 'desktop' ? '.rail' : '.net-strip-tok');
  await expect(net).toHaveCSS('opacity', '1');
  await show(page, '#minecraft');
  await expect(net).toHaveCSS('opacity', '0');
  await show(page, '#education');
  await expect(net).toHaveCSS('opacity', '1');
});

test('paper gets every section open; the page closes them again', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  const closed = page.locator('#next details:not([open])');
  await page.locator('#bloons summary').first().click();
  const n = await closed.count();
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(closed).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(closed).toHaveCount(n);
});

test('without JavaScript the projects still read well', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await expect(page.locator('#bloons .stage')).toBeHidden();
  await page.locator('#bloons summary').first().click();
  await expect(page.locator('#bloons details p').first()).toBeVisible();
});

test('a link to a project lands on it', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/#minecraft');
  await expect(page.locator('#minecraft h3')).toBeInViewport();
  await expect(page.locator('#minecraft p[data-decode]')).toHaveClass(/is-final/, { timeout: 2000 });
});

test('two demos at once stay smooth', async ({ page }, info) => {
  await returningVisitor(page);
  await page.goto('/?view=output');
  await show(page, '#minecraft');
  const fps = await page.evaluate(() => new Promise<number>((done) => {
    let n = 0;
    const t0 = performance.now();
    const tick = () => { n++; const t = performance.now() - t0; t < 2000 ? requestAnimationFrame(tick) : done(Math.round((n * 1000) / t)); };
    requestAnimationFrame(tick);
  }));
  console.log(`DEMO FPS ${info.project.name} ${fps}`);
  expect(fps).toBeGreaterThan(45);
});
