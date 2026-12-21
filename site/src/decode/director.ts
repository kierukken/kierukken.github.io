import { isSkipped, onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { getVelocity } from '../core/scroll.ts';
import type { DecodeParagraph, ParaState } from './paragraph.ts';

export type Geo = { top: number; bottom: number; vh: number; velocity: number };
export type Action = 'start-full' | 'start-fast' | 'hurry' | 'complete' | 'rewind' | 'none';

/** Dead-band (px/s): upward drift slower than this never rewinds. */
export const REWIND_VELOCITY = -60;
/** A paragraph starts (and regenerates) once its top is within this many viewports. */
export const START_LINE = 4 / 3;
/** Hysteresis: rewind only this far (in viewports) below the start line, so the two never alternate. */
export const REWIND_MARGIN = 0.1;

/** Pure scroll rules; first match wins. */
export function decideAction(state: ParaState, g: Geo): Action {
  if ((state === 'idle' || state === 'rewound' || state === 'generating') && g.bottom < 0) {
    return 'complete';
  }
  if (state === 'generating' && Math.abs(g.velocity) > 3000) return 'complete';
  if (state === 'generating' && g.top < g.vh * 0.5) return 'hurry';
  if (state === 'idle' && g.top < g.vh * START_LINE) return 'start-full';
  // Regenerate only when not scrolling up: the reader is coming back down to it.
  if (state === 'rewound' && g.top < g.vh * START_LINE && g.velocity >= 0) return 'start-fast';
  if (state === 'done' && g.top > g.vh * (START_LINE + REWIND_MARGIN) && g.velocity < REWIND_VELOCITY) {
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

export function createDirector(
  paras: DecodeParagraph[],
  /** headings: started by the paragraphs' start rule, completed when flicked past.
   *  hero: played by main.ts in sequence; the director only completes them (deep link, skip). */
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
  // A paragraph waits for the heading of its own section to start first.
  const gateOf = new Map<DecodeParagraph, SpecLike>();
  for (const p of paras) {
    const sec = p.el.closest('section');
    const h = sec && headings.find((l) => l.el.closest('section') === sec);
    if (h) gateOf.set(p, h);
  }

  function update(): void {
    if (finished) return;
    const vh = window.innerHeight;
    const velocity = getVelocity();
    // Headings first, so a heading and its paragraph crossing the start line together start together.
    for (const h of headings) {
      if (h.state === 'done') continue;
      const r = h.el.getBoundingClientRect();
      const action = decideAction(h.state, { top: r.top, bottom: r.bottom, vh, velocity });
      if (action === 'start-full') void h.play();
      else if (action === 'complete') h.complete();
    }
    for (const p of paras) {
      const r = p.el.getBoundingClientRect();
      const action = decideAction(p.state, { top: r.top, bottom: r.bottom, vh, velocity });
      const gated = gateOf.get(p)?.state === 'idle';
      switch (action) {
        case 'start-full':
          if (!gated) void p.generate('full');
          break;
        case 'start-fast':
          if (!gated) void p.generate('fast');
          break;
        case 'hurry':
          p.hurry();
          break;
        case 'complete':
          p.complete();
          break;
        case 'rewind':
          p.rewind();
          break;
      }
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
