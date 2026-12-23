import { expect, type Page } from '@playwright/test';

/** Someone who has already seen the intro this session: the page opens with the slim bar. */
export async function returningVisitor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('intro-seen', '1');
    } catch {
      /* about:blank */
    }
  });
}

/** A first visit stopped at the full header, its lines written: time only moves by page.clock.runFor(). */
export async function fullHeader(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto('/');
  await expect(async () => {
    await page.clock.runFor(50);
    await expect(page.locator('[data-spec="hero-2"]')).toHaveAttribute('data-text-final', { timeout: 20 });
  }).toPass({ timeout: 20000, intervals: [10] });
  await expect(page.locator('html')).not.toHaveClass(/small|intro-on/);
}
