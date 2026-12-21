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
test('rule 3: generating near the middle is hurried', () => {
  expect(decideAction('generating', g(400, 600, 200))).toBe('hurry');
  expect(decideAction('generating', g(500, 700, 200))).toBe('none');
});
test('rule 4: idle starts full within 4/3 viewport', () => {
  expect(decideAction('idle', g(1100, 1300))).toBe('start-full');
  expect(decideAction('idle', g(1250, 1450))).toBe('none');
});
test('rule 5: rewound restarts fast', () => {
  expect(decideAction('rewound', g(800, 1000))).toBe('start-fast');
  expect(decideAction('rewound', g(800, 1000, -300))).toBe('none');
  expect(decideAction('rewound', g(1250, 1450))).toBe('none');
});
test('rule 6: done rewinds only when scrolling back up, beyond the start line plus a margin', () => {
  // start line 4/3·900 = 1200; rewind margin 0.1·900 → rewind only below 1290
  expect(decideAction('done', g(1300, 1500, -300))).toBe('rewind');
  expect(decideAction('done', g(1300, 1500, 300))).toBe('none');
  expect(decideAction('done', g(1300, 1500, -30))).toBe('none');
  expect(decideAction('done', g(1300, 1500, -200))).toBe('rewind');
  expect(decideAction('done', g(800, 1000, -300))).toBe('none');
});
test('final review #4: no rewind/regenerate thrash while scrolling slowly up through vh..4/3·vh', () => {
  for (const top of [905, 1000, 1100, 1199, 1250, 1289]) {
    expect(decideAction('done', g(top, top + 200, -200))).toBe('none');
    if (top < 1200) expect(decideAction('rewound', g(top, top + 200, -200))).toBe('none');
  }
  // regenerate once the reader stops or heads back down
  expect(decideAction('rewound', g(1100, 1300, 0))).toBe('start-fast');
  expect(decideAction('rewound', g(1100, 1300, 300))).toBe('start-fast');
});

function fake(top: number, state: ParaState = 'idle') {
  const el = document.createElement('p');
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

beforeEach(() => {
  resetSkipForTests();
  velocity = 0;
  window.location.hash = '';
  Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
});
afterEach(() => vi.unstubAllGlobals());

test('update applies decided actions', () => {
  const near = fake(1000);
  const far = fake(5000);
  const gone = fake(-500);
  const d = createDirector([near, far, gone]);
  expect(near.generate).toHaveBeenCalledWith('full');
  expect(far.generate).not.toHaveBeenCalled();
  expect(gone.complete).toHaveBeenCalled();
  d.destroy();
});

test('flick completes a generating paragraph', () => {
  const p = fake(300, 'generating');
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

test('a heading starts on the same line as paragraphs (top < 4/3·vh), not a third of a screen later', () => {
  const near = fakeLine(1100);
  const far = fakeLine(1250);
  const d = createDirector([], { headings: [near, far] });
  expect(near.play).toHaveBeenCalledTimes(1);
  expect(far.play).not.toHaveBeenCalled();
  d.update();
  expect(near.play).toHaveBeenCalledTimes(1); // started once
  d.destroy();
});
test("a section's paragraphs do not start before its heading has started", () => {
  const h = fakeLine(1250);
  const p = fake(1100);
  inSection(h, p);
  const d = createDirector([p], { headings: [h] });
  expect(p.generate).not.toHaveBeenCalled();
  (h.el.getBoundingClientRect as unknown) = () => ({ top: 1150, bottom: 1210 }) as DOMRect;
  d.update();
  expect(h.play).toHaveBeenCalled();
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
