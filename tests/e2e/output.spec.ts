import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

const button = (page: Page) => page.locator('.skip-btn');
const html = (page: Page) => page.locator('html');

/** Press "Skip to the finished page" and wait for the sweep to end. */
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
    // Painted by its own rule on the token itself: not every browser inherits highlight styles.
    const rule = await page.evaluate(() => [...document.styleSheets].flatMap((x) => [...x.cssRules]).flatMap((r) => (r instanceof CSSImportRule ? [...r.styleSheet!.cssRules] : [r])).some((r) => r.cssText.startsWith('.output ::highlight(key-fact)') && r.cssText.includes('rgb(255, 198, 64)')));
    expect(rule).toBe(true);
    for (const s of ['.rail', '.net-strip']) await expect(page.locator(s)).toBeHidden();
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
        w.__el ??= [...document.querySelectorAll('.page :is(h2, h3, h4, p)')].find((e) => e.getBoundingClientRect().top > 0)!;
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

test('a link with ?view=output opens the light page at once, without remembering it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?view=output', { waitUntil: 'commit' });
  await expect(page.locator('.hero')).toBeAttached();
  await expect(html(page)).toHaveClass(/output/);
  await expect(button(page)).toHaveText('Generate it again');
  await expect(page.locator('.intro-canvas')).toHaveCount(0);
  await expect(page.locator('#contact p .decode-layer')).toContainText('2027 co-op');
  expect(await page.evaluate(() => localStorage.getItem('view'))).toBeNull();
  // Replaying leaves the link behind, or it would open finished again.
  const reloaded = page.waitForEvent('load');
  await button(page).evaluate((b: HTMLElement) => b.click());
  await reloaded;
  await expect(html(page)).toHaveClass(/intro-on/);
  expect(await page.evaluate(() => location.search)).toBe('');
  expect(errors).toEqual([]);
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

test.describe('coming back', () => {
  const storedView = (page: Page) => page.evaluate(() => localStorage.getItem('view'));
  const remembered = (page: Page) => page.addInitScript(() => {
    if (location.protocol.startsWith('http') && !sessionStorage.getItem('test-set')) {
      sessionStorage.setItem('test-set', '1'); // once: a replay must be able to clear it
      localStorage.setItem('view', 'output');
    }
  });

  test('the output is remembered, with no dark flash', async ({ page }) => {
    await returningVisitor(page);
    await page.goto('/');
    await readOutput(page);
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/src\/main\.ts/, async (r) => {
      await held;
      await r.continue();
    });
    await page.reload({ waitUntil: 'commit' });
    await expect(page.locator('#contact')).toBeAttached();
    await expect(html(page)).toHaveClass('output'); // and nothing else: the main script has not run
    release();
    await expect(button(page)).toHaveText('Generate it again');
    for (const p of await page.locator('p[data-decode]').all())
      await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
    expect(await page.evaluate(() => CSS.highlights.get('key-fact')?.size)).toBe(5);
    await expect(page.locator('.intro-canvas')).toHaveCount(0);
  });

  test('Generate it again replays everything', async ({ page }) => {
    await remembered(page);
    await page.goto('/#steals');
    await expect(button(page)).toHaveText('Generate it again');
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
    const reloaded = page.waitForEvent('load');
    await button(page).evaluate((b: HTMLElement) => b.click()); // it sits at the page's end on phones
    await reloaded;
    await expect(html(page)).toHaveClass(/intro-on/);
    await expect(html(page)).not.toHaveClass(/output|blank/);
    expect(await page.evaluate(() => [location.pathname + location.hash, scrollY])).toEqual(['/', 0]);
    expect(await storedView(page)).toBeNull();
  });

  test('a deep link opens in the remembered output', async ({ page }) => {
    await remembered(page);
    await page.goto('/#steals');
    await expect(html(page)).toHaveClass(/output/);
    await expect(button(page)).toBeAttached();
    await page.waitForTimeout(600); // fonts and Lenis settle
    await expect(page.locator('#steals h4')).toBeInViewport({ ratio: 1 });
  });

  test('reduced motion gets the output without a button', async ({ browser }) => {
    const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
    await page.goto('/');
    await expect(html(page)).toHaveClass(/output/);
    await expect(page.locator('#about .decode-layer').first()).toContainText('second-year');
    await expect(button(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    expect(await storedView(page)).toBeNull(); // it follows the setting, not a choice
  });

  test('printing from the draft uses the output', async ({ page }, info) => {
    await returningVisitor(page);
    await page.goto('/');
    await expect(button(page)).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({ media: 'print' });
    await expect(html(page)).toHaveClass(/output/);
    await expect(button(page)).toBeHidden();
    for (const p of await page.locator('p[data-decode]').all())
      expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
    expect(await storedView(page)).toBeNull();
    await page.screenshot({ path: `test-results/screens/${info.project.name}-print.png`, fullPage: true });
  });

  test('both buttons work with storage blocked', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      for (const s of ['localStorage', 'sessionStorage'])
        Object.defineProperty(window, s, { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
    });
    await page.goto('/');
    await readOutput(page);
    await page.waitForTimeout(700); // a click right after the switch counts as a double-click
    const reloaded = page.waitForEvent('load');
    await button(page).evaluate((b: HTMLElement) => b.click());
    await reloaded;
    await expect(html(page)).not.toHaveClass(/output|blank/);
    await expect(button(page)).toHaveText('Skip to the finished page');
    expect(errors).toEqual([]);
  });
});

test('the amber line stays on the edge of the light page', async ({ page }) => {
  await returningVisitor(page);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--sweep', '1500ms')));
  await page.goto('/');
  await button(page).click();
  await expect(html(page)).toHaveClass(/sweeping/);
  await page.waitForTimeout(350); // well into the sweep, still moving
  const shot = (await page.screenshot()).toString('base64');
  // Read the left edge, top to bottom: light page, then the line, then the dark draft.
  const gap = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: img.height });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, 1, img.height).data;
    let light = -1;
    let line = -1;
    for (let y = 0; y < img.height; y++) {
      const [r, g, b] = px.slice(y * 4, y * 4 + 3);
      if (r > 200 && b > 200) light = y;
      if (r > 240 && g > 160 && g < 200 && b < 40) line = y;
    }
    return { light, line };
  }, shot);
  expect(gap.light).toBeGreaterThan(0);
  expect(gap.line).toBeGreaterThan(0);
  expect(Math.abs(gap.line - gap.light)).toBeLessThanOrEqual(12);
});

test('paper leaves out the video and keeps the map whole', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  await readOutput(page);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#league-wrapped figure')).toBeHidden();
  await expect(page.locator('.map')).toHaveCSS('break-inside', 'avoid');
  await expect(page.locator('#steals figure')).toBeVisible();
});

test('map labels never collide at in-between widths, in either look', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/#next');
  const hits = () =>
    page.locator('.map').evaluate((m) => {
      const items = [...m.querySelectorAll<HTMLElement>('a, .map-cluster')].map((el) => ({ t: el.textContent, r: el.getBoundingClientRect() }));
      const box = m.getBoundingClientRect();
      return items.flatMap((a, i) => [
        ...(a.r.right > box.right ? [`${a.t} leaves the map`] : []),
        ...items.slice(i + 1).filter((b) => a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 6 && b.r.top < a.r.bottom - 6).map((b) => `${a.t} over ${b.t}`),
      ]);
    });
  for (const look of ['draft', 'output']) {
    if (look === 'output') await readOutput(page);
    for (const width of [375, 820, 900, 1024, 1101, 1200, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await hits(), `${look} at ${width}`).toEqual([]);
    }
  }
});

test('links in the output stay dark when pointed at', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  await readOutput(page);
  for (const link of ['#contact dd a >> nth=0', '#research .meta a', '.hero-links a >> nth=0', '.section-index a >> nth=1']) {
    await page.locator(link).hover();
    await expect(page.locator(link)).toHaveCSS('color', 'rgb(20, 23, 28)');
  }
});

test('in the output the button comes last and covers no text at any width', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  await readOutput(page);
  for (const width of [375, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const y of [0, 1000, 99999]) {
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
      const { btn, list } = await page.evaluate(() => ({
        btn: document.querySelector('.skip-btn')!.getBoundingClientRect().top,
        list: document.querySelector('#contact dl')!.getBoundingClientRect().bottom,
      }));
      expect(btn, `${width} at ${y}`).toBeGreaterThanOrEqual(list);
    }
  }
  // Tab order follows what is on screen: the last contact link, then the button.
  await page.locator('#contact dl a').last().focus();
  await page.keyboard.press('Tab');
  await expect(button(page)).toBeFocused();
});

test('scrolling during the replay sweep still starts from the top with the intro', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'no mouse wheel');
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('test-set')) {
      sessionStorage.setItem('test-set', '1');
      localStorage.setItem('view', 'output');
    }
  });
  await page.goto('/');
  await expect(button(page)).toHaveText('Generate it again');
  await page.waitForTimeout(500);
  const reloaded = page.waitForEvent('load');
  await button(page).evaluate((b: HTMLElement) => b.click());
  await page.mouse.move(400, 400);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(100);
    await page.mouse.wheel(0, 500);
  }
  await reloaded;
  await expect(html(page)).toHaveClass(/intro-on/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('a double-click does not undo itself, even without view transitions', async ({ page }) => {
  await returningVisitor(page);
  await page.addInitScript(() => Object.defineProperty(document, 'startViewTransition', { value: undefined }));
  await page.goto('/');
  await button(page).evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await page.waitForTimeout(100);
  await button(page).evaluate((b: HTMLElement) => b.click());
  await page.waitForTimeout(500);
  await expect(html(page)).toHaveClass(/output/);
  expect(await page.evaluate(() => localStorage.getItem('view'))).toBe('output');
  // A click meant for it still replays.
  const reloaded = page.waitForEvent('load');
  await page.waitForTimeout(300);
  await button(page).evaluate((b: HTMLElement) => b.click());
  await reloaded;
  await expect(html(page)).not.toHaveClass(/output/);
});

/** Contrast of an element's text against the page background (no text sits on anything else). */
const contrast = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const lum = (c: string) => {
      const [r, g, b] = c.match(/[\d.]+/g)!.map((v) => +v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [a, b] = [lum(getComputedStyle(el).color), lum(getComputedStyle(document.body).backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });

for (const path of ['/', '/?view=output']) {
  test(`links are easy to tap and small labels easy to read (${path})`, async ({ page }) => {
    await page.goto(path);
    await expect(html(page)).not.toHaveClass(/intro-on|opening-pending/, { timeout: 6000 });
    const small = await page.locator('a, button, summary, input').evaluateAll((els) =>
      els
        .filter((el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0)
        .map((el) => ({ text: el.textContent!.trim(), h: el.getClientRects()[0].height }))
        .filter((x) => x.h < 24),
    );
    expect(small).toEqual([]);
    for (const s of ['.map-cluster', '.meta', '.group', '.chart-note', '.skills dt']) expect(await contrast(page, s), s).toBeGreaterThanOrEqual(4.5);
  });
}
