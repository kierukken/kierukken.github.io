import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

test.beforeEach(({ page }) => returningVisitor(page));

const DIR = 'test-results/screens';

async function shoot(page: Page, info: TestInfo, name: string): Promise<void> {
  const base = `${DIR}/${info.project.name}-${name}`;
  await page.screenshot({ path: `${base}.png` });
  await page.screenshot({ path: `${base}-full.png`, fullPage: true });
}

async function fontsReady(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

test('hero mid-animation (t ≈ 1.8 s)', async ({ page }, info) => {
  await page.goto('/');
  await fontsReady(page);
  await page.waitForTimeout(1800);
  await shoot(page, info, 'hero-mid');
});

test('hero done', async ({ page }, info) => {
  await page.goto('/');
  // Budgets are asserted in decode.spec.ts (R9b); here only wait for the settled state to shoot it.
  await expect(page.locator('[data-spec="hero-2"]')).toHaveClass(/is-complete/, { timeout: 6000 });
  await shoot(page, info, 'hero-done');
});

/**
 * Put About's first paragraph below mid-screen (higher up it would just fill in),
 * then reload: the browser restores the position, so no jump reads as a fast flick (which completes).
 */
async function aboutInView(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p = document.querySelector('#about p[data-decode]')!;
    const y = window.scrollY + p.getBoundingClientRect().top - window.innerHeight * 0.7;
    window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
  });
  await page.waitForTimeout(100);
  await page.reload();
  await fontsReady(page);
}

test('About mid-generation (net panel and arcs visible)', async ({ page }, info) => {
  await page.goto('/');
  await fontsReady(page);
  await aboutInView(page);
  await page.waitForFunction(
    () => document.querySelectorAll('#about .decode-layer .tok').length > 14 && !!document.querySelector('#about .decode-layer .tok.is-current'),
  );
  await shoot(page, info, 'about-mid');
});

test('About done', async ({ page }, info) => {
  await page.goto('/');
  await fontsReady(page);
  await aboutInView(page);
  for (const p of await page.locator('#about p[data-decode]').all()) {
    // Blocks only start once on screen, so bring each one up as a reader would.
    await p.evaluate((el) => {
      const d = el.getBoundingClientRect().top - window.innerHeight * 0.6;
      if (d > 0) window.scrollBy({ top: d, behavior: 'instant' });
    });
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!, { timeout: 15000 });
  }
  await expect(page.locator('#about .tok-rej')).toHaveCount(0);
  await page.waitForTimeout(800); // boxes fade out
  await shoot(page, info, 'about-done');
});

test('after skip', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to the finished page' }).click();
  await expect(page.getByRole('button', { name: 'Generate it again' })).toBeVisible();
  await shoot(page, info, 'after-skip');
});

test('frame rate while About generates', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop FPS check');
  await page.goto('/');
  await fontsReady(page);
  await aboutInView(page);
  await page.waitForFunction(() => document.querySelectorAll('#about .decode-layer .tok').length > 0);
  const sample = () =>
    page.evaluate(
      () =>
        new Promise<{ fps: number; worstMs: number; frames: number }>((resolve) => {
          const t: number[] = [];
          const tick = (now: number) => {
            t.push(now);
            if (now - t[0] < 2000) requestAnimationFrame(tick);
            else {
              const d = t.slice(1).map((v, i) => v - t[i]);
              resolve({
                fps: Math.round((d.length / ((t[t.length - 1] - t[0]) / 1000)) * 10) / 10,
                worstMs: Math.round(Math.max(...d) * 10) / 10,
                frames: d.length,
              });
            }
          };
          requestAnimationFrame(tick);
        }),
    );
  const idleScroll = await sample();
  // Second sample while scrolling in small steps (director reads rects on scroll and per frame).
  await page.reload();
  await fontsReady(page);
  await page.waitForFunction(() => document.querySelectorAll('#about .decode-layer .tok').length > 0);
  const scrolling = sample();
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 25);
    await page.waitForTimeout(150);
  }
  const withScroll = await scrolling;
  const result = { generating: idleScroll, generatingWhileScrolling: withScroll };
  await info.attach('fps', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  console.log('FPS', JSON.stringify(result));
  expect(idleScroll.fps).toBeGreaterThan(0);
});
