import type Lenis from 'lenis';
import { triggerSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { forgetIntro } from '../intro/mode.ts';
import { isSmall } from './topBar.ts';
import { markFacts } from './keyFacts.ts';

/** The page has two looks: the draft (dark, writing itself) and the output (finished, ink on paper). */
const root = document.documentElement;
/** What the reader's place is measured against. */
const ANCHORS = 'h1, h2, h3, h4, .hero-line, p, figure, .skills > div';
/** The slim bar stays on screen, so nothing in it marks a place; nor does text in a closed section. */
const inPage = (e: Element) => (!isSmall() || !!e.closest('.page')) && !e.closest('details:not([open])');
/** Closer to the top than this counts as the top. */
const TOP_PX = 40;
/** A click this soon after a switch is the end of a double-click, not a wish to switch back. */
const SETTLE_MS = 600;
/** localStorage; read by index.html before the first paint. */
const KEY = 'view';

export function isOutput(): boolean {
  return root.classList.contains('output');
}

function remember(output: boolean): void {
  try {
    if (output) localStorage.setItem(KEY, 'output');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
}

/** Finish every piece of text now. */
function finishWriting(): void {
  try {
    triggerSkip();
  } catch {
    /* triggerSkip already logged each subscriber error; the text is still final */
  }
  markFacts();
}

function showOutput(lenis: Lenis | null, onLook: () => void): void {
  // Both looks share the text but not its height, so hold on to what the reader is looking at.
  const el =
    window.scrollY < TOP_PX
      ? undefined
      : [...document.querySelectorAll(ANCHORS)].find((e) => inPage(e) && e.getBoundingClientRect().top > -20);
  const before = el?.getBoundingClientRect().top ?? 0;
  finishWriting();
  root.classList.add('output');
  onLook();
  const goal = el ? window.scrollY + el.getBoundingClientRect().top - before : 0;
  if (lenis) {
    lenis.resize(); // it re-measures on a delay, and would clamp to the old height
    lenis.scrollTo(goal, { immediate: true, force: true });
  } else if (el) {
    window.scrollTo(0, goal);
  }
}

/** How far the dotted edge reaches ahead of the solid part (output.css). */
const DOTS_PX = 190;

/** Run `change` while the new look spreads out from `from` in dots; at once where that isn't possible. */
async function sweep(from: HTMLElement, change: () => void): Promise<void> {
  if (prefersReducedMotion() || !document.startViewTransition) return change();
  const r = from.getBoundingClientRect();
  const x = Math.min(innerWidth, Math.max(0, r.left + r.width / 2));
  const y = Math.min(innerHeight, Math.max(0, r.top + r.height / 2));
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--dots-x', `${x}px`);
  root.style.setProperty('--dots-y', `${y}px`);
  root.style.setProperty('--dots-far', `${far + DOTS_PX}px`);
  const t = document.startViewTransition(() => {
    root.classList.add('sweeping');
    change();
  });
  await t.finished.catch(() => {});
  root.classList.remove('sweeping');
}

/** Writing can't be undone, so start over: sweep to an empty page, then load it from the top. */
async function replay(btn: HTMLElement, lenis: Lenis | null): Promise<void> {
  remember(false);
  forgetIntro();
  await sweep(btn, () => {
    root.classList.remove('output');
    root.classList.add('blank');
    lenis?.stop(); // the empty page must not scroll
    // The browser restores the scroll position on reload, so leave it at the top.
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  });
  window.scrollTo(0, 0); // again, in case a touch or leftover momentum moved it
  history.replaceState(null, '', location.pathname);
  location.reload();
}

/** `onLook` runs as soon as the look has changed, before anything is painted.
 *  The button that turns the draft into the output, and the output back into a fresh draft. */
export function mountView(getLenis: () => Lenis | null, onLook: () => void = () => {}): void {
  if (isOutput()) finishWriting(); // asked for by the link, chosen before, or reduced motion
  if (isOutput() && prefersReducedMotion()) return; // nothing to replay

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'skip-btn';
  const relabel = () => {
    if (isOutput()) {
      btn.textContent = 'Generate it again';
      return;
    }
    // Phones have room for "Skip" only (ui.css); the full label stays for screen readers.
    const rest = document.createElement('span');
    rest.className = 'skip-rest';
    rest.textContent = ' to the finished page';
    btn.replaceChildren('Skip', rest);
  };
  relabel();
  // Tab order follows the screen: in the draft right after the section links, in the output last.
  const place = () => {
    const nav = isOutput() ? null : document.querySelector('.section-index');
    if (nav) nav.after(btn);
    else document.body.append(btn);
  };
  place();

  const showIt = () => {
    showOutput(getLenis(), onLook);
    relabel();
    place();
  };
  let busy = false;
  let settledAt = 0;
  btn.addEventListener('click', () => {
    if (busy || performance.now() < settledAt) return;
    busy = true;
    if (isOutput()) {
      void replay(btn, getLenis());
      return;
    }
    remember(true);
    void sweep(btn, showIt).finally(() => {
      busy = false;
      settledAt = performance.now() + SETTLE_MS;
    });
  });
  // Paper gets the output, but printing isn't choosing it for next time.
  window.addEventListener('beforeprint', () => {
    if (!isOutput()) showIt();
  });
}
