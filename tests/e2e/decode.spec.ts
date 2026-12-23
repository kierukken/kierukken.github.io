import { test, expect, type Page } from '@playwright/test';
import { returningVisitor } from './helpers.ts';

// The intro has its own tests (intro.spec.ts); everything here starts at the name.
test.beforeEach(({ page }) => returningVisitor(page));

const ABOUT = "I'm a second-year Computer Science student";
/** Scroll (as a reader would, not a flick) until the element's top is `frac` down the viewport. */
async function scrollToFrac(page: Page, selector: string, frac: number): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const d = await page.locator(selector).first().evaluate((el, f) => el.getBoundingClientRect().top - innerHeight * f, frac);
    if (Math.abs(d) < 4) return;
    const moved = await page.evaluate((dy) => {
      const y = scrollY;
      scrollBy({ top: dy, behavior: 'instant' });
      return scrollY !== y;
    }, Math.max(-30, Math.min(30, d)));
    if (!moved) return; // end of the page
    await page.waitForTimeout(16);
  }
}
/** Make the page as long as the finished site will be. */
const lengthen = (page: Page) =>
  page.evaluate(() => {
    const d = document.createElement('div');
    d.style.height = '5000px';
    document.querySelector('.main-col')!.append(d);
  });

test('About is written without scrolling and ends with exact text', async ({ page }) => {
  await page.goto('/');
  const layer = page.locator('#about p[data-decode] .decode-layer').first();
  await expect(layer).toContainText(ABOUT, { timeout: 12000 });
  // Hero, heading, then one paragraph after another (~5 s each incl. a struck draft's linger).
  const [first, second] = await page.locator('#about p[data-decode]').all();
  const exact = async (p: typeof first) =>
    expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!, { timeout: 12000 });
  await exact(first);
  await exact(second);
  await expect(page.locator('#about .tok-rej')).toHaveCount(0);
});
test('skip renders everything final at once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to the finished page' }).click();
  await expect(page.locator('html')).toHaveClass(/output/, { timeout: 1000 }); // the text is final when the page turns light
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
  await expect(page.locator('.tok-rej')).toHaveCount(0);
  await expect(page.locator('[data-spec="hero-1"] .spec-layer')).toHaveText('I did ML research on mislabeled data.');
});
test('reduced motion shows final content on load', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await expect(page.locator('#next p[data-decode] .decode-layer').first()).toContainText("Here's what I've built");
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
  await lengthen(page);
  await page.waitForTimeout(500); // Lenis re-measures the page on a 250 ms debounce
  await page.mouse.wheel(0, 6000);
  await page.waitForFunction(() => document.querySelector('#about')!.getBoundingClientRect().bottom < 0, null, { timeout: 5000 });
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
  await expect(page.locator('.decode-layer .tok-rej').first()).toBeAttached({ timeout: 15000 });
  await page.getByRole('button', { name: 'Skip to the finished page' }).click();
  await expect(page.locator('.tok-rej')).toHaveCount(0);
  await expect(page.locator('.spec-tok.is-struck')).toHaveCount(0);
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
  await expect(page.getByRole('button', { name: 'Generate it again' })).toBeVisible();
});
test('section index and skip are reachable by keyboard with an amber focus ring', async ({ page }, info) => {
  // Phones show the links that matter most.
  const links = info.project.name === 'mobile' ? ['Research', 'Projects', 'Contact'] : ['About', 'Research', 'Projects', 'Skills', 'Contact'];
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Skip to the finished page' })).toBeVisible();
  const order: string[] = [];
  for (let i = 0; i <= links.length; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement?.textContent ?? ''));
  }
  expect(order).toEqual([...links, 'Skip to the finished page']);
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!);
    return `${s.outlineStyle} ${s.outlineColor}`;
  });
  expect(ring).toBe('solid rgb(255, 176, 0)');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Generate it again' })).toBeVisible();
});
const HERO_FINAL = ['I did ML research on mislabeled data.', 'CS at Western · looking for a 2027 co-op.'];
const LEFTOVER = '.hero .is-struck, .hero .is-draft, .hero .spec-ghosts, .hero .is-dissolving';

/** Hero text final (data-text-final, exact text, no leftovers) within 4500 ms of navigation, the
 *  name's letters included; is-complete (after the colour settle) within 5500 ms. */
async function heroBudget(page: Page, label: string): Promise<void> {
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.locator('[data-spec="hero-2"][data-text-final]')).toBeAttached({ timeout: 4500 });
  const textFinal = Date.now() - t0;
  await expect(page.locator('[data-spec="hero-1"][data-text-final]')).toBeAttached({ timeout: 1 });
  for (const [i, text] of HERO_FINAL.entries())
    expect(await page.locator(`[data-spec="hero-${i + 1}"] .spec-layer`).textContent()).toBe(text);
  expect(await page.locator(LEFTOVER).count()).toBe(0);
  await expect(page.locator('[data-spec="hero-2"]')).toHaveClass(/is-complete/, { timeout: 5500 - (Date.now() - t0) });
  const complete = Date.now() - t0;
  console.log(`HERO ${label}: text-final ${textFinal} ms, is-complete ${complete} ms`);
  expect(textFinal).toBeLessThanOrEqual(4500);
  expect(complete).toBeLessThanOrEqual(5500);
}

test('hero text is final within 4500 ms of navigation on a return visit', async ({ page }, info) => {
  await heroBudget(page, `${info.project.name} normal fonts`);
});

test('hero text is final within 4500 ms of navigation on a return visit even when webfonts are slow', async ({ page }, info) => {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await heroBudget(page, `${info.project.name} fonts +600 ms`);
});

// Final review #3: a section's heading starts no later than its paragraphs (same start line).
test('the About heading has text whenever its first paragraph has tokens', async ({ page }) => {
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
  await page.waitForFunction(() => (window as unknown as { __paraSeen: boolean }).__paraSeen, null, { timeout: 12000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __headingLate: number }).__headingLate)).toBe(0);
});

// Final review #2: finished text can be selected with the mouse; Ctrl+A copies each paragraph once.
test('drag-selecting a finished paragraph selects its text; select-all has each paragraph once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to the finished page' }).click();
  await expect(page.locator('html')).toHaveClass(/output/);
  await expect(page.locator('html')).not.toHaveClass(/sweeping/, { timeout: 5000 });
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
  await dragSpec('hero-1', 'I did ML research on mislabeled data.');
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
  for (const text of ['I did ML research on mislabeled data.', 'Selected projects'])
    expect(all.split(text).length - 1).toBe(1);
});

test('the first two screens are written ahead, two blocks at a time, without scrolling', async ({ page }, info) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __max: number };
    w.__max = 0;
    const tick = () => {
      const busy = [...document.querySelectorAll('p[data-decode]')].filter((p) => p.querySelector('.decode-layer .tok') && !p.matches('.is-final'));
      w.__max = Math.max(w.__max, busy.length);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto('/');
  const animated = page.locator('p[data-decode]:not(.fill-wait)');
  await expect(page.locator('p.fill-wait').first()).toBeAttached({ timeout: 5000 });
  const t0 = Date.now();
  // Phones fit fewer.
  expect(await animated.count()).toBeGreaterThanOrEqual(info.project.name === 'mobile' ? 3 : 5);
  for (const p of await animated.all()) await expect(p).toHaveClass(/is-final/, { timeout: 20000 });
  console.log(`AHEAD ${info.project.name}: ${await animated.count()} paragraphs in ${Date.now() - t0} ms`);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __max: number }).__max)).toBe(2);
});
for (const [pace, px] of [['reading', 5], ['hurrying', 30]] as const)
  test(`scrolling (${pace}): the first screens are always written, in order, never popped in`, async ({ page }, info) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      type Row = { start: number; end: number; prevShare: number; seen: boolean; blank: number };
      const rows: Row[] = [];
      (window as unknown as { __rows: Row[] }).__rows = rows;
      let last = 0;
      const tick = (now: number) => {
        const paras = [...document.querySelectorAll('p[data-decode]:not(.fill-wait):not(.fill-in)')];
        const share = (p: Element) => p.matches('.is-final') ? 1 : p.querySelectorAll('.decode-layer .tok').length / (p.querySelectorAll('.decode-sizer .tok').length || 1);
        if (document.querySelector('p.fill-wait, p.fill-in'))
          paras.forEach((p, i) => {
            const r = p.getBoundingClientRect();
            const on = r.bottom > 0 && r.top < innerHeight;
            const s = share(p);
            const row = (rows[i] ??= { start: 0, end: 0, prevShare: 1, seen: false, blank: 0 });
            if (s > 0 && !row.start) {
              row.start = now;
              row.seen = on;
              row.prevShare = i ? share(paras[i - 1]) : 1;
            }
            if (s === 1 && !row.end) { row.end = now; row.seen &&= on; }
            if (s === 0 && r.top > 0 && r.top < innerHeight * 0.6 && scrollY > 0) row.blank += now - last;
          });
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto('/');
    await expect(page.locator('p.fill-wait').first()).toBeAttached({ timeout: 5000 });
    await page.waitForTimeout(pace === 'reading' ? 4000 : 0);
    await page.evaluate((step) => new Promise<void>((done) => {
      const go = () => {
        const y = scrollY;
        scrollBy({ top: step, behavior: 'instant' });
        if (scrollY === y) done();
        else setTimeout(go, 16);
      };
      go();
    }), px);
    const rows = await page.evaluate(() => (window as unknown as { __rows: { start: number; end: number; prevShare: number; seen: boolean; blank: number }[] }).__rows);
    console.log(`SCROLL ${info.project.name} ${pace}: ` + rows.map((r) => `${Math.round(r.end - r.start)}ms${r.seen ? '' : ' off'} blank ${Math.round(r.blank)}`).join(' | '));
    for (const r of rows) {
      if (r.seen) expect(r.end - r.start).toBeGreaterThan(300); // written, not popped in
      expect(r.prevShare).toBeGreaterThanOrEqual(0.5);
      expect(r.blank).toBeLessThan(2500);
    }
    await expect(page.locator('.fill-wait, .reveal.is-waiting')).toHaveCount(0);
    for (const p of await page.locator('p[data-decode]').all()) await expect(p).toHaveClass(/is-final/);
  });

test('the net stays beside the reader all the way down a long page', async ({ page }, info) => {
  await page.goto('/');
  await lengthen(page);
  const net = page.locator(info.project.name === 'desktop' ? '.net-panel' : '.net-strip');
  for (const y of [0, 1500, 3000, 4500]) {
    await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
    await expect(net).toBeInViewport({ ratio: 1 });
  }
});

test('research: the chart appears when reached and shows the real numbers', async ({ page }) => {
  await page.goto('/');
  const chart = page.locator('#research figure');
  await expect(chart).toHaveClass(/is-waiting/);
  await scrollToFrac(page, '#research figure', 0.2);
  await expect(chart).toHaveClass(/is-complete/, { timeout: 3000 });
  await page.waitForTimeout(600); // colours settle
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-research.png` });
  const rows = await chart.locator('tr').evaluateAll((trs) =>
    trs.map((tr) => ({
      text: tr.querySelector('td')!.textContent!,
      // The bar slides along its track, so its length is what shows of it.
      w: tr.querySelector('.bar')!.getBoundingClientRect().right - tr.querySelector('.track')!.getBoundingClientRect().left,
    })),
  );
  expect(rows).toHaveLength(10);
  // Bars are drawn to scale from zero.
  for (const r of rows) expect(r.w / rows[0].w).toBeCloseTo(parseInt(r.text) / 38, 1);
});
test('the fixed buttons never overlap and the page never scrolls sideways', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 360, height: 740 }); // smallest common phone
  await page.goto('/');
  const nav = (await page.locator('.section-index').boundingBox())!;
  const skip = (await page.locator('.skip-btn').boundingBox())!;
  expect(nav.x + nav.width <= skip.x || nav.y + nav.height <= skip.y).toBe(true);
  await page.locator('.skip-btn').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('project map: every point leads to its project, and no labels collide or leave the map', async ({ page }, info) => {
  await page.goto('/');
  await page.locator('.skip-btn').click();
  const map = page.locator('.map');
  await map.scrollIntoViewIfNeeded();
  const problems = await map.evaluate((m) => {
    const box = m.getBoundingClientRect();
    const out: string[] = [];
    const items = [...m.querySelectorAll<HTMLElement>('a, .map-cluster')].map((el) => ({ el, r: el.getBoundingClientRect() }));
    for (const { el, r } of items) {
      if (r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom) out.push(`${el.textContent} leaves the map`);
      if (el.matches('a') && !document.querySelector(el.getAttribute('href')!)) out.push(`${el.textContent} leads nowhere`);
    }
    items.forEach((a, i) =>
      items.slice(i + 1).forEach((b) => {
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 6 && b.r.top < a.r.bottom - 6) out.push(`${a.el.textContent} over ${b.el.textContent}`);
      }),
    );
    return out;
  });
  expect(problems).toEqual([]);
  await map.screenshot({ path: `test-results/screens/${info.project.name}-map.png` });
  await page.locator('#steals').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('#steals img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1386);
});
test('picking a point on the map jumps there and that project is ready', async ({ page }) => {
  await page.goto('/#next');
  await expect(page.locator('.map')).toHaveClass(/is-complete/, { timeout: 5000 });
  await page.locator('.map a', { hasText: 'Steals' }).click();
  await expect(page.locator('#steals p[data-decode]')).toHaveClass(/is-final/, { timeout: 1000 });
  await expect(page.locator('#steals h4')).toBeInViewport();
});

test('skills: listed in full', async ({ page }, info) => {
  await page.goto('/');
  await page.locator('.skip-btn').click();
  await expect(page.locator('#skills dt')).toHaveCount(5);
  await page.locator('#skills').scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-skills.png` });
});

test('contact: every way to reach me works, and the resume downloads', async ({ page }, info) => {
  await page.goto('/');
  await page.locator('.skip-btn').click();
  const hrefs = await page.locator('#contact dl a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.slice(0, 3)).toEqual(['mailto:charlieqiuwork@gmail.com', 'https://www.linkedin.com/in/charlieqiu1/', 'https://github.com/kierukken']);
  const pdf = await page.request.get(hrefs[3]!);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-contact.png` });
  await page.evaluate(() => scrollTo({ top: document.querySelector('#education')!.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-education.png` });
});

test('contact links are on the first screen without waiting for the writing', async ({ page }, info) => {
  await page.goto('/');
  const links = page.locator('.hero-links a');
  await expect(links).toHaveText(['Email me', 'Résumé', 'GitHub', 'LinkedIn']);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual([
    'mailto:charlieqiuwork@gmail.com',
    '/Charlie_Qiu_Resume.pdf',
    'https://github.com/kierukken',
    'https://www.linkedin.com/in/charlieqiu1/',
  ]);
  // The slim bar on phones has room for the two that matter most; the rest are under Contact.
  const inBar = info.project.name === 'mobile' ? links.nth(1) : links.last();
  await expect(inBar).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.hero-links')).toHaveCSS('opacity', '1');
});
