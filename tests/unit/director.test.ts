import { beforeEach, afterEach, expect, test, vi } from 'vitest';

let velocity = 0;
vi.mock('../../site/src/core/scroll.ts', () => ({ getVelocity: () => velocity }));

import { decideAction, createDirector } from '../../site/src/decode/director.ts';
import { triggerSkip, resetSkipForTests } from '../../site/src/core/skip.ts';
import type { DecodeParagraph, ParaState } from '../../site/src/decode/paragraph.ts';

const g = (top: number, bottom: number, velocity = 0) => ({ top, bottom, vh: 900, velocity });

test('rule 1: past the reader completes idle/rewound/generating', () => {
  for (const s of ['idle', 'rewound', 'generating'] as ParaState[]) {
    expect(decideAction(s, g(-600, -20))).toBe('complete');
  }
  expect(decideAction('done', g(-600, -20))).toBe('none');
});
test('rule 2: flick completes generating', () => {
  expect(decideAction('generating', g(300, 500, 4000))).toBe('complete');
  expect(decideAction('generating', g(300, 500, -4000))).toBe('complete');
});
test('rule 3: generating is hurried only when about to leave the top of the screen', () => {
  expect(decideAction('generating', g(80, 280, 200))).toBe('hurry');
  expect(decideAction('generating', g(100, 300, 200))).toBe('none');
  expect(decideAction('generating', g(400, 600, 200))).toBe('none');
});
test('rule 4: idle starts full once properly on screen (top < 0.8 viewport)', () => {
  expect(decideAction('idle', g(700, 900))).toBe('start-full');
  expect(decideAction('idle', g(730, 930))).toBe('none');
  expect(decideAction('idle', g(1100, 1300))).toBe('none');
});
test('rule 4b: at the end of the page anything visible may start', () => {
  expect(decideAction('idle', { ...g(880, 1000), atEnd: true })).toBe('start-full');
  expect(decideAction('rewound', { ...g(880, 1000), atEnd: true })).toBe('start-fast');
  expect(decideAction('idle', { ...g(910, 1000), atEnd: true })).toBe('none');
});
test('rule 5: rewound restarts fast', () => {
  expect(decideAction('rewound', g(700, 900))).toBe('start-fast');
  expect(decideAction('rewound', g(700, 900, -300))).toBe('none');
  expect(decideAction('rewound', g(730, 930))).toBe('none');
});
test('rule 6: done rewinds only when scrolling back up, and only once off-screen', () => {
  // rewind line 1.1·900 = 990: visible text never disappears
  expect(decideAction('done', g(1300, 1500, -300))).toBe('rewind');
  expect(decideAction('done', g(1300, 1500, 300))).toBe('none');
  expect(decideAction('done', g(1300, 1500, -30))).toBe('none');
  expect(decideAction('done', g(1300, 1500, -200))).toBe('rewind');
  expect(decideAction('done', g(800, 1000, -300))).toBe('none');
});
test('final review #4: no rewind/regenerate thrash while scrolling slowly up through the start line', () => {
  for (const top of [600, 719, 721, 800, 899, 989]) {
    expect(decideAction('done', g(top, top + 200, -200))).toBe('none');
    expect(decideAction('rewound', g(top, top + 200, -200))).toBe('none');
  }
  // regenerate once the reader stops or heads back down
  expect(decideAction('rewound', g(700, 900, 0))).toBe('start-fast');
  expect(decideAction('rewound', g(700, 900, 300))).toBe('start-fast');
});

function fake(top: number, state: ParaState = 'idle') {
  const el = document.createElement('p');
  document.body.append(el);
  el.getBoundingClientRect = () => ({ top, bottom: top + 100 }) as DOMRect;
  const p = {
    el,
    state,
    generate: vi.fn(function (this: any) { this.state = 'generating'; return Promise.resolve(); }),
    hurry: vi.fn(),
    rewind: vi.fn(function (this: any) { this.state = 'rewound'; }),
    complete: vi.fn(function (this: any) { this.state = 'done'; }),
  };
  return p as unknown as DecodeParagraph & typeof p;
}

const setScrollHeight = (value: number) =>
  Object.defineProperty(document.documentElement, 'scrollHeight', { value, configurable: true });

beforeEach(() => {
  resetSkipForTests();
  document.body.textContent = '';
  setScrollHeight(10000); // far from the end of the page
  velocity = 0;
  window.location.hash = '';
  Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
});
afterEach(() => vi.unstubAllGlobals());

test('update applies decided actions', () => {
  const near = fake(700);
  const far = fake(5000);
  const gone = fake(-500);
  const d = createDirector([near, far, gone]);
  expect(near.generate).toHaveBeenCalledWith('full');
  expect(far.generate).not.toHaveBeenCalled();
  expect(gone.complete).toHaveBeenCalled();
  d.destroy();
});

test('flick completes a generating paragraph', () => {
  const p = fake(50, 'generating');
  const d = createDirector([p]);
  expect(p.hurry).toHaveBeenCalledTimes(1); // initial update, slow
  velocity = 5000;
  d.update();
  expect(p.complete).toHaveBeenCalled();
  d.destroy();
});

test('completeAbove completes only paragraphs above the target', () => {
  const a = fake(5000), b = fake(6000), c = fake(7000);
  const d = createDirector([a, b, c]);
  const target = document.createElement('h2');
  target.getBoundingClientRect = () => ({ top: 6500, bottom: 6600 }) as DOMRect;
  d.completeAbove(target);
  expect(a.complete).toHaveBeenCalled();
  expect(b.complete).toHaveBeenCalled();
  expect(c.complete).not.toHaveBeenCalled();
  d.destroy();
});

test('location.hash target completes paragraphs above it on load', () => {
  const target = document.createElement('h2');
  target.id = 'work';
  target.getBoundingClientRect = () => ({ top: 6500, bottom: 6600 }) as DOMRect;
  document.body.append(target);
  window.location.hash = '#work';
  const a = fake(5000), c = fake(7000);
  const d = createDirector([a, c]);
  expect(a.complete).toHaveBeenCalled();
  expect(c.complete).not.toHaveBeenCalled();
  d.destroy();
  target.remove();
});

test('skip completes all and stops further decisions', () => {
  const a = fake(5000), b = fake(100);
  const d = createDirector([a, b]);
  triggerSkip();
  expect(a.complete).toHaveBeenCalled();
  expect(b.complete).toHaveBeenCalled();
  a.generate.mockClear();
  d.update();
  expect(a.generate).not.toHaveBeenCalled();
  d.destroy();
});

test('reduced motion completes everything at once', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const a = fake(5000);
  const d = createDirector([a]);
  expect(a.complete).toHaveBeenCalled();
  d.destroy();
});

test('visibilitychange to visible calls update once; hidden does not', () => {
  const p = fake(5000);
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

// Final review #3: headings follow the paragraphs' start rule, from the director's own geometry.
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
function inSection(...nodes: { el: HTMLElement }[]): HTMLElement {
  const s = document.createElement('section');
  document.body.append(s);
  nodes.forEach((n) => s.append(n.el));
  return s;
}

test('a heading starts on the same line as paragraphs', () => {
  const near = fakeLine(700);
  const far = fakeLine(730);
  const d = createDirector([], { headings: [near, far] });
  expect(near.play).toHaveBeenCalledTimes(1);
  expect(far.play).not.toHaveBeenCalled();
  d.update();
  expect(near.play).toHaveBeenCalledTimes(1); // started once
  d.destroy();
});
test("a section's paragraphs do not start before its heading has started", () => {
  const h = fakeLine(730);
  const p = fake(700);
  inSection(h, p);
  const d = createDirector([p], { headings: [h] });
  expect(p.generate).not.toHaveBeenCalled();
  (h.el.getBoundingClientRect as unknown) = () => ({ top: 600, bottom: 660 }) as DOMRect;
  d.update();
  expect(h.play).toHaveBeenCalled();
  expect(p.generate).not.toHaveBeenCalled(); // the heading is still being written
  h.state = 'done';
  d.update();
  expect(p.generate).toHaveBeenCalledWith('full');
  d.destroy();
});
test('a heading flicked past (above the viewport) is completed', () => {
  const idle = fakeLine(-400);
  const playing = fakeLine(-400, 'generating');
  const d = createDirector([], { headings: [idle, playing] });
  expect(idle.complete).toHaveBeenCalled();
  expect(playing.complete).toHaveBeenCalled();
  expect(idle.play).not.toHaveBeenCalled();
  d.destroy();
});
test('completeAbove completes headings and hero lines above the anchor, not the anchor section heading', () => {
  const hero = fakeLine(200);
  const above = fakeLine(5000);
  const own = fakeLine(6500);
  const d = createDirector([], { headings: [above, own], hero: [hero] });
  const target = document.createElement('section');
  target.getBoundingClientRect = () => ({ top: 6500, bottom: 7000 }) as DOMRect;
  d.completeAbove(target);
  expect(hero.complete).toHaveBeenCalled();
  expect(above.complete).toHaveBeenCalled();
  expect(own.complete).not.toHaveBeenCalled();
  d.destroy();
});
test('hero lines are never started by scroll position', () => {
  const hero = fakeLine(200);
  const d = createDirector([], { hero: [hero] });
  d.update();
  expect(hero.play).not.toHaveBeenCalled();
  d.destroy();
});
test('skip completes headings too', () => {
  const h = fakeLine(5000);
  const d = createDirector([], { headings: [h] });
  triggerSkip();
  expect(h.complete).toHaveBeenCalled();
  d.destroy();
});

// One block at a time, in page order.
test('visible blocks generate one after another, never together', () => {
  const h = fakeLine(100);
  const a = fake(200), b = fake(400), c = fake(600);
  const blocks = [h, a, b, c];
  const d = createDirector([c, a, b], { headings: [h] }); // order comes from the page, not the arrays
  for (const cur of blocks) {
    d.update();
    expect(blocks.filter((x) => x.state === 'generating')).toEqual([cur]);
    cur.state = 'done';
    d.update();
  }
  d.destroy();
});
test('nothing starts while the hero is still being written', () => {
  const hero = fakeLine(100, 'generating');
  const p = fake(600);
  const d = createDirector([p], { hero: [hero] });
  expect(p.generate).not.toHaveBeenCalled();
  hero.state = 'done';
  d.update();
  expect(p.generate).toHaveBeenCalledWith('full');
  d.destroy();
});
test('a line whose text is final no longer holds up the next block, even while its colour settles', () => {
  const h = fakeLine(100, 'generating');
  const p = fake(600);
  const d = createDirector([p], { headings: [h] });
  expect(p.generate).not.toHaveBeenCalled();
  h.el.setAttribute('data-text-final', '');
  d.update();
  expect(p.generate).toHaveBeenCalledTimes(1);
  d.destroy();
});
test('scrolling past the hero and blocks completes them, so the one landed on starts at once', () => {
  const hero = fakeLine(-900, 'generating');
  const past = fake(-300, 'generating');
  const here = fake(300);
  const d = createDirector([past, here], { hero: [hero] });
  expect(hero.complete).toHaveBeenCalled();
  expect(past.complete).toHaveBeenCalled();
  expect(here.generate).toHaveBeenCalledWith('full');
  d.destroy();
});
test('the last block starts at the end of the page even if it cannot reach the start line', () => {
  const p = fake(850);
  const d = createDirector([p]);
  expect(p.generate).not.toHaveBeenCalled();
  setScrollHeight(900); // no more page to scroll
  d.update();
  expect(p.generate).toHaveBeenCalledWith('full');
  d.destroy();
});
