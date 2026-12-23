import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

test.beforeEach(({ page }) => returningVisitor(page));

const PUBLISHED = ['38%', '33%', '31%', '31%', '28%', '27%', '23%', '22%', '21%', '18%'];
const LOOSEST = ['47%', '42%', '39%', '41%', '36%', '34%', '29%', '26%', '27%', '22%'];
const SUREST = ['29%', '23%', '22%', '22%', '19%', '20%', '17%', '17%', '16%', '14%'];
/** The data itself, not the module that names it in development. */
const DATA = /label-lab[^?/]*\.bin$/;
const slider = (page: Page) => page.getByRole('slider', { name: 'How sure must the model be to flag a label?' });
const shares = (page: Page) => page.locator('#label-lab .pct');
const state = (page: Page) => page.locator('.lab-state p');
async function open(page: Page, path = '/?view=output'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  await slider(page).scrollIntoViewIfNeeded();
  await expect(state(page)).toHaveText('Published result');
  return errors;
}

for (const path of ['/', '/?view=output']) {
  test(`the slider re-runs the analysis and Reset returns to the published result (${path})`, async ({ page }, info) => {
    const errors = await open(page, path);
    await expect(shares(page)).toHaveText(PUBLISHED);
    await expect(page.locator('#label-lab')).toHaveClass(/is-complete/, { timeout: 15000 });
    const look = path === '/' ? 'draft' : 'output';
    await page.locator('#label-lab').screenshot({ path: `test-results/screens/${info.project.name}-lab-${look}-published.png` });
    await slider(page).focus();
    await page.keyboard.press('Home');
    await expect(shares(page)).toHaveText(LOOSEST);
    await expect(state(page)).toHaveText('Exploring: 15 points less sure, 5,447 posts flagged');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', /15 points less sure/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.locator('#label-lab').screenshot({ path: `test-results/screens/${info.project.name}-lab-${look}-less.png` });
    await page.keyboard.press('End');
    await expect(shares(page)).toHaveText(SUREST);
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(shares(page)).toHaveText(PUBLISHED);
    await expect(state(page)).toHaveText('Published result');
    await expect(slider(page)).toBeFocused();
    expect(errors).toEqual([]);
  });
}

test('bars are as long as their numbers say, and mark the published result', async ({ page }) => {
  await open(page);
  await expect(page.locator('#label-lab')).toHaveClass(/is-complete/);
  await slider(page).focus();
  await page.keyboard.press('Home');
  await expect(shares(page).first()).toHaveText('47%');
  const drawn = await page.locator('#label-lab .track').evaluateAll((els) =>
    els.map((t) => {
      const track = t.getBoundingClientRect();
      return Math.round((50 * (t.querySelector('.bar')!.getBoundingClientRect().right - track.left)) / track.width);
    }),
  );
  expect(drawn.map((v) => `${v}%`)).toEqual(LOOSEST);
  expect(await page.locator('#label-lab .track').first().evaluate((t) => getComputedStyle(t, '::after').width)).toBe('2px');
});

test('clicking or tapping along the slider moves the bars', async ({ page }, info) => {
  await open(page);
  const box = (await slider(page).boundingBox())!;
  const [x, y] = [box.x + box.width - 3, box.y + box.height / 2];
  if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(shares(page)).toHaveText(SUREST);
});

test('if the data does not load, the published result stays and says so', async ({ page }) => {
  await page.route(DATA, (r) => r.abort());
  await page.goto('/?view=output');
  await slider(page).scrollIntoViewIfNeeded();
  await expect(state(page)).toHaveText("The live version didn't load. This is the published result.");
  await expect(slider(page)).toBeDisabled();
  await expect(shares(page)).toHaveText(PUBLISHED);
});

test('moving the slider before the data arrives applies once it does', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(DATA, async (r) => {
    await held;
    await r.continue();
  });
  await page.goto('/?view=output');
  await slider(page).focus();
  await page.keyboard.press('End');
  await expect(state(page)).toHaveText('Loading the predictions…');
  await expect(shares(page)).toHaveText(PUBLISHED);
  release();
  await expect(shares(page)).toHaveText(SUREST);
});

test('the data is not fetched until the chart is near, and the chart works without scripts', async ({ page, browser, baseURL }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('label-lab') && asked.push(r.url()));
  // A first visit: the intro has the network to itself. Later the page opens closer to the chart.
  await page.addInitScript(() => sessionStorage.removeItem('intro-seen'));
  await page.goto('/');
  await page.waitForTimeout(1000);
  expect(asked.filter((u) => DATA.test(u))).toEqual([]);
  const plain = await (await browser.newContext({ javaScriptEnabled: false, baseURL })).newPage();
  await plain.goto('/');
  await expect(plain.locator('#label-lab .pct')).toHaveText(PUBLISHED);
  await expect(plain.locator('.lab')).toHaveCount(0);
});

test('dragging keeps up with the screen', async ({ page }, info) => {
  await open(page);
  const r = await slider(page).evaluate(async (el: HTMLInputElement) => {
    const gaps: number[] = [];
    let last = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < 90; i++) {
      el.value = String((i % 31) - 15);
      el.dispatchEvent(new Event('input'));
      const now = await new Promise<number>(requestAnimationFrame);
      gaps.push(now - last);
      last = now;
    }
    return { fps: Math.round(1000 / (gaps.reduce((a, b) => a + b) / gaps.length)), worstMs: Math.round(Math.max(...gaps)) };
  });
  console.log(`LAB FPS ${info.project.name} ${JSON.stringify(r)}`);
  expect(r.fps).toBeGreaterThanOrEqual(45);
});
