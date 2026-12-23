import type Lenis from 'lenis';
import { onSkip } from '../core/skip.ts';
import { markIntroSeen } from '../intro/mode.ts';
import type { Portrait } from '../intro/portraitDots.ts';

/**
 * On the dark page the full-screen header shrinks into a slim bar once it has been read, so the page
 * starts writing in view. `html.small` is the bar; index.html sets it before the first paint for anyone
 * who has already seen the full header. The light page keeps the full header.
 */
const root = document.documentElement;

/** Time to read the header, from its last word. */
export const HOLD_MS = 1000;
export const MOVE_MS = 800;
const LINES_FADE_MS = 160;
const EASE = 'cubic-bezier(.6, 0, .2, 1)';

/** Closer to the top than this, the bar always shows. */
const TOP_PX = 40;
/** The mouse calls the bar back this close to the window's top, and lets it go further down. */
const NEAR_PX = 90;
const FAR_PX = 130;
/** A mouse that overshoots into the browser's own bars gets this long to come back. */
const LEFT_MS = 700;
/** Without a mouse: how far to scroll back up before the bar returns. */
const BACK_PX = 24;

export type BarInput = {
  y: number;
  /** The mouse is near the top. */
  near: boolean;
  /** Keyboard focus is in the bar. */
  focused: boolean;
  /** Last pointer was a finger, and it is scrolling back up. */
  back: boolean;
};

export function barShown(i: BarInput): boolean {
  return i.y < TOP_PX || i.near || i.focused || i.back;
}

/** Near the top? Two limits, so the bar doesn't flicker on the edge. */
export function nearTop(was: boolean, mouseY: number): boolean {
  return mouseY <= (was ? FAR_PX : NEAR_PX);
}

export function isSmall(): boolean {
  return root.classList.contains('small');
}

const SCROLL_KEYS = [' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'Home'];

export type TopBar = {
  /** First visit: resolves when the header is a bar (or the reader skipped to the finished page). */
  settle(o: { lastLine: Element; finish(): void }): Promise<void>;
  /** Back to the full header, at once: for the light page. */
  leave(): void;
};

export function mountTopBar(hero: HTMLElement, portrait: Portrait, getLenis: () => Lenis | null): TopBar {
  const nav = document.querySelector<HTMLElement>('.section-index');
  let moving = false;
  let near = false;
  let focused = false;
  let back = false;
  let finger = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  let lastY = window.scrollY;
  let lowest = lastY;
  let leftTimer = 0;

  const update = () => {
    const away = isSmall() && !moving && !barShown({ y: window.scrollY, near, focused, back: finger && back });
    root.classList.toggle('bar-away', away);
  };
  const setNear = (v: boolean) => {
    clearTimeout(leftTimer);
    if (near === v) return;
    near = v;
    update();
  };

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      if (y > lastY) {
        lowest = y;
        back = false;
      } else if (lowest - y > BACK_PX) back = true;
      lastY = y;
      update();
    },
    { passive: true },
  );
  const onPointer = (e: PointerEvent) => {
    finger = e.pointerType !== 'mouse';
    if (finger) setNear(false);
    else setNear(nearTop(near, e.clientY));
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerdown', onPointer, { passive: true });
  root.addEventListener('mouseleave', () => {
    clearTimeout(leftTimer);
    leftTimer = window.setTimeout(() => setNear(false), LEFT_MS);
  });
  // Only focus that shows: clicking a link with the mouse must not pin the bar open.
  const onFocus = () => {
    const el = document.activeElement;
    focused = !!el && (hero.contains(el) || !!nav?.contains(el)) && el.matches(':focus-visible');
    update();
  };
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', () => requestAnimationFrame(onFocus));
  update();

  // ---- the move from full header to bar ----
  /** The reader is ready to go on: 'scroll' at any time, 'press' once the intro is over. */
  let pushed = false;
  let onPush = () => {};
  let settling = !isSmall() && !root.classList.contains('output');
  let animations: Animation[] = [];
  let stopFace = () => {};

  const push = () => {
    if (!settling || pushed) return;
    pushed = true;
    getLenis()?.stop(); // this scroll shrinks the header; the next one moves the page
    onPush();
  };
  const introOn = () => root.classList.contains('intro-on');
  const onKey = (e: KeyboardEvent) => {
    if (!settling || e.ctrlKey || e.metaKey || e.altKey) return;
    const onControl = e.target instanceof Element && e.target.closest('a, button, input');
    if (SCROLL_KEYS.includes(e.key) && !onControl) {
      e.preventDefault();
      push();
    } else if (!introOn() && !onControl && e.key !== 'Tab' && e.key !== 'Shift') push();
  };
  const onDown = (e: PointerEvent) => {
    // Never move a link from under the finger that is pressing it.
    if (!introOn() && !(e.target instanceof Element && e.target.closest('a, button'))) push();
  };
  const onScroll = () => window.scrollY > 0 && push();
  /** A section link jumps to its section, so the page must already have its final layout. */
  let jumped = false;
  const onNav = (e: MouseEvent) => {
    if (!settling || !(e.target instanceof Element && e.target.closest('a'))) return;
    jumped = true;
    push();
    shrink(false);
    getLenis()?.start();
  };
  const listen = (on: boolean) => {
    const f = on ? 'addEventListener' : 'removeEventListener';
    root.classList.toggle('settling', on); // a swipe must not start scrolling the page before we hear of it (bar.css)
    // Capture: ahead of the intro's own listeners, which end the intro on the same event.
    const opt = { capture: true, passive: true };
    window[f]('wheel', push, opt);
    window[f]('touchmove', push, opt);
    window[f]('scroll', onScroll, opt);
    window[f]('pointerdown', onDown as EventListener, opt);
    window[f]('keydown', onKey as EventListener, { capture: true });
    nav?.[f]('click', onNav as EventListener);
  };
  if (settling) listen(true);

  let finishText = () => {};
  function shrink(animate: boolean): Promise<void> {
    if (isSmall()) return Promise.resolve();
    finishText();
    markIntroSeen(); // even if the dots never played: a reload must open with the bar, at the same place
    const movers = [hero.querySelector('h1')!, hero.querySelector('.hero-links')!, document.querySelector('.page')!, nav!];
    const read = () => movers.map((el) => ({ r: el.getBoundingClientRect(), font: parseFloat(getComputedStyle(el).fontSize) }));
    const before = read();
    const from = animate ? portrait.place() : null;
    root.classList.add('small');
    const lenis = getLenis();
    lenis?.resize();
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
    portrait.draw();
    lastY = lowest = 0;
    if (!animate) {
      update();
      return Promise.resolve();
    }
    moving = true;
    update();
    const after = read();
    const timing = { duration: MOVE_MS, easing: EASE };
    animations = movers.map((el, i) => {
      const [b, a] = [before[i], after[i]];
      const [isPage, isNav] = [i === 2, i === 3];
      const x = isPage || isNav ? 0 : b.r.left - a.r.left;
      const k = isPage || isNav ? 1 : b.font / a.font;
      return el.animate(
        [
          { transformOrigin: '0 0', transform: `translate(${x}px, ${b.r.top - a.r.top}px) scale(${k})` },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        timing,
      );
    });
    animations.push(hero.animate([{ borderColor: 'transparent' }, {}], timing));
    stopFace = portrait.travel(from, MOVE_MS);
    return Promise.allSettled(animations.map((a) => a.finished)).then(() => {
      stopFace();
      moving = false;
      update();
    });
  }

  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  return {
    async settle({ lastLine, finish }) {
      if (!settling) return;
      finishText = finish;
      let skipped = false;
      const hurry = new Promise<void>((r) => {
        onPush = r;
        if (pushed) r();
        onSkip(() => {
          skipped = true;
          r();
        });
      });
      const read = new Promise<void>((r) => {
        const done = () => lastLine.hasAttribute('data-text-final') && (watch.disconnect(), r());
        const watch = new MutationObserver(done);
        watch.observe(lastLine, { attributes: true, attributeFilter: ['data-text-final'] });
        done();
      }).then(() => wait(HOLD_MS));
      await Promise.race([read, hurry]);
      // The scroll that ended the intro: let the intro clear up first.
      while (introOn() && !skipped) await new Promise((r) => requestAnimationFrame(r));
      if (!skipped && !pushed) {
        // Nothing to hurry for: the two lines fade before everything moves.
        const lines = [...hero.querySelectorAll('.hero-line')].map((l) => l.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LINES_FADE_MS, fill: 'forwards' }));
        await Promise.race([Promise.allSettled(lines.map((a) => a.finished)), hurry]);
        lines.forEach((a) => a.cancel());
      }
      if (!skipped && !jumped) {
        getLenis()?.stop();
        await shrink(true);
        getLenis()?.start();
      }
      settling = false;
      listen(false);
    },
    leave() {
      settling = false;
      listen(false);
      animations.forEach((a) => a.cancel());
      stopFace();
      moving = false;
      root.classList.remove('small', 'bar-away');
      getLenis()?.start();
    },
  };
}
