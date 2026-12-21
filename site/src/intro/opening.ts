import { onSkip } from '../core/skip.ts';
import type { OpeningMode } from './mode.ts';
import type { NameSampler } from './nameSampler.ts';
import { OPENING, nameDurationMs } from './timing.ts';

/** The dot renderer. Times are ms since the opening began. */
export interface Dots {
  draw(ms: number): void;
  /** Letter `i` is being sampled as real type: fade its dots, so guesses don't pile up on them. */
  resolveLetter(i: number, ms: number): void;
  destroy(): void;
}

/** How long a letter's dots take to give way to the glyph. */
export const RESOLVE_MS = 160;

/** Things only a person does; any of them means "get on with it". */
export const GESTURES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
const INPUTS = [...GESTURES, 'scroll', 'resize'] as const;

/**
 * Runs dots → letters → hero cue. Any input, skip or hiding the tab finishes all of it at once;
 * without WebGL it starts at the letters.
 */
export function playOpening(o: {
  mode: OpeningMode;
  name: Pick<NameSampler, 'letters' | 'play' | 'complete' | 'onSample'>;
  makeDots: (onLost: () => void) => Dots | null;
}): { heroCue: Promise<void>; finish(): void } {
  const root = document.documentElement.classList;
  root.remove('opening-pending'); // the name layer decides what shows from here
  if (o.mode === 'none') {
    o.name.complete();
    return { heroCue: Promise.resolve(), finish() {} };
  }

  let cue!: () => void;
  const heroCue = new Promise<void>((r) => (cue = r));
  const timers = new Set<number>();
  let t0 = performance.now();
  let dots: Dots | null = null;
  let raf = 0;
  let over = false;

  const at = (ms: number, fn: () => void) => timers.add(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
  };
  const dropDots = () => {
    cancelAnimationFrame(raf);
    dots?.destroy();
    dots = null;
    root.remove('intro-on');
  };
  /** Input no longer matters: everything has run, or was finished early. */
  const close = () => {
    over = true;
    clearTimers();
    dropDots();
    for (const e of INPUTS) window.removeEventListener(e, finish);
    document.removeEventListener('visibilitychange', onHide);
    unSkip();
    cue();
  };
  function finish(): void {
    if (over) return;
    close();
    o.name.complete();
  }
  function onHide(): void {
    if (document.hidden) finish();
  }
  const letters = (delay: number) => {
    const end = delay + nameDurationMs(o.name.letters.length);
    if (delay === 0) void o.name.play();
    else at(delay, () => void o.name.play());
    at(end - OPENING.heroLeadMs, cue);
    at(end + RESOLVE_MS, close);
  };

  let unSkip = () => {};
  for (const e of INPUTS) window.addEventListener(e, finish, { passive: true });
  document.addEventListener('visibilitychange', onHide);

  if (o.mode === 'full') {
    const onLost = () => {
      if (over || !dots) return;
      const lettersStarted = performance.now() - t0 >= OPENING.nameAtMs;
      dropDots();
      if (lettersStarted) return;
      clearTimers();
      letters(0);
    };
    try {
      dots = o.makeDots(onLost);
    } catch (e) {
      console.error(e); // the dots are a bonus: carry on with the letters
    }
    t0 = performance.now(); // building the dots takes a while on big screens; don't skip steps for it
  }
  if (dots) {
    root.add('intro-on');
    o.name.onSample((i) => dots?.resolveLetter(i, performance.now() - t0));
    const tick = () => {
      dots?.draw(performance.now() - t0);
      raf = requestAnimationFrame(tick);
    };
    tick();
    letters(OPENING.nameAtMs);
  } else {
    letters(0);
  }
  unSkip = onSkip(finish);
  return { heroCue, finish };
}
