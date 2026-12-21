import { isSkipped, onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { getVelocity } from '../core/scroll.ts';
import type { DecodeParagraph, ParaState } from './paragraph.ts';

export type Geo = {
  top: number;
  bottom: number;
  vh: number;
  velocity: number;
  /** The page can't scroll any further down. */
  atEnd?: boolean;
};
export type Action = 'start-full' | 'start-fast' | 'hurry' | 'complete' | 'rewind' | 'none';

/** Dead-band (px/s): upward drift slower than this never rewinds. */
export const REWIND_VELOCITY = -60;
/** Scrolling faster than this (px/s) is a flick: nothing starts, and what is generating completes. */
export const FLICK_VELOCITY = 3000;
/** A block starts (and regenerates) once its top is this far down the viewport: properly on screen. */
export const START_LINE = 0.8;
/** Rewind only once off-screen by a margin: visible text never disappears, and it never alternates with a start. */
export const REWIND_LINE = 1.1;
/** A block whose top is above this is about to leave the screen: finish it quickly. */
export const HURRY_LINE = 0.1;

/** Pure scroll rules; first match wins. */
export function decideAction(state: ParaState, g: Geo): Action {
  if ((state === 'idle' || state === 'rewound' || state === 'generating') && g.bottom < 0) {
    return 'complete';
  }
  const flick = Math.abs(g.velocity) > FLICK_VELOCITY;
  if (state === 'generating' && flick) return 'complete';
  if (state === 'generating' && g.top < g.vh * HURRY_LINE) return 'hurry';
  // At the end of the page the last blocks can't scroll up to the start line: visible is enough.
  const reached = !flick && g.top < g.vh * (g.atEnd ? 1 : START_LINE);
  if (state === 'idle' && reached) return 'start-full';
  // Regenerate only when not scrolling up: the reader is coming back down to it.
  if (state === 'rewound' && reached && g.velocity >= 0) return 'start-fast';
  if (state === 'done' && g.top > g.vh * REWIND_LINE && g.velocity < REWIND_VELOCITY) {
    return 'rewind';
  }
  return 'none';
}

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
 * Generates the page one block at a time, in page order: hero, then each heading and paragraph once
 * the reader reaches it and the block before it has finished.
 */
export function createDirector(
  paras: DecodeParagraph[],
  /** headings: queued with the paragraphs, completed when scrolled past.
   *  hero: played by main.ts in sequence; the director only completes them (scrolled past, deep link,
   *  skip) and holds the queue until they are written. */
  specs: { headings?: SpecLike[]; hero?: SpecLike[] } = {},
): {
  update(): void;
  completeAll(): void;
  completeAbove(el: Element): void;
  destroy(): void;
} {
  let finished = false; // skip / reduced motion: everything is final, nothing more to decide
  const headings = specs.headings ?? [];
  const hero = specs.hero ?? [];
  const blocks: Block[] = [...headings.map((line) => ({ line })), ...paras.map((para) => ({ para }))].sort((a, b) =>
    elOf(a).compareDocumentPosition(elOf(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );

  function update(): void {
    if (finished) return;
    const vh = window.innerHeight;
    const velocity = getVelocity();
    const atEnd = window.scrollY + vh >= document.documentElement.scrollHeight - 2;
    for (const l of hero) {
      if (l.state !== 'done' && l.el.getBoundingClientRect().bottom < 0) l.complete();
    }
    // The queue is held by the first block still being written, or not reached yet.
    let held = hero.some(isPending);
    for (const b of blocks) {
      const r = elOf(b).getBoundingClientRect();
      const state = 'para' in b ? b.para.state : b.line.state;
      const action = decideAction(state, { top: r.top, bottom: r.bottom, vh, velocity, atEnd });
      if ('line' in b) {
        if (action === 'complete') b.line.complete();
        else if (action === 'start-full' && !held) void b.line.play();
        held ||= isPending(b.line);
        continue;
      }
      const p = b.para;
      if (action === 'complete') p.complete();
      else if (action === 'hurry') p.hurry();
      else if (action === 'rewind') p.rewind();
      else if (action === 'start-full' && !held) void p.generate('full');
      else if (action === 'start-fast' && !held) void p.generate('fast');
      held ||= p.state !== 'done';
    }
  }

  function completeAll(): void {
    finished = true;
    for (const p of paras) if (p.state !== 'done') p.complete();
    for (const l of [...hero, ...headings]) l.complete();
  }

  function completeAbove(el: Element): void {
    const limit = el.getBoundingClientRect().top;
    for (const p of paras) {
      if (p.state !== 'done' && p.el.getBoundingClientRect().top < limit) p.complete();
    }
    for (const l of [...hero, ...headings]) {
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
