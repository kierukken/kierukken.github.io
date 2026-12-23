import { isSkipped, onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { getVelocity } from '../core/scroll.ts';
import type { DecodeParagraph, ParaState } from './paragraph.ts';

export type Geo = {
  /** Relative to the viewport. */
  top: number;
  bottom: number;
  vh: number;
  scrollY: number;
  velocity: number;
};
export type Action = 'start' | 'hurry' | 'complete' | 'none';

/** Text in the first screens is generated in front of the reader; everything below just fades in. */
export const ANIMATED_SCREENS = 2;
/** The next block starts once the one being written is this far along: two at a time, never more. */
export const OVERLAP_AT = 0.5;
/** Scrolling faster than this (px/s) is a flick: what is generating completes. */
export const FLICK_VELOCITY = 3000;
/** A reader who has scrolled a block this far up shouldn't wait for it: it fills in at once. */
export const FILL_LINE = 0.6;
/** A block being written this far up is being read or about to leave: finish it quickly. */
export const HURRY_LINE = 0.3;

/** Pure rules; first match wins. Text never disappears again once written. */
export function decideAction(state: ParaState, g: Geo): Action {
  if (state === 'done') return 'none';
  if (g.bottom < 0) return 'complete';
  if (state === 'generating') {
    if (Math.abs(g.velocity) > FLICK_VELOCITY) return 'complete';
    return g.top < g.vh * HURRY_LINE ? 'hurry' : 'none';
  }
  if (g.scrollY > 0 && g.top < g.vh * FILL_LINE) return 'complete';
  return isAnimated(g) ? 'start' : 'none';
}

const isAnimated = (g: Pick<Geo, 'top' | 'scrollY' | 'vh'>) => g.top + g.scrollY < g.vh * ANIMATED_SCREENS;

/** A speculative line (hero tagline or section heading) as the director sees it. */
export type SpecLike = {
  readonly el: Element;
  readonly state: 'idle' | 'generating' | 'done';
  play(): unknown;
  complete(): void;
};

/** Still being written, or waiting to be. A line's colour settle after its text is final doesn't count. */
const isPending = (l: SpecLike) => l.state !== 'done' && !l.el.hasAttribute('data-text-final');

type Block = { para: DecodeParagraph } | { line: SpecLike };
const elOf = (b: Block): Element => ('para' in b ? b.para.el : b.line.el);

/**
 * Generates the first screens ahead of the reader, two blocks at a time in page order. Below that the
 * text is already there and fades in as it comes on screen.
 */
export function createDirector(
  paras: DecodeParagraph[],
  /** headings: queued with the paragraphs.
   *  hero: played by main.ts in sequence; the queue may start once its last line is being written.
   *  reveals: charts and details; each shows when on screen, once the text above it has started. */
  specs: { headings?: SpecLike[]; hero?: SpecLike[]; reveals?: SpecLike[] } = {},
): {
  update(): void;
  completeAll(): void;
  completeAbove(el: Element): void;
  destroy(): void;
} {
  let finished = false; // skip / reduced motion: everything is final, nothing more to decide
  const headings = specs.headings ?? [];
  const hero = specs.hero ?? [];
  const reveals = specs.reveals ?? [];
  const inOrder = (a: Element, b: Element) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  const blocks: Block[] = [...headings.map((line) => ({ line })), ...paras.map((para) => ({ para }))].sort((a, b) =>
    inOrder(elOf(a), elOf(b)),
  );
  /** Written, but still below the screen: invisible until its fade. */
  let unseen: Element[] = [];

  function update(): void {
    if (finished) return;
    const vh = window.innerHeight;
    const scrollY = window.scrollY;
    const velocity = getVelocity();
    unseen = unseen.filter((el) => {
      if (el.getBoundingClientRect().top >= vh) return true;
      el.classList.replace('fill-wait', 'fill-in');
      return false;
    });
    for (const l of hero) {
      if (l.state !== 'done' && l.el.getBoundingClientRect().bottom < 0) l.complete();
    }
    let writing = hero.filter(isPending).length;
    // Open while the next block may start: the hero is on its last line, and every block before is half written.
    let open = writing === 0 || (writing === 1 && hero[hero.length - 1].state === 'generating');
    let firstIdle: Element | null = null;
    for (const b of blocks) {
      const before = 'para' in b ? b.para.state : b.line.state;
      if (before === 'done') continue;
      const el = elOf(b);
      const r = el.getBoundingClientRect();
      const action = decideAction(before, { top: r.top, bottom: r.bottom, vh, scrollY, velocity });
      if (action === 'complete') {
        ('para' in b ? b.para : b.line).complete();
        if (before === 'idle') el.classList.add('fill-in');
        continue;
      }
      if (action === 'start' && open && writing < 2) {
        if ('para' in b) void b.para.generate('full');
        else void b.line.play();
      } else if (action === 'hurry' && 'para' in b) b.para.hurry();
      if ('para' in b ? b.para.state === 'idle' : b.line.state === 'idle') {
        firstIdle ??= el;
        open = false;
      } else if ('para' in b ? b.para.state !== 'done' : isPending(b.line)) {
        writing++;
        if (!('para' in b) || b.para.progress < OVERLAP_AT) open = false;
      }
    }
    for (const l of reveals) {
      if (l.state !== 'idle') continue;
      const r = l.el.getBoundingClientRect();
      if (r.bottom < 0) l.complete();
      else if (r.top < vh && !(firstIdle && inOrder(firstIdle, l.el) < 0)) void l.play();
    }
  }

  function completeAll(): void {
    finished = true;
    for (const p of paras) if (p.state !== 'done') p.complete();
    for (const l of [...hero, ...headings, ...reveals]) l.complete();
    for (const el of unseen) el.classList.remove('fill-wait');
    unseen = [];
  }

  function completeAbove(el: Element): void {
    const limit = el.getBoundingClientRect().top;
    for (const p of paras) {
      if (p.state !== 'done' && p.el.getBoundingClientRect().top < limit) p.complete();
    }
    for (const l of [...hero, ...headings, ...reveals]) {
      if (l.state !== 'done' && l.el.getBoundingClientRect().top < limit) l.complete();
    }
  }

  const unSkip = onSkip(completeAll);
  const onVisibility = () => {
    if (document.visibilityState === 'visible') update();
  };
  // Scroll/resize can fire many times per frame; read rects at most once per frame.
  let frame = 0;
  const onScroll = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  if (prefersReducedMotion() || isSkipped()) {
    completeAll();
  } else {
    const hash = typeof location !== 'undefined' ? location.hash : '';
    if (hash.length > 1) {
      let target: Element | null = null;
      try {
        target = document.getElementById(decodeURIComponent(hash.slice(1)));
      } catch {
        /* malformed hash */
      }
      if (target) completeAbove(target);
    }
    // Nobody waits for text further down: write it all now and let it fade in when reached.
    const cut = window.innerHeight * ANIMATED_SCREENS - window.scrollY;
    const below = blocks.filter((b) => elOf(b).getBoundingClientRect().top >= cut);
    for (const b of below) {
      const item = 'para' in b ? b.para : b.line;
      if (item.state === 'done') continue;
      item.complete();
      elOf(b).classList.add('fill-wait');
      unseen.push(elOf(b));
    }
    update();
  }

  return {
    update,
    completeAll,
    completeAbove,
    destroy() {
      unSkip();
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    },
  };
}
