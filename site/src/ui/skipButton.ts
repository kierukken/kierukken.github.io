import { isSkipped, onSkip, triggerSkip } from '../core/skip.ts';

const LABEL = 'Skip to output';
const DONE = 'Output rendered';

/** Fixed bottom-right "Skip to output" button: renders everything final, then disables itself. */
export function mountSkipButton(root: HTMLElement): void {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'skip-btn';
  // Phones have room for "Skip" only (ui.css); the full label stays for screen readers.
  const rest = document.createElement('span');
  rest.className = 'skip-rest';
  rest.textContent = LABEL.slice('Skip'.length);
  btn.append('Skip', rest);
  const rendered = () => {
    btn.textContent = DONE;
    btn.disabled = true;
  };
  btn.addEventListener('click', () => {
    try {
      triggerSkip();
    } catch {
      /* triggerSkip already logged each subscriber error; the page is still final */
    } finally {
      rendered();
    }
  });
  // Covers a skip fired from elsewhere (and runs at once if skip already happened).
  onSkip(rendered);
  // Right after the section links, so keyboard users reach it before the page's own links.
  const nav = root.querySelector('.section-index');
  if (nav) nav.after(btn);
  else root.append(btn);
}
