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
