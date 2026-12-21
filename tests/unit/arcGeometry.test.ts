import { expect, test } from 'vitest';
import { arcCurve } from '../../site/src/attention/arcGeometry.ts';
import { ArcsOverlay } from '../../site/src/attention/arcsOverlay.ts';
import type { DecodeParagraph, PassEvent } from '../../site/src/decode/paragraph.ts';

type B = { x: number; y: number; w: number; h: number };

function mkTokenEls(): [HTMLElement, HTMLElement] {
  return [document.createElement('span'), document.createElement('span')];
}
function fakePara(els: HTMLElement[]): DecodeParagraph {
  return { tokens: els.map(() => ' x'), tokenEl: (i: number) => els[i] ?? null, onPass: () => () => {} } as unknown as DecodeParagraph;
}
function setRect(el: HTMLElement, b: B): void {
  el.getBoundingClientRect = () =>
    ({ x: b.x, y: b.y, left: b.x, top: b.y, width: b.w, height: b.h, right: b.x + b.w, bottom: b.y + b.h, toJSON() {} }) as DOMRect;
}

test('above arcs start over the token and bow upward', () => {
  const c = arcCurve({ x: 100, y: 50, w: 40, h: 20 }, { x: 10, y: 50, w: 20, h: 20 }, true);
  expect(c[0]).toBe(120);
  expect(c[1]).toBe(47);
  expect(c[6]).toBe(20);
  expect(c[7]).toBe(47);
  expect(c[3]).toBeLessThan(47);
  expect(c[5]).toBeLessThan(47);
});
test('below arcs bow downward from under the line', () => {
  const c = arcCurve({ x: 100, y: 50, w: 40, h: 20 }, { x: 10, y: 50, w: 20, h: 20 }, false);
  expect(c[1]).toBe(73);
  expect(c[3]).toBeGreaterThan(73);
});
test('lift is capped at 26 px', () => {
  const c = arcCurve({ x: 900, y: 50, w: 10, h: 20 }, { x: 0, y: 400, w: 10, h: 20 }, true);
  expect(47 - c[3]).toBe(26);
});
test('lift grows with span below the cap', () => {
  const c = arcCurve({ x: 100, y: 50, w: 0, h: 20 }, { x: 0, y: 50, w: 0, h: 20 }, true);
  expect(47 - c[3]).toBeCloseTo(6 + 100 * 0.06);
});
test('geometry follows the element after a resize', () => {
  const [a, b] = mkTokenEls();
  const o = new ArcsOverlay();
  const p = fakePara([a, b]);
  o.attach(p);
  setRect(b, { x: 50, y: 0, w: 10, h: 10 });
  setRect(a, { x: 0, y: 0, w: 10, h: 10 });
  const first = o.endpoints(p, 1, 0)!;
  setRect(a, { x: 200, y: 0, w: 10, h: 10 });
  expect(o.endpoints(p, 1, 0)![6]).not.toBe(first[6]);
  o.destroy();
});
test('endpoints is null-safe when a token element is gone', () => {
  const o = new ArcsOverlay();
  const p = fakePara([mkTokenEls()[0]]);
  expect(o.endpoints(p, 0, 5)).toBeNull();
  o.destroy();
});
test('canvas CSS size and pixel buffer both derive from innerWidth/innerHeight', () => {
  const w = window.innerWidth, h = window.innerHeight, d = window.devicePixelRatio;
  Object.assign(window, { innerWidth: 390, innerHeight: 700, devicePixelRatio: 2 });
  const o = new ArcsOverlay();
  const c = document.body.querySelector('canvas[aria-hidden="true"]:last-of-type') as HTMLCanvasElement;
  expect(c.style.width).toBe('390px');
  expect(c.style.height).toBe('700px');
  expect(c.width).toBe(780);
  expect(c.height).toBe(1400);
  o.destroy();
  Object.assign(window, { innerWidth: w, innerHeight: h, devicePixelRatio: d });
});
test('endpoints measure the word (.tok-w), not the token span whose leading space may sit on the previous line', () => {
  const [a, b] = mkTokenEls();
  const aw = document.createElement('span');
  aw.className = 'tok-w';
  a.append(aw);
  // a starts a line: its .tok spans two line fragments (space at the end of line 1, word on line 2)
  setRect(a, { x: 0, y: 0, w: 300, h: 50 });
  setRect(aw, { x: 0, y: 29, w: 40, h: 21 });
  setRect(b, { x: 100, y: 29, w: 30, h: 21 });
  const o = new ArcsOverlay();
  const p = fakePara([a, b]);
  const c = o.endpoints(p, 1, 0)!;
  expect(c[6]).toBe(20); // centre of the word, not of the two-line union (150)
  expect(c[7]).toBe(26); // just above the word's top
  o.destroy();
});

// Final review #10: spec 7.4 rule 5, fast regeneration shows no arcs.
test('no arcs for fast passes; full passes still draw', () => {
  let raf = 0;
  const realRaf = window.requestAnimationFrame;
  window.requestAnimationFrame = (() => ++raf) as typeof window.requestAnimationFrame;
  try {
    const els = Array.from({ length: 8 }, () => document.createElement('span'));
    let cb: ((e: PassEvent) => void) | null = null;
    const p = { ...fakePara(els), tokens: els.map(() => ' x'), onPass: (f: (e: PassEvent) => void) => { cb = f; return () => {}; } } as unknown as DecodeParagraph;
    const o = new ArcsOverlay();
    o.attach(p);
    const ev = (mode: 'full' | 'fast'): PassEvent => ({ para: p, indices: [4, 5], last: 5, count: 2, k: 4, rejected: false, mode, candidates: [] });
    cb!(ev('fast'));
    expect(raf).toBe(0);
    cb!(ev('full'));
    expect(raf).toBe(1);
    o.destroy();
  } finally {
    window.requestAnimationFrame = realRaf;
  }
});
