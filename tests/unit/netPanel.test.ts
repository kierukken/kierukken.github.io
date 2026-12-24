import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NetPanel } from '../../site/src/net/netPanel.ts';
import type { DecodeParagraph, PassEvent } from '../../site/src/decode/paragraph.ts';
import { resetSkipForTests, triggerSkip } from '../../site/src/core/skip.ts';

beforeEach(() => {
  resetSkipForTests();
  document.body.innerHTML = '<div class="net-panel"></div><div class="net-strip"></div>';
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const para = (state: string) => ({ state }) as unknown as DecodeParagraph;
const ev = (p: DecodeParagraph, last: number, count = 4): PassEvent => ({
  mode: 'full',
  para: p,
  indices: Array.from({ length: count }, (_, j) => last - count + 1 + j),
  last,
  count,
  k: 4,
  rejected: false,
  candidates: [{ token: ' x', p: 0.6 }],
});
const hud = () => document.querySelector('.net-hud')!.textContent;

test('the HUD shows the pass as soon as it pulses (not one stage late)', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  panel.pulse(ev(para('generating'), 7));
  expect(hud()).toBe('pass 1 · tokens 8 · accepted 4/4 · layer 0');
});

test('follows one paragraph at a time: pulses from another are ignored while it is generating', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  const a = para('generating');
  const b = para('generating');
  panel.pulse(ev(a, 3));
  panel.pulse(ev(b, 3));
  panel.pulse(ev(a, 7));
  expect(hud()).toBe('pass 2 · tokens 8 · accepted 4/4 · layer 0');
  (a as { state: string }).state = 'done';
  panel.pulse(ev(b, 11, 3));
  // b's own count: its two passes (tokens 0–3, 9–11), not a restart at 1
  expect(hud()).toBe('pass 2 · tokens 12 · accepted 3/4 · layer 0');
});

// Final review #6 (R2): passes counted per paragraph for every pulse, so pass and tokens agree.
test('pulses interleaved from two paragraphs: the HUD pass count matches the shown tokens', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  const a = para('generating');
  const b = para('generating');
  for (let i = 0; i < 5; i++) {
    panel.pulse(ev(a, i * 4 + 3));
    panel.pulse(ev(b, i * 4 + 3));
    expect(hud()).toBe(`pass ${i + 1} · tokens ${i * 4 + 4} · accepted 4/4 · layer 0`);
  }
  (a as { state: string }).state = 'done';
  panel.pulse(ev(b, 23));
  expect(hud()).toBe('pass 6 · tokens 24 · accepted 4/4 · layer 0');
  // a regeneration (indices start at 0 again) restarts that paragraph's count
  (b as { state: string }).state = 'done';
  (a as { state: string }).state = 'generating';
  panel.pulse(ev(a, 3));
  expect(hud()).toBe('pass 1 · tokens 4 · accepted 4/4 · layer 0');
});

// Final review #5: rAF timestamps can precede the performance.now() taken at pulse time.
test('a frame stamped before the pulse never shows "layer undefined"', () => {
  let tick: ((t: number) => void) | null = null;
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { tick = cb; return 1; });
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  panel.pulse(ev(para('generating'), 3));
  tick!(performance.now() - 50);
  expect(hud()).not.toMatch(/undefined/);
  expect(hud()).toBe('pass 1 · tokens 4 · accepted 4/4 · layer 0');
});

// Final review #12: no "pass 0 · tokens 0" before anything has run (skip at load, reduced motion).
test('before the first pulse the HUD shows a neutral idle label, also after skip', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  expect(hud()).toBe('forward pass · idle');
  triggerSkip();
  expect(hud()).toBe('forward pass · idle');
  panel.destroy();
});

// The guesses are scripted, so no made-up probability may be shown beside them.
test('neither the panel nor the phone strip shows a percentage', () => {
  const drawn: string[] = [];
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'fillText' ? (s: string) => drawn.push(s) : () => {}), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as CanvasRenderingContext2D);
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  panel.pulse(ev(para('generating'), 3));
  triggerSkip();
  expect(drawn).toContain('␣x');
  expect(document.querySelector('.net-strip-tok')!.textContent).toBe('␣x');
  expect(drawn.join() + document.body.textContent).not.toContain('%');
});

/** Canvas stub that records which columns of weights are drawn brighter than the resting net. */
function recorder() {
  const lines: { x: number; alpha: number }[] = [];
  let x = 0;
  const ctx = {
    strokeStyle: '', fillStyle: '', lineWidth: 0, font: '', textBaseline: '', textAlign: '',
    scale() {}, clearRect() { lines.length = 0; }, beginPath() {}, lineTo() {}, arc() {}, fill() {}, fillText() {}, fillRect() {},
    moveTo(mx: number) { x = mx; },
    stroke() { lines.push({ x, alpha: Number(/,([\d.e-]+)\)$/.exec(this.strokeStyle)![1]) }); },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return () => {
    const cols = [...new Set(lines.map((l) => l.x))].sort((a, b) => a - b);
    return cols.map((c) => lines.filter((l) => l.x === c).reduce((s, l) => s + l.alpha, 0));
  };
}

test('every set of weights lights up before the next pass, and all stay evenly lit at the end', () => {
  let tick: (t: number) => void = () => {};
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { tick = cb; return 1; });
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const sums = recorder();
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  const dark = sums();
  expect(dark).toHaveLength(4);
  const p = para('generating');
  // Passes arrive every ~180 ms, as in real decoding: the sweep must finish inside each one.
  for (let i = 0; i < 3; i++) {
    now.mockReturnValue(1000 + i * 180);
    panel.pulse(ev(p, i * 4 + 3));
    tick(1000 + i * 180 + 170);
    sums().forEach((s, l) => expect(s).toBeGreaterThan(dark[l] * 2));
  }
  panel.setIdle(true); // paragraph finished: the last flash fades out instead of being cut off
  tick(5000);
  const ratio = sums().map((s, l) => s / dark[l]);
  ratio.forEach((r) => expect(r).toBeGreaterThan(1.1));
  expect(Math.max(...ratio) / Math.min(...ratio)).toBeLessThan(1.6);
});
