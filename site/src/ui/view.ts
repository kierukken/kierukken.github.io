import type Lenis from 'lenis';
import { triggerSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { forgetIntro } from '../intro/mode.ts';
import { markFacts } from './keyFacts.ts';

/** The page has two looks: the draft (dark, writing itself) and the output (finished, ink on paper). */
const root = document.documentElement;
/** What the reader's place is measured against. */
const ANCHORS = 'h1, h2, h3, h4, .hero-line, p, figure, .skills > div';
/** Closer to the top than this counts as the top. */
const TOP_PX = 40;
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

function showOutput(lenis: Lenis | null): void {
  // Both looks share the text but not its height, so hold on to what the reader is looking at.
  const el =
    window.scrollY < TOP_PX
      ? undefined
      : [...document.querySelectorAll(ANCHORS)].find((e) => e.getBoundingClientRect().top > -20);
  const before = el?.getBoundingClientRect().top ?? 0;
  finishWriting();
  root.classList.add('output');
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

/** Writing can't be undone, so start over: sweep to an empty page, then load it from the top. */
async function replay(lenis: Lenis | null): Promise<void> {
  remember(false);
  forgetIntro();
  await sweep(() => {
    root.classList.remove('output');
    root.classList.add('blank');
    // The browser restores the scroll position on reload, so leave it at the top.
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  });
  history.replaceState(null, '', location.pathname);
  location.reload();
}

/** The button that turns the draft into the output, and the output back into a fresh draft. */
export function mountView(getLenis: () => Lenis | null): void {
  if (isOutput()) finishWriting(); // chosen before, or reduced motion
  if (isOutput() && prefersReducedMotion()) return; // nothing to replay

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
    if (busy) return;
    busy = true;
    if (isOutput()) {
      void replay(getLenis());
      return;
    }
    remember(true);
    void sweep(() => {
      showOutput(getLenis());
      relabel();
    }).finally(() => (busy = false));
  });
  // Paper gets the output, but printing isn't choosing it for next time.
  window.addEventListener('beforeprint', () => {
    if (isOutput()) return;
    showOutput(getLenis());
    relabel();
  });
}
