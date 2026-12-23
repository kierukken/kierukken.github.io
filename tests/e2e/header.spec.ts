import { chromium, test, expect, type Page } from '@playwright/test';
import { fullHeader, returningVisitor } from './helpers.ts';

const portrait = (page: Page) => page.locator('.hero .portrait');
const settled = async (page: Page) => {
  await expect(page.locator('html')).not.toHaveClass(/intro-on|opening-pending/, { timeout: 6000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(300); // redraws after the fonts and a resize
};

/** Average strength (0..1) of the portrait's dots over an element, or over the whole header. */
const ink = (page: Page, over = '.hero') =>
  page.evaluate((sel) => {
    const c = document.querySelector<HTMLCanvasElement>('.hero .portrait')!;
    const box = c.getBoundingClientRect();
    const r = document.querySelector(sel)!.getBoundingClientRect();
    const k = c.width / box.width;
    const x = Math.max(0, Math.round((r.left - box.left) * k));
    const w = Math.min(c.width - x, Math.round(r.width * k));
    const d = c.getContext('2d')!.getImageData(x, Math.round((r.top - box.top) * k), w, Math.round(r.height * k)).data;
    let sum = 0;
    for (let i = 3; i < d.length; i += 4) sum += d[i];
    return sum / (d.length / 4) / 255;
  }, over);

for (const path of ['/', '/?view=output'])
  for (const [width, height] of [[1440, 900], [1920, 1080], [820, 1180], [844, 390], [390, 844], [320, 568]])
    test(`the header holds together at ${width}×${height} (${path})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      if (path === '/') await fullHeader(page);
      else await page.goto(path);
      await settled(page);
      await page.screenshot({ path: `test-results/screens/${info.project.name}-header-${width}${path === '/' ? '' : '-light'}.png` });
      const g = await page.evaluate(() => {
        const r = (s: string) => {
          const b = document.querySelector(s)!.getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, right: b.right };
        };
        const bar = document.querySelector<HTMLElement>('.net-strip')!;
        return {
          sideways: document.documentElement.scrollWidth - innerWidth,
          hero: r('.hero'),
          stack: ['h1', '[data-spec="hero-1"]', '[data-spec="hero-2"]', '.hero-links'].map(r),
          // Finished text drawn over the space kept for it must not need another line.
          spill: [...document.querySelectorAll('.hero .spec-line.is-complete, .hero .name-line.is-complete')].map((e) => e.querySelector('.spec-layer, .name-layer')!.getBoundingClientRect().height - e.getBoundingClientRect().height),
          bar: getComputedStyle(bar).display === 'none' ? 0 : 76,
        };
      });
      expect(g.sideways).toBeLessThanOrEqual(0);
      g.stack.slice(1).forEach((b, i) => expect(b.top).toBeGreaterThanOrEqual(g.stack[i].bottom - 1));
      for (const b of g.stack) expect(b.right).toBeLessThanOrEqual(width);
      expect(g.stack[0].top).toBeGreaterThan(0);
      expect(g.stack[3].bottom).toBeLessThanOrEqual(g.hero.bottom);
      // Everything on the first screen, clear of the phone's bottom bars.
      if (width !== 320) expect(g.stack[3].bottom).toBeLessThanOrEqual(height - g.bar);
      for (const px of g.spill) expect(px).toBeLessThanOrEqual(1);
      if (width < 820)
        for (const h of await page.locator('.hero-links a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
      expect(await ink(page)).toBeGreaterThan(0.01);
      if (path !== '/') expect(await ink(page, '.section-index'), 'section links').toBeLessThan(0.03);
      for (const s of ['h1', '[data-spec="hero-1"]', '[data-spec="hero-2"]', '.hero-links']) expect(await ink(page, s), s).toBeLessThan(0.03);
    });

test('the portrait is redrawn when the window changes', async ({ page }) => {
  await page.goto('/?view=output');
  await settled(page);
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.waitForTimeout(300);
  expect(await portrait(page).evaluate((c: HTMLCanvasElement) => c.width / devicePixelRatio)).toBeCloseTo(1000, -1);
  expect(await ink(page)).toBeGreaterThan(0.02);
});

test('switching looks redraws the portrait for paper', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  await settled(page);
  const pic = () => portrait(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const dark = await pic();
  await page.locator('.skip-btn').click();
  await expect(page.locator('html')).toHaveClass(/output/);
  expect(await pic()).not.toBe(dark);
});

test('the network starts below the header, and paper has no portrait', async ({ page }, info) => {
  await returningVisitor(page);
  await page.goto('/');
  await settled(page);
  if (info.project.name === 'desktop') {
    const rail = (await page.locator('.rail').boundingBox())!;
    const hero = (await page.locator('.hero').boundingBox())!;
    expect(rail.y).toBeGreaterThanOrEqual(hero.y + hero.height);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await expect(portrait(page)).toBeHidden();
  expect((await page.locator('.hero').boundingBox())!.height).toBeLessThan(600);
});

for (const deviceScaleFactor of [1, 2, 3])
 test(`the intro hands over to the portrait without a visible jump (${deviceScaleFactor}x screen)`, async ({ browser }, info) => {
  const { viewport, isMobile } = info.project.use;
  const page = await browser.newPage({ viewport, isMobile, deviceScaleFactor });
  // Frozen: only runFor() moves time, however busy the machine is.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto('/');
  const html = page.locator('html');
  await expect(async () => {
    await page.clock.runFor(5);
    await expect(html).toHaveClass(/intro-on/, { timeout: 100 });
  }).toPass({ timeout: 8000 });
  await expect(portrait(page)).toBeHidden();
  await page.clock.runFor(1200); // the picture is finished, the last letters are not
  await expect(html).toHaveClass(/intro-on/);
  const shot = async () => (await page.screenshot()).toString('base64');
  const before = await shot();
  await page.clock.runFor(500); // past the end, 1620 ms in
  await expect(html).not.toHaveClass(/intro-on/);
  await expect(portrait(page)).toBeVisible();
  const after = await shot();
  // Mean brightness of blocks over the face: the same dots, in the same places.
  const diff = await page.evaluate(async ([a, b]) => {
    const read = async (s: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${s}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      // The whole portrait, hair and shoulders included; the step label, hint and buttons are outside.
      const [x, y, w, h] = innerWidth >= 820 ? [0.5, 0.08, 0.44, 0.8] : [0, 0.07, 1, 0.38];
      return ctx.getImageData(img.width * x, img.height * y, img.width * w, img.height * h);
    };
    const [p, q] = [await read(a), await read(b)];
    const N = 12 * devicePixelRatio; // two or three dots across, so a missing or moved dot still shows
    let jump = 0;
    let ink = 0;
    let n = 0;
    for (let by = 0; by + N <= p.height; by += N)
      for (let bx = 0; bx + N <= p.width; bx += N) {
        let a = 0;
        let b = 0;
        for (let y = by; y < by + N; y++)
          for (let x = bx; x < bx + N; x++) {
            a += p.data[(y * p.width + x) * 4];
            b += q.data[(y * p.width + x) * 4];
          }
        jump = Math.max(jump, Math.abs(a - b) / N / N);
        ink += b / N / N;
        n++;
      }
    return { jump, ink: ink / n };
  }, [before, after]);
  console.log('HANDOVER', info.project.name, deviceScaleFactor, JSON.stringify(diff));
  expect(diff.ink).toBeGreaterThan(20);
  expect(diff.jump).toBeLessThan(18);
});

for (const [how, end] of [
  ['a key press', (page: Page) => page.keyboard.press('Shift')],
  ['the skip button', (page: Page) => page.locator('.skip-btn').click()],
] as const)
  test(`${how} during the intro leaves the portrait in place`, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/intro-on/);
    await end(page);
    await expect(portrait(page)).toBeVisible();
    await expect(page.locator('.intro-canvas')).toHaveCount(0);
    expect(await ink(page)).toBeGreaterThan(0.02);
  });

test('the portrait shows with reduced motion and without WebGL', async ({ browser }) => {
  const calm = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await calm.goto('/');
  await settled(calm);
  expect(await ink(calm)).toBeGreaterThan(0.02);
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl' ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof real;
  });
  await page.goto('/');
  await settled(page);
  await expect(portrait(page)).toBeVisible();
  expect(await ink(page)).toBeGreaterThan(0.02);
});

test('with a visible scrollbar the portrait still sits beside the text, just above the phone width', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'phones have no such scrollbar');
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: 825, height: 600 } });
  await page.goto(`${info.project.use.baseURL}/?view=output`);
  await settled(page);
  expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(0);
  expect(await ink(page)).toBeGreaterThan(0.02);
  expect(await ink(page, 'h1')).toBeLessThan(0.03);
  const right = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.hero .portrait')!;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let half = 0;
    for (let i = 3; i < d.length; i += 4) {
      sum += d[i];
      if (((i - 3) / 4) % c.width > c.width * 0.45) half += d[i];
    }
    return half / sum;
  });
  expect(right).toBeGreaterThan(0.95);
  await browser.close();
});

test('a small phone on its side: no speck of a face, and everything readable', async ({ page }, info) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await fullHeader(page);
  await settled(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-header-740.png` });
  const links = (await page.locator('.hero-links').boundingBox())!;
  expect(links.y + links.height).toBeLessThanOrEqual(360 - 76); // clear of the bottom bars
  for (const s of ['h1', '[data-spec="hero-1"]', '.hero-links']) expect(await ink(page, s), s).toBeLessThan(0.03);
});

test('nothing of the page shows while it is blank before a replay', async ({ page }) => {
  await page.goto('/?view=output');
  await settled(page);
  await page.evaluate(() => document.documentElement.classList.add('blank'));
  for (const s of ['.hero h1', '.hero .portrait', '.hero-links', '#about', '.section-index', '.skip-btn']) await expect(page.locator(s)).toBeHidden();
});

test('a slow picture never holds up the page, and shows when it arrives', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/portrait.webp*', async (r) => {
    if (r.request().resourceType() === 'image') await held;
    await r.continue();
  });
  await page.goto('/?view=output', { waitUntil: 'commit' });
  await expect(page.locator('h1')).toHaveClass(/is-complete/, { timeout: 4000 });
  release();
  await expect.poll(() => ink(page)).toBeGreaterThan(0.02);
});

test('if the picture never loads, the name and the page still play', async ({ page }) => {
  await page.route('**/portrait.webp*', (r) => (r.request().resourceType() === 'image' ? r.abort() : r.continue()));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/small/, { timeout: 8000 });
  await expect(page.locator('#about .decode-layer .tok').first()).toBeInViewport({ timeout: 3000 });
});
