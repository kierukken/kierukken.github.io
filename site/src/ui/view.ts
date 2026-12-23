import type Lenis from 'lenis';
import { triggerSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { markFacts } from './keyFacts.ts';

/** The page has two looks: the draft (dark, writing itself) and the output (finished, ink on paper). */
const root = document.documentElement;
/** What the reader's place is measured against. */
const ANCHORS = 'h1, h2, h3, h4, .hero-line, p, figure, .skills > div';
/** Closer to the top than this counts as the top. */
const TOP_PX = 40;

export function isOutput(): boolean {
  return root.classList.contains('output');
}

function showOutput(lenis: Lenis | null): void {
  // Both looks share the text but not its height, so hold on to what the reader is looking at.
  const el =
    window.scrollY < TOP_PX
      ? undefined
      : [...document.querySelectorAll(ANCHORS)].find((e) => e.getBoundingClientRect().top > -20);
  const before = el?.getBoundingClientRect().top ?? 0;
  try {
    triggerSkip();
  } catch {
    /* triggerSkip already logged each subscriber error; the text is still final */
  }
  root.classList.add('output');
  markFacts();
  const goal = el ? window.scrollY + el.getBoundingClientRect().top - before : 0;
  if (lenis) {
    lenis.resize(); // it re-measures on a delay, and would clamp to the old height
    lenis.scrollTo(goal, { immediate: true, force: true });
  } else if (el) {
    window.scrollTo(0, goal);
  }
}

/** Run `change` behind the verifier line sweeping down the page; at once where that isn't possible. */
async function sweep(change: () => void): Promise<void> {
  if (prefersReducedMotion() || !document.startViewTransition) return change();
  const t = document.startViewTransition(() => {
    root.classList.add('sweeping');
    change();
  });
  await t.finished.catch(() => {});
  root.classList.remove('sweeping');
}

/** Fixed button that turns the draft into the output. */
export function mountView(getLenis: () => Lenis | null): void {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'skip-btn';
  const relabel = () => {
    if (isOutput()) {
      btn.textContent = 'Generate it again';
      return;
    }
    // Phones have room for "Output" only (output.css); the full label stays for screen readers.
    const rest = document.createElement('span');
    rest.className = 'skip-rest';
    rest.textContent = 'Read the ';
    const word = document.createElement('span');
    word.className = 'skip-word';
    word.textContent = 'output';
    btn.replaceChildren(rest, word);
  };
  relabel();
  const scan = document.createElement('div');
  scan.className = 'scan';
  scan.setAttribute('aria-hidden', 'true');
  document.body.append(scan);
  // Right after the section links, so keyboard users reach it before the page's own links.
  const nav = document.querySelector('.section-index');
  if (nav) nav.after(btn);
  else document.body.append(btn);

  let busy = false;
  btn.addEventListener('click', () => {
    if (busy || isOutput()) return;
    busy = true;
    void sweep(() => {
      showOutput(getLenis());
      relabel();
    }).finally(() => (busy = false));
  });
}
