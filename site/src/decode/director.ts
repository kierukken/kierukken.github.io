import { isSkipped, onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import type { DecodeParagraph, ParaState } from './paragraph.ts';

export type Action = 'start' | 'complete' | 'none';

/** Text in the first screens is generated in front of the reader; everything below just fades in.
 *  The header is a slim bar by the time this starts (ui/topBar.ts), so it takes no screen of its own. */
export const ANIMATED_SCREENS = 2;
/** The next block starts once the one being written is this far along: two at a time, never more. */
export const OVERLAP_AT = 0.5;
/** A reader looking at a blank this far up the screen is ahead of the writing: what comes before it speeds up. */
export const CATCH_UP_LINE = 0.6;

/** Pure rules. On screen, text is always written, never popped in; it is only finished out of sight. */
export function decideAction(state: ParaState, g: { bottom: number }): Action {
  if (state === 'done') return 'none';
  if (g.bottom < 0) return 'complete';
  return state === 'idle' ? 'start' : 'none';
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
 * Generates the first screens ahead of the reader, two blocks at a time in page order. Below that the
 * text is already there and fades in as it comes on screen.
 */
export function createDirector(
  paras: DecodeParagraph[],
  /** headings: queued with the paragraphs.
   *  hero: played by main.ts; the queue starts once its last line has begun.
   *  quick: written at the catch-up pace, so there is something to read early.
   *  reveals: charts and details; each shows when on screen, once the text above it has started. */
  specs: { headings?: SpecLike[]; hero?: SpecLike[]; reveals?: SpecLike[]; quick?: DecodeParagraph } = {},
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
    unseen = unseen.filter((el) => {
      if (el.getBoundingClientRect().top >= vh) return true;
      el.classList.replace('fill-wait', 'fill-in');
      return false;
    });
    for (const l of hero) {
      if (l.state !== 'done' && l.el.getBoundingClientRect().bottom < 0) l.complete();
    }
    let writing = 0;
    // Open while the next block may start: the hero is on its last line, and every block before is half written.
    let open = hero.length === 0 || hero[hero.length - 1].state !== 'idle';
    let firstIdle: Element | null = null;
    const inHand: DecodeParagraph[] = [];
    for (const b of blocks) {
      const before = 'para' in b ? b.para.state : b.line.state;
      if (before === 'done') continue;
      const el = elOf(b);
      const r = el.getBoundingClientRect();
      const action = decideAction(before, r);
      if (action === 'complete') {
        ('para' in b ? b.para : b.line).complete();
        continue;
      }
      if (action === 'start' && open && writing < 2) {
        if ('para' in b) void b.para.generate(b.para === specs.quick ? 'fast' : 'full');
        else void b.line.play();
      }
      if ('para' in b ? b.para.state === 'idle' : b.line.state === 'idle') {
        firstIdle ??= el;
        if (scrollY > 0 && r.top < vh * CATCH_UP_LINE) inHand.forEach((p) => p.hurry());
        open = false;
      } else if ('para' in b ? b.para.state !== 'done' : isPending(b.line)) {
        writing++;
        if ('para' in b) inHand.push(b.para);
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
