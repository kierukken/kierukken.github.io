import { test, expect, type Page } from '@playwright/test';
import { fullHeader, returningVisitor } from './helpers.ts';

const html = (page: Page) => page.locator('html');
const hero = (page: Page) => page.locator('.hero');
const shown = (page: Page) => expect(hero(page)).toHaveCSS('opacity', '1');
const away = (page: Page) => expect(hero(page)).toHaveCSS('opacity', '0');
const jump = (page: Page, y: number) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);

test('after the intro the header becomes a bar and About is written in view, without scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(html(page)).toHaveClass(/small/, { timeout: 8000 });
  await expect(page.locator('.portrait-move')).toHaveCount(0, { timeout: 3000 });
  await expect(page.locator('#about .decode-layer .tok').first()).toBeInViewport({ timeout: 3000 });
  expect((await hero(page).boundingBox())!.height).toBeLessThanOrEqual(72);
  await expect(page.locator('.hero .portrait')).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the bar keeps saying what I am looking for; the full headers say it only once', async ({ page }) => {
  await fullHeader(page);
  const ask = page.locator('.bar-ask');
  await expect(ask).toBeHidden();
  await page.clock.resume();
  await expect(html(page)).toHaveClass(/small/, { timeout: 8000 });
  await expect(ask).toBeInViewport({ ratio: 1 });
  await expect(ask).toContainText('2027 co-op');
  await expect(ask).toHaveCSS('opacity', '1');
  await page.goto('/?view=output');
  await expect(ask).toBeHidden();
});

test('the full header stays for a second after its last word', async ({ page }) => {
  await fullHeader(page);
  await page.clock.runFor(900);
  await expect(html(page)).not.toHaveClass(/small/);
  await page.clock.runFor(100);
  await expect(async () => {
    await page.clock.runFor(100);
    await expect(html(page)).toHaveClass(/small/, { timeout: 50 });
  }).toPass({ timeout: 5000 });
});

test('scrolling fades the bar; the mouse near the top brings it back', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'no mouse');
  await returningVisitor(page);
  await page.goto('/');
  await shown(page);
  await page.mouse.move(600, 500);
  await page.waitForTimeout(400);
  await page.mouse.wheel(0, 700);
  await away(page);
  await expect(page.locator('.section-index')).toHaveCSS('opacity', '0');
  await page.mouse.wheel(0, -100); // with a mouse, scrolling back is not enough
  await page.waitForTimeout(500);
  await away(page);
  await page.mouse.move(600, 60);
  await shown(page);
  await expect(page.locator('.section-index')).toHaveCSS('opacity', '1');
  await page.locator('.hero-links a').first().click({ trial: true });
  await page.mouse.move(600, 500);
  await away(page);
  await jump(page, 0);
  await shown(page);
});

test('without a mouse, scrolling back up brings the bar back', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await returningVisitor(page);
  await page.goto('/');
  await page.waitForTimeout(500);
  await jump(page, 900);
  await away(page);
  await expect(page.locator('.section-index')).toHaveCSS('opacity', '1'); // its own bar, at the bottom
  await jump(page, 850);
  await shown(page);
  await jump(page, 900);
  await away(page);
});

test('Tab reaches the hidden bar and shows it', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  await page.waitForTimeout(500);
  await jump(page, 900);
  await away(page);
  await page.locator('.hero-links a').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('.hero-links a').first()).toBeFocused();
  await shown(page);
});

test('coming back, or following a link to a section, opens with the bar', async ({ page }) => {
  await page.goto('/#research');
  await expect(html(page)).toHaveClass(/small/);
  await page.waitForTimeout(800);
  const top = await page.locator('#research h2').evaluate((h) => h.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(60); // clear of the bar
  expect(top).toBeLessThan(260);
  await returningVisitor(page);
  await page.goto('/?again');
  await expect(html(page)).toHaveClass(/small/);
  await expect(page.locator('.hero h1 .name-layer')).toHaveText('Charlie Qiu');
});

test('a section link pressed on the full header lands on its section', async ({ page }) => {
  await fullHeader(page);
  await page.locator('.section-index a', { hasText: 'Projects' }).click();
  await page.clock.resume();
  await expect(html(page)).toHaveClass(/small/);
  await page.waitForTimeout(1000);
  const top = await page.locator('#next h2').first().evaluate((h) => h.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(60);
  expect(top).toBeLessThan(260);
});

test('pressing a link in the full header does not move it away', async ({ page }) => {
  await fullHeader(page);
  const box = (await page.locator('.hero-links a').nth(1).boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.clock.runFor(100);
  await expect(html(page)).not.toHaveClass(/small/);
  await page.mouse.move(5, 5);
  await page.mouse.up();
});

for (const [when, ms] of [['while the full header holds', 200], ['while it shrinks', 1500]] as const)
  test(`skipping ${when} gives the whole light page`, async ({ page }) => {
    await fullHeader(page);
    await page.clock.runFor(ms);
    await page.clock.resume();
    await page.locator('.skip-btn').click({ force: true });
    await expect(html(page)).toHaveClass(/output/);
    await expect(html(page)).not.toHaveClass(/small|bar-away|sweeping/, { timeout: 5000 });
    await page.waitForTimeout(1500);
    await expect(html(page)).not.toHaveClass(/small/);
    await expect(page.locator('.portrait-move, .is-waiting')).toHaveCount(0);
    expect((await hero(page).boundingBox())!.height).toBeGreaterThan(600);
  });

test('the bar fits at every width, clear of the section links', async ({ page }) => {
  await returningVisitor(page);
  await page.goto('/');
  for (const width of [320, 360, 390, 600, 819, 820, 900, 941, 1000, 1241, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const g = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { side: document.documentElement.scrollWidth - innerWidth, name: r('.hero h1'), ask: r('.bar-ask'), bar: r('.hero'), links: r('.hero-links'), nav: r('.section-index'), btn: r('.hero-links a').height };
    });
    expect(g.side, `${width}`).toBeLessThanOrEqual(0);
    expect(g.links.left, `${width}`).toBeGreaterThan(g.name.right);
    expect(g.links.left, `${width}`).toBeGreaterThan(g.ask.right);
    expect(Math.abs(g.ask.left - g.name.left), `${width}`).toBeLessThan(2);
    expect(g.ask.top, `${width}`).toBeGreaterThanOrEqual(g.name.bottom - 1);
    expect(g.ask.bottom, `${width}`).toBeLessThan(g.bar.bottom);
    if (width >= 820) expect(g.links.right, `${width}`).toBeLessThan(g.nav.left);
    else {
      expect(g.links.right, `${width}`).toBeLessThanOrEqual(width);
      expect(g.btn, `${width}`).toBeGreaterThanOrEqual(44);
    }
  }
});

test('someone who hurried past the intro keeps their place on a reload', async ({ page }) => {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue().catch(() => {});
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('h1 .name-layer')).toBeAttached();
  await page.keyboard.press('Shift'); // before the dots: they never play
  await expect(html(page)).toHaveClass(/small/, { timeout: 8000 });
  await expect(page.locator('.portrait-move')).toHaveCount(0);
  await page.waitForTimeout(500);
  await jump(page, 1500);
  await page.waitForTimeout(300);
  await page.reload();
  await expect(html(page)).toHaveClass(/small/);
  await page.waitForTimeout(1200);
  expect(Math.abs((await page.evaluate(() => scrollY)) - 1500)).toBeLessThan(60);
});

for (const when of ['during the intro', 'while the header holds'] as const)
  test(`a finger swipe ${when} shrinks the header and lands on the bar`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/');
    if (when === 'during the intro') await expect(html(page)).toHaveClass(/intro-on/);
    else await expect(page.locator('[data-spec="hero-2"]')).toHaveAttribute('data-text-final', { timeout: 6000 });
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
    const swipeUp = async () => {
      await touch('touchStart', 650);
      for (let y = 625; y >= 300; y -= 25) await touch('touchMove', y);
      await touch('touchEnd');
    };
    await swipeUp();
    await expect(html(page)).toHaveClass(/small/, { timeout: 500 }); // the swipe did it, not the wait
    await expect(page.locator('.portrait-move')).toHaveCount(0, { timeout: 3000 });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => scrollY)).toBeLessThan(40);
    await shown(page);
    // The next swipe moves the page.
    await swipeUp();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    await away(page);
  });
