import type { Page } from '@playwright/test';

/** Someone who has already seen the intro this session: the page opens at the name. */
export async function returningVisitor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('intro-seen', '1');
    } catch {
      /* about:blank */
    }
  });
}
