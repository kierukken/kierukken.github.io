import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DecodeParagraph, type PassEvent } from '../../site/src/decode/paragraph.ts';
import { planPasses } from '../../site/src/decode/schedule.ts';
import { createRng } from '../../site/src/core/rng.ts';

const TOKS = ['I', ' distilled', ' a', ' 7', 'B', ' teacher', ' into', ' a', ' 125', 'M', ' student', '.'];
const text = TOKS.join('');
const layer = (el: HTMLElement) => el.querySelector('.decode-layer')!;

function make(tokens: string[]): HTMLElement {
  const p = document.createElement('p');
  p.dataset.tokens = JSON.stringify(tokens);
  p.textContent = '\n   ' + tokens.join('').replace(/ /g, '\n   ') + '\n';
  document.body.append(p);
  return p;
}
function findSeedWithRejection(toks: string[]): number {
  for (let s = 0; s < 1000; s++) {
    if (planPasses(toks.length, createRng(s), 'full').some((p) => p.rejected)) return s;
  }
  throw new Error('no seed');
}

beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = ''; });
afterEach(() => { vi.useRealTimers(); });

test('full decode ends with exact text and no leftovers', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 7 });
  const done = p.generate('full'); await vi.runAllTimersAsync(); await done;
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
  expect(p.state).toBe('done');
});
test('full decode with a rejection ends exact', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  const seen: boolean[] = []; p.onPass((e) => seen.push(e.rejected));
  const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
  expect(seen.some(Boolean)).toBe(true);
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('screen readers always get the full text', () => {
  const p = new DecodeParagraph(make(TOKS));
  expect(p.el.querySelector('.sr-text')!.textContent).toBe(text);
  expect(layer(p.el).getAttribute('aria-hidden')).toBe('true');
});
test('complete() during a lingering rejection leaves no struck word', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  p.generate('full');
  while (!p.el.querySelector('.tok-rej')) await vi.advanceTimersToNextTimerAsync();
  p.complete();
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('rewind then fast regenerate restores exact text with no rejections', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 3 });
  p.complete(); p.rewind();
  expect(layer(p.el).textContent).toBe('');
  expect(p.state).toBe('rewound');
  const seen: boolean[] = []; p.onPass((e) => seen.push(e.rejected));
  const d = p.generate('fast'); await vi.runAllTimersAsync(); await d;
  expect(layer(p.el).textContent).toBe(text);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((r) => !r)).toBe(true);
});
test('one pass event per pass, indices contiguous', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 9 });
  const ev: PassEvent[] = []; p.onPass((e) => ev.push(e));
  const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
  expect(ev.flatMap((e) => e.indices)).toEqual(TOKS.map((_, i) => i));
  for (const e of ev) {
    expect(e.last).toBe(e.indices[e.indices.length - 1]);
    expect(e.candidates[0].token).toBe(TOKS[e.last]);
  }
});
test('hurry() mid-generation still ends exact, in order', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  const ev: PassEvent[] = []; p.onPass((e) => ev.push(e));
  const d = p.generate('full');
  await vi.advanceTimersByTimeAsync(150);
  p.hurry();
  await vi.runAllTimersAsync(); await d;
  expect(layer(p.el).textContent).toBe(text);
  expect(ev.flatMap((e) => e.indices)).toEqual(TOKS.map((_, i) => i));
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('complete() mid-generation resolves generate() and stays exact', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 1 });
  const d = p.generate('full');
  await vi.advanceTimersByTimeAsync(100);
  p.complete();
  await d;
  await vi.runAllTimersAsync();
  expect(layer(p.el).textContent).toBe(text);
  expect(p.state).toBe('done');
  expect(p.tokenEl(0)).not.toBeNull();
});
test('falls back to splitting normalized text without data-tokens', () => {
  const el = document.createElement('p');
  el.textContent = '  hello\n   brave   new world ';
  const p = new DecodeParagraph(el);
  expect(p.tokens.join('')).toBe('hello brave new world');
  expect(el.querySelector('.sr-text')!.textContent).toBe('hello brave new world');
});
