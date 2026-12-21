import { test, expect, type Page } from '@playwright/test';

const canvas = (page: Page) => page.locator('.intro-canvas');
const name = (page: Page) => page.locator('h1 .name-layer');
const heroFinal = (page: Page, timeout: number) =>
  expect(page.locator('[data-spec="hero-2"][data-text-final]')).toBeAttached({ timeout });
const nameDone = (page: Page, timeout = 1000) => expect(page.locator('h1')).toHaveClass(/is-complete/, { timeout });

test('the name still shows if the script never loads', async ({ page }) => {
  await page.route('**/src/main.ts', (r) => r.abort());
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveClass(/opening-pending/);
  await expect(page.locator('html')).not.toHaveClass(/opening-pending/, { timeout: 4000 });
  // Styles come with the script, so only check that nothing hides the text any more.
  await expect(page.locator('h1')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
});

for (const slow of [0, 600]) {
  test(`first load: dots, name, then hero text final within 6000 ms (fonts +${slow} ms)`, async ({ page }, info) => {
    await page.route('**/*.woff2', async (route) => {
      if (slow) await new Promise((r) => setTimeout(r, slow));
      await route.continue();
    });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const t0 = Date.now();
    await page.goto('/');
    await expect(canvas(page)).toBeVisible();
    await expect(page.locator('.intro-step')).toHaveText(/^step \d+\/50$/);
    const box = await page.locator('h1').boundingBox();
    await nameDone(page, 5000);
    await expect(canvas(page)).toHaveCount(0);
    await expect(name(page)).toHaveText('Charlie Qiu');
    const named = Date.now() - t0;
    expect(await page.locator('h1').boundingBox()).toEqual(box); // the name never moves the page
    await heroFinal(page, 6000);
    const hero = Date.now() - t0;
    console.log(`FIRST LOAD ${info.project.name} fonts +${slow}: name ${named} ms, hero ${hero} ms`);
    expect(hero).toBeLessThanOrEqual(6000);
    expect(errors).toEqual([]);
  });
}

test('the intro plays once per session', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.addInitScript(() => {
    const w = window as unknown as { __dots: number };
    w.__dots = 0;
    new MutationObserver(() => (w.__dots += document.querySelectorAll('.intro-canvas').length)).observe(document, {
      childList: true,
      subtree: true,
    });
  });
  await page.reload();
  await nameDone(page, 5000);
  expect(await page.evaluate(() => (window as unknown as { __dots: number }).__dots)).toBe(0);
});

test('an anchor link shows the finished name with no intro', async ({ page }) => {
  await page.goto('/#next');
  await nameDone(page);
  await expect(canvas(page)).toHaveCount(0);
});

test('reduced motion shows the finished name with no intro', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await nameDone(page);
  await expect(canvas(page)).toHaveCount(0);
});

test('scrolling ends the intro and still scrolls', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.mouse.wheel(0, 200);
  await expect(canvas(page)).toHaveCount(0, { timeout: 500 });
  await nameDone(page, 500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
});

test('Tab ends the intro and still moves focus', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(canvas(page)).toHaveCount(0, { timeout: 500 });
  await expect(page.getByRole('link', { name: 'About' })).toBeFocused();
});

test('a tab opened in the background plays when first shown', async ({ page }) => {
  await page.addInitScript(() => {
    let hidden = true;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    (window as unknown as { __show: () => void }).__show = () => {
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await page.goto('/');
  await page.waitForTimeout(1200);
  await expect(canvas(page)).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __show: () => void }).__show());
  await expect(canvas(page)).toBeVisible();
  await heroFinal(page, 7000);
});

test('without WebGL the name and hero still play', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl' ? null : (real as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof real;
  });
  await page.goto('/');
  await nameDone(page, 4000);
  await expect(canvas(page)).toHaveCount(0);
  await heroFinal(page, 5000);
});

test('screens and frame rate of the intro', async ({ page }, info) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  const fps = await page.evaluate(
    () =>
      new Promise<{ fps: number; worstMs: number }>((resolve) => {
        const t: number[] = [];
        const tick = (now: number) => {
          t.push(now);
          if (now - t[0] < 1200) return void requestAnimationFrame(tick);
          const d = t.slice(1).map((v, i) => v - t[i]);
          resolve({ fps: Math.round((d.length * 1000) / (now - t[0])), worstMs: Math.round(Math.max(...d)) });
        };
        requestAnimationFrame(tick);
      }),
  );
  console.log(`INTRO FPS ${info.project.name} ${JSON.stringify(fps)}`);
  // Fresh page per moment: screenshots take long enough to miss the next one.
  for (const ms of [250, 900, 1650, 2080, 2450]) {
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(canvas(page)).toBeVisible();
    await page.waitForTimeout(ms);
    await page.screenshot({ path: `test-results/screens/${info.project.name}-intro-${ms}.png` });
  }
});

// Chromium dropped the top of the canvas on phones, by the height of the solid bar over its bottom edge.
test('the noise fills the window to the top edge', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.waitForTimeout(150);
  // The whole window: a clipped screenshot is composited differently and hides the bug.
  const png = (await page.screenshot()).toString('base64');
  const lit = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 390;
    c.height = 20;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150) n++;
    return n;
  }, png);
  expect(lit).toBeGreaterThan(200);
});
