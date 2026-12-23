import { test, expect, type Page } from '@playwright/test';

const canvas = (page: Page) => page.locator('.intro-canvas');
const name = (page: Page) => page.locator('h1 .name-layer');
const heroFinal = (page: Page, timeout: number) =>
  expect(page.locator('[data-spec="hero-2"][data-text-final]')).toBeAttached({ timeout });
const nameDone = (page: Page, timeout = 1000) => expect(page.locator('h1')).toHaveClass(/is-complete/, { timeout });

test('the name still shows if the script never loads', async ({ page }) => {
  await page.route(/\/src\/main\.ts/, (r) => r.abort());
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveClass(/opening-pending/);
  await expect(page.locator('html')).not.toHaveClass(/opening-pending/, { timeout: 4000 });
  // Styles come with the script, so only check that nothing hides the text any more.
  await expect(page.locator('h1')).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)');
});

for (const slow of [0, 600]) {
  test(`first load: dots, name, then tagline within 5000 ms, first paragraph within ${7000 + slow * 2} ms (fonts +${slow} ms)`, async ({ page }, info) => {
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
    // The header holds for a second, then shrinks, before the page starts writing.
    await expect(page.locator('#about p[data-decode]').first()).toHaveClass(/is-final/, { timeout: 8000 });
    const about = Date.now() - t0;
    console.log(`FIRST PARAGRAPH ${info.project.name} fonts +${slow}: ${about} ms`);
    expect(hero).toBeLessThanOrEqual(5000);
    expect(about).toBeLessThanOrEqual(7000 + slow * 2);
    expect(errors).toEqual([]);
  });
}

test('the intro says how to skip it, and is over within 2 s', async ({ page }, info) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __on: number; __off: number };
    const tick = () => {
      const on = document.documentElement?.classList.contains('intro-on');
      if (on) w.__on ??= performance.now();
      else if (w.__on) w.__off ??= performance.now();
      if (!w.__off) requestAnimationFrame(tick);
    };
    tick();
  });
  await page.goto('/');
  const hint = page.locator('.intro-hint');
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText(info.project.name === 'mobile' ? 'Tap to skip' : 'Press any key to skip');
  await expect(hint).toBeInViewport({ ratio: 1 });
  await expect(canvas(page)).toHaveCount(0, { timeout: 5000 });
  await expect(hint).toHaveCount(0);
  const ms = await page.evaluate(() => {
    const w = window as unknown as { __on: number; __off: number };
    return w.__off - w.__on;
  });
  console.log(`INTRO LENGTH ${info.project.name} ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(2000);
});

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

test('scrolling ends the intro and brings up the page', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.mouse.wheel(0, 200);
  await expect(canvas(page)).toHaveCount(0, { timeout: 500 });
  await nameDone(page, 500);
  await expect(page.locator('html')).toHaveClass(/small/);
  await expect(page.locator('#about p').first()).toBeInViewport({ timeout: 1500 });
});

test('Tab ends the intro and still moves focus', async ({ page }) => {
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(canvas(page)).toHaveCount(0, { timeout: 500 });
  await expect(page.locator('.section-index a:visible').first()).toBeFocused(); // phones hide About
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
  for (const ms of [200, 500, 800, 1000, 1400]) {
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

/** Counts intro canvases ever added, from the first moment of the page. */
async function watchDots(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const w = window as unknown as { __seen: number };
    w.__seen = 0;
    new MutationObserver(() => (w.__seen += document.querySelectorAll('.intro-canvas').length)).observe(document, {
      childList: true,
      subtree: true,
    });
  });
  return () => page.evaluate(() => (window as unknown as { __seen: number }).__seen);
}
const delayFonts = (page: Page, ms: number) =>
  page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue().catch(() => {});
  });

test('an older browser without roundRect still gets the dots', async ({ page }) => {
  await page.addInitScript(() => {
    delete (CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>).roundRect;
  });
  await page.goto('/');
  await expect(canvas(page)).toBeVisible();
  await nameDone(page, 5000);
});

test('if the page script breaks, all the text is shown', async ({ page }) => {
  await page.addInitScript(() => {
    Range.prototype.getBoundingClientRect = () => {
      throw new Error('broken');
    };
  });
  await page.goto('/');
  await nameDone(page, 4000);
  await heroFinal(page, 1000);
  await expect(page.locator('p[data-decode]').last()).toHaveClass(/is-final/);
});

test('a key pressed while fonts load skips the intro and the wait', async ({ page }) => {
  const seen = await watchDots(page);
  await delayFonts(page, 900);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('h1 .name-layer')).toBeAttached();
  await page.keyboard.press('Shift');
  await nameDone(page, 500);
  await page.waitForTimeout(1200);
  expect(await seen()).toBe(0);
});

test('a script arriving after the name came back does not take it away again', async ({ page }) => {
  const seen = await watchDots(page);
  await page.route(/\/src\/main\.ts/, async (route) => {
    await new Promise((r) => setTimeout(r, 3400));
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('h1 .name-layer')).toBeAttached({ timeout: 6000 });
  await nameDone(page, 300);
  await heroFinal(page, 4000);
  expect(await seen()).toBe(0);
});

test('fonts later than the wait skip the dots, which would be the wrong shape', async ({ page }) => {
  const seen = await watchDots(page);
  await delayFonts(page, 2000);
  await page.goto('/', { waitUntil: 'commit' });
  await nameDone(page, 5000);
  expect(await seen()).toBe(0);
});

test('the name copies cleanly while it is being sampled', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.name-letter').nth(3)).toBeAttached({ timeout: 5000 });
  const text = await page.evaluate(() => {
    getSelection()!.selectAllChildren(document.querySelector('h1')!);
    return getSelection()!.toString().trim();
  });
  expect(text).toBe('Charlie Qiu');
});
test('contact links wait for the portrait, then show', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/intro-on/);
  await expect(page.locator('.hero-links')).toHaveCSS('opacity', '0');
  await expect(page.locator('html')).toHaveClass(/intro-on/); // still the portrait's turn
  await expect(page.locator('html')).not.toHaveClass(/intro-on/, { timeout: 5000 });
  await expect(page.locator('.hero-links')).toHaveCSS('opacity', '1');
});
