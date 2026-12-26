import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await returningVisitor(page);
});
test.afterEach(() => expect(errors).toEqual([]));

const show = (page: Page, sel: string) => page.locator(sel).evaluate((e) => e.scrollIntoView({ behavior: 'instant', block: 'center' }));
const open = (page: Page) => page.locator('.card details[open]').evaluateAll((ds) => ds.map((d) => d.closest('.card')!.id));

test('one card opens at a time, by mouse and keyboard, and Escape closes it', async ({ page }) => {
  await page.goto('/?view=output');
  await show(page, '.cards');
  await expect(page.locator('#league-wrapped video')).toBeHidden();
  const title = (await page.locator('#league-wrapped h4').boundingBox())!;
  await page.mouse.click(title.x + 5, title.y + 5); // anywhere on the card
  await expect.poll(() => open(page)).toEqual(['league-wrapped']);
  await expect(page.locator('#league-wrapped video')).toBeVisible();
  await expect(page.locator('.cards')).not.toHaveClass(/is-moving/);
  await page.locator('#steals summary').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => open(page)).toEqual(['steals']);
  await page.keyboard.press('Escape');
  await expect.poll(() => open(page)).toEqual([]);
  await expect(page.locator('#steals summary')).toBeFocused();
  await expect(page.locator('#uw-scavenger .meta a')).toHaveAttribute('href', /uw-scavenger/);
  await page.locator('#uw-scavenger .meta a').click({ trial: true }); // the card's own click area must not cover it
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`opening a card keeps it on the screen (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/?view=output');
    await page.waitForTimeout(600);
    for (const id of ['uw-scavenger', 'league-wrapped', 'steals', 'uw-scavenger']) {
      // The worst case: only the bottom of the cards is showing, with the next heading below.
      await page.locator(`#${id} summary`).evaluate((e) => e.scrollIntoView({ behavior: 'instant', block: 'center' }));
      await page.locator(`#${id} summary`).press('Enter');
      await expect(page.locator('.cards')).not.toHaveClass(/is-moving/);
      const [top, height] = await page.locator(`#${id}`).evaluate((e) => [e.getBoundingClientRect().top, innerHeight]);
      expect(top, id).toBeGreaterThanOrEqual(0);
      expect(top, id).toBeLessThan(height * 0.7);
    }
  });
}

test('quick presses on different cards end on the last one', async ({ page }) => {
  await page.goto('/?view=output');
  await page.evaluate(() => ['uw-scavenger', 'league-wrapped', 'steals'].forEach((id) => document.querySelector<HTMLElement>(`#${id} summary`)!.click()));
  await expect(page.locator('.cards')).not.toHaveClass(/is-moving/);
  await expect.poll(() => open(page)).toEqual(['steals']);
});

for (const path of ['/', '/?view=output']) {
  test(`the ending reads well and looks right (${path})`, async ({ page }, info) => {
    await page.goto(path);
    for (const id of ['uw-scavenger', 'league-wrapped', 'steals']) {
      await show(page, `#${id}`);
      await page.waitForTimeout(700);
      await page.locator(`#${id} summary`).click();
      await expect(page.locator('.cards')).not.toHaveClass(/is-moving/);
      await page.waitForTimeout(500);
      await page.locator('.cards').screenshot({ path: `test-results/screens/${info.project.name}-cards-${id}${path === '/' ? '' : '-light'}.png` });
    }
    for (const id of ['contact', 'flicker', 'lap']) {
      await show(page, `#${id}`);
      await page.waitForTimeout(2500);
      await page.locator(`#${id}`).screenshot({ path: `test-results/screens/${info.project.name}-end-${id}${path === '/' ? '' : '-light'}.png` });
    }
  });
}

test('picking September changes the lengths, the dates and the email', async ({ page }) => {
  await page.goto('/?view=output');
  await page.getByRole('button', { name: '16 months' }).click();
  await expect(page.locator('.coop-result')).toHaveText('May 2027 to Aug 2028 16 months');
  await page.getByRole('button', { name: 'September 2027' }).press('Enter');
  await expect(page.locator('.coop-result')).toHaveText('Sept 2027 to Apr 2028 8 months');
  await expect(page.getByRole('button', { name: '16 months' })).toBeHidden();
  await expect(page.locator('.coop-mail')).toHaveAttribute('href', 'mailto:charlieqiuwork@gmail.com?subject=8-month%20co-op%2C%20Sept%202027%20to%20Apr%202028');
});

test('the race runs, counts its steps and ends on the true sentence', async ({ page }) => {
  await page.goto('/?view=output');
  const button = page.locator('.race button');
  await button.click();
  await expect(page.locator('.race .guess').first()).toBeVisible();
  await expect(button).toHaveText('Race again', { timeout: 15000 });
  await expect(button).toBeFocused();
  await expect(page.locator('.race-steps b')).toHaveText(['16', '4']);
  for (const p of await page.locator('.race-text').all()) await expect(p).toHaveText('What pulled me in was how powerful these models are, and I wanted to know why.');
});

test('a lap is timed section by section and stops at the end', async ({ page }, info) => {
  await page.goto('/?view=output');
  const corner = page.locator('.lap-corner');
  await expect(corner).toBeHidden(); // nothing until the first scroll
  for (const id of ['about', 'research', 'next', 'skills', 'contact']) {
    await page.locator(`#${id}`).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY + 10, behavior: 'instant' }));
    if (id !== 'skills') await page.waitForTimeout(800);
  }
  if (info.project.name === 'desktop') await expect(corner).toBeVisible();
  else await expect(corner).toBeHidden();
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect(page.locator('.lap-total')).toHaveText(/^\d:\d\d\.\d$/);
  await expect(page.locator('.lap tbody tr')).toHaveCount(5);
  await expect(page.locator('.lap td').nth(3)).toHaveText('cut the corner');
  await expect(page.locator('.lap td').nth(1)).toHaveText(/^0:0\d\.\d$/);
  const total = await page.locator('.lap-total').textContent();
  await page.waitForTimeout(500);
  await expect(page.locator('.lap-total')).toHaveText(total!);
});

test('the corner circuit never touches the text', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'wide screens only');
  for (const path of ['/', '/?view=output']) {
    await page.goto(path);
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }));
    for (const width of [1360, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const [right, text] = await page.evaluate(() => [document.querySelector('.lap-corner')!.getBoundingClientRect().right, document.querySelector('.main-col')!.getBoundingClientRect().left]);
      expect(right, `${path} ${width}`).toBeLessThan(text);
    }
  }
});

test('without JavaScript: cards open, the race is finished, the rest stays out of the way', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await page.locator('#steals summary').click();
  await expect(page.locator('#steals dd').first()).toBeVisible();
  await expect(page.locator('.race-steps b')).toHaveText(['16', '4']);
  for (const s of ['.coop', '#lap', '#uw-scavenger .card-pic']) await expect(page.locator(s)).toBeHidden();
});
