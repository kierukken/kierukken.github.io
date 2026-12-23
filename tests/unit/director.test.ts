import { beforeEach, afterEach, expect, test, vi } from 'vitest';

let velocity = 0;
vi.mock('../../site/src/core/scroll.ts', () => ({ getVelocity: () => velocity }));

import { decideAction, createDirector } from '../../site/src/decode/director.ts';
import { triggerSkip, resetSkipForTests } from '../../site/src/core/skip.ts';
import type { DecodeParagraph, ParaState } from '../../site/src/decode/paragraph.ts';

const g = (top: number, bottom: number, scrollY = 0, velocity = 0) => ({ top, bottom, vh: 900, scrollY, velocity });

test('the first two screens start by themselves, read or not; below that nothing is animated', () => {
  expect(decideAction('idle', g(1700, 1900))).toBe('start');
  expect(decideAction('idle', g(1900, 2100))).toBe('none');
  expect(decideAction('idle', g(700, 900, 1000))).toBe('start');
  expect(decideAction('idle', g(700, 900, 1200))).toBe('none');
});
test('text the reader has scrolled to, or past, never makes them wait', () => {
  expect(decideAction('idle', g(500, 700, 300))).toBe('complete');
  expect(decideAction('idle', g(500, 700, 0))).toBe('start'); // the page just opened: nothing to catch up with
  for (const s of ['idle', 'generating'] as ParaState[]) expect(decideAction(s, g(-600, -20, 900))).toBe('complete');
});
test('text being written speeds up near the top and completes on a flick', () => {
  expect(decideAction('generating', g(250, 450, 500))).toBe('hurry');
  expect(decideAction('generating', g(300, 500, 500))).toBe('none');
  for (const v of [4000, -4000]) expect(decideAction('generating', g(400, 600, 500, v))).toBe('complete');
});
test('finished text stays, wherever the reader goes', () => {
  for (const top of [-900, 100, 5000]) expect(decideAction('done', g(top, top + 100, 500, -300))).toBe('none');
});

function fake(top: number, state: ParaState = 'idle') {
  const el = document.createElement('p');
  document.body.append(el);
  el.getBoundingClientRect = () => ({ top, bottom: top + 100 }) as DOMRect;
  const p = {
    el,
    state,
    progress: 0,
    generate: vi.fn(function (this: any) { this.state = 'generating'; return Promise.resolve(); }),
    hurry: vi.fn(),
    complete: vi.fn(function (this: any) { this.state = 'done'; }),
  };
  return p as unknown as DecodeParagraph & typeof p;
}

function fakeLine(top: number, state: 'idle' | 'generating' | 'done' = 'idle', section?: HTMLElement) {
  const el = document.createElement('h2');
  (section ?? document.body).append(el);
  el.getBoundingClientRect = () => ({ top, bottom: top + 60 }) as DOMRect;
  const l = {
    el,
    state,
    play: vi.fn(function (this: any) { this.state = 'generating'; return Promise.resolve(); }),
    complete: vi.fn(function (this: any) { this.state = 'done'; }),
  };
  return l;
}
const at = (b: { el: Element }, top: number) => {
  b.el.getBoundingClientRect = () => ({ top, bottom: top + 100 }) as DOMRect;
};
const scrolled = (y: number) => Object.defineProperty(window, 'scrollY', { value: y, configurable: true });

beforeEach(() => {
  resetSkipForTests();
  document.body.textContent = '';
  scrolled(0);
  velocity = 0;
  window.location.hash = '';
  Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
});
afterEach(() => vi.unstubAllGlobals());

test('two blocks at a time: the next starts when the one before is half written', () => {
  const a = fake(100), b = fake(300), c = fake(500);
  const d = createDirector([c, a, b]); // order comes from the page, not the array
  expect([a, b, c].map((p) => p.state)).toEqual(['generating', 'idle', 'idle']);
  a.progress = 0.4;
  d.update();
  expect(b.state).toBe('idle');
  a.progress = 0.5;
  d.update();
  expect(b.state).toBe('generating');
  b.progress = 0.9;
  d.update();
  expect(c.state).toBe('idle'); // never three
  a.state = 'done';
  d.update();
  expect(c.state).toBe('generating');
  d.destroy();
});
test('a heading is written before its text starts, even while its colour settles', () => {
  const h = fakeLine(100);
  const p = fake(200);
  const d = createDirector([p], { headings: [h] });
  expect(h.play).toHaveBeenCalledTimes(1);
  expect(p.generate).not.toHaveBeenCalled();
  h.el.setAttribute('data-text-final', '');
  d.update();
  expect(p.generate).toHaveBeenCalledWith('full');
  d.destroy();
});
test('the page starts writing while the last hero line is still going, not before', () => {
  const one = fakeLine(100, 'generating'), two = fakeLine(150);
  const h = fakeLine(600);
  const d = createDirector([], { headings: [h], hero: [one, two] });
  expect(h.play).not.toHaveBeenCalled();
  one.state = 'done';
  d.update();
  expect(h.play).not.toHaveBeenCalled(); // second line not begun
  two.state = 'generating';
  d.update();
  expect(h.play).toHaveBeenCalled();
  expect(two.play).not.toHaveBeenCalled(); // main.ts plays the hero
  d.destroy();
});
test('text below the first two screens is written at once and fades in when it comes on screen', () => {
  const p = fake(2000), h = fakeLine(3000);
  const d = createDirector([p], { headings: [h] });
  for (const b of [p, h]) {
    expect(b.state).toBe('done');
    expect(b.el.className).toBe('fill-wait');
  }
  at(p, 850);
  d.update();
  expect(p.el.className).toBe('fill-in');
  expect(h.el.className).toBe('fill-wait');
  expect(p.generate).not.toHaveBeenCalled();
  d.destroy();
});
test('a reader who outruns the writing gets the text filled in', () => {
  const a = fake(600), b = fake(900);
  const d = createDirector([a, b]);
  scrolled(500);
  at(a, 100);
  at(b, 400);
  d.update();
  expect(a.hurry).toHaveBeenCalled();
  expect(b.complete).toHaveBeenCalled();
  expect(b.el.className).toBe('fill-in');
  d.destroy();
});
test('charts wait to be on screen, and for the text above to have started; they hold nothing up', () => {
  const p = fake(300), chart = fakeLine(500), low = fakeLine(1200), next = fake(700);
  document.body.append(p.el, chart.el, next.el, low.el); // page order
  const hero = fakeLine(50, 'idle');
  const d = createDirector([p, next], { reveals: [chart, low], hero: [hero] });
  expect(chart.play).not.toHaveBeenCalled();
  hero.state = 'done';
  d.update();
  expect(chart.play).toHaveBeenCalled();
  p.progress = 0.6;
  d.update();
  expect(next.generate).toHaveBeenCalled(); // chart still 'generating'
  expect(low.play).not.toHaveBeenCalled();
  d.destroy();
});
test('a deep link completes everything above it', () => {
  const target = document.createElement('h2');
  target.id = 'work';
  document.body.append(target);
  at({ el: target }, 1500);
  window.location.hash = '#work';
  const a = fake(1000), hero = fakeLine(200), b = fake(1600);
  const d = createDirector([a, b], { hero: [hero] });
  expect(a.complete).toHaveBeenCalled();
  expect(hero.complete).toHaveBeenCalled();
  expect(b.complete).not.toHaveBeenCalled();
  d.destroy();
});
test('skip completes and shows everything, and stops further decisions', () => {
  const a = fake(100), far = fake(5000), h = fakeLine(200), r = fakeLine(300);
  const d = createDirector([a, far], { headings: [h], reveals: [r] });
  triggerSkip();
  for (const b of [a, far, h, r]) expect(b.state).toBe('done');
  expect(far.el.classList.contains('fill-wait')).toBe(false);
  d.destroy();
});
test('reduced motion completes everything at once, nothing hidden', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const a = fake(5000);
  const d = createDirector([a]);
  expect(a.complete).toHaveBeenCalled();
  expect(a.el.className).toBe('');
  d.destroy();
});
test('visibilitychange to visible calls update once; hidden does not', () => {
  const p = fake(1700, 'generating');
  const d = createDirector([p]);
  const spy = vi.spyOn(p.el, 'getBoundingClientRect');
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  expect(spy).not.toHaveBeenCalled();
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  expect(spy).toHaveBeenCalledTimes(1);
  d.destroy();
});
